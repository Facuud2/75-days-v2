import { detectMetricSource } from './goalInference';
import { classifyExerciseGoal, estimateWorkoutStepsForSync } from './workoutGoalMatcher';

export const DEFAULT_DAILY_STEP_GOAL = 8000;
export const MIN_DAILY_STEP_GOAL = 1000;
export const MAX_DAILY_STEP_GOAL = 100000;
export const MAX_DAILY_STEPS = 200000;

export interface StepWorkoutInput {
  sport: string;
  durationMin: number;
  distanceKm?: number | null;
}

export interface EffectiveDaySteps {
  manualSteps: number;
  workoutSteps: number;
  effectiveSteps: number;
  extraSteps: number;
  extraStepCalories: number;
}

export interface StepGoalMismatch {
  key: string;
  source: 'challenge' | 'quest';
  title: string;
  targetSteps: number;
}

/**
 * Conservative NEAT calorie estimate for walking steps based on weight and height.
 * ~0.04 kcal per step for a 70kg / 170cm adult.
 */
export function estimateCaloriesFromSteps(
  steps: number,
  weightKg = 70,
  heightCm = 170
): number {
  const safeSteps = Math.max(0, Number.isFinite(steps) ? steps : 0);
  if (safeSteps === 0) return 0;

  const safeWeight =
    typeof weightKg === 'number' && Number.isFinite(weightKg) && weightKg > 0
      ? weightKg
      : 70;
  const safeHeight =
    typeof heightCm === 'number' && Number.isFinite(heightCm) && heightCm > 0
      ? heightCm
      : 170;

  const strideFactor = Math.max(0.85, Math.min(1.15, safeHeight / 170));
  const raw = 0.04 * (safeWeight / 70) * strideFactor * safeSteps;
  return Math.max(0, Math.round(raw * 10) / 10);
}

/**
 * Computes effective daily steps without double-counting running/walking workouts.
 * Only extra steps beyond logged workouts contribute NEAT calories.
 */
export function computeEffectiveDaySteps(params: {
  manualSteps: number;
  workouts: StepWorkoutInput[];
  weightKg?: number | null;
  heightCm?: number | null;
}): EffectiveDaySteps {
  const manualSteps = Math.max(0, Math.round(Number(params.manualSteps) || 0));
  const workoutSteps = params.workouts.reduce(
    (acc, w) => acc + estimateWorkoutStepsForSync(w),
    0
  );
  const effectiveSteps = Math.max(manualSteps, workoutSteps);
  const extraSteps = Math.max(0, effectiveSteps - workoutSteps);
  const extraStepCalories = estimateCaloriesFromSteps(
    extraSteps,
    params.weightKg ?? 70,
    params.heightCm ?? 170
  );

  return {
    manualSteps,
    workoutSteps,
    effectiveSteps,
    extraSteps,
    extraStepCalories,
  };
}

/**
 * Detects mismatches between the user's independent global step goal and any
 * active daily challenge goals or daily side quest tasks targeting steps.
 */
export function detectStepGoalMismatch(params: {
  globalStepGoal: number;
  dailyGoals?: Array<{
    id?: string;
    title: string;
    description?: string | null;
    icon?: string | null;
    measurementType?: string | null;
    targetValue?: number | null;
    targetUnit?: string | null;
  }>;
  sideQuestTasks?: Array<{
    id?: string;
    title: string;
    description?: string | null;
    frequency?: string | null;
    targetValue?: number | null;
    targetUnit?: string | null;
  }>;
}): StepGoalMismatch[] {
  const globalStepGoal = Math.round(
    Number(params.globalStepGoal) || DEFAULT_DAILY_STEP_GOAL
  );
  const mismatches: StepGoalMismatch[] = [];
  const seen = new Set<string>();

  for (const goal of params.dailyGoals ?? []) {
    const metric = detectMetricSource(goal.title, goal.description, goal.targetUnit);
    if (
      metric.metricSource === 'workout_steps' &&
      (!metric.sportFilter || metric.sportFilter === 'walking') &&
      typeof goal.targetValue === 'number' &&
      goal.targetValue > 1
    ) {
      const targetSteps = Math.round(goal.targetValue);
      if (targetSteps !== globalStepGoal) {
        const key = `challenge:${targetSteps}:${goal.title}`;
        if (!seen.has(key)) {
          seen.add(key);
          mismatches.push({
            key,
            source: 'challenge',
            title: goal.title,
            targetSteps,
          });
        }
      }
      continue;
    }

    const exClass = classifyExerciseGoal(goal);
    if (
      exClass.isExerciseGoal &&
      typeof exClass.altRequiredSteps === 'number' &&
      exClass.altRequiredSteps > 0
    ) {
      const targetSteps = Math.round(exClass.altRequiredSteps);
      if (targetSteps !== globalStepGoal) {
        const key = `challenge:${targetSteps}:${goal.title}`;
        if (!seen.has(key)) {
          seen.add(key);
          mismatches.push({
            key,
            source: 'challenge',
            title: goal.title,
            targetSteps,
          });
        }
      }
    }
  }

  for (const task of params.sideQuestTasks ?? []) {
    if ((task.frequency ?? 'daily') !== 'daily') continue;
    const metric = detectMetricSource(task.title, task.description, task.targetUnit);
    if (
      metric.metricSource === 'workout_steps' &&
      (!metric.sportFilter || metric.sportFilter === 'walking') &&
      typeof task.targetValue === 'number' &&
      task.targetValue > 1
    ) {
      const targetSteps = Math.round(task.targetValue);
      if (targetSteps !== globalStepGoal) {
        const key = `quest:${targetSteps}:${task.title}`;
        if (!seen.has(key)) {
          seen.add(key);
          mismatches.push({
            key,
            source: 'quest',
            title: task.title,
            targetSteps,
          });
        }
      }
    }
  }

  return mismatches;
}
