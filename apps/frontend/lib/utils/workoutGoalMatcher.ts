import { parseFlexibleNumber } from './goalInference';

export type WorkoutEnvironment = 'home' | 'gym' | 'outdoor';
export type GoalEnvironmentRequirement = 'indoor' | 'outdoor' | 'any';

export interface ExerciseGoalCandidate {
  id: string;
  title: string;
  description?: string | null;
  icon?: string | null;
  measurementType: string;
  targetValue: number;
  targetUnit?: string | null;
  metricSource?: string | null;
  currentValue: number;
  completed: boolean;
}

export interface WorkoutForSync {
  id: string;
  sport: string;
  durationMin: number;
  distanceKm?: number | null;
  environment?: string | null;
  linkedGoalId?: string | null;
}

export interface ExerciseGoalClassification {
  isExerciseGoal: boolean;
  environmentReq: GoalEnvironmentRequirement;
  requiredMinutes: number;
  altRequiredSteps?: number | null;
}

export interface ComputedGoalUpdate {
  goalId: string;
  title: string;
  completed: boolean;
  currentValue: number;
  accumulatedMinutes: number;
  requiredMinutes: number;
}

export const DEFAULT_REQUIRED_WORKOUT_MINUTES = 45;

const NON_EXERCISE_REGEX =
  /\b(agua|litros|hidrat|leer|lectura|pág|págs|libro|dieta|comer|comida|alcohol|foto|progreso|meditar|dormir|sueño)\b/i;

const DIET_COMPLIANCE_REGEX =
  /\b(dieta|comer\s+saludable|alimentaci[oó]n|plan\s+nutricional|nutrici[oó]n|sin\s+comidas\s+trampa)\b/i;

const NON_DIET_COMPLIANCE_REGEX =
  /\b(agua|litros|hidrat|ayuno|az[uú]car|azucar|sugar|infusi[oó]n|infusiones|leer|lectura|p[aá]g|p[aá]gs|libro|entrenamiento|ejercicio|actividad\s+f[ií]sica|pasos|foto|progreso|meditar|dormir|sue[nñ]o)\b/i;

const EXERCISE_KEYWORD_REGEX =
  /\b(entrenamiento|ejercicio|actividad física|gimnasio|gym|indoor|outdoor|aire libre|en casa|cardio|fuerza|correr|running|caminar|caminata|bici|ciclismo|natación|yoga|workout|training|deporte|sesiones|pasos)\b/i;

const OUTDOOR_GOAL_REGEX =
  /\b(aire libre|outdoor|exterior|segundo entrenamiento|calle|parque|pasos)\b/i;

const INDOOR_GOAL_REGEX =
  /\b(indoor|en casa|home|gimnasio|gym|primer entrenamiento)\b/i;

const EXERCISE_ICONS = new Set([
  'dumbbell',
  'sun',
  'footprints',
  'bike',
  'activity',
  'flame',
  'zap',
]);

/**
 * Identifies whether a boolean goal represents daily diet compliance
 * (e.g. "Comer Saludable", "Dieta Saludable", "Dieta Estricta").
 */
export function isDietComplianceGoal(goal: {
  title: string;
  description?: string | null;
  icon?: string | null;
  measurementType?: string;
}): boolean {
  if (goal.measurementType && goal.measurementType !== 'boolean') {
    return false;
  }
  const combined = `${goal.title} ${goal.description ?? ''}`.trim();
  if (NON_DIET_COMPLIANCE_REGEX.test(combined)) {
    return false;
  }
  return DIET_COMPLIANCE_REGEX.test(combined) || goal.icon === 'utensils';
}

/**
 * Classifies whether a daily/period goal represents an exercise goal,
 * its environment requirement (indoor/outdoor/any), and required minutes.
 */
export function classifyExerciseGoal(goal: {
  title: string;
  description?: string | null;
  icon?: string | null;
  measurementType?: string | null;
  targetValue?: number | null;
  targetUnit?: string | null;
}): ExerciseGoalClassification {
  const combined = `${goal.title} ${goal.description ?? ''}`.trim();
  const hasExerciseKeyword = EXERCISE_KEYWORD_REGEX.test(combined);
  const hasNonExerciseKeyword = NON_EXERCISE_REGEX.test(combined);
  const hasExerciseIcon = Boolean(goal.icon && EXERCISE_ICONS.has(goal.icon));

  const trimmedUnit = goal.targetUnit?.trim() ?? '';
  const isNonMinuteNumeric =
    goal.measurementType === 'numeric' &&
    trimmedUnit.length > 0 &&
    !/^min/i.test(trimmedUnit);

  const isExerciseGoal =
    !isNonMinuteNumeric &&
    (hasExerciseKeyword || (hasExerciseIcon && !hasNonExerciseKeyword));

  if (!isExerciseGoal) {
    return {
      isExerciseGoal: false,
      environmentReq: 'any',
      requiredMinutes: DEFAULT_REQUIRED_WORKOUT_MINUTES,
      altRequiredSteps: null,
    };
  }

  let environmentReq: GoalEnvironmentRequirement = 'any';
  if (OUTDOOR_GOAL_REGEX.test(combined)) {
    environmentReq = 'outdoor';
  } else if (INDOOR_GOAL_REGEX.test(combined)) {
    environmentReq = 'indoor';
  }

  let requiredMinutes = DEFAULT_REQUIRED_WORKOUT_MINUTES;
  const isMinutesGoal =
    goal.measurementType === 'numeric' &&
    Boolean(goal.targetUnit && /^min/i.test(goal.targetUnit.trim()));

  if (isMinutesGoal && typeof goal.targetValue === 'number' && goal.targetValue > 0) {
    requiredMinutes = goal.targetValue;
  } else {
    const minMatch = combined.match(/(\d+)\s*(?:min|minutos|minuto)\b/i);
    if (minMatch) {
      const parsed = Number(minMatch[1]);
      if (Number.isFinite(parsed) && parsed > 0) {
        requiredMinutes = parsed;
      }
    }
  }

  let altRequiredSteps: number | null = null;
  const stepsMatch = combined.match(/(\d+(?:[.,]\d+)*(?:\s*k)?)\s*(?:pasos|steps)\b/i);
  if (stepsMatch) {
    const parsedSteps = parseFlexibleNumber(stepsMatch[1]);
    if (parsedSteps && parsedSteps > 0) {
      altRequiredSteps = Math.round(parsedSteps);
    }
  }

  return {
    isExerciseGoal: true,
    environmentReq,
    requiredMinutes,
    altRequiredSteps,
  };
}

export function estimateWorkoutStepsForSync(workout: {
  sport: string;
  durationMin: number;
  distanceKm?: number | null;
}): number {
  if (workout.sport !== 'walking' && workout.sport !== 'running') return 0;
  if (typeof workout.distanceKm === 'number' && workout.distanceKm > 0) {
    return Math.round(
      workout.distanceKm * (workout.sport === 'running' ? 1250 : 1312)
    );
  }
  return Math.round(
    (Number(workout.durationMin) || 0) * (workout.sport === 'running' ? 145 : 100)
  );
}

/**
 * Maps a workout's explicit environment (`home`, `gym`, `outdoor`) or sport
 * to its effective indoor/outdoor category.
 * Both `home` and `gym` count as `indoor`.
 */
export function resolveEffectiveEnvironment(
  sport: string,
  environment?: string | null
): 'indoor' | 'outdoor' {
  if (environment === 'home' || environment === 'gym') return 'indoor';
  if (environment === 'outdoor') return 'outdoor';
  if (sport === 'running' || sport === 'walking' || sport === 'cycling') {
    return 'outdoor';
  }
  return 'indoor';
}

/**
 * Picks the best automatic exercise goal for a workout based on environment.
 * Returns null if no eligible goal matches.
 */
export function pickAutomaticGoalForWorkout(
  workout: Pick<WorkoutForSync, 'sport' | 'environment'>,
  classifiedGoals: Array<{
    goal: ExerciseGoalCandidate;
    classification: ExerciseGoalClassification;
  }>
): { goal: ExerciseGoalCandidate; classification: ExerciseGoalClassification } | null {
  const effectiveEnv = resolveEffectiveEnvironment(
    workout.sport,
    workout.environment
  );

  if (effectiveEnv === 'outdoor') {
    return (
      classifiedGoals.find((g) => g.classification.environmentReq === 'outdoor') ??
      classifiedGoals.find((g) => g.classification.environmentReq === 'any') ??
      null
    );
  }

  return (
    classifiedGoals.find((g) => g.classification.environmentReq === 'indoor') ??
    classifiedGoals.find((g) => g.classification.environmentReq === 'any') ??
    null
  );
}

/**
 * Computes accumulated workout minutes per goal and returns the list of
 * DailyGoals whose completion/currentValue state should be updated.
 */
export function computeDailyWorkoutGoalUpdates(
  workouts: WorkoutForSync[],
  goals: ExerciseGoalCandidate[],
  options?: { externalSteps?: number; allowBooleanAutoLink?: boolean }
): ComputedGoalUpdate[] {
  const classifiedGoals = goals
    .map((goal) => ({
      goal,
      classification: classifyExerciseGoal(goal),
    }))
    .filter(
      (entry) =>
        entry.classification.isExerciseGoal &&
        (!entry.goal.metricSource ||
          (Boolean(options?.allowBooleanAutoLink) &&
            entry.goal.measurementType === 'boolean' &&
            entry.goal.metricSource === 'manual'))
    );

  const goalById = new Map(goals.map((g) => [g.id, g]));
  const classificationById = new Map(
    classifiedGoals.map((entry) => [entry.goal.id, entry.classification])
  );

  const minutesByGoalId = new Map<string, number>();
  const stepsByGoalId = new Map<string, number>();
  for (const entry of classifiedGoals) {
    minutesByGoalId.set(entry.goal.id, 0);
    stepsByGoalId.set(entry.goal.id, 0);
  }

  for (const w of workouts) {
    let targetGoalId: string | null = null;

    if (w.linkedGoalId && goalById.has(w.linkedGoalId)) {
      targetGoalId = w.linkedGoalId;
    } else {
      const matched = pickAutomaticGoalForWorkout(w, classifiedGoals);
      if (matched) {
        targetGoalId = matched.goal.id;
      }
    }

    if (targetGoalId) {
      const prev = minutesByGoalId.get(targetGoalId) ?? 0;
      minutesByGoalId.set(
        targetGoalId,
        prev + Math.max(0, Number(w.durationMin) || 0)
      );
      const prevSteps = stepsByGoalId.get(targetGoalId) ?? 0;
      stepsByGoalId.set(
        targetGoalId,
        prevSteps + estimateWorkoutStepsForSync(w)
      );
    }
  }

  const updates: ComputedGoalUpdate[] = [];
  for (const [goalId, accumulatedMinutes] of minutesByGoalId.entries()) {
    const goal = goalById.get(goalId);
    if (!goal) continue;

    const classification = classificationById.get(goalId);
    const requiredMinutes =
      classification?.requiredMinutes ?? DEFAULT_REQUIRED_WORKOUT_MINUTES;
    const altRequiredSteps = classification?.altRequiredSteps ?? null;
    const externalSteps = Math.max(0, Number(options?.externalSteps) || 0);
    const accumulatedSteps = Math.max(stepsByGoalId.get(goalId) ?? 0, externalSteps);
    const metBySteps =
      altRequiredSteps !== null && accumulatedSteps >= altRequiredSteps;

    const isNumericMinutes =
      goal.measurementType === 'numeric' &&
      Boolean(goal.targetUnit && /^min/i.test(goal.targetUnit.trim()));

    const nextCurrentValue = isNumericMinutes
      ? accumulatedMinutes
      : accumulatedMinutes >= requiredMinutes || metBySteps
        ? goal.targetValue || 1
        : 0;

    const nextCompleted = isNumericMinutes
      ? accumulatedMinutes >= (goal.targetValue || requiredMinutes)
      : accumulatedMinutes >= requiredMinutes || metBySteps;

    if (
      nextCompleted !== goal.completed ||
      nextCurrentValue !== (goal.currentValue ?? 0)
    ) {
      updates.push({
        goalId,
        title: goal.title,
        completed: nextCompleted,
        currentValue: nextCurrentValue,
        accumulatedMinutes,
        requiredMinutes,
      });
    }
  }

  return updates;
}
