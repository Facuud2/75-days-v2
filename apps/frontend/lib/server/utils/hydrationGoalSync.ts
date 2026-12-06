import { getCorePrisma, getHealthPrisma } from '../db';
import { recalculateChallengeStreak } from '../controllers/core/logController';
import { isGoalValueSatisfied } from './periodRules';
import {
  convertWaterMlToGoalUnit,
  isHydrationDailyGoal,
} from '../../utils/hydration';

export interface HydrationGoalSyncResult {
  synced: boolean;
  date: string;
  totalMl: number;
  updatedDailyGoals: number;
  updatedLog?: {
    id: string;
    date: string;
    status: string;
    goals: any[];
  };
  challengeStreak?: number;
}

/**
 * Synchronizes daily HydrationLog total volume (ml) into matching numeric water
 * DailyGoal entries in Core DB for the given date.
 */
export async function syncHydrationToGoals(params: {
  userId: string;
  date: string;
}): Promise<HydrationGoalSyncResult> {
  const { userId, date } = params;

  try {
    const healthPrisma = getHealthPrisma();
    const corePrisma = getCorePrisma();

    const aggregate = await healthPrisma.hydrationLog.aggregate({
      where: { userId, date },
      _sum: { amountMl: true },
    });
    const totalMl = aggregate._sum.amountMl ?? 0;

    const challenge = await corePrisma.challenge.findFirst({
      where: { userId, isActive: true },
      orderBy: { startDate: 'desc' },
    });

    if (!challenge) {
      return { synced: false, date, totalMl, updatedDailyGoals: 0 };
    }

    const dailyLog = await corePrisma.dailyLog.findUnique({
      where: {
        challengeId_date: {
          challengeId: challenge.id,
          date,
        },
      },
      include: { goals: true },
    });

    if (!dailyLog || dailyLog.status === 'rest') {
      return { synced: false, date, totalMl, updatedDailyGoals: 0 };
    }

    const matchingGoals = dailyLog.goals.filter((g) => {
      if (!isHydrationDailyGoal(g)) return false;
      if (challenge.difficulty === 'Custom') {
        const isExplicitManual =
          (g as { metricSource?: string | null }).metricSource === 'manual' ||
          ((g as { binding?: { kind?: string } | null }).binding?.kind === 'manual');
        if (isExplicitManual) return false;
      }
      return true;
    });
    if (matchingGoals.length === 0) {
      return { synced: false, date, totalMl, updatedDailyGoals: 0 };
    }

    let updatedDailyGoals = 0;
    for (const goal of matchingGoals) {
      const convertedValue = convertWaterMlToGoalUnit(totalMl, goal.targetUnit);
      const completed = isGoalValueSatisfied(
        convertedValue,
        goal.targetValue || 1,
        (goal as { completionOperator?: string }).completionOperator
      );

      if (goal.currentValue !== convertedValue || goal.completed !== completed) {
        await corePrisma.dailyGoal.update({
          where: { id: goal.id },
          data: {
            currentValue: convertedValue,
            completed,
          },
        });
        updatedDailyGoals += 1;
      }
    }

    const refreshedGoals = await corePrisma.dailyGoal.findMany({
      where: { dailyLogId: dailyLog.id },
    });
    const allCompleted =
      refreshedGoals.length > 0 && refreshedGoals.every((g) => g.completed);
    const nextStatus = allCompleted ? 'success' : 'pending';

    let nextStreak = challenge.streak;
    if (dailyLog.status !== nextStatus) {
      await corePrisma.dailyLog.update({
        where: { id: dailyLog.id },
        data: { status: nextStatus },
      });
      const allChallengeLogs = await corePrisma.dailyLog.findMany({
        where: { challengeId: challenge.id },
        select: { date: true, status: true },
      });
      nextStreak = recalculateChallengeStreak(allChallengeLogs, date);
      if (nextStreak !== challenge.streak) {
        await corePrisma.challenge.update({
          where: { id: challenge.id },
          data: { streak: nextStreak },
        });
      }
    }

    return {
      synced: true,
      date,
      totalMl,
      updatedDailyGoals,
      updatedLog: {
        id: dailyLog.id,
        date: dailyLog.date,
        status: nextStatus,
        goals: refreshedGoals,
      },
      challengeStreak: nextStreak,
    };
  } catch (error) {
    console.warn('[hydrationGoalSync] skipped:', error);
    return { synced: false, date, totalMl: 0, updatedDailyGoals: 0 };
  }
}
