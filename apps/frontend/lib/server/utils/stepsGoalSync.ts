import { syncHealthMetricsToGoals } from './dynamicGoalSync';
import { syncWorkoutsToChallengeGoals } from './workoutGoalSync';

/**
 * Synchronizes universal daily steps into both:
 * 1. Boolean/alternative exercise goals (e.g. Hard plan "Segundo Entrenamiento: ... o 8000 pasos")
 * 2. Numeric step goals in DailyGoal, PeriodGoalProgress, and SideQuestTask.
 */
export async function syncStepsToGoals(params: {
  userId: string;
  date: string;
  timezoneOffset?: unknown;
}) {
  const { userId, date, timezoneOffset } = params;

  // Run sequentially so Hard-plan exercise sync and Custom/SideQuest numeric sync
  // never race on the same DailyLog / Challenge points row.
  const workoutSync = await syncWorkoutsToChallengeGoals({
    userId,
    date,
    timezoneOffset,
  }).catch((err) => {
    console.warn('[stepsGoalSync] workoutGoalSync skipped:', err);
    return null;
  });

  const dynamicSync = await syncHealthMetricsToGoals({
    userId,
    date,
    timezoneOffset,
    sources: ['steps'],
  }).catch((err) => {
    console.warn('[stepsGoalSync] dynamicGoalSync skipped:', err);
    return null;
  });

  const updatedLog = dynamicSync?.updatedLog ?? workoutSync?.updatedLog;
  const challengeStreak = dynamicSync?.challengeStreak ?? workoutSync?.challengeStreak;
  const challengePoints = dynamicSync?.challengePoints ?? workoutSync?.challengePoints;
  const updatedQuestsCount =
    (dynamicSync?.updatedQuestsCount ?? 0) + (workoutSync?.updatedQuestsCount ?? 0);

  return {
    synced: Boolean(workoutSync?.synced || dynamicSync?.synced),
    date,
    updatedGoals: workoutSync?.updatedGoals ?? [],
    updatedDailyGoals: dynamicSync?.updatedDailyGoals ?? 0,
    updatedPeriodGoals: dynamicSync?.updatedPeriodGoalRows ?? [],
    updatedSideQuestTasks: dynamicSync?.updatedSideQuestTasks ?? 0,
    updatedQuestsCount,
    ...(updatedLog ? { updatedLog } : {}),
    ...(dynamicSync?.updatedPeriodGoalRows
      ? { updatedPeriodGoalRows: dynamicSync.updatedPeriodGoalRows }
      : {}),
    ...(challengeStreak !== undefined ? { challengeStreak } : {}),
    ...(challengePoints !== undefined ? { challengePoints } : {}),
  };
}
