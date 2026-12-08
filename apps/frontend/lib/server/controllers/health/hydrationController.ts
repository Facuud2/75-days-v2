import { z } from 'zod';
import { getHealthPrisma } from '../../db';
import { ControllerRequest, ControllerResponse } from '../../http';
import { notifySquadUpdate } from '../../utils/squadRealtime';
import { isValidCalendarDate } from '../../utils/validation';
import { syncHydrationToGoals } from '../../utils/hydrationGoalSync';
import {
  DEFAULT_DAILY_WATER_GOAL_ML,
  HYDRATION_DRINK_TYPES,
  MAX_SINGLE_HYDRATION_ML,
  MAX_WATER_GOAL_ML,
  MIN_WATER_GOAL_ML,
} from '../../../utils/hydration';

const DateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD')
  .refine(isValidCalendarDate, 'Invalid calendar date');

const LogHydrationSchema = z
  .object({
    date: DateStringSchema,
    amountMl: z.number().int().min(1).max(MAX_SINGLE_HYDRATION_ML),
    drinkType: z.enum(HYDRATION_DRINK_TYPES).default('water'),
    loggedAt: z.string().datetime().optional(),
    notes: z.string().trim().max(160).optional(),
  })
  .strict();

const UpdateHydrationGoalSchema = z
  .object({
    dailyWaterGoalMl: z
      .number()
      .int()
      .min(MIN_WATER_GOAL_ML)
      .max(MAX_WATER_GOAL_ML),
  })
  .strict();

async function buildDaySummary(userId: string, date: string) {
  const prisma = getHealthPrisma();
  const [profile, entries] = await Promise.all([
    prisma.userHealthProfile.findUnique({
      where: { userId },
      select: { dailyWaterGoalMl: true },
    }),
    prisma.hydrationLog.findMany({
      where: { userId, date },
      orderBy: [{ loggedAt: 'desc' }, { createdAt: 'desc' }],
    }),
  ]);

  const goalMl = profile?.dailyWaterGoalMl ?? DEFAULT_DAILY_WATER_GOAL_ML;
  const totalMl = entries.reduce((sum, entry) => sum + entry.amountMl, 0);
  const progressPct = goalMl > 0 ? Math.min(100, Math.round((totalMl / goalMl) * 100)) : 0;

  return {
    date,
    totalMl,
    goalMl,
    progressPct,
    entriesCount: entries.length,
    entries: entries.map((e) => ({
      id: e.id,
      date: e.date,
      amountMl: e.amountMl,
      drinkType: e.drinkType,
      loggedAt: e.loggedAt.toISOString(),
      notes: e.notes ?? null,
    })),
  };
}

export const getHydrationForDay = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  const userId = req.user!.id;
  const date = req.query?.date ? String(req.query.date) : '';

  const parsedDate = DateStringSchema.safeParse(date);
  if (!parsedDate.success) {
    return res.status(400).json({ error: 'Invalid date format. Use YYYY-MM-DD' });
  }

  const summary = await buildDaySummary(userId, parsedDate.data);
  return res.json(summary);
};

export const logHydration = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  const prisma = getHealthPrisma();
  const userId = req.user!.id;

  const parsed = LogHydrationSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const { date, amountMl, drinkType, loggedAt, notes } = parsed.data;
  const resolvedLoggedAt = loggedAt ? new Date(loggedAt) : new Date();

  const entry = await prisma.hydrationLog.create({
    data: {
      userId,
      date,
      amountMl,
      drinkType,
      loggedAt: resolvedLoggedAt,
      notes: notes || null,
    },
  });

  const [summary, goalSync] = await Promise.all([
    buildDaySummary(userId, date),
    syncHydrationToGoals({ userId, date }),
  ]);

  await notifySquadUpdate(userId, 'hydration_updated');

  return res.status(201).json({
    entry: {
      id: entry.id,
      date: entry.date,
      amountMl: entry.amountMl,
      drinkType: entry.drinkType,
      loggedAt: entry.loggedAt.toISOString(),
      notes: entry.notes ?? null,
    },
    summary,
    goalSync,
  });
};

export const deleteHydrationLog = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  const prisma = getHealthPrisma();
  const userId = req.user!.id;
  const id = String(req.params.id ?? '');

  if (!id) {
    return res.status(400).json({ error: 'Missing hydration log id' });
  }

  const existing = await prisma.hydrationLog.findUnique({ where: { id } });
  if (!existing) {
    return res.status(404).json({ error: 'Hydration log not found' });
  }
  if (existing.userId !== userId) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  await prisma.hydrationLog.delete({ where: { id } });

  const [summary, goalSync] = await Promise.all([
    buildDaySummary(userId, existing.date),
    syncHydrationToGoals({ userId, date: existing.date }),
  ]);

  await notifySquadUpdate(userId, 'hydration_updated');

  return res.json({
    deletedId: id,
    summary,
    goalSync,
  });
};

export const updateHydrationGoal = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  const prisma = getHealthPrisma();
  const userId = req.user!.id;

  const parsed = UpdateHydrationGoalSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const { dailyWaterGoalMl } = parsed.data;
  const profile = await prisma.userHealthProfile.upsert({
    where: { userId },
    update: { dailyWaterGoalMl },
    create: { userId, dailyWaterGoalMl },
    select: { dailyWaterGoalMl: true },
  });

  await notifySquadUpdate(userId, 'hydration_updated');

  return res.json({ dailyWaterGoalMl: profile.dailyWaterGoalMl });
};
