import { getCorePrisma } from '../db';
import { roundDynamicValue } from '../../utils/goalInference';
import { classifyExerciseGoal } from '../../utils/workoutGoalMatcher';
import { recalculateChallengeStreak } from '../controllers/core/logController';
import { computeNextGoalProgress } from './periodRules';
import {
  bindingFromLegacyFields,
  goalBindingSchema,
  type GoalBinding,
} from '../../utils/goalBinding';

function resolveGoalBinding(input: {
  binding?: unknown;
  title: string;
  description?: string | null;
  targetUnit?: string | null;
  metricSource?: string | null;
  sportFilter?: string | null;
  completionOperator?: string | null;
}): GoalBinding {
  const parsed = input.binding ? goalBindingSchema.safeParse(input.binding) : null;
  if (parsed?.success) return parsed.data;
  return bindingFromLegacyFields(input);
}
import { calculateDailySuccessXp } from '../../utils/progression';
import { safeAwardXpEvent, safeRevokeXpEvent } from './xpEngine';

export const SIDE_QUEST_DAY_BONUS_POINTS = 5;
export const SIDE_QUEST_RUN_BONUS_POINTS = 25;

export interface SideQuestChallengeSyncResult {
  synced: boolean;
  date?: string;
  updatedLog?: {
    id: string;
    date: string;
    status: string;
    goals: any[];
  };
  challengeStreak?: number;
  challengePoints?: number;
}

/**
 * Synchronizes SideQuest completion and task progress into the active Challenge:
 * 1. Awards/reverts bonus points on Challenge (+5 per completed SideQuest day, +25 per completed run).
 * 2. Propagates compatible health task values (e.g., steps -> Hard's 8000-step outdoor goal or matching numeric DailyGoals).
 */
export async function syncSideQuestActionToChallenge(params: {
  userId: string;
  date: string;
  todayStr: string;
  dayBonusDelta?: number;
  runBonusDelta?: number;
  task?: {
    title: string;
    description?: string | null;
    targetUnit?: string | null;
    binding?: unknown;
    value: number;
    completed: boolean;
  };
}): Promise<SideQuestChallengeSyncResult> {
  const { userId, date, todayStr, task } = params;
  const dayBonusDelta = params.dayBonusDelta ?? 0;
  const runBonusDelta = params.runBonusDelta ?? 0;
  const bonusPointsDelta = dayBonusDelta + runBonusDelta;

  if (bonusPointsDelta === 0 && !task) {
    return { synced: false };
  }

  const corePrisma = getCorePrisma();
  const challenge = await corePrisma.challenge.findFirst({
    where: { userId, isActive: true },
    include: {
      dailyLogs: {
        where: { date },
        include: { goals: { orderBy: { id: 'asc' } } },
      },
    },
  });

  if (!challenge) {
    return { synced: false };
  }

  const dailyLog = challenge.dailyLogs[0] ?? null;

  const taskBinding = task ? resolveGoalBinding(task) : null;
  const taskMetric =
    taskBinding && taskBinding.kind === 'metric'
      ? {
          metricSource: taskBinding.source,
          sportFilter: taskBinding.filters?.sport ?? null,
        }
      : null;

  const txResult = await corePrisma.$transaction(async (tx) => {
    if (dailyLog && typeof (tx as any).$queryRaw === 'function') {
      await (tx as any).$queryRaw`SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext(${dailyLog.id}))) AS lock`;
    }

    let points = Math.max(0, challenge.points + bonusPointsDelta);
    let streak = challenge.streak;
    let updatedLog: SideQuestChallengeSyncResult['updatedLog'];

    let becameSuccess = false;
    let revertedSuccess = false;

    if (dailyLog) {
      const freshLog = await tx.dailyLog.findUnique({
        where: { id: dailyLog.id },
        include: {
          goals: { orderBy: { id: 'asc' } },
          challenge: { select: { id: true, points: true, streak: true } },
        },
      });

      if (freshLog && freshLog.challenge) {
        points = Math.max(0, freshLog.challenge.points + bonusPointsDelta);
        streak = freshLog.challenge.streak;

        const goalUpdates: Array<{
          id: string;
          currentValue: number;
          completed: boolean;
        }> = [];

        if (task && taskMetric?.metricSource) {
          for (const g of freshLog.goals) {
            if (taskMetric.metricSource === 'workout_steps') {
              const exClass = classifyExerciseGoal(g);
              if (
                exClass.isExerciseGoal &&
                exClass.altRequiredSteps &&
                task.value >= exClass.altRequiredSteps &&
                !g.completed
              ) {
                goalUpdates.push({
                  id: g.id,
                  currentValue: g.targetValue || 1,
                  completed: true,
                });
                continue;
              }
            }

            if (g.measurementType !== 'boolean') {
              const gBinding = resolveGoalBinding(g);
              const gMetric =
                gBinding.kind === 'manual'
                  ? { metricSource: null, sportFilter: null }
                  : {
                      metricSource: gBinding.source,
                      sportFilter: gBinding.filters?.sport ?? null,
                    };
              if (
                gMetric.metricSource === taskMetric.metricSource &&
                (!gMetric.sportFilter ||
                  !taskMetric.sportFilter ||
                  gMetric.sportFilter === taskMetric.sportFilter)
              ) {
                const target = g.targetValue > 0 ? g.targetValue : 1;
                const nextVal = roundDynamicValue(
                  Math.max(0, task.value)
                );
                const computed = computeNextGoalProgress({
                  measurementType: g.measurementType,
                  targetValue: target,
                  currentValue: g.currentValue ?? 0,
                  completed: g.completed,
                  nextCurrentValue: nextVal,
                  completionOperator: gBinding.comparison,
                });
                if (
                  computed.currentValue !== (g.currentValue ?? 0) ||
                  computed.completed !== g.completed
                ) {
                  goalUpdates.push({
                    id: g.id,
                    currentValue: computed.currentValue,
                    completed: computed.completed,
                  });
                }
              }
            }
          }
        }

        if (goalUpdates.length > 0) {
          await Promise.all(
            goalUpdates.map((u) =>
              tx.dailyGoal.update({
                where: { id: u.id },
                data: { currentValue: u.currentValue, completed: u.completed },
              })
            )
          );
        }

        const updateMap = new Map(goalUpdates.map((u) => [u.id, u]));
        const nextGoals = freshLog.goals.map((g) => {
          const upd = updateMap.get(g.id);
          return upd
            ? { ...g, currentValue: upd.currentValue, completed: upd.completed }
            : g;
        });

        const allDone =
          nextGoals.length > 0 && nextGoals.every((g) => g.completed);
        const nextStatus = allDone
          ? 'success'
          : date < todayStr
            ? 'fail'
            : 'pending';

        if (nextStatus !== freshLog.status) {
          await tx.dailyLog.update({
            where: { id: freshLog.id },
            data: { status: nextStatus },
          });
          if (nextStatus === 'success' && freshLog.status !== 'success') {
            points += 10;
            becameSuccess = true;
          } else if (nextStatus !== 'success' && freshLog.status === 'success') {
            points = Math.max(0, points - 10);
            revertedSuccess = true;
          }

          const allChallengeLogs = await tx.dailyLog.findMany({
            where: { challengeId: freshLog.challenge.id },
            select: { date: true, status: true },
          });
          streak = recalculateChallengeStreak(allChallengeLogs, todayStr);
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

        if (goalUpdates.length > 0 || nextStatus !== freshLog.status) {
          const { challenge: _c, ...logFields } = freshLog;
          updatedLog = {
            ...logFields,
            status: nextStatus,
            goals: nextGoals,
          };
        }
      }
    } else if (bonusPointsDelta !== 0) {
      await tx.challenge.update({
        where: { id: challenge.id },
        data: { points },
      });
    }

    return {
      synced: true,
      date,
      updatedLog,
      challengePoints: points,
      challengeStreak: streak,
      becameSuccess,
      revertedSuccess,
    };
  });

  if (txResult.becameSuccess) {
    await safeAwardXpEvent({
      userId,
      source: 'daily_success',
      sourceKey: `daily_success:${date}`,
      baseAmount: calculateDailySuccessXp(challenge.difficulty, txResult.challengeStreak ?? 0),
      allowCrit: true,
      streak: txResult.challengeStreak ?? 0,
    });
  } else if (txResult.revertedSuccess) {
    await safeRevokeXpEvent({
      userId,
      sourceKey: `daily_success:${date}`,
    });
  }

  return txResult;
}
