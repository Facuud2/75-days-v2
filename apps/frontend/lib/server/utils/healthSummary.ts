import { getHealthPrisma } from '../db';
import { ControllerRequest, ControllerResponse } from '../http';
import { isValidCalendarDate } from './validation';

const MIN_WORKOUT_MINUTES = 45;

export interface HealthDaySummary {
  userId: string;
  date: string;
  dietCompliant: boolean;
  workoutCompliant: boolean;
  details: {
    consumed: number;
    dailyCalorieGoal: number;
    totalWorkoutMin: number;
    requiredWorkoutMin: number;
    mealsLogged: number;
    workoutsLogged: number;
  };
}

/**
 * Direct in-process calculation of daily health compliance (replaces the HTTP
 * round-trip between backend-core and backend-health).
 */
export async function getDailyHealthSummary(
  userId: string,
  date: string
): Promise<HealthDaySummary> {
  const prisma = getHealthPrisma();

  const [profile, meals, workouts] = await Promise.all([
    prisma.userHealthProfile.findUnique({
      where: { userId },
      select: { dailyCalorieGoal: true },
    }),
    prisma.mealEntry.findMany({
      where: { userId, date },
      select: { calories: true },
    }),
    prisma.workoutEntry.findMany({
      where: { userId, date },
      select: { durationMin: true },
    }),
  ]);

  const consumed = meals.reduce((s, m) => s + m.calories, 0);
  const totalWorkoutMin = workouts.reduce((s, w) => s + w.durationMin, 0);
  const dailyCalorieGoal = profile?.dailyCalorieGoal ?? 2000;

  const dietCompliant = consumed > 0 && consumed <= dailyCalorieGoal;
  const workoutCompliant = totalWorkoutMin >= MIN_WORKOUT_MINUTES;

  return {
    userId,
    date,
    dietCompliant,
    workoutCompliant,
    details: {
      consumed: Math.round(consumed * 10) / 10,
      dailyCalorieGoal,
      totalWorkoutMin,
      requiredWorkoutMin: MIN_WORKOUT_MINUTES,
      mealsLogged: meals.length,
      workoutsLogged: workouts.length,
    },
  };
}

export const getInternalSummary = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  const userId = String(req.params.userId);
  const date = String(req.params.date);

  if (!isValidCalendarDate(date)) {
    return res.status(400).json({ error: 'Invalid date format. Use YYYY-MM-DD' });
  }

  const summary = await getDailyHealthSummary(userId, date);
  return res.json(summary);
};

export interface BatchMemberHealthStats {
  userId: string;
  date: string;
  steps: number;
  dailyStepGoal: number;
  workoutMin: number;
  workoutsLogged: number;
  caloriesConsumed: number;
  dailyCalorieGoal: number;
  mealsLogged: number;
  dietCompliant: boolean;
  workoutCompliant: boolean;
}

/**
 * Batched in-process query across up to N squad members for a single calendar date,
 * avoiding N+1 round-trips to `75days_health`.
 */
export async function getBatchDailyHealthStats(
  userIds: string[],
  date: string
): Promise<Map<string, BatchMemberHealthStats>> {
  const result = new Map<string, BatchMemberHealthStats>();
  if (userIds.length === 0) return result;

  const prisma = getHealthPrisma();
  const [profiles, stepsRows, workouts, meals] = await Promise.all([
    prisma.userHealthProfile.findMany({
      where: { userId: { in: userIds } },
      select: { userId: true, dailyCalorieGoal: true, dailyStepGoal: true },
    }),
    prisma.dailySteps.findMany({
      where: { userId: { in: userIds }, date },
      select: { userId: true, steps: true },
    }),
    prisma.workoutEntry.findMany({
      where: { userId: { in: userIds }, date },
      select: { userId: true, durationMin: true },
    }),
    prisma.mealEntry.findMany({
      where: { userId: { in: userIds }, date },
      select: { userId: true, calories: true },
    }),
  ]);

  const profileByUser = new Map(profiles.map((p) => [p.userId, p]));
  const stepsByUser = new Map(stepsRows.map((s) => [s.userId, s.steps]));

  const workoutByUser = new Map<string, { min: number; count: number }>();
  for (const w of workouts) {
    const prev = workoutByUser.get(w.userId) ?? { min: 0, count: 0 };
    workoutByUser.set(w.userId, {
      min: prev.min + w.durationMin,
      count: prev.count + 1,
    });
  }

  const mealByUser = new Map<string, { cal: number; count: number }>();
  for (const m of meals) {
    const prev = mealByUser.get(m.userId) ?? { cal: 0, count: 0 };
    mealByUser.set(m.userId, {
      cal: prev.cal + m.calories,
      count: prev.count + 1,
    });
  }

  for (const userId of userIds) {
    const profile = profileByUser.get(userId);
    const dailyCalorieGoal = profile?.dailyCalorieGoal ?? 2000;
    const dailyStepGoal = profile?.dailyStepGoal ?? 8000;
    const steps = stepsByUser.get(userId) ?? 0;
    const workoutAgg = workoutByUser.get(userId) ?? { min: 0, count: 0 };
    const mealAgg = mealByUser.get(userId) ?? { cal: 0, count: 0 };

    result.set(userId, {
      userId,
      date,
      steps,
      dailyStepGoal,
      workoutMin: workoutAgg.min,
      workoutsLogged: workoutAgg.count,
      caloriesConsumed: Math.round(mealAgg.cal * 10) / 10,
      dailyCalorieGoal,
      mealsLogged: mealAgg.count,
      dietCompliant: mealAgg.cal > 0 && mealAgg.cal <= dailyCalorieGoal,
      workoutCompliant: workoutAgg.min >= MIN_WORKOUT_MINUTES,
    });
  }

  return result;
}
