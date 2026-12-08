import { z } from 'zod';
import { getHealthPrisma } from '../../db';
import { ControllerRequest, ControllerResponse } from '../../http';
import { logWarn } from '../../logger';
import { notifySquadUpdate } from '../../utils/squadRealtime';
import { HEALTH_STEPS_XP } from '../../../utils/progression';
import { safeAwardXpEvent } from '../../utils/xpEngine';
import { syncStepsToGoals } from '../../utils/stepsGoalSync';
import { isValidCalendarDate } from '../../utils/validation';
import {
  computeEffectiveDaySteps,
  DEFAULT_DAILY_STEP_GOAL,
  estimateCaloriesFromSteps,
  MAX_DAILY_STEP_GOAL,
  MAX_DAILY_STEPS,
  MIN_DAILY_STEP_GOAL,
} from '../../../utils/steps';

const UpsertStepsSchema = z
  .object({
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD')
      .refine(isValidCalendarDate, 'Invalid calendar date'),
    steps: z.number().int().min(0).max(MAX_DAILY_STEPS),
    mode: z.enum(['set', 'add']).default('set'),
    source: z
      .enum(['manual', 'workout', 'strava', 'apple_health', 'health_connect'])
      .default('manual'),
    timezoneOffset: z.number().optional(),
  })
  .strict();

const UpdateStepGoalSchema = z
  .object({
    dailyStepGoal: z.number().int().min(MIN_DAILY_STEP_GOAL).max(MAX_DAILY_STEP_GOAL),
  })
  .strict();

function buildDateRange(startDate: string, endDate: string): string[] {
  const dates: string[] = [];
  const cursor = new Date(`${startDate}T12:00:00Z`);
  const end = new Date(`${endDate}T12:00:00Z`);
  while (cursor <= end && dates.length < 90) {
    dates.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

export const getSteps = async (req: ControllerRequest, res: ControllerResponse) => {
  const prisma = getHealthPrisma();
  const userId = req.user!.id;

  const singleDate = req.query?.date ? String(req.query.date) : null;
  const startDate = req.query?.startDate ? String(req.query.startDate) : null;
  const endDate = req.query?.endDate ? String(req.query.endDate) : null;

  if (singleDate) {
    if (!isValidCalendarDate(singleDate)) {
      return res.status(400).json({ error: 'Invalid date format. Use YYYY-MM-DD' });
    }

    const [profile, dailyRow, workouts] = await Promise.all([
      prisma.userHealthProfile.findUnique({
        where: { userId },
        select: { dailyStepGoal: true, weightKg: true, heightCm: true },
      }),
      prisma.dailySteps.findUnique({
        where: { userId_date: { userId, date: singleDate } },
      }),
      prisma.workoutEntry.findMany({
        where: { userId, date: singleDate },
        select: { sport: true, durationMin: true, distanceKm: true },
      }),
    ]);

    const stepSummary = computeEffectiveDaySteps({
      manualSteps: dailyRow?.steps ?? 0,
      workouts,
      weightKg: profile?.weightKg,
      heightCm: profile?.heightCm,
    });

    return res.json({
      date: singleDate,
      stepGoal: profile?.dailyStepGoal ?? DEFAULT_DAILY_STEP_GOAL,
      source: dailyRow?.source ?? (stepSummary.workoutSteps > 0 ? 'workout' : 'manual'),
      ...stepSummary,
    });
  }

  if (startDate && endDate) {
    if (!isValidCalendarDate(startDate) || !isValidCalendarDate(endDate) || startDate > endDate) {
      return res.status(400).json({ error: 'Invalid startDate/endDate range' });
    }
    const dates = buildDateRange(startDate, endDate);
    if (dates.length === 0) {
      return res.status(400).json({ error: 'Empty date range' });
    }
    const rangeEnd = dates[dates.length - 1];

    const [profile, rows, workouts] = await Promise.all([
      prisma.userHealthProfile.findUnique({
        where: { userId },
        select: { dailyStepGoal: true, weightKg: true, heightCm: true },
      }),
      prisma.dailySteps.findMany({
        where: { userId, date: { gte: startDate, lte: rangeEnd } },
      }),
      prisma.workoutEntry.findMany({
        where: { userId, date: { gte: startDate, lte: rangeEnd } },
        select: { date: true, sport: true, durationMin: true, distanceKm: true },
      }),
    ]);

    const rowByDate = new Map(rows.map((r) => [r.date, r]));
    const workoutsByDate = new Map<string, typeof workouts>();
    for (const w of workouts) {
      const list = workoutsByDate.get(w.date);
      if (list) list.push(w);
      else workoutsByDate.set(w.date, [w]);
    }

    const stepGoal = profile?.dailyStepGoal ?? DEFAULT_DAILY_STEP_GOAL;
    const days = dates.map((d) => {
      const row = rowByDate.get(d);
      const dayWorkouts = workoutsByDate.get(d) ?? [];
      const summary = computeEffectiveDaySteps({
        manualSteps: row?.steps ?? 0,
        workouts: dayWorkouts,
        weightKg: profile?.weightKg,
        heightCm: profile?.heightCm,
      });
      return {
        date: d,
        stepGoal,
        source: row?.source ?? (summary.workoutSteps > 0 ? 'workout' : 'manual'),
        ...summary,
      };
    });

    return res.json({ startDate, endDate: rangeEnd, stepGoal, days });
  }

  return res.status(400).json({ error: 'Provide date or startDate & endDate query params' });
};

export const upsertDailySteps = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  const prisma = getHealthPrisma();
  const userId = req.user!.id;
  const parsed = UpsertStepsSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const { date, steps, mode, source, timezoneOffset } = parsed.data;

  const [profile, existingRow, dayWorkouts] = await Promise.all([
    prisma.userHealthProfile.findUnique({
      where: { userId },
      select: { dailyStepGoal: true, weightKg: true, heightCm: true },
    }),
    prisma.dailySteps.findUnique({
      where: { userId_date: { userId, date } },
    }),
    prisma.workoutEntry.findMany({
      where: { userId, date },
      select: { sport: true, durationMin: true, distanceKm: true },
    }),
  ]);

  let targetManualSteps = steps;
  if (mode === 'add') {
    const current = computeEffectiveDaySteps({
      manualSteps: existingRow?.steps ?? 0,
      workouts: dayWorkouts,
      weightKg: profile?.weightKg,
      heightCm: profile?.heightCm,
    });
    targetManualSteps = Math.min(MAX_DAILY_STEPS, current.effectiveSteps + steps);
  }

  const caloriesBurned = estimateCaloriesFromSteps(
    targetManualSteps,
    profile?.weightKg ?? 70,
    profile?.heightCm ?? 170
  );

  await prisma.dailySteps.upsert({
    where: { userId_date: { userId, date } },
    update: { steps: targetManualSteps, source, caloriesBurned },
    create: { userId, date, steps: targetManualSteps, source, caloriesBurned },
  });

  let goalSync = null;
  try {
    goalSync = await syncStepsToGoals({
      userId,
      date,
      timezoneOffset:
        timezoneOffset ??
        req.headers?.['x-timezone-offset'] ??
        req.query?.timezoneOffset,
    });
  } catch (err) {
    logWarn('stepsController.upsertDailySteps.goalSync_skipped', {
      requestId: req.headers?.['x-request-id'],
      userId,
      error: err,
    });
  }

  const summary = computeEffectiveDaySteps({
    manualSteps: targetManualSteps,
    workouts: dayWorkouts,
    weightKg: profile?.weightKg,
    heightCm: profile?.heightCm,
  });

  const stepGoal = profile?.dailyStepGoal ?? DEFAULT_DAILY_STEP_GOAL;
  let xpAward = null;
  if (summary.effectiveSteps >= stepGoal) {
    xpAward = await safeAwardXpEvent({
      userId,
      source: 'health_steps',
      sourceKey: `health_steps:${date}`,
      baseAmount: HEALTH_STEPS_XP,
      allowCrit: true,
    });
  }

  await notifySquadUpdate(userId, 'steps_updated');

  return res.json({
    date,
    stepGoal,
    source,
    ...summary,
    goalSync,
    ...(xpAward?.awarded ? { xpAward } : {}),
  });
};

export const updateStepGoal = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  const prisma = getHealthPrisma();
  const userId = req.user!.id;
  const parsed = UpdateStepGoalSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const { dailyStepGoal } = parsed.data;
  const updated = await prisma.userHealthProfile.upsert({
    where: { userId },
    update: { dailyStepGoal },
    create: { userId, dailyStepGoal },
    select: { dailyStepGoal: true },
  });

  await notifySquadUpdate(userId, 'steps_updated');

  return res.json({ dailyStepGoal: updated.dailyStepGoal });
};
