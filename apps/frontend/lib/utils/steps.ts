import { detectMetricSource } from './goalInference';
import { goalBindingSchema } from './goalBinding';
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

export interface StepGoalTemplateLike {
  id?: string;
  title: string;
  description?: string | null;
  icon?: string | null;
  cadence?: string | null;
  measurementType?: string | null;
  targetValue?: number | null;
  targetUnit?: string | null;
  metricSource?: string | null;
  sportFilter?: string | null;
}

const STEP_NUMBER_BEFORE_UNIT_REGEX =
  /(\b\d+(?:[.,]\d+)*(?:\s*k)?)(?=\s*(?:pasos|steps)\b)/i;

/**
 * Extracts the active daily step target from a challenge's templates or daily goals
 * (supports both Custom numeric step tasks and Hard-plan altRequiredSteps).
 */
export function extractActiveStepGoalTarget(
  items?: ReadonlyArray<StepGoalTemplateLike> | null
): number | null {
  if (!Array.isArray(items) || items.length === 0) return null;

  for (const item of items) {
    if (item.cadence && item.cadence !== 'daily') continue;
    const metric = detectMetricSource(item.title, item.description, item.targetUnit);
    const effectiveSource = item.metricSource ?? metric.metricSource;
    const effectiveSport = item.sportFilter ?? metric.sportFilter;

    if (
      item.measurementType !== 'boolean' &&
      effectiveSource === 'workout_steps' &&
      (!effectiveSport || effectiveSport === 'walking') &&
      typeof item.targetValue === 'number' &&
      item.targetValue > 1
    ) {
      return Math.round(item.targetValue);
    }

    const exClass = classifyExerciseGoal(item);
    if (
      exClass.isExerciseGoal &&
      typeof exClass.altRequiredSteps === 'number' &&
      exClass.altRequiredSteps > 0
    ) {
      return Math.round(exClass.altRequiredSteps);
    }
  }

  return null;
}

/**
 * Updates active daily step task(s) in a challenge's goal templates to match `nextStepGoal`.
 * Returns `{ updated, templates }`.
 */
export function syncStepTargetIntoGoalTemplates<T extends StepGoalTemplateLike>(
  templates: ReadonlyArray<T>,
  nextStepGoal: number
): { updated: boolean; templates: T[] } {
  const clamped = Math.max(
    MIN_DAILY_STEP_GOAL,
    Math.min(MAX_DAILY_STEP_GOAL, Math.round(nextStepGoal))
  );
  let updated = false;

  const nextTemplates = templates.map((tpl) => {
    if (tpl.cadence && tpl.cadence !== 'daily') return tpl;

    const metric = detectMetricSource(tpl.title, tpl.description, tpl.targetUnit);
    const effectiveSource = tpl.metricSource ?? metric.metricSource;
    const effectiveSport = tpl.sportFilter ?? metric.sportFilter;

    if (
      tpl.measurementType !== 'boolean' &&
      effectiveSource === 'workout_steps' &&
      (!effectiveSport || effectiveSport === 'walking') &&
      typeof tpl.targetValue === 'number' &&
      tpl.targetValue > 1
    ) {
      if (Math.round(tpl.targetValue) === clamped) return tpl;
      updated = true;
      const nextTitle = STEP_NUMBER_BEFORE_UNIT_REGEX.test(tpl.title)
        ? tpl.title.replace(STEP_NUMBER_BEFORE_UNIT_REGEX, clamped.toLocaleString('es-AR'))
        : tpl.title;
      return {
        ...tpl,
        title: nextTitle,
        targetValue: clamped,
      };
    }

    const exClass = classifyExerciseGoal(tpl);
    if (
      exClass.isExerciseGoal &&
      typeof exClass.altRequiredSteps === 'number' &&
      exClass.altRequiredSteps > 0
    ) {
      if (Math.round(exClass.altRequiredSteps) === clamped) return tpl;
      const nextDescription =
        typeof tpl.description === 'string' && STEP_NUMBER_BEFORE_UNIT_REGEX.test(tpl.description)
          ? tpl.description.replace(STEP_NUMBER_BEFORE_UNIT_REGEX, String(clamped))
          : tpl.description;
      const nextTitle =
        STEP_NUMBER_BEFORE_UNIT_REGEX.test(tpl.title)
          ? tpl.title.replace(STEP_NUMBER_BEFORE_UNIT_REGEX, String(clamped))
          : tpl.title;
      if (nextDescription !== tpl.description || nextTitle !== tpl.title) {
        updated = true;
        return {
          ...tpl,
          title: nextTitle,
          description: nextDescription,
        };
      }
    }

    return tpl;
  });

  return { updated, templates: nextTemplates };
}

export interface UniversalStepsGoalCandidate {
  title: string;
  description?: string | null;
  cadence?: string | null;
  frequency?: string | null;
  measurementType?: string | null;
  targetValue?: number | null;
  targetUnit?: string | null;
  binding?: unknown;
  metricSource?: string | null;
  sportFilter?: string | null;
}

/**
 * Returns true when a daily goal or daily side-quest task tracks universal daily steps
 * (i.e. `workout_steps` without a specific sport filter, and non-boolean measurement).
 */
export function isUniversalStepsGoalLike(
  item: UniversalStepsGoalCandidate | null | undefined
): boolean {
  if (!item) return false;
  if (item.cadence && item.cadence !== 'daily') return false;
  if (item.frequency && item.frequency !== 'daily') return false;
  if ((item.measurementType || 'boolean') === 'boolean') return false;

  const inferred = detectMetricSource(item.title, item.description, item.targetUnit);
  const parsedBinding = item.binding ? goalBindingSchema.safeParse(item.binding) : null;

  const metricSource = parsedBinding?.success
    ? parsedBinding.data.kind === 'metric'
      ? parsedBinding.data.source
      : null
    : item.metricSource === 'manual'
      ? null
      : item.metricSource ?? inferred.metricSource;

  const sportFilter =
    parsedBinding?.success && parsedBinding.data.kind === 'metric'
      ? parsedBinding.data.filters?.sport ?? null
      : item.metricSource
        ? item.sportFilter
        : inferred.sportFilter;

  return metricSource === 'workout_steps' && !sportFilter;
}
