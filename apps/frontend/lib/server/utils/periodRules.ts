import { addDays, differenceInCalendarDays, format } from 'date-fns';
import {
  bindingFromLegacyFields,
  bindingToLegacyFields,
  validateGoalBindingForTask,
  type GoalBinding,
} from '../../utils/goalBinding';
import { inferGoalMeasurement, type DynamicMetricSource } from '../../utils/goalInference';

export type GoalCadence = 'daily' | 'weekly' | 'monthly';
export type GoalMeasurementType = 'boolean' | 'count' | 'numeric';
export type GoalCompletionOperator = 'gte' | 'lte' | 'eq';
export type GoalSportFilter =
  | 'walking'
  | 'running'
  | 'cycling'
  | 'swimming'
  | 'strength'
  | 'yoga'
  | null;

export interface GoalTemplateSpec {
  title: string;
  description?: string | null;
  icon?: string | null;
  cadence?: GoalCadence;
  measurementType?: GoalMeasurementType;
  targetValue?: number;
  targetUnit?: string | null;
  binding?: GoalBinding | null;
  metricSource?: DynamicMetricSource | 'manual' | null;
  sportFilter?: GoalSportFilter;
  completionOperator?: GoalCompletionOperator;
  order?: number;
  isPrivate?: boolean;
}

export interface NormalizedGoalSpec {
  title: string;
  description: string | null;
  icon: string | null;
  cadence: GoalCadence;
  measurementType: GoalMeasurementType;
  targetValue: number;
  targetUnit: string | null;
  binding: GoalBinding;
  metricSource: DynamicMetricSource | 'manual' | null;
  sportFilter: GoalSportFilter;
  completionOperator: GoalCompletionOperator;
  order: number;
  isPrivate: boolean;
}

export interface PeriodWindow {
  cadence: 'weekly' | 'monthly';
  periodNumber: number;
  periodKey: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
}

export const CHALLENGE_LENGTH_DAYS = 75;
export const WEEKLY_GOAL_POINTS = 25;
export const MONTHLY_GOAL_POINTS = 50;

export function roundMetric(value: number): number {
  return Math.round(value * 100) / 100;
}

export function normalizeGoalSpec(
  input: GoalTemplateSpec,
  fallbackOrder = 0
): NormalizedGoalSpec {
  const hasExplicitMeasurement =
    input.measurementType === 'boolean' ||
    input.measurementType === 'count' ||
    input.measurementType === 'numeric';
  const hasExplicitCadence =
    input.cadence === 'daily' ||
    input.cadence === 'weekly' ||
    input.cadence === 'monthly';

  const inferred = inferGoalMeasurement(input.title, input.description);

  const cadence: GoalCadence = hasExplicitCadence
    ? (input.cadence as GoalCadence)
    : inferred?.cadence ?? 'daily';

  const measurementType: GoalMeasurementType =
    input.measurementType === 'count' || input.measurementType === 'numeric'
      ? input.measurementType
      : input.measurementType === 'boolean'
        ? 'boolean'
        : inferred?.measurementType ?? 'boolean';

  const rawTarget =
    typeof input.targetValue === 'number' && Number.isFinite(input.targetValue) && input.targetValue > 0
      ? input.targetValue
      : inferred?.targetValue ?? 1;

  const targetValue =
    measurementType === 'boolean'
      ? 1
      : measurementType === 'count'
        ? Math.max(1, Math.round(rawTarget))
        : roundMetric(rawTarget);

  const trimmedUnit =
    typeof input.targetUnit === 'string' && input.targetUnit.trim().length > 0
      ? input.targetUnit.trim()
      : null;

  const targetUnit =
    measurementType === 'boolean'
      ? null
      : trimmedUnit ?? inferred?.targetUnit ?? (measurementType === 'count' ? 'veces' : null);
  const proposedBinding =
    input.binding ??
    bindingFromLegacyFields({
      title: input.title,
      description: input.description,
      targetUnit,
      metricSource: input.metricSource,
      sportFilter: input.sportFilter,
      completionOperator: input.completionOperator,
    });

  // Una tarea booleana es por definición un check manual. Si el título o la
  // unidad hicieron inferir una métrica, se degrada a manual en lugar de
  // romper el alta del plan (la UI ya impide elegir métrica para booleanas).
  const binding: GoalBinding =
    measurementType === 'boolean' && proposedBinding.kind === 'metric'
      ? {
          version: 1,
          kind: 'manual',
          comparison: proposedBinding.comparison,
        }
      : validateGoalBindingForTask({
          binding: proposedBinding,
          measurementType,
        });
  const legacyBinding = bindingToLegacyFields(binding);
  const metricSource = legacyBinding.metricSource as DynamicMetricSource | 'manual';
  const sportFilter = legacyBinding.sportFilter as GoalSportFilter;

  return {
    title: input.title.trim(),
    description:
      typeof input.description === 'string' && input.description.trim().length > 0
        ? input.description.trim()
        : null,
    icon:
      typeof input.icon === 'string' && input.icon.trim().length > 0
        ? input.icon.trim()
        : 'target',
    cadence,
    measurementType,
    targetValue,
    targetUnit,
    binding,
    metricSource,
    sportFilter,
    completionOperator: legacyBinding.completionOperator,
    order: typeof input.order === 'number' ? input.order : fallbackOrder,
    isPrivate: Boolean(input.isPrivate),
  };
}

export function getChallengeDayNumber(
  targetDate: Date,
  localStartDate: Date
): number {
  return Math.max(1, differenceInCalendarDays(targetDate, localStartDate) + 1);
}

/**
 * Computes the period window (W01..W11 or M01..M03) relative to the challenge's startDate.
 * Weeks are 7-day blocks (Days 1-7, 8-14, ..., 71-75).
 * Months are 30-day blocks (Days 1-30, 31-60, 61-75).
 */
export function getPeriodWindow(
  cadence: 'weekly' | 'monthly',
  dayNumber: number,
  localStartDate: Date,
  challengeLength = CHALLENGE_LENGTH_DAYS
): PeriodWindow {
  const effectiveDay = Math.max(1, dayNumber);
  const periodSize = cadence === 'weekly' ? 7 : 30;
  const periodNumber = Math.floor((effectiveDay - 1) / periodSize) + 1;
  const prefix = cadence === 'weekly' ? 'W' : 'M';
  const periodKey = `${prefix}${String(periodNumber).padStart(2, '0')}`;

  const startOffset = (periodNumber - 1) * periodSize;
  const rawEndOffset = periodNumber * periodSize - 1;
  const endOffset =
    startOffset < challengeLength
      ? Math.min(challengeLength - 1, rawEndOffset)
      : rawEndOffset;

  return {
    cadence,
    periodNumber,
    periodKey,
    startDate: format(addDays(localStartDate, startOffset), 'yyyy-MM-dd'),
    endDate: format(addDays(localStartDate, endOffset), 'yyyy-MM-dd'),
  };
}

export function getPeriodPoints(cadence: 'weekly' | 'monthly'): number {
  return cadence === 'monthly' ? MONTHLY_GOAL_POINTS : WEEKLY_GOAL_POINTS;
}

export function shouldBreakStreakOnPeriodFail(
  difficulty: string,
  breakStreakOnPeriodFail: boolean
): boolean {
  if (difficulty === 'Hard') return true;
  if (difficulty === 'Custom') return Boolean(breakStreakOnPeriodFail);
  return false;
}

export interface GoalProgressInput {
  measurementType: string;
  targetValue: number;
  currentValue: number;
  completionOperator?: GoalCompletionOperator | string;
  completed?: boolean;
  nextCompleted?: boolean;
  nextCurrentValue?: number;
  delta?: number;
}

export interface GoalProgressResult {
  currentValue: number;
  completed: boolean;
}

export function isGoalValueSatisfied(
  currentValue: number,
  targetValue: number,
  operator: GoalCompletionOperator | string = 'gte'
): boolean {
  if (!Number.isFinite(currentValue) || !Number.isFinite(targetValue)) return false;
  const epsilon = 1e-9;
  if (operator === 'lte') return currentValue <= targetValue + epsilon;
  if (operator === 'eq') return Math.abs(currentValue - targetValue) <= epsilon;
  return currentValue + epsilon >= targetValue;
}

export function computeNextGoalProgress(
  input: GoalProgressInput
): GoalProgressResult {
  const safeTarget =
    Number.isFinite(input.targetValue) && input.targetValue > 0
      ? input.targetValue
      : 1;
  const safeCurrent =
    Number.isFinite(input.currentValue) && input.currentValue >= 0
      ? input.currentValue
      : input.completed
        ? safeTarget
        : 0;

  let nextVal = safeCurrent;

  if (typeof input.delta === 'number' && Number.isFinite(input.delta)) {
    nextVal = Math.max(0, roundMetric(safeCurrent + input.delta));
  } else if (
    typeof input.nextCurrentValue === 'number' &&
    Number.isFinite(input.nextCurrentValue)
  ) {
    nextVal = Math.max(0, roundMetric(input.nextCurrentValue));
  } else if (typeof input.nextCompleted === 'boolean') {
    const op = input.completionOperator ?? 'gte';
    if (input.measurementType === 'boolean') {
      nextVal = input.nextCompleted ? 1 : 0;
    } else if (op === 'lte') {
      if (input.nextCompleted) {
        nextVal = isGoalValueSatisfied(safeCurrent, safeTarget, 'lte')
          ? safeCurrent
          : safeTarget;
      } else {
        nextVal =
          input.measurementType === 'count'
            ? Math.round(safeTarget) + 1
            : roundMetric(safeTarget + 1);
      }
    } else if (op === 'eq') {
      if (input.nextCompleted) {
        nextVal = safeTarget;
      } else {
        nextVal =
          Math.abs(safeCurrent - safeTarget) <= 1e-9
            ? safeTarget === 0
              ? 1
              : 0
            : safeCurrent;
      }
    } else {
      nextVal = input.nextCompleted ? safeTarget : 0;
    }
  }

  if (input.measurementType === 'boolean') {
    const done = nextVal >= 1;
    return { currentValue: done ? 1 : 0, completed: done };
  }

  if (input.measurementType === 'count') {
    const rounded = Math.max(0, Math.round(nextVal));
    return {
      currentValue: rounded,
      completed: isGoalValueSatisfied(
        rounded,
        safeTarget,
        input.completionOperator ?? 'gte'
      ),
    };
  }

  const rounded = Math.max(0, roundMetric(nextVal));
  return {
    currentValue: rounded,
    completed: isGoalValueSatisfied(
      rounded,
      safeTarget,
      input.completionOperator ?? 'gte'
    ),
  };
}

/**
 * Ordena de forma determinista las metas diarias según el `order` del GoalTemplate
 * (coincidiendo primero por `templateId` y luego por título normalizado), con
 * desempate estable por `id`. Evita que PostgreSQL MVCC mueva al final de la lista
 * las filas recién actualizadas cuando no existe ORDER BY.
 */
export function sortDailyGoals<
  T extends { id: string; templateId?: string | null; title?: string | null }
>(
  goals: ReadonlyArray<T>,
  templates?: ReadonlyArray<{ id?: string | null; title?: string | null; order?: number | null }>
): T[] {
  if (!Array.isArray(goals) || goals.length <= 1) {
    return Array.isArray(goals) ? [...goals] : [];
  }

  const orderByTemplateId = new Map<string, number>();
  const orderByTitle = new Map<string, number>();

  if (Array.isArray(templates)) {
    templates.forEach((tpl, idx) => {
      const ord = typeof tpl.order === 'number' ? tpl.order : idx;
      if (tpl.id && !orderByTemplateId.has(tpl.id)) {
        orderByTemplateId.set(tpl.id, ord);
      }
      const normTitle = tpl.title?.trim().toLowerCase();
      if (normTitle && !orderByTitle.has(normTitle)) {
        orderByTitle.set(normTitle, ord);
      }
    });
  }

  const getRank = (g: T): number => {
    if (g.templateId && orderByTemplateId.has(g.templateId)) {
      return orderByTemplateId.get(g.templateId)!;
    }
    const normTitle = g.title?.trim().toLowerCase();
    if (normTitle && orderByTitle.has(normTitle)) {
      return orderByTitle.get(normTitle)!;
    }
    return Number.MAX_SAFE_INTEGER;
  };

  return [...goals].sort((a, b) => {
    const rankDiff = getRank(a) - getRank(b);
    if (rankDiff !== 0) return rankDiff;
    return String(a.id).localeCompare(String(b.id));
  });
}
