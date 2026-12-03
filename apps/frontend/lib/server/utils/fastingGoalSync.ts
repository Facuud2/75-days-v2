import { getCorePrisma } from '../db';
import { recalculateChallengeStreak } from '../controllers/core/logController';

export interface FastingGoalSyncResult {
  synced: boolean;
  date: string;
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
 * Synchronizes a completed/capped fasting session with an optional linked
 * DailyGoal in Core DB.
 */
export async function syncFastingLinkedGoal(params: {
  userId: string;
  date: string;
  linkedGoalId?: string | null;
  durationMin: number;
  targetHours?: number | null;
  mode: string;
}): Promise<FastingGoalSyncResult> {
  const { userId, date, linkedGoalId, durationMin, targetHours, mode } = params;
  if (!linkedGoalId) {
    return { synced: false, date };
  }

  try {
    const corePrisma = getCorePrisma();
    const challenge = await corePrisma.challenge.findFirst({
      where: { userId, isActive: true },
      orderBy: { startDate: 'desc' },
    });

    if (!challenge) {
      return { synced: false, date };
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
      return { synced: false, date };
    }

    const targetGoal = dailyLog.goals.find(
      (g) => g.id === linkedGoalId || g.templateId === linkedGoalId
    );
    if (!targetGoal) {
      return { synced: false, date };
    }

    const durationHours = Math.round((durationMin / 60) * 10) / 10;
    const isCountdownMet =
      mode === 'countdown' && typeof targetHours === 'number' && targetHours > 0
        ? durationMin >= targetHours * 60
        : durationMin >= 12 * 60;

    let nextValue = targetGoal.currentValue;
    let nextCompleted = targetGoal.completed;

    if (targetGoal.measurementType === 'boolean') {
      if (isCountdownMet) {
        nextCompleted = true;
        nextValue = 1;
      }
    } else {
      nextValue = Math.max(targetGoal.currentValue, durationHours);
      nextCompleted = nextValue >= (targetGoal.targetValue || 1);
    }

    await corePrisma.dailyGoal.update({
      where: { id: targetGoal.id },
      data: {
        currentValue: nextValue,
        completed: nextCompleted,
      },
    });

    const refreshedGoals = await corePrisma.dailyGoal.findMany({
      where: { dailyLogId: dailyLog.id },
    });

    const allCompleted = refreshedGoals.length > 0 && refreshedGoals.every((g) => g.completed);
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
      updatedLog: {
        id: dailyLog.id,
        date: dailyLog.date,
        status: nextStatus,
        goals: refreshedGoals,
      },
      challengeStreak: nextStreak,
      challengePoints: challenge.points,
    };
  } catch (error) {
    console.error('[fastingGoalSync]', error);
    return { synced: false, date };
  }
}
