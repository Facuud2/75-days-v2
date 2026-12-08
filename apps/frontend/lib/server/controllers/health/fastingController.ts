import { z } from 'zod';
import { getHealthPrisma } from '../../db';
import { ControllerRequest, ControllerResponse } from '../../http';
import { notifySquadUpdate } from '../../utils/squadRealtime';
import { HEALTH_FASTING_XP } from '../../../utils/progression';
import { safeAwardXpEvent } from '../../utils/xpEngine';
import { isValidCalendarDate } from '../../utils/validation';
import { getTodayStringForUser } from '../../utils/workoutGoalSync';
import { syncFastingLinkedGoal } from '../../utils/fastingGoalSync';
import {
  computeFastingStats,
  MAX_FASTING_HOURS,
  MAX_FASTING_MINUTES,
  MAX_FASTING_MS,
  MIN_RECORDABLE_MINUTES,
} from '../../../utils/fasting';

const StartFastingSchema = z
  .object({
    mode: z.enum(['countdown', 'countup']).default('countdown'),
    targetHours: z.number().int().min(1).max(MAX_FASTING_HOURS).nullable().optional(),
    startedAt: z
      .string()
      .refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid startedAt timestamp')
      .optional(),
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD')
      .refine(isValidCalendarDate, 'Invalid calendar date')
      .optional(),
    linkedGoalId: z.string().max(120).nullable().optional(),
    notes: z.string().max(500).nullable().optional(),
  })
  .strict();

const UpdateFastingSchema = z
  .object({
    mode: z.enum(['countdown', 'countup']).optional(),
    targetHours: z.number().int().min(1).max(MAX_FASTING_HOURS).nullable().optional(),
    startedAt: z
      .string()
      .refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid startedAt timestamp')
      .optional(),
    linkedGoalId: z.string().max(120).nullable().optional(),
    notes: z.string().max(500).nullable().optional(),
  })
  .strict();

const EndFastingSchema = z
  .object({
    discard: z.boolean().optional(),
    notes: z.string().max(500).nullable().optional(),
  })
  .strict();

function serializeFastingSession(row: any) {
  return {
    id: row.id,
    userId: row.userId,
    date: row.date,
    mode: row.mode,
    targetHours: row.targetHours ?? null,
    startedAt: new Date(row.startedAt).toISOString(),
    endedAt: row.endedAt ? new Date(row.endedAt).toISOString() : null,
    durationMin: row.durationMin ?? null,
    status: row.status,
    linkedGoalId: row.linkedGoalId ?? null,
    notes: row.notes ?? null,
    createdAt: new Date(row.createdAt).toISOString(),
  };
}

function validateStartedAtWindow(startedAtMs: number, nowMs: number): string | null {
  const maxFutureDriftMs = 60 * 1000;
  const maxBackdateMs = (MAX_FASTING_HOURS - 1) * 60 * 60 * 1000;
  if (startedAtMs > nowMs + maxFutureDriftMs) {
    return 'La hora de inicio no puede ser futura.';
  }
  if (nowMs - startedAtMs > maxBackdateMs) {
    return 'La hora de inicio no puede superar las 47 horas hacia atrás.';
  }
  return null;
}

/**
 * Auto-closes any active fast that reached or exceeded the 48h hard cap.
 */
export async function reconcileStaleActiveFasts(userId: string) {
  const prisma = getHealthPrisma();
  const active = await prisma.fastingSession.findMany({
    where: { userId, status: 'active' },
    orderBy: { startedAt: 'desc' },
  });

  const nowMs = Date.now();
  let autoCappedSession: any = null;

  for (const session of active) {
    const startMs = new Date(session.startedAt).getTime();
    if (nowMs - startMs >= MAX_FASTING_MS) {
      const cappedEnd = new Date(startMs + MAX_FASTING_MS);
      const updated = await prisma.fastingSession.update({
        where: { id: session.id },
        data: {
          status: 'capped',
          endedAt: cappedEnd,
          durationMin: MAX_FASTING_MINUTES,
        },
      });
      if (updated.linkedGoalId) {
        await syncFastingLinkedGoal({
          userId,
          date: updated.date,
          linkedGoalId: updated.linkedGoalId,
          durationMin: MAX_FASTING_MINUTES,
          targetHours: updated.targetHours,
          mode: updated.mode,
        });
      }
      if (!autoCappedSession) {
        autoCappedSession = serializeFastingSession(updated);
      }
    }
  }

  return autoCappedSession;
}

async function buildOverviewPayload(userId: string, todayDate: string, autoCappedSession: any = null) {
  const prisma = getHealthPrisma();
  const [activeRow, recentRows] = await Promise.all([
    prisma.fastingSession.findFirst({
      where: { userId, status: 'active' },
      orderBy: { startedAt: 'desc' },
    }),
    prisma.fastingSession.findMany({
      where: {
        userId,
        status: { in: ['completed', 'capped'] },
      },
      orderBy: { startedAt: 'desc' },
      take: 60,
    }),
  ]);

  const recentSessions = recentRows.map(serializeFastingSession);
  const stats = computeFastingStats(recentSessions, todayDate);

  return {
    activeSession: activeRow ? serializeFastingSession(activeRow) : null,
    recentSessions,
    stats,
    autoCappedSession,
  };
}

export const getFastingOverview = async (req: ControllerRequest, res: ControllerResponse) => {
  const userId = req.user!.id;
  const todayDate = getTodayStringForUser(req.query.timezoneOffset);
  const autoCappedSession = await reconcileStaleActiveFasts(userId);
  const payload = await buildOverviewPayload(userId, todayDate, autoCappedSession);
  res.json(payload);
};

export const startFasting = async (req: ControllerRequest, res: ControllerResponse) => {
  const prisma = getHealthPrisma();
  const userId = req.user!.id;
  const parsed = StartFastingSchema.safeParse(req.body ?? {});

  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid fasting payload' });
    return;
  }

  const autoCappedSession = await reconcileStaleActiveFasts(userId);

  const existingActive = await prisma.fastingSession.findFirst({
    where: { userId, status: 'active' },
  });

  if (existingActive) {
    res.status(409).json({
      error: 'Ya tenés un ayuno activo en curso.',
      activeSession: serializeFastingSession(existingActive),
    });
    return;
  }

  const nowMs = Date.now();
  const startedAtDate = parsed.data.startedAt ? new Date(parsed.data.startedAt) : new Date(nowMs);
  const driftError = validateStartedAtWindow(startedAtDate.getTime(), nowMs);
  if (driftError) {
    res.status(400).json({ error: driftError });
    return;
  }

  const mode = parsed.data.mode;
  const targetHours =
    mode === 'countdown'
      ? Math.min(MAX_FASTING_HOURS, Math.max(1, parsed.data.targetHours ?? 16))
      : null;

  const todayDate = parsed.data.date || getTodayStringForUser(req.query.timezoneOffset);

  const created = await prisma.fastingSession.create({
    data: {
      userId,
      date: todayDate,
      mode,
      targetHours,
      startedAt: startedAtDate,
      status: 'active',
      linkedGoalId: parsed.data.linkedGoalId ?? null,
      notes: parsed.data.notes ?? null,
    },
  });

  const overview = await buildOverviewPayload(userId, todayDate, autoCappedSession);
  await notifySquadUpdate(userId, 'fasting_updated');
  res.status(201).json({
    session: serializeFastingSession(created),
    ...overview,
  });
};

export const updateActiveFasting = async (req: ControllerRequest, res: ControllerResponse) => {
  const prisma = getHealthPrisma();
  const userId = req.user!.id;
  const parsed = UpdateFastingSchema.safeParse(req.body ?? {});

  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid fasting update' });
    return;
  }

  await reconcileStaleActiveFasts(userId);

  const active = await prisma.fastingSession.findFirst({
    where: { userId, status: 'active' },
    orderBy: { startedAt: 'desc' },
  });

  if (!active) {
    res.status(404).json({ error: 'No hay un ayuno activo para actualizar.' });
    return;
  }

  const nowMs = Date.now();
  let nextStartedAt = active.startedAt;
  if (parsed.data.startedAt) {
    const candidate = new Date(parsed.data.startedAt);
    const driftError = validateStartedAtWindow(candidate.getTime(), nowMs);
    if (driftError) {
      res.status(400).json({ error: driftError });
      return;
    }
    nextStartedAt = candidate;
  }

  const nextMode = parsed.data.mode ?? active.mode;
  const nextTargetHours =
    nextMode === 'countup'
      ? null
      : Math.min(MAX_FASTING_HOURS, Math.max(1, parsed.data.targetHours ?? active.targetHours ?? 16));

  const updated = await prisma.fastingSession.update({
    where: { id: active.id },
    data: {
      mode: nextMode,
      targetHours: nextTargetHours,
      startedAt: nextStartedAt,
      linkedGoalId:
        parsed.data.linkedGoalId !== undefined ? parsed.data.linkedGoalId : active.linkedGoalId,
      notes: parsed.data.notes !== undefined ? parsed.data.notes : active.notes,
    },
  });

  await notifySquadUpdate(userId, 'fasting_updated');
  res.json({ session: serializeFastingSession(updated) });
};

export const endFasting = async (req: ControllerRequest, res: ControllerResponse) => {
  const prisma = getHealthPrisma();
  const userId = req.user!.id;
  const parsed = EndFastingSchema.safeParse(req.body ?? {});

  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid end fasting payload' });
    return;
  }

  const autoCappedSession = await reconcileStaleActiveFasts(userId);
  const todayDate = getTodayStringForUser(req.query.timezoneOffset);

  const active = await prisma.fastingSession.findFirst({
    where: { userId, status: 'active' },
    orderBy: { startedAt: 'desc' },
  });

  if (!active) {
    if (autoCappedSession) {
      const overview = await buildOverviewPayload(userId, todayDate, autoCappedSession);
      await notifySquadUpdate(userId, 'fasting_updated');
      res.json({ session: autoCappedSession, goalSync: null, ...overview });
      return;
    }
    res.status(404).json({ error: 'No hay ningún ayuno activo.' });
    return;
  }

  const nowMs = Date.now();
  const startMs = new Date(active.startedAt).getTime();
  const rawMinutes = Math.max(0, Math.round((nowMs - startMs) / 60000));
  const durationMin = Math.min(MAX_FASTING_MINUTES, rawMinutes);
  const isCapped = rawMinutes >= MAX_FASTING_MINUTES;
  const effectiveEndedAt = isCapped ? new Date(startMs + MAX_FASTING_MS) : new Date(nowMs);

  const shouldDiscard = Boolean(parsed.data.discard) && durationMin < MIN_RECORDABLE_MINUTES;
  const nextStatus = shouldDiscard ? 'cancelled' : isCapped ? 'capped' : 'completed';

  const updated = await prisma.fastingSession.update({
    where: { id: active.id },
    data: {
      status: nextStatus,
      endedAt: effectiveEndedAt,
      durationMin,
      notes: parsed.data.notes !== undefined ? parsed.data.notes : active.notes,
    },
  });

  let goalSync = null;
  if (!shouldDiscard && updated.linkedGoalId) {
    goalSync = await syncFastingLinkedGoal({
      userId,
      date: updated.date,
      linkedGoalId: updated.linkedGoalId,
      durationMin,
      targetHours: updated.targetHours,
      mode: updated.mode,
    });
  }

  let xpAward = null;
  if (nextStatus === 'completed') {
    xpAward = await safeAwardXpEvent({
      userId,
      source: 'health_fasting',
      sourceKey: `health_fasting:${updated.date}`,
      baseAmount: HEALTH_FASTING_XP,
      allowCrit: true,
    });
  }

  const overview = await buildOverviewPayload(userId, todayDate, null);

  await notifySquadUpdate(userId, 'fasting_updated');
  res.json({
    session: serializeFastingSession(updated),
    goalSync,
    ...(xpAward?.awarded ? { xpAward } : {}),
    ...overview,
  });
};
