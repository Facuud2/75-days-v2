import { format } from 'date-fns';
import { getCorePrisma, getHealthPrisma } from '../db';
import { parseTimezoneOffset } from './challengeDate';
import {
  classifyExerciseGoal,
  computeDailyWorkoutGoalUpdates,
  pickAutomaticGoalForWorkout,
  resolveEffectiveEnvironment,
  type ComputedGoalUpdate,
  type ExerciseGoalCandidate,
  type ExerciseGoalClassification,
  type GoalEnvironmentRequirement,
  type WorkoutEnvironment,
  type WorkoutForSync,
} from '../../utils/workoutGoalMatcher';

export {
  classifyExerciseGoal,
  computeDailyWorkoutGoalUpdates,
  pickAutomaticGoalForWorkout,
  resolveEffectiveEnvironment,
  type ComputedGoalUpdate,
  type ExerciseGoalCandidate,
  type ExerciseGoalClassification,
  type GoalEnvironmentRequirement,
  type WorkoutEnvironment,
  type WorkoutForSync,
};

import { recalculateChallengeStreak } from '../controllers/core/logController';
import { getPeriodPoints } from './periodRules';
import { detectMetricSource } from '../../utils/goalInference';
import { evaluateSideQuestRun } from './sideQuestRules';
import { calculateDailySuccessXp, calculatePeriodGoalXp } from '../../utils/progression';
import { safeAwardXpEvent, safeRevokeXpEvent } from './xpEngine';

export interface WorkoutGoalSyncResult {
  synced: boolean;
  reason?: 'past_day' | 'future_day' | 'no_challenge' | 'locked_day' | 'no_daily_log';
  date: string;
  updatedGoals: ComputedGoalUpdate[];
  updatedLog?: {
    id: string;
    date: string;
    status: string;
    goals: any[];
  };
  updatedPeriodGoals?: any[];
  updatedQuestsCount?: number;
  challengeStreak?: number;
  challengePoints?: number;
}

/**
 * Returns YYYY-MM-DD for "today" in the user's timezone.
 */
export function getTodayStringForUser(rawTimezoneOffset?: unknown): string {
  const timezoneOffset = parseTimezoneOffset(rawTimezoneOffset);
  const now = new Date();
  const targetDate =
    typeof timezoneOffset === 'number'
      ? new Date(now.getTime() - timezoneOffset * 60000)
      : now;
  return format(targetDate, 'yyyy-MM-dd');
}

/**
 * Synchronizes all WorkoutEntry records for `(userId, date)` into Core DB's
 * active Challenge `DailyGoal` and active `PeriodGoalProgress`.
 *
 * Past-day protection: if `date < today`, no challenge goals, points, or streak
 * are modified so historical streaks and progression remain intact.
 */
export async function syncWorkoutsToChallengeGoals(params: {
  userId: string;
  date: string;
  timezoneOffset?: unknown;
}): Promise<WorkoutGoalSyncResult> {
  const { userId, date, timezoneOffset } = params;
  const today = getTodayStringForUser(timezoneOffset);

  if (date > today) {
    return {
      synced: false,
      reason: 'future_day',
      date,
      updatedGoals: [],
    };
  }

  const corePrisma = getCorePrisma();
  const healthPrisma = getHealthPrisma();

  const challenge = await corePrisma.challenge.findFirst({
    where: { userId, isActive: true },
    include: {
      dailyLogs: {
        where: { date },
        include: { goals: true },
      },
      periodGoals: {
        where: {
          startDate: { lte: date },
          endDate: { gte: date },
        },
      },
    },
  });

  if (!challenge) {
    let updatedQuestsCount = 0;
    try {
      const { syncHealthMetricsToGoals } = await import('./dynamicGoalSync');
      const dynamicRes = await syncHealthMetricsToGoals({
        userId,
        date,
        timezoneOffset,
        sources: ['workout'],
      });
      updatedQuestsCount = dynamicRes.updatedQuestsCount ?? 0;
    } catch (err) {
      console.warn('[workoutGoalSync] no-challenge dynamic sync skipped:', err);
    }

    return {
      synced: false,
      reason: 'no_challenge',
      date,
      updatedGoals: [],
      updatedQuestsCount,
    };
  }

  const dailyLog = challenge.dailyLogs[0];

  const [dayWorkouts, dailyStepsRow] = await Promise.all([
    healthPrisma.workoutEntry.findMany({
      where: { userId, date },
      select: {
        id: true,
        sport: true,
        durationMin: true,
        distanceKm: true,
        environment: true,
        linkedGoalId: true,
      },
    }),
    healthPrisma.dailySteps?.findUnique
      ? healthPrisma.dailySteps.findUnique({
          where: { userId_date: { userId, date } },
          select: { steps: true },
        })
      : Promise.resolve(null),
  ]);

  let updatedGoals: ComputedGoalUpdate[] = [];
  let updatedLog: WorkoutGoalSyncResult['updatedLog'];
  let challengeStreak = challenge.streak;
  let challengePoints = challenge.points;

  if (dailyLog) {
    let externalSteps = Math.max(0, dailyStepsRow?.steps ?? 0);
    if (corePrisma.sideQuest?.findMany) {
      const quests = await corePrisma.sideQuest.findMany({
        where: { userId },
        include: {
          runs: {
            orderBy: { runNumber: 'desc' },
            take: 1,
            include: {
              tasks: {
                include: { logs: true },
              },
            },
          },
        },
      });
      for (const q of quests) {
        const latestRun = q.runs?.[0];
        if (!latestRun) continue;
        const evaluated = evaluateSideQuestRun({
          durationDays: q.durationDays,
          run: latestRun,
          todayStr: date,
          timezoneOffset,
        });
        for (const t of latestRun.tasks || []) {
          const metric = detectMetricSource(t.title, t.description, t.targetUnit);
          if (metric.metricSource !== 'workout_steps') continue;
          const taskState = evaluated.taskStates.get(t.id);
          if (!taskState) continue;
          const rawVal = Number(taskState.currentValue) || 0;
          const targetVal = Number(t.targetValue) || 0;
          const val =
            rawVal > 0
              ? rawVal
              : taskState.completed && targetVal > 0
                ? targetVal
                : 0;
          if (val > externalSteps) {
            externalSteps = val;
          }
        }
      }
    }
    updatedGoals = computeDailyWorkoutGoalUpdates(dayWorkouts, dailyLog.goals, {
      externalSteps,
      allowBooleanAutoLink: challenge.difficulty !== 'Custom',
    });

    if (updatedGoals.length > 0) {
      const updateMap = new Map(updatedGoals.map((u) => [u.goalId, u]));
      const txResult = await corePrisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext(${dailyLog.id}))) AS lock`;

        const freshLog = await tx.dailyLog.findUnique({
          where: { id: dailyLog.id },
          include: {
            goals: true,
            challenge: { select: { id: true, points: true, streak: true } },
          },
        });
        if (!freshLog || !freshLog.challenge) {
          return null;
        }

        const nextGoals = freshLog.goals.map((g) => {
          const upd = updateMap.get(g.id);
          return upd
            ? { ...g, completed: upd.completed, currentValue: upd.currentValue }
            : g;
        });

        const allCompleted =
          nextGoals.length > 0 && nextGoals.every((g) => g.completed);

        let status = freshLog.status;
        let points = freshLog.challenge.points;
        let streak = freshLog.challenge.streak;

        if (allCompleted && freshLog.status !== 'success') {
          status = 'success';
          points += 10;
        } else if (!allCompleted && freshLog.status === 'success') {
          status = date < today ? 'fail' : 'pending';
          points = Math.max(0, points - 10);
        }

        const ops: Promise<any>[] = updatedGoals.map((u) =>
          tx.dailyGoal.update({
            where: { id: u.goalId },
            data: { completed: u.completed, currentValue: u.currentValue },
          })
        );

        if (status !== freshLog.status) {
          ops.push(
            tx.dailyLog.update({
              where: { id: freshLog.id },
              data: { status },
            })
          );
        }

        await Promise.all(ops);

        if (status !== freshLog.status) {
          const allChallengeLogs = await tx.dailyLog.findMany({
            where: { challengeId: freshLog.challenge.id },
            select: { date: true, status: true },
          });
          streak = recalculateChallengeStreak(allChallengeLogs, today);
        }

        if (
          points !== freshLog.challenge.points ||
          streak !== freshLog.challenge.streak
        ) {
          await tx.challenge.update({
            where: { id: freshLog.challenge.id },
            data: { points, streak },
          });
        }

        const { challenge: _c, ...logFields } = freshLog;
        return {
          updatedLog: { ...logFields, status, goals: nextGoals },
          streak,
          points,
          becameSuccess: status === 'success' && freshLog.status !== 'success',
          revertedSuccess: status !== 'success' && freshLog.status === 'success',
        };
      });

      if (txResult) {
        updatedLog = txResult.updatedLog;
        challengeStreak = txResult.streak;
        challengePoints = txResult.points;
        if (txResult.becameSuccess) {
          await safeAwardXpEvent({
            userId,
            source: 'daily_success',
            sourceKey: `daily_success:${date}`,
            baseAmount: calculateDailySuccessXp(challenge.difficulty, txResult.streak),
            allowCrit: true,
            streak: txResult.streak,
          });
        } else if (txResult.revertedSuccess) {
          await safeRevokeXpEvent({
            userId,
            sourceKey: `daily_success:${date}`,
          });
        }
      }
    }
  }

  // Sync active weekly/monthly exercise period goals (e.g. Soft: 6 sesiones por semana)
  const updatedPeriodGoals: any[] = [];
  const activeExercisePeriodGoals = challenge.periodGoals.filter((pg) => {
    const trimmedUnit = pg.targetUnit?.trim() ?? '';
    const isNonMinuteNumeric =
      pg.measurementType === 'numeric' &&
      trimmedUnit.length > 0 &&
      !/^min/i.test(trimmedUnit);
    return !isNonMinuteNumeric && classifyExerciseGoal(pg).isExerciseGoal;
  });

  if (activeExercisePeriodGoals.length > 0) {
    const minStart = activeExercisePeriodGoals.reduce(
      (min, pg) => (pg.startDate < min ? pg.startDate : min),
      activeExercisePeriodGoals[0].startDate
    );
    const maxEnd = activeExercisePeriodGoals.reduce(
      (max, pg) => (pg.endDate > max ? pg.endDate : max),
      activeExercisePeriodGoals[0].endDate
    );

    const periodWorkouts = await healthPrisma.workoutEntry.findMany({
      where: {
        userId,
        date: { gte: minStart, lte: maxEnd },
      },
      select: {
        date: true,
        durationMin: true,
        sport: true,
        environment: true,
      },
    });

    const periodChanges: Array<{
      id: string;
      currentValue: number;
      status: string;
      pointsDelta: number;
    }> = [];

    for (const pg of activeExercisePeriodGoals) {
      const classification = classifyExerciseGoal(pg);
      const workoutsInWindow = periodWorkouts.filter(
        (w) => w.date >= pg.startDate && w.date <= pg.endDate
      );

      const minutesByDay = new Map<string, number>();
      for (const w of workoutsInWindow) {
        if (
          classification.environmentReq === 'outdoor' &&
          resolveEffectiveEnvironment(w.sport, w.environment) !== 'outdoor'
        ) {
          continue;
        }
        if (
          classification.environmentReq === 'indoor' &&
          resolveEffectiveEnvironment(w.sport, w.environment) !== 'indoor'
        ) {
          continue;
        }
        minutesByDay.set(
          w.date,
          (minutesByDay.get(w.date) ?? 0) + (w.durationMin || 0)
        );
      }

      const compliantDaysCount = Array.from(minutesByDay.values()).filter(
        (mins) => mins >= classification.requiredMinutes
      ).length;

      const nextValue = Math.min(pg.targetValue, compliantDaysCount);
      const nextStatus =
        compliantDaysCount >= pg.targetValue ? 'success' : 'pending';

      if (nextValue !== pg.currentValue || nextStatus !== pg.status) {
        const pts = getPeriodPoints(pg.cadence === 'monthly' ? 'monthly' : 'weekly');
        const pointsDelta =
          nextStatus === 'success' && pg.status !== 'success'
            ? pts
            : nextStatus !== 'success' && pg.status === 'success'
              ? -pts
              : 0;
        periodChanges.push({
          id: pg.id,
          currentValue: nextValue,
          status: nextStatus,
          pointsDelta,
          cadence: pg.cadence === 'monthly' ? ('monthly' as const) : ('weekly' as const),
          becameSuccess: nextStatus === 'success' && pg.status !== 'success',
          revertedSuccess: nextStatus !== 'success' && pg.status === 'success',
        } as any);
      }
    }

    if (periodChanges.length > 0) {
      const totalPointsDelta = periodChanges.reduce((sum, u) => sum + u.pointsDelta, 0);
      const savedRows = await corePrisma.$transaction(async (tx) => {
        const rows = await Promise.all(
          periodChanges.map((u) =>
            tx.periodGoalProgress.update({
              where: { id: u.id },
              data: {
                currentValue: u.currentValue,
                status: u.status,
              },
            })
          )
        );
        if (totalPointsDelta !== 0) {
          const nextChallengePoints = Math.max(0, challengePoints + totalPointsDelta);
          await tx.challenge.update({
            where: { id: challenge.id },
            data: { points: nextChallengePoints },
          });
          challengePoints = nextChallengePoints;
        }
        return rows;
      });
      for (const u of periodChanges as any[]) {
        if (u.becameSuccess) {
          await safeAwardXpEvent({
            userId,
            source: 'period_goal',
            sourceKey: `period_goal:${u.id}`,
            baseAmount: calculatePeriodGoalXp(u.cadence),
            allowCrit: true,
            streak: challengeStreak,
          });
        } else if (u.revertedSuccess) {
          await safeRevokeXpEvent({
            userId,
            sourceKey: `period_goal:${u.id}`,
          });
        }
      }
      updatedPeriodGoals.push(...savedRows);
    }
  }

  const handledDailyGoalIds = new Set<string>(
    dailyLog
      ? dailyLog.goals
          .filter((g) => classifyExerciseGoal(g).isExerciseGoal)
          .map((g) => g.id)
      : []
  );
  const handledPeriodGoalIds = new Set<string>(
    activeExercisePeriodGoals.map((pg) => pg.id)
  );

  // Also sync dynamic distance/steps/calories/sessions metrics across Challenge and SideQuests
  let updatedQuestsCount = 0;
  try {
    const { syncHealthMetricsToGoals } = await import('./dynamicGoalSync');
    const dynamicRes = await syncHealthMetricsToGoals({
      userId,
      date,
      timezoneOffset,
      sources: ['workout'],
      skipDailyGoalIds: handledDailyGoalIds,
      skipPeriodGoalIds: handledPeriodGoalIds,
    });
    updatedQuestsCount = dynamicRes.updatedQuestsCount ?? 0;
    if (dynamicRes.updatedLog) {
      updatedLog = dynamicRes.updatedLog;
    }
    if (
      Array.isArray(dynamicRes.updatedPeriodGoalRows) &&
      dynamicRes.updatedPeriodGoalRows.length > 0
    ) {
      const mergedById = new Map(updatedPeriodGoals.map((pg) => [pg.id, pg]));
      for (const row of dynamicRes.updatedPeriodGoalRows) {
        mergedById.set(row.id, row);
      }
      updatedPeriodGoals.length = 0;
      updatedPeriodGoals.push(...mergedById.values());
    }
    if (typeof dynamicRes.challengeStreak === 'number') {
      challengeStreak = dynamicRes.challengeStreak;
    }
    if (typeof dynamicRes.challengePoints === 'number') {
      challengePoints = dynamicRes.challengePoints;
    }
  } catch (err) {
    console.warn('[workoutGoalSync] dynamic sync skipped:', err);
  }

  return {
    synced: true,
    date,
    updatedGoals,
    updatedLog,
    updatedPeriodGoals,
    updatedQuestsCount,
    challengeStreak,
    challengePoints,
  };
}
