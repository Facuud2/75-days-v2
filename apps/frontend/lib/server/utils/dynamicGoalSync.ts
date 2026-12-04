import { addDays, format, parseISO } from 'date-fns';
import { getCorePrisma, getHealthPrisma } from '../db';
import {
  detectMetricSource,
  roundDynamicValue,
  type DynamicMetricSource,
} from '../../utils/goalInference';
import {
  classifyExerciseGoal,
  isDietComplianceGoal,
  resolveEffectiveEnvironment,
} from '../../utils/workoutGoalMatcher';
import { getTodayStringForUser } from './workoutGoalSync';
import { recalculateChallengeStreak } from '../controllers/core/logController';
import {
  SIDE_QUEST_DAY_BONUS_POINTS,
  SIDE_QUEST_RUN_BONUS_POINTS,
} from './questChallengeSync';
import {
  evaluateSideQuestRun,
  getRunCurrentWeekAndDay,
  getTaskPeriodKey,
  getTaskPeriodTarget,
  isDynamicSideQuestTask,
} from './sideQuestRules';
import { getPeriodPoints } from './periodRules';
import { localChallengeDate, parseTimezoneOffset } from './challengeDate';

export type DynamicSyncSource = 'workout' | 'nutrition' | 'weight' | 'steps';

export interface DynamicSyncResult {
  synced: boolean;
  reason?: 'past_day' | 'future_day' | 'no_data';
  date?: string;
  updatedDailyGoals: number;
  updatedPeriodGoals: number;
  updatedSideQuestTasks: number;
  updatedQuestsCount: number;
  updatedLog?: {
    id: string;
    date: string;
    status: string;
    goals: any[];
  };
  updatedPeriodGoalRows?: any[];
  challengeStreak?: number;
  challengePoints?: number;
}

interface WorkoutRow {
  date: string;
  sport: string;
  durationMin: number;
  distanceKm: number | null;
  caloriesBurned: number;
  environment?: string | null;
}

interface MealRow {
  date: string;
  calories: number;
  proteinG: number;
  carbG: number;
  fatG: number;
  fiberG: number;
  sugarG: number;
}

interface DailyStepsRow {
  date: string;
  steps: number;
}

const UPPER_BOUND_NUTRITION_REGEX =
  /\b(m[aá]ximo|max|menos\s+de|sin\s+superar|l[ií]mite|no\s+superar|no\s+exceder|debajo\s+de)\b/i;

function isUpperBoundNutritionGoal(
  metricSource: DynamicMetricSource,
  title: string,
  description?: string | null
): boolean {
  if (metricSource === 'nutrition_sugar_g') return true;
  if (!metricSource.startsWith('nutrition_')) return false;
  return UPPER_BOUND_NUTRITION_REGEX.test(`${title} ${description ?? ''}`);
}

function getQuestTaskRangeStart(
  frequency: string,
  date: string,
  runStartDateStr: string,
  currentWeek: number,
  currentMonth: number
): string {
  if (frequency === 'daily') return date;
  if (frequency === 'weekly') {
    const start = format(
      addDays(parseISO(runStartDateStr), Math.max(0, currentWeek - 1) * 7),
      'yyyy-MM-dd'
    );
    return start > date ? date : start;
  }
  if (frequency === 'monthly') {
    const start = format(
      addDays(parseISO(runStartDateStr), Math.max(0, currentMonth - 1) * 30),
      'yyyy-MM-dd'
    );
    return start > date ? date : start;
  }
  return runStartDateStr;
}

function estimateStepsFromWorkout(w: WorkoutRow): number {
  if (w.sport !== 'walking' && w.sport !== 'running') return 0;
  if (typeof w.distanceKm === 'number' && w.distanceKm > 0) {
    return Math.round(w.distanceKm * (w.sport === 'running' ? 1250 : 1312));
  }
  return Math.round(w.durationMin * (w.sport === 'running' ? 145 : 100));
}

function computeMetricValueForRange(params: {
  metricSource: DynamicMetricSource;
  sportFilter: string | null;
  workouts: WorkoutRow[];
  meals: MealRow[];
  dailySteps?: DailyStepsRow[];
  startDate: string;
  endDate: string;
  startWeight: number | null;
  currentWeight: number | null;
}): number | null {
  const {
    metricSource,
    sportFilter,
    workouts,
    meals,
    dailySteps = [],
    startDate,
    endDate,
    startWeight,
    currentWeight,
  } = params;

  const inRangeWorkouts = workouts.filter(
    (w) =>
      w.date >= startDate &&
      w.date <= endDate &&
      (!sportFilter || w.sport === sportFilter)
  );
  const inRangeMeals = meals.filter((m) => m.date >= startDate && m.date <= endDate);

  switch (metricSource) {
    case 'workout_distance_km': {
      const total = inRangeWorkouts.reduce((acc, w) => acc + (w.distanceKm ?? 0), 0);
      return roundDynamicValue(total);
    }
    case 'workout_steps': {
      if (sportFilter) {
        const total = inRangeWorkouts.reduce((acc, w) => acc + estimateStepsFromWorkout(w), 0);
        return Math.round(total);
      }
      const workoutStepsByDate = new Map<string, number>();
      for (const w of inRangeWorkouts) {
        workoutStepsByDate.set(
          w.date,
          (workoutStepsByDate.get(w.date) ?? 0) + estimateStepsFromWorkout(w)
        );
      }
      const dailyStepsByDate = new Map<string, number>();
      for (const s of dailySteps) {
        if (s.date >= startDate && s.date <= endDate) {
          dailyStepsByDate.set(s.date, Math.max(dailyStepsByDate.get(s.date) ?? 0, s.steps ?? 0));
        }
      }
      const allDates = new Set<string>([
        ...workoutStepsByDate.keys(),
        ...dailyStepsByDate.keys(),
      ]);
      let total = 0;
      for (const d of allDates) {
        total += Math.max(dailyStepsByDate.get(d) ?? 0, workoutStepsByDate.get(d) ?? 0);
      }
      return Math.round(total);
    }
    case 'workout_minutes': {
      const total = inRangeWorkouts.reduce((acc, w) => acc + (w.durationMin ?? 0), 0);
      return roundDynamicValue(total);
    }
    case 'workout_calories': {
      const total = inRangeWorkouts.reduce((acc, w) => acc + (w.caloriesBurned ?? 0), 0);
      return roundDynamicValue(total);
    }
    case 'workout_sessions': {
      return inRangeWorkouts.length;
    }
    case 'nutrition_calories': {
      const total = inRangeMeals.reduce((acc, m) => acc + (m.calories ?? 0), 0);
      return roundDynamicValue(total);
    }
    case 'nutrition_protein_g': {
      const total = inRangeMeals.reduce((acc, m) => acc + (m.proteinG ?? 0), 0);
      return roundDynamicValue(total);
    }
    case 'nutrition_carbs_g': {
      const total = inRangeMeals.reduce((acc, m) => acc + (m.carbG ?? 0), 0);
      return roundDynamicValue(total);
    }
    case 'nutrition_fat_g': {
      const total = inRangeMeals.reduce((acc, m) => acc + (m.fatG ?? 0), 0);
      return roundDynamicValue(total);
    }
    case 'nutrition_fiber_g': {
      const total = inRangeMeals.reduce((acc, m) => acc + (m.fiberG ?? 0), 0);
      return roundDynamicValue(total);
    }
    case 'nutrition_sugar_g': {
      const total = inRangeMeals.reduce((acc, m) => acc + (m.sugarG ?? 0), 0);
      return roundDynamicValue(total);
    }
    case 'weight_loss_kg': {
      if (startWeight === null || currentWeight === null) return null;
      return roundDynamicValue(Math.max(0, startWeight - currentWeight));
    }
    case 'weight_target_kg': {
      if (currentWeight === null) return null;
      return roundDynamicValue(currentWeight);
    }
    default:
      return null;
  }
}

function sourceMatchesFilter(
  metricSource: DynamicMetricSource,
  allowedSources: Set<DynamicSyncSource>
): boolean {
  if (metricSource === 'workout_steps') {
    return allowedSources.has('workout') || allowedSources.has('steps');
  }
  if (metricSource.startsWith('workout_')) return allowedSources.has('workout');
  if (metricSource.startsWith('nutrition_')) return allowedSources.has('nutrition');
  if (metricSource.startsWith('weight_')) return allowedSources.has('weight');
  return false;
}

/**
 * Synchronizes health metrics (workouts, nutrition macros/calories, weight)
 * into active Challenge DailyGoals, PeriodGoalProgress, and active SideQuestTasks.
 */
export async function syncHealthMetricsToGoals(params: {
  userId: string;
  date: string;
  timezoneOffset?: unknown;
  sources?: DynamicSyncSource[];
  skipDailyGoalIds?: Set<string>;
  skipPeriodGoalIds?: Set<string>;
}): Promise<DynamicSyncResult> {
  const { userId, date, timezoneOffset, skipDailyGoalIds, skipPeriodGoalIds } = params;
  const today = getTodayStringForUser(timezoneOffset);

  if (date > today) {
    return {
      synced: false,
      reason: 'future_day',
      date,
      updatedDailyGoals: 0,
      updatedPeriodGoals: 0,
      updatedSideQuestTasks: 0,
      updatedQuestsCount: 0,
    };
  }

  const allowedSources = new Set<DynamicSyncSource>(
    params.sources && params.sources.length > 0
      ? params.sources
      : ['workout', 'nutrition', 'weight']
  );

  const corePrisma = getCorePrisma();
  const healthPrisma = getHealthPrisma();

  const [challenge, userRecord, activeQuests] = await Promise.all([
    corePrisma.challenge.findFirst({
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
    }),
    corePrisma.user.findUnique({
      where: { id: userId },
      select: { weight: true },
    }),
    corePrisma.sideQuest.findMany({
      where: { userId, completed: false },
      include: {
        runs: {
          orderBy: { runNumber: 'desc' },
          take: 1,
          include: {
            tasks: {
              orderBy: { order: 'asc' },
              include: { logs: true },
            },
          },
        },
      },
    }),
  ]);

  // Fast-path: check if ANY active DailyGoal, PeriodGoalProgress, or SideQuestTask
  // actually tracks a metric matching `allowedSources` before querying health DB!
  let needsWorkout = false;
  let needsNutrition = false;
  let needsDietGoalProfile = false;
  let needsWeight = false;

  const inspectCandidate = (
    title: string,
    description: string | null | undefined,
    targetUnit: string | null | undefined
  ) => {
    const { metricSource } = detectMetricSource(title, description, targetUnit);
    if (!metricSource || !sourceMatchesFilter(metricSource, allowedSources)) return;
    if (metricSource.startsWith('workout_')) needsWorkout = true;
    else if (metricSource.startsWith('nutrition_')) needsNutrition = true;
    else if (metricSource.startsWith('weight_')) needsWeight = true;
  };

  if (challenge && challenge.dailyLogs[0]) {
    for (const g of challenge.dailyLogs[0].goals) {
      if (skipDailyGoalIds?.has(g.id)) continue;
      if (g.measurementType === 'boolean') {
        if (allowedSources.has('nutrition') && isDietComplianceGoal(g)) {
          needsNutrition = true;
          needsDietGoalProfile = true;
        }
      } else {
        inspectCandidate(g.title, g.description, g.targetUnit);
      }
    }
  }
  if (challenge) {
    for (const pg of challenge.periodGoals) {
      if (skipPeriodGoalIds?.has(pg.id)) continue;
      if (pg.measurementType !== 'boolean') {
        inspectCandidate(pg.title, pg.description, pg.targetUnit);
      }
    }
  }
  for (const q of activeQuests) {
    const run = q.runs[0];
    if (!run || run.completed) continue;
    for (const t of run.tasks) {
      if (isDynamicSideQuestTask(t)) {
        inspectCandidate(t.title, t.description, t.targetUnit);
      } else if (allowedSources.has('workout') && classifyExerciseGoal(t).isExerciseGoal) {
        needsWorkout = true;
      }
    }
  }

  if (!needsWorkout && !needsNutrition && !needsWeight) {
    return {
      synced: true,
      date,
      updatedDailyGoals: 0,
      updatedPeriodGoals: 0,
      updatedSideQuestTasks: 0,
      updatedQuestsCount: 0,
    };
  }

  // Determine earliest start date needed across active period goals and side quests
  let earliestDate = date;
  if (challenge) {
    for (const pg of challenge.periodGoals) {
      if (pg.startDate < earliestDate) earliestDate = pg.startDate;
    }
  }
  const tzOffset = parseTimezoneOffset(timezoneOffset);
  for (const q of activeQuests) {
    const run = q.runs[0];
    if (!run || run.completed) continue;
    const runStartStr = localChallengeDate(tzOffset, new Date(run.startedAt));
    if (runStartStr < earliestDate) earliestDate = runStartStr;
  }

  // Fetch health data needed
  const needsSteps = needsWorkout || allowedSources.has('steps');
  const [workouts, meals, healthProfile, weightLogs, dailySteps] = await Promise.all([
    needsWorkout
      ? healthPrisma.workoutEntry.findMany({
          where: { userId, date: { gte: earliestDate, lte: date } },
          select: {
            date: true,
            sport: true,
            durationMin: true,
            distanceKm: true,
            caloriesBurned: true,
            environment: true,
          },
        })
      : Promise.resolve([] as WorkoutRow[]),
    needsNutrition
      ? healthPrisma.mealEntry.findMany({
          where: { userId, date: { gte: earliestDate, lte: date } },
          select: {
            date: true,
            calories: true,
            proteinG: true,
            carbG: true,
            fatG: true,
            fiberG: true,
            sugarG: true,
          },
        })
      : Promise.resolve([] as MealRow[]),
    needsDietGoalProfile
      ? healthPrisma.userHealthProfile.findUnique({
          where: { userId },
          select: { dailyCalorieGoal: true },
        })
      : Promise.resolve(null),
    needsWeight && challenge
      ? corePrisma.dailyLog.findMany({
          where: { challengeId: challenge.id, weight: { not: null } },
          orderBy: { date: 'asc' },
          select: { date: true, weight: true },
        })
      : Promise.resolve([] as Array<{ date: string; weight: number | null }>),
    needsSteps && healthPrisma.dailySteps?.findMany
      ? healthPrisma.dailySteps.findMany({
          where: { userId, date: { gte: earliestDate, lte: date } },
          select: { date: true, steps: true },
        })
      : Promise.resolve([] as DailyStepsRow[]),
  ]);

  const dailyCalorieGoal = healthProfile?.dailyCalorieGoal ?? 2000;
  const dayMeals = meals.filter((m) => m.date === date);
  const dayConsumedCalories = dayMeals.reduce((acc, m) => acc + (m.calories ?? 0), 0);
  const isDayDietCompliant =
    dayMeals.length > 0 && dayConsumedCalories > 0 && dayConsumedCalories <= dailyCalorieGoal;

  const startWeight =
    weightLogs.length > 0 && typeof weightLogs[0].weight === 'number'
      ? weightLogs[0].weight
      : typeof userRecord?.weight === 'number'
        ? userRecord.weight
        : null;
  const currentWeight =
    weightLogs.length > 0 && typeof weightLogs[weightLogs.length - 1].weight === 'number'
      ? weightLogs[weightLogs.length - 1].weight
      : typeof userRecord?.weight === 'number'
        ? userRecord.weight
        : null;

  let updatedDailyGoals = 0;
  let updatedPeriodGoals = 0;
  let updatedSideQuestTasks = 0;
  let updatedQuestsCount = 0;
  let updatedLog: DynamicSyncResult['updatedLog'];
  const updatedPeriodGoalRows: any[] = [];
  let challengeStreak = challenge?.streak;
  let challengePoints = challenge?.points;

  // 1. Sync Challenge DailyGoals
  if (challenge && challenge.dailyLogs[0]) {
    const dailyLog = challenge.dailyLogs[0];
    const dailyUpdates: Array<{ id: string; currentValue: number; completed: boolean }> = [];

    for (const goal of dailyLog.goals) {
      if (skipDailyGoalIds?.has(goal.id)) continue;

      if (goal.measurementType === 'boolean') {
        if (allowedSources.has('nutrition') && isDietComplianceGoal(goal)) {
          const nextCompleted = isDayDietCompliant;
          const nextValue = nextCompleted ? 1 : 0;
          if (nextCompleted !== goal.completed || nextValue !== (goal.currentValue ?? 0)) {
            dailyUpdates.push({ id: goal.id, currentValue: nextValue, completed: nextCompleted });
          }
        }
        continue;
      }

      const { metricSource, sportFilter } = detectMetricSource(
        goal.title,
        goal.description,
        goal.targetUnit
      );
      if (!metricSource || !sourceMatchesFilter(metricSource, allowedSources)) continue;

      const computed = computeMetricValueForRange({
        metricSource,
        sportFilter,
        workouts,
        meals,
        dailySteps,
        startDate: date,
        endDate: date,
        startWeight,
        currentWeight,
      });
      if (computed === null) continue;
      if (
        metricSource === 'workout_steps' &&
        !allowedSources.has('steps') &&
        computed <= (goal.currentValue ?? 0)
      ) {
        continue;
      }

      const target = goal.targetValue > 0 ? goal.targetValue : 1;
      const upperBound = isUpperBoundNutritionGoal(metricSource, goal.title, goal.description);
      const completed =
        metricSource === 'weight_target_kg'
          ? startWeight !== null && startWeight > target
            ? computed <= target
            : computed >= target
          : upperBound
            ? dayMeals.length > 0 && computed <= target
            : computed >= target;

      if (computed !== goal.currentValue || completed !== goal.completed) {
        dailyUpdates.push({ id: goal.id, currentValue: computed, completed });
      }
    }

    if (dailyUpdates.length > 0) {
      const updateMap = new Map(dailyUpdates.map((u) => [u.id, u]));
      const txResult = await corePrisma.$transaction(async (tx) => {
        if (typeof (tx as any).$queryRaw === 'function') {
          await (tx as any).$queryRaw`SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext(${dailyLog.id}))) AS lock`;
        }

        await Promise.all(
          dailyUpdates.map((u) =>
            tx.dailyGoal.update({
              where: { id: u.id },
              data: { currentValue: u.currentValue, completed: u.completed },
            })
          )
        );
        const freshLog = await tx.dailyLog.findUnique({
          where: { id: dailyLog.id },
          include: {
            goals: { orderBy: { id: 'asc' } },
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

        const allDone =
          nextGoals.length > 0 && nextGoals.every((g) => g.completed);
        const nextStatus = allDone
          ? 'success'
          : date < today
            ? 'fail'
            : 'pending';

        let points = freshLog.challenge.points;
        let streak = freshLog.challenge.streak;

        if (nextStatus !== freshLog.status) {
          await tx.dailyLog.update({
            where: { id: freshLog.id },
            data: { status: nextStatus },
          });
          if (nextStatus === 'success' && freshLog.status !== 'success') {
            points += 10;
          } else if (nextStatus !== 'success' && freshLog.status === 'success') {
            points = Math.max(0, points - 10);
          }

          const allChallengeLogs = await tx.dailyLog.findMany({
            where: { challengeId: freshLog.challenge.id },
            select: { date: true, status: true },
          });
          streak = recalculateChallengeStreak(allChallengeLogs, today);

          await tx.challenge.update({
            where: { id: freshLog.challenge.id },
            data: { points, streak },
          });
        }

        const { challenge: _c, ...logFields } = freshLog;
        return {
          updatedLog: { ...logFields, status: nextStatus, goals: nextGoals },
          streak,
          points,
        };
      });

      if (txResult) {
        updatedLog = txResult.updatedLog;
        challengeStreak = txResult.streak;
        challengePoints = txResult.points;
      }
      updatedDailyGoals = dailyUpdates.length;
    }
  }

  // 2. Sync Challenge PeriodGoalProgress (weekly / monthly) in a single batched transaction
  if (challenge && challenge.periodGoals.length > 0) {
    const periodUpdates: Array<{
      id: string;
      currentValue: number;
      status: string;
      pointsDelta: number;
    }> = [];

    for (const pg of challenge.periodGoals) {
      if (skipPeriodGoalIds?.has(pg.id)) continue;
      if (pg.measurementType === 'boolean') continue;
      const { metricSource, sportFilter } = detectMetricSource(
        pg.title,
        pg.description,
        pg.targetUnit
      );
      if (!metricSource || !sourceMatchesFilter(metricSource, allowedSources)) continue;

      const rangeEnd = pg.endDate < date ? pg.endDate : date;
      const computed = computeMetricValueForRange({
        metricSource,
        sportFilter,
        workouts,
        meals,
        dailySteps,
        startDate: pg.startDate,
        endDate: rangeEnd,
        startWeight,
        currentWeight,
      });
      if (computed === null) continue;
      if (
        metricSource === 'workout_steps' &&
        !allowedSources.has('steps') &&
        computed <= (pg.currentValue ?? 0)
      ) {
        continue;
      }

      const target = pg.targetValue > 0 ? pg.targetValue : 1;
      const mealsInRange = meals.some((m) => m.date >= pg.startDate && m.date <= rangeEnd);
      const upperBound = isUpperBoundNutritionGoal(metricSource, pg.title, pg.description);
      const nextStatus =
        metricSource === 'weight_target_kg'
          ? startWeight !== null && startWeight > target
            ? computed <= target
              ? 'success'
              : 'pending'
            : computed >= target
              ? 'success'
              : 'pending'
          : upperBound
            ? mealsInRange && computed <= target
              ? 'success'
              : 'pending'
            : computed >= target
              ? 'success'
              : 'pending';

      if (computed !== pg.currentValue || nextStatus !== pg.status) {
        const pts = getPeriodPoints(pg.cadence === 'monthly' ? 'monthly' : 'weekly');
        const pointsDelta =
          nextStatus === 'success' && pg.status !== 'success'
            ? pts
            : nextStatus !== 'success' && pg.status === 'success'
              ? -pts
              : 0;
        periodUpdates.push({
          id: pg.id,
          currentValue: computed,
          status: nextStatus,
          pointsDelta,
        });
      }
    }

    if (periodUpdates.length > 0) {
      const totalPointsDelta = periodUpdates.reduce((sum, u) => sum + u.pointsDelta, 0);
      const savedRows = await corePrisma.$transaction(async (tx) => {
        const rows = await Promise.all(
          periodUpdates.map((u) =>
            tx.periodGoalProgress.update({
              where: { id: u.id },
              data: { currentValue: u.currentValue, status: u.status },
            })
          )
        );
        if (totalPointsDelta !== 0) {
          const basePoints = challengePoints ?? challenge.points;
          const nextChallengePoints = Math.max(0, basePoints + totalPointsDelta);
          await tx.challenge.update({
            where: { id: challenge.id },
            data: { points: nextChallengePoints },
          });
          challengePoints = nextChallengePoints;
        }
        return rows;
      });
      updatedPeriodGoalRows.push(...savedRows);
      updatedPeriodGoals = periodUpdates.length;
    }
  }

  // 3. Sync Active SideQuest Tasks
  for (const quest of activeQuests) {
    const run = quest.runs[0];
    if (!run || run.completed) continue;

    const prevEvaluated = evaluateSideQuestRun({
      durationDays: quest.durationDays,
      run,
      todayStr: date,
      timezoneOffset: tzOffset,
    });
    const wasTodayDone = prevEvaluated.todayCompleted;
    const wasRunDone = Boolean(run.completed) || prevEvaluated.runCompleted;

    const { currentWeek, currentMonth, runStartDateStr } = getRunCurrentWeekAndDay(
      run.startedAt,
      date,
      quest.durationDays,
      tzOffset
    );

    let questMutated = false;
    const updatedTasks = [...run.tasks];
    const now = new Date();

    for (let i = 0; i < updatedTasks.length; i += 1) {
      const task = updatedTasks[i];
      const periodKey = getTaskPeriodKey(task.frequency, date, currentWeek, currentMonth);
      const rangeStart = getQuestTaskRangeStart(
        task.frequency,
        date,
        runStartDateStr,
        currentWeek,
        currentMonth
      );
      const periodTarget = getTaskPeriodTarget(task);
      const existingLog = (task.logs ?? []).find((l) => l.periodKey === periodKey);
      const prevValue = existingLog ? existingLog.value : 0;

      let computed: number | null = null;
      let nextCompleted = false;

      if (isDynamicSideQuestTask(task)) {
        const { metricSource, sportFilter } = detectMetricSource(
          task.title,
          task.description,
          task.targetUnit
        );
        if (!metricSource || !sourceMatchesFilter(metricSource, allowedSources)) continue;

        computed = computeMetricValueForRange({
          metricSource,
          sportFilter,
          workouts,
          meals,
          dailySteps,
          startDate: rangeStart,
          endDate: date,
          startWeight,
          currentWeight,
        });
        if (computed === null) continue;
        if (
          metricSource === 'workout_steps' &&
          !allowedSources.has('steps') &&
          computed <= prevValue
        ) {
          continue;
        }

        const mealsInRange = meals.some((m) => m.date >= rangeStart && m.date <= date);
        const upperBound = isUpperBoundNutritionGoal(metricSource, task.title, task.description);
        nextCompleted = upperBound
          ? mealsInRange && computed <= periodTarget
          : computed >= periodTarget;
      } else if (allowedSources.has('workout')) {
        const isStepsLogTask =
          /\b(pasos|steps)\b/i.test(`${task.title} ${task.description ?? ''}`) ||
          (task.targetUnit ?? '').trim().toLowerCase() === 'pasos';

        if (isStepsLogTask) {
          const totalStepsInRange = workouts
            .filter((w) => w.date >= rangeStart && w.date <= date)
            .reduce((acc, w) => acc + estimateStepsFromWorkout(w), 0);
          if (totalStepsInRange <= 0) continue;
          nextCompleted = true;
          computed = 1;
        } else {
          const classification = classifyExerciseGoal(task);
          if (!classification.isExerciseGoal) continue;

          const matchingMinutes = workouts
            .filter((w) => {
              if (w.date < rangeStart || w.date > date) return false;
              if (classification.environmentReq === 'any') return true;
              return (
                resolveEffectiveEnvironment(w.sport, w.environment) ===
                classification.environmentReq
              );
            })
            .reduce((acc, w) => acc + (w.durationMin || 0), 0);

          nextCompleted = matchingMinutes >= classification.requiredMinutes;
          computed = nextCompleted ? 1 : 0;
        }
      } else {
        continue;
      }

      if (computed === prevValue) continue;

      if (computed > 0) {
        await corePrisma.sideQuestTaskLog.upsert({
          where: { taskId_periodKey: { taskId: task.id, periodKey } },
          update: { value: computed, completedAt: now },
          create: { taskId: task.id, periodKey, value: computed, completedAt: now },
        });
      } else {
        await corePrisma.sideQuestTaskLog.deleteMany({
          where: { taskId: task.id, periodKey },
        });
      }

      await corePrisma.sideQuestTask.update({
        where: { id: task.id },
        data: {
          completed: nextCompleted,
          completedAt: nextCompleted ? now : null,
        },
      });

      const nextLogs =
        computed > 0
          ? [
              ...(task.logs ?? []).filter((l) => l.periodKey !== periodKey),
              { id: existingLog?.id ?? 'sync', taskId: task.id, periodKey, value: computed, completedAt: now },
            ]
          : (task.logs ?? []).filter((l) => l.periodKey !== periodKey);

      updatedTasks[i] = {
        ...task,
        completed: nextCompleted,
        completedAt: nextCompleted ? now : null,
        logs: nextLogs,
      };
      questMutated = true;
      updatedSideQuestTasks += 1;
    }

    if (questMutated) {
      updatedQuestsCount += 1;
      const evaluated = evaluateSideQuestRun({
        durationDays: quest.durationDays,
        run: { ...run, tasks: updatedTasks },
        todayStr: date,
        timezoneOffset: tzOffset,
      });
      await corePrisma.sideQuestRun.update({
        where: { id: run.id },
        data: {
          completed: evaluated.runCompleted,
          completedAt: evaluated.runCompleted ? now : null,
        },
      });
      await corePrisma.sideQuest.update({
        where: { id: quest.id },
        data:
          evaluated.runCompleted && !run.completed
            ? {
                completed: true,
                progress: evaluated.progress,
                completionCount: { increment: 1 },
              }
            : {
                completed: evaluated.runCompleted,
                progress: evaluated.progress,
              },
      });

      if (challenge) {
        const dayBonusDelta =
          !wasTodayDone && evaluated.todayCompleted
            ? SIDE_QUEST_DAY_BONUS_POINTS
            : wasTodayDone && !evaluated.todayCompleted
              ? -SIDE_QUEST_DAY_BONUS_POINTS
              : 0;
        const runBonusDelta =
          !wasRunDone && evaluated.runCompleted
            ? SIDE_QUEST_RUN_BONUS_POINTS
            : wasRunDone && !evaluated.runCompleted
              ? -SIDE_QUEST_RUN_BONUS_POINTS
              : 0;
        const totalBonusDelta = dayBonusDelta + runBonusDelta;
        if (totalBonusDelta !== 0) {
          const basePts = challengePoints ?? challenge.points;
          const nextPts = Math.max(0, basePts + totalBonusDelta);
          await corePrisma.challenge.update({
            where: { id: challenge.id },
            data: { points: nextPts },
          });
          challengePoints = nextPts;
        }
      }
    }
  }

  return {
    synced: true,
    date,
    updatedDailyGoals,
    updatedPeriodGoals,
    updatedSideQuestTasks,
    updatedQuestsCount,
    updatedLog,
    updatedPeriodGoalRows,
    challengeStreak,
    challengePoints,
  };
}
