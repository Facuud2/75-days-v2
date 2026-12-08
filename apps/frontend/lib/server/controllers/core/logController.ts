import { format, parseISO, subDays } from 'date-fns';
import { z } from 'zod';
import { getCorePrisma, getHealthPrisma } from '../../db';
import { ControllerRequest, ControllerResponse } from '../../http';
import { logWarn, reportServerError } from '../../logger';
import { notifySquadUpdate } from '../../utils/squadRealtime';
import { localChallengeDate, parseTimezoneOffset, resolveUserTimezoneOffset } from '../../utils/challengeDate';
import { reconcileAndGetActiveChallenge } from '../../utils/dailyReset';
import {
  computeNextGoalProgress,
  getPeriodPoints,
  isGoalValueSatisfied,
  sortDailyGoals,
} from '../../utils/periodRules';
import { isSafeImageUrl } from '../../utils/validation';
import { MAX_DAILY_PROGRESS_PHOTOS } from '../../../utils/progressPhotos';
import { detectMetricSource } from '../../../utils/goalInference';
import { goalBindingSchema } from '../../../utils/goalBinding';
import {
  computeEffectiveDaySteps,
  DEFAULT_DAILY_STEP_GOAL,
  estimateCaloriesFromSteps,
  MAX_DAILY_STEPS,
} from '../../../utils/steps';
import {
  calculateDailySuccessXp,
  calculatePeriodGoalXp,
  CHALLENGE_COMPLETE_XP,
  DAILY_GOAL_XP,
  HEALTH_WEIGHT_XP,
  type XpAwardFeedback,
} from '../../../utils/progression';
import { safeAwardXpEvent, safeRevokeXpEvent } from '../../utils/xpEngine';

async function getTodayStrFromRequest(req: ControllerRequest): Promise<string> {
  const rawTz =
    (req.body as any)?.timezoneOffset ??
    req.query?.timezoneOffset ??
    req.headers?.['x-timezone-offset'];
  const tzOffset = req.user?.id
    ? await resolveUserTimezoneOffset(req.user.id, rawTz)
    : parseTimezoneOffset(rawTz);
  return localChallengeDate(tzOffset);
}

/**
 * Recalcula la racha real del reto a partir de todos los DailyLogs.
 * Si hoy está en 'success', cuenta hacia atrás desde hoy; si hoy está en 'pending'
 * (o aún no existe), cuenta hacia atrás desde ayer.
 */
export function recalculateChallengeStreak(
  logs: Array<{ date: string; status: string }>,
  todayStr: string
): number {
  const byDate = new Map<string, string>();
  for (const log of logs) {
    byDate.set(log.date, log.status);
  }

  const todayStatus = byDate.get(todayStr);
  let cursorDate = parseISO(todayStr);
  if (todayStatus === 'fail') {
    return 0;
  }
  if (todayStatus !== 'success' && todayStatus !== 'rest') {
    cursorDate = subDays(cursorDate, 1);
  }

  let streak = 0;
  for (let i = 0; i < 400; i++) {
    const key = format(cursorDate, 'yyyy-MM-dd');
    const st = byDate.get(key);
    if (st === 'success' || st === 'rest') {
      streak += 1;
      cursorDate = subDays(cursorDate, 1);
    } else {
      break;
    }
  }
  return streak;
}

async function ensureDailyLogForDate(
  prisma: ReturnType<typeof getCorePrisma>,
  challengeId: string,
  date: string,
  todayStr: string
) {
  const existing = await prisma.dailyLog.findUnique({
    where: { challengeId_date: { challengeId, date } },
    include: { goals: { orderBy: { id: 'asc' } } },
  });
  if (existing) return existing;

  const templates = await prisma.goalTemplate.findMany({
    where: { challengeId, isActive: true },
    orderBy: { order: 'asc' },
  });
  const dailyTemplates = templates.filter((g) => (g.cadence || 'daily') === 'daily');

  try {
    const created = await prisma.dailyLog.create({
      data: {
        challengeId,
        date,
        status: date < todayStr ? 'fail' : 'pending',
        goals: {
          create: dailyTemplates.map((g) => ({
            templateId: g.id,
            title: g.title,
            description: g.description,
            icon: g.icon,
            measurementType: g.measurementType || 'boolean',
            targetValue: g.targetValue || 1,
            targetUnit: g.targetUnit,
            binding: g.binding as any,
            metricSource: g.metricSource,
            sportFilter: g.sportFilter,
            completionOperator: g.completionOperator || 'gte',
            isPrivate: Boolean(g.isPrivate),
            currentValue: 0,
            completed: isGoalValueSatisfied(
              0,
              g.targetValue || 1,
              g.completionOperator || 'gte'
            ),
          })),
        },
      },
      include: { goals: { orderBy: { id: 'asc' } } },
    });
    return {
      ...created,
      goals: sortDailyGoals(created.goals, dailyTemplates),
    };
  } catch (err: any) {
    if (err?.code === 'P2002') {
      const raced = await prisma.dailyLog.findUnique({
        where: { challengeId_date: { challengeId, date } },
        include: { goals: { orderBy: { id: 'asc' } } },
      });
      if (raced) {
        return {
          ...raced,
          goals: sortDailyGoals(raced.goals, dailyTemplates),
        };
      }
    }
    throw err;
  }
}

export const getLogs = async (req: ControllerRequest, res: ControllerResponse) => {
  try {
    const prisma = getCorePrisma();
    const userId = req.user!.id;
    const challenge = await prisma.challenge.findFirst({
      where: { userId, isActive: true },
      include: {
        customGoalsTemplate: {
          where: { isActive: true },
          orderBy: { order: 'asc' },
          select: { id: true, title: true, order: true },
        },
      },
    });

    if (!challenge) {
      return res.status(404).json({ error: 'No active challenge found' });
    }

    const logs = await prisma.dailyLog.findMany({
      where: { challengeId: challenge.id },
      include: { goals: { orderBy: { id: 'asc' } } },
      orderBy: { date: 'asc' },
    });

    const sortedLogs = logs.map((log) => ({
      ...log,
      goals: sortDailyGoals(log.goals, challenge.customGoalsTemplate),
    }));

    return res.json(sortedLogs);
  } catch (error) {
    reportServerError(error, {
      source: 'logController.getLogs',
      requestId: req.headers?.['x-request-id'],
      userId: req.user?.id,
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const DATE_PARAM_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const goalUpdateSchema = z
  .object({
    completed: z.boolean().optional(),
    currentValue: z.number().finite().min(0).max(1_000_000).optional(),
    delta: z.number().finite().min(-1_000_000).max(1_000_000).optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.completed !== undefined ||
      data.currentValue !== undefined ||
      data.delta !== undefined,
    { message: 'Must provide completed, currentValue, or delta' }
  );

class NotFoundError extends Error {}
class LockedDayError extends Error {}

export const updateGoalStatus = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const date = req.params.date as string;
    const rawGoalId = req.params.goalId as string;
    if (!DATE_PARAM_REGEX.test(date)) {
      return res.status(400).json({ error: 'Invalid date format. Use YYYY-MM-DD' });
    }
    const payload = goalUpdateSchema.parse(req.body);
    const userId = req.user!.id;
    const todayStr = await getTodayStrFromRequest(req);

    if (date > todayStr) {
      return res.status(400).json({ error: 'Cannot modify goals for future dates' });
    }

    const prisma = getCorePrisma();

    let goal = await prisma.dailyGoal.findFirst({
      where: {
        id: rawGoalId,
        dailyLog: {
          date,
          challenge: { userId, isActive: true },
        },
      },
      select: {
        id: true,
        dailyLogId: true,
        dailyLog: {
          select: { id: true, status: true },
        },
      },
    });

    // Si el día anterior aún no tenía DailyLog en BD, permitir crearlo a partir de
    // su GoalTemplate (ya sea por templateId o "template-<index>" / "template-<id>").
    if (!goal) {
      const challenge = await prisma.challenge.findFirst({
        where: { userId, isActive: true },
        select: { id: true },
      });
      if (challenge) {
        const ensuredLog = await ensureDailyLogForDate(prisma, challenge.id, date, todayStr);
        const strippedTemplateKey = rawGoalId.startsWith('template-')
          ? rawGoalId.slice('template-'.length)
          : rawGoalId;
        const matchedGoal =
          ensuredLog.goals.find((g) => g.id === rawGoalId || g.templateId === strippedTemplateKey) ??
          (/^\d+$/.test(strippedTemplateKey)
            ? ensuredLog.goals[Number(strippedTemplateKey)]
            : undefined);
        if (matchedGoal) {
          goal = {
            id: matchedGoal.id,
            dailyLogId: ensuredLog.id,
            dailyLog: { id: ensuredLog.id, status: ensuredLog.status },
          };
        }
      }
    }

    if (!goal) {
      return res.status(404).json({ error: 'Goal not found' });
    }

    const resolvedGoalId = goal.id;

    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext(${goal!.dailyLogId}))) AS lock`;

      const logWithContext = await tx.dailyLog.findUnique({
        where: { id: goal!.dailyLogId },
        include: {
          goals: { orderBy: { id: 'asc' } },
          challenge: {
            select: {
              id: true,
              difficulty: true,
              points: true,
              streak: true,
              challengesCompleted: true,
              customGoalsTemplate: {
                where: { isActive: true },
                orderBy: { order: 'asc' },
                select: { id: true, title: true, order: true },
              },
            },
          },
        },
      });

      if (!logWithContext) {
        throw new NotFoundError('Log not found');
      }
      const targetGoal = logWithContext.goals.find((g) => g.id === resolvedGoalId);
      if (!targetGoal) {
        throw new NotFoundError('Goal not found');
      }
      if (!logWithContext.challenge) {
        throw new NotFoundError('Challenge not found');
      }

      const nextProgress = computeNextGoalProgress({
        measurementType: targetGoal.measurementType || 'boolean',
        targetValue: targetGoal.targetValue || 1,
        completionOperator: targetGoal.completionOperator || 'gte',
        currentValue: targetGoal.currentValue || 0,
        completed: targetGoal.completed,
        nextCompleted: payload.completed,
        nextCurrentValue: payload.currentValue,
        delta: payload.delta,
      });

      const updatedGoals = logWithContext.goals.map((g) =>
        g.id === resolvedGoalId
          ? {
              ...g,
              completed: nextProgress.completed,
              currentValue: nextProgress.currentValue,
            }
          : g
      );
      const allCompleted =
        updatedGoals.length > 0 && updatedGoals.every((g) => g.completed);

      let status = logWithContext.status;
      let points = logWithContext.challenge.points;
      let streak = logWithContext.challenge.streak;

      if (allCompleted && logWithContext.status !== 'success') {
        status = 'success';
        points += 10;
      } else if (!allCompleted && logWithContext.status === 'success') {
        status = date < todayStr ? 'fail' : 'pending';
        points = Math.max(0, points - 10);
      }

      const writeOps: Promise<any>[] = [
        tx.dailyGoal.update({
          where: { id: resolvedGoalId },
          data: {
            completed: nextProgress.completed,
            currentValue: nextProgress.currentValue,
          },
        }),
      ];

      if (status !== logWithContext.status) {
        writeOps.push(
          tx.dailyLog.update({
            where: { id: logWithContext.id },
            data: { status },
          })
        );
      }

      await Promise.all(writeOps);

      let completedChallengeNow = false;
      if (status !== logWithContext.status) {
        const allChallengeLogs = await tx.dailyLog.findMany({
          where: { challengeId: logWithContext.challenge.id },
          select: { date: true, status: true },
        });
        const effectiveToday = date > todayStr ? date : todayStr;
        streak = recalculateChallengeStreak(allChallengeLogs, effectiveToday);

        if (status === 'success' && (logWithContext.challenge.challengesCompleted ?? 0) === 0) {
          const successCount = allChallengeLogs.filter((l) => l.status === 'success').length;
          if (successCount >= 75) {
            completedChallengeNow = true;
          }
        }
      }

      if (
        points !== logWithContext.challenge.points ||
        streak !== logWithContext.challenge.streak ||
        completedChallengeNow
      ) {
        await tx.challenge.update({
          where: { id: logWithContext.challenge.id },
          data: {
            points,
            streak,
            ...(completedChallengeNow ? { challengesCompleted: 1 } : {}),
          },
        });
      }

      const { challenge: _challenge, ...logFields } = logWithContext;
      const updatedLog = {
        ...logFields,
        status,
        goals: sortDailyGoals(updatedGoals, _challenge.customGoalsTemplate),
      };

      return {
        updatedLog,
        streak,
        points,
        targetGoal,
        nextCurrentValue: nextProgress.currentValue,
        goalChangedToCompleted: !targetGoal.completed && nextProgress.completed,
        goalRevertedFromCompleted: targetGoal.completed && !nextProgress.completed,
        statusChangedToSuccess: status === 'success' && logWithContext.status !== 'success',
        statusRevertedFromSuccess: status !== 'success' && logWithContext.status === 'success',
        challengeId: logWithContext.challenge.id,
        difficulty: logWithContext.challenge.difficulty,
        completedChallengeNow,
      };
    });

    let xpAward: XpAwardFeedback | null = null;
    if (result.goalChangedToCompleted) {
      xpAward = await safeAwardXpEvent({
        userId,
        source: 'daily_goal',
        sourceKey: `daily_goal:${date}:${resolvedGoalId}`,
        baseAmount: DAILY_GOAL_XP,
        allowCrit: false,
      });
    } else if (result.goalRevertedFromCompleted) {
      await safeRevokeXpEvent({
        userId,
        sourceKey: `daily_goal:${date}:${resolvedGoalId}`,
      });
    }

    if (result.statusChangedToSuccess) {
      xpAward = await safeAwardXpEvent({
        userId,
        source: 'daily_success',
        sourceKey: `daily_success:${date}`,
        baseAmount: calculateDailySuccessXp(result.difficulty, result.streak),
        allowCrit: true,
        streak: result.streak,
      });
      if (result.completedChallengeNow) {
        await safeAwardXpEvent({
          userId,
          source: 'challenge_complete',
          sourceKey: `challenge_complete:${result.challengeId}`,
          baseAmount: CHALLENGE_COMPLETE_XP,
        });
      }
    } else if (result.statusRevertedFromSuccess) {
      await safeRevokeXpEvent({
        userId,
        sourceKey: `daily_success:${date}`,
      });
    }

    // Bidirectional sync: if the user edited a numeric steps DailyGoal directly, mirror to universal DailySteps
    let stepsSync: {
      date: string;
      stepGoal: number;
      manualSteps: number;
      workoutSteps: number;
      effectiveSteps: number;
      extraStepCalories: number;
    } | null = null;
    try {
      if (result.targetGoal && (result.targetGoal.measurementType || 'boolean') !== 'boolean') {
        const inferredMetric = detectMetricSource(
          result.targetGoal.title,
          result.targetGoal.description,
          result.targetGoal.targetUnit
        );
        const parsedBinding = result.targetGoal.binding
          ? goalBindingSchema.safeParse(result.targetGoal.binding)
          : null;
        const metricSource = parsedBinding?.success
          ? parsedBinding.data.kind === 'metric'
            ? parsedBinding.data.source
            : null
          : result.targetGoal.metricSource === 'manual'
            ? null
            : result.targetGoal.metricSource ?? inferredMetric.metricSource;
        const sportFilter =
          parsedBinding?.success && parsedBinding.data.kind === 'metric'
            ? parsedBinding.data.filters?.sport ?? null
            : result.targetGoal.metricSource
              ? result.targetGoal.sportFilter
              : inferredMetric.sportFilter;
        if (metricSource === 'workout_steps' && !sportFilter) {
          const healthPrisma = getHealthPrisma();
          if (healthPrisma.dailySteps?.upsert) {
            const clampedSteps = Math.max(0, Math.min(MAX_DAILY_STEPS, Math.round(result.nextCurrentValue)));
            const [profile, dayWorkouts] = await Promise.all([
              healthPrisma.userHealthProfile.findUnique({
                where: { userId },
                select: { dailyStepGoal: true, weightKg: true, heightCm: true },
              }),
              healthPrisma.workoutEntry?.findMany
                ? healthPrisma.workoutEntry.findMany({
                    where: { userId, date },
                    select: { sport: true, durationMin: true, distanceKm: true },
                  })
                : Promise.resolve([]),
            ]);
            const caloriesBurned = estimateCaloriesFromSteps(
              clampedSteps,
              profile?.weightKg ?? 70,
              profile?.heightCm ?? 170
            );
            await healthPrisma.dailySteps.upsert({
              where: { userId_date: { userId, date } },
              update: { steps: clampedSteps, source: 'manual', caloriesBurned },
              create: { userId, date, steps: clampedSteps, source: 'manual', caloriesBurned },
            });
            const summary = computeEffectiveDaySteps({
              manualSteps: clampedSteps,
              workouts: dayWorkouts,
              weightKg: profile?.weightKg,
              heightCm: profile?.heightCm,
            });
            stepsSync = {
              date,
              stepGoal: profile?.dailyStepGoal ?? DEFAULT_DAILY_STEP_GOAL,
              manualSteps: summary.manualSteps,
              workoutSteps: summary.workoutSteps,
              effectiveSteps: summary.effectiveSteps,
              extraStepCalories: summary.extraStepCalories,
            };
          }
        }
      }
    } catch (stepSyncErr) {
      logWarn('logController.updateGoalStatus.universalStepsSync_skipped', {
        requestId: req.headers?.['x-request-id'],
        userId: req.user?.id,
        error: stepSyncErr,
      });
    }

    await notifySquadUpdate(userId, 'goal_updated');

    return res.json({
      ...result.updatedLog,
      challengeStreak: result.streak,
      challengePoints: result.points,
      ...(stepsSync ? { stepsSync } : {}),
      ...(xpAward?.awarded ? { xpAward } : {}),
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res
        .status(400)
        .json({ error: 'Validation failed', details: error.issues });
    }
    if (error instanceof NotFoundError) {
      return res.status(404).json({ error: error.message });
    }
    if (error instanceof LockedDayError) {
      return res.status(400).json({ error: error.message });
    }
    reportServerError(error, {
      source: 'logController.updateGoalStatus',
      requestId: req.headers?.['x-request-id'],
      userId: req.user?.id,
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
};

export const updatePeriodGoalProgress = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const prisma = getCorePrisma();
    const periodGoalId = req.params.periodGoalId as string;
    const payload = goalUpdateSchema.parse(req.body);
    const userId = req.user!.id;

    const existing = await prisma.periodGoalProgress.findFirst({
      where: {
        id: periodGoalId,
        challenge: { userId, isActive: true },
      },
      select: {
        id: true,
        challengeId: true,
        status: true,
      },
    });

    if (!existing) {
      return res.status(404).json({ error: 'Period goal not found' });
    }

    const todayStr = await getTodayStrFromRequest(req);

    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext(${periodGoalId}))) AS lock`;

      const pg = await tx.periodGoalProgress.findUnique({
        where: { id: periodGoalId },
        include: {
          challenge: {
            select: { id: true, points: true, streak: true },
          },
        },
      });

      if (!pg || !pg.challenge) {
        throw new NotFoundError('Period goal not found');
      }
      if (pg.startDate > todayStr) {
        throw new LockedDayError('Cannot modify goals for future periods');
      }

      const nextProgress = computeNextGoalProgress({
        measurementType: pg.measurementType || 'count',
        targetValue: pg.targetValue || 1,
        completionOperator: pg.completionOperator || 'gte',
        currentValue: pg.currentValue || 0,
        completed: pg.status === 'success',
        nextCompleted: payload.completed,
        nextCurrentValue: payload.currentValue,
        delta: payload.delta,
      });

      const nextStatus = nextProgress.completed
        ? 'success'
        : pg.endDate < todayStr
          ? 'fail'
          : 'pending';
      const periodPoints = getPeriodPoints(
        pg.cadence === 'monthly' ? 'monthly' : 'weekly'
      );

      let points = pg.challenge.points;
      if (nextStatus === 'success' && pg.status !== 'success') {
        points += periodPoints;
      } else if (nextStatus !== 'success' && pg.status === 'success') {
        points = Math.max(0, points - periodPoints);
      }

      const [updatedGoal] = await Promise.all([
        tx.periodGoalProgress.update({
          where: { id: pg.id },
          data: {
            currentValue: nextProgress.currentValue,
            status: nextStatus,
          },
        }),
        points !== pg.challenge.points
          ? tx.challenge.update({
              where: { id: pg.challenge.id },
              data: { points },
            })
          : Promise.resolve(),
      ]);

      return {
        updatedGoal,
        points,
        streak: pg.challenge.streak,
        becameSuccess: nextStatus === 'success' && pg.status !== 'success',
        revertedSuccess: nextStatus !== 'success' && pg.status === 'success',
        cadence: pg.cadence === 'monthly' ? ('monthly' as const) : ('weekly' as const),
      };
    });

    let xpAward: XpAwardFeedback | null = null;
    if (result.becameSuccess) {
      xpAward = await safeAwardXpEvent({
        userId,
        source: 'period_goal',
        sourceKey: `period_goal:${periodGoalId}`,
        baseAmount: calculatePeriodGoalXp(result.cadence),
        allowCrit: true,
        streak: result.streak,
      });
    } else if (result.revertedSuccess) {
      await safeRevokeXpEvent({
        userId,
        sourceKey: `period_goal:${periodGoalId}`,
      });
    }

    await notifySquadUpdate(userId, 'goal_updated');

    return res.json({
      ...result.updatedGoal,
      challengePoints: result.points,
      challengeStreak: result.streak,
      ...(xpAward?.awarded ? { xpAward } : {}),
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res
        .status(400)
        .json({ error: 'Validation failed', details: error.issues });
    }
    if (error instanceof NotFoundError) {
      return res.status(404).json({ error: error.message });
    }
    if (error instanceof LockedDayError) {
      return res.status(400).json({ error: error.message });
    }
    reportServerError(error, {
      source: 'logController.updatePeriodGoalProgress',
      requestId: req.headers?.['x-request-id'],
      userId: req.user?.id,
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const dailyPhotoUrlSchema = z
  .string()
  .max(6_000_000)
  .refine(
    (value) => {
      const trimmed = value.trim();
      if (!trimmed) return true;
      if (trimmed.startsWith('[')) {
        try {
          const parsed = JSON.parse(trimmed);
          if (!Array.isArray(parsed) || parsed.length > MAX_DAILY_PROGRESS_PHOTOS) {
            return false;
          }
          return parsed.every(
            (item) =>
              typeof item === 'string' &&
              item.trim().length > 0 &&
              item.length <= 2_000_000 &&
              isSafeImageUrl(item)
          );
        } catch {
          return false;
        }
      }
      return trimmed.length <= 2_000_000 && isSafeImageUrl(trimmed);
    },
    {
      message:
        'photoUrl must be a valid image URL/data URI or a JSON array of up to 3 valid images',
    }
  );

const metricsSchema = z.object({
  weight: z.number().positive().max(500).nullable().optional(),
  photoUrl: dailyPhotoUrlSchema.nullable().optional(),
  notes: z.string().max(2_000).nullable().optional(),
}).strict();

export const updateMetrics = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const date = req.params.date as string;
    if (!DATE_PARAM_REGEX.test(date)) {
      return res.status(400).json({ error: 'Invalid date format. Use YYYY-MM-DD' });
    }
    const { weight, photoUrl, notes } = metricsSchema.parse(req.body);
    const userId = req.user!.id;
    const todayStr = await getTodayStrFromRequest(req);

    if (date > todayStr) {
      return res.status(400).json({ error: 'Cannot log metrics for future dates' });
    }

    const prisma = getCorePrisma();

    const challenge = await prisma.challenge.findFirst({
      where: { userId, isActive: true },
      include: { dailyLogs: { where: { date } } },
    });

    if (!challenge) {
      return res.status(404).json({ error: 'Challenge or Log not found' });
    }

    let log = challenge.dailyLogs?.[0];
    if (!log) {
      log = await ensureDailyLogForDate(prisma, challenge.id, date, todayStr);
    }

    const updateData: {
      weight?: number | null;
      photoUrl?: string | null;
      notes?: string | null;
    } = {};
    if (weight !== undefined) updateData.weight = weight;
    if (photoUrl !== undefined) updateData.photoUrl = photoUrl;
    if (notes !== undefined) updateData.notes = notes;

    const updatedLog = await prisma.dailyLog.update({
      where: { id: log.id },
      data: updateData,
      include: { goals: { orderBy: { id: 'asc' } } },
    });

    if (weight !== undefined) {
      const weightRows = await prisma.dailyLog.findMany({
        where: { challengeId: challenge.id, weight: { not: null } },
        select: { weight: true },
      });
      const validWeights = weightRows
        .map((r) => r.weight)
        .filter((w): w is number => typeof w === 'number' && w > 0);
      const nextBestWeight = validWeights.length > 0 ? Math.min(...validWeights) : null;
      if (nextBestWeight !== challenge.bestWeight) {
        await prisma.challenge.update({
          where: { id: challenge.id },
          data: { bestWeight: nextBestWeight },
        });
      }
      if (weight !== null) {
        if (weight > 0) {
          await safeAwardXpEvent({
            userId,
            source: 'health_weight',
            sourceKey: `health_weight:${log.date}`,
            baseAmount: HEALTH_WEIGHT_XP,
            allowCrit: true,
            streak: challenge.streak,
          });
        }
        try {
          const { syncHealthMetricsToGoals } = await import('../../utils/dynamicGoalSync');
          await syncHealthMetricsToGoals({
            userId,
            date: log.date,
            timezoneOffset: req.headers?.['x-timezone-offset'] ?? req.query?.timezoneOffset,
            sources: ['weight'],
          });
        } catch (err) {
          logWarn('logController.updateMetrics.weightDynamicSync_skipped', {
            requestId: req.headers?.['x-request-id'],
            userId: req.user?.id,
            error: err,
          });
        }
      }
    }

    await notifySquadUpdate(userId, 'goal_updated');

    return res.json(updatedLog);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res
        .status(400)
        .json({ error: 'Validation failed', details: error.issues });
    }
    reportServerError(error, {
      source: 'logController.updateMetrics',
      requestId: req.headers?.['x-request-id'],
      userId: req.user?.id,
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
};

export const checkDailyReset = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const userId = req.user!.id;
    const rawTz = (req.body || {}).timezoneOffset;
    const [tzOffset, challenge] = await Promise.all([
      resolveUserTimezoneOffset(userId, rawTz),
      reconcileAndGetActiveChallenge(userId, rawTz),
    ]);
    const now = new Date();
    const serverToday = localChallengeDate(tzOffset, now);

    if (!challenge) {
      return res.json({
        message: 'No active challenge',
        serverNow: now.toISOString(),
        serverToday,
        timezoneOffset: tzOffset,
      });
    }

    return res.json({
      message: 'Checked',
      serverNow: now.toISOString(),
      serverToday,
      timezoneOffset: tzOffset,
      streak: challenge.streak,
      currentDay: challenge.currentDay,
      logs: challenge.dailyLogs,
      periodGoals: challenge.periodGoals,
    });
  } catch (error) {
    reportServerError(error, {
      source: 'logController.checkDailyReset',
      requestId: req.headers?.['x-request-id'],
      userId: req.user?.id,
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const goalPrivacySchema = z.object({
  isPrivate: z.boolean(),
}).strict();

export const updateGoalPrivacy = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const prisma = getCorePrisma();
    const userId = req.user!.id;
    const goalId = req.params.goalId as string;
    const { isPrivate } = goalPrivacySchema.parse(req.body);

    const goal = await prisma.dailyGoal.findUnique({
      where: { id: goalId },
      include: {
        dailyLog: {
          include: {
            challenge: { select: { userId: true, isActive: true } },
          },
        },
      },
    });

    if (!goal || goal.dailyLog.challenge.userId !== userId || !goal.dailyLog.challenge.isActive) {
      return res.status(404).json({ error: 'Goal not found' });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const nextGoal = await tx.dailyGoal.update({
        where: { id: goal.id },
        data: { isPrivate },
      });

      if (goal.templateId) {
        await tx.goalTemplate.updateMany({
          where: { id: goal.templateId },
          data: { isPrivate },
        });
      }

      return nextGoal;
    });

    await notifySquadUpdate(userId, 'goal_updated');

    return res.json({ goal: updated });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: error.issues });
    }
    reportServerError(error, {
      source: 'logController.updateGoalPrivacy',
      requestId: req.headers?.['x-request-id'],
      userId: req.user?.id,
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
};
