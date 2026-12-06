import { describe, expect, it } from 'vitest';
import {
  GOAL_FOOD_CATEGORIES,
  GoalBindingValidationError,
  bindingFromLegacyFields,
  bindingToLegacyFields,
  createMetricBinding,
  evaluateGoalBindingValue,
  goalBindingSchema,
  validateGoalBindingForTask,
  type GoalBinding,
  type GoalMetricSource,
} from '../lib/utils/goalBinding';
import {
  computeNextGoalProgress,
  getPeriodWindow,
  isGoalValueSatisfied,
  normalizeGoalSpec,
  shouldBreakStreakOnPeriodFail,
  sortDailyGoals,
} from '../lib/server/utils/periodRules';
import { DEFAULT_GOALS } from '../lib/server/constants/defaultGoals';

const ALL_METRIC_SOURCES: GoalMetricSource[] = [
  'workout_minutes',
  'workout_distance_km',
  'workout_steps',
  'workout_sessions',
  'workout_calories',
  'nutrition_calories',
  'nutrition_meals',
  'nutrition_food_grams',
  'nutrition_protein_g',
  'nutrition_carbs_g',
  'nutrition_fat_g',
  'nutrition_fiber_g',
  'nutrition_sugar_g',
  'weight_loss_kg',
  'weight_target_kg',
];

describe('Task System Stress — GoalBinding v1 Matrix & Validation', () => {
  it('validates all 15 metric sources and manual bindings for count/numeric tasks', () => {
    const manualBinding: GoalBinding = { version: 1, kind: 'manual', comparison: 'gte' };
    expect(validateGoalBindingForTask({ binding: manualBinding, measurementType: 'boolean' })).toEqual(manualBinding);

    for (const source of ALL_METRIC_SOURCES) {
      const binding = createMetricBinding(source, {
        comparison: 'gte',
        ...(source === 'nutrition_food_grams' ? { foodCategories: ['meat', 'poultry'] } : {}),
        ...(source.startsWith('workout_') ? { sport: 'running', environment: ['outdoor'] } : {}),
      });
      expect(goalBindingSchema.parse(binding)).toEqual(binding);
      expect(validateGoalBindingForTask({ binding, measurementType: 'numeric' })).toEqual(binding);
      expect(validateGoalBindingForTask({ binding, measurementType: 'count' })).toEqual(binding);
    }
  });

  it('throws GoalBindingValidationError for all invalid binding combinations', () => {
    // 1. Boolean cannot bind to metric
    expect(() =>
      validateGoalBindingForTask({
        binding: createMetricBinding('workout_minutes'),
        measurementType: 'boolean',
      })
    ).toThrow(GoalBindingValidationError);

    // 2. Incompatible aggregation
    expect(() =>
      validateGoalBindingForTask({
        binding: {
          version: 1,
          kind: 'metric',
          source: 'workout_minutes',
          aggregation: 'count',
          comparison: 'gte',
        },
        measurementType: 'numeric',
      })
    ).toThrow(GoalBindingValidationError);

    // 3. foodCategories on non-nutrition_food_grams
    expect(() =>
      validateGoalBindingForTask({
        binding: {
          version: 1,
          kind: 'metric',
          source: 'nutrition_calories',
          aggregation: 'sum',
          comparison: 'lte',
          filters: { foodCategories: ['meat'] },
        },
        measurementType: 'numeric',
      })
    ).toThrow(GoalBindingValidationError);

    // 4. nutrition_food_grams without foodCategories
    expect(() =>
      validateGoalBindingForTask({
        binding: {
          version: 1,
          kind: 'metric',
          source: 'nutrition_food_grams',
          aggregation: 'sum',
          comparison: 'gte',
        },
        measurementType: 'numeric',
      })
    ).toThrow(GoalBindingValidationError);

    // 5. sport/environment on non-workout metrics
    expect(() =>
      validateGoalBindingForTask({
        binding: {
          version: 1,
          kind: 'metric',
          source: 'nutrition_meals',
          aggregation: 'count',
          comparison: 'lte',
          filters: { sport: 'running' },
        },
        measurementType: 'count',
      })
    ).toThrow(GoalBindingValidationError);

    // 6. Schema rejects invalid unitScale and unknown keys
    expect(
      goalBindingSchema.safeParse({
        version: 1,
        kind: 'metric',
        source: 'workout_minutes',
        aggregation: 'sum',
        comparison: 'gte',
        unitScale: 0,
      }).success
    ).toBe(false);

    expect(
      goalBindingSchema.safeParse({
        version: 1,
        kind: 'metric',
        source: 'workout_minutes',
        aggregation: 'sum',
        comparison: 'gte',
        unitScale: 1_000_001,
      }).success
    ).toBe(false);

    expect(
      goalBindingSchema.safeParse({
        version: 1,
        kind: 'manual',
        comparison: 'gte',
        extraField: true,
      }).success
    ).toBe(false);
  });

  it('evaluates unitScale, floating-point edges, and all comparators deterministically', () => {
    // 1000g -> 1kg via unitScale 0.001
    const kgMeat = createMetricBinding('nutrition_food_grams', {
      comparison: 'gte',
      unitScale: 0.001,
      foodCategories: ['meat'],
    });
    expect(evaluateGoalBindingValue({ binding: kgMeat, rawValue: 990, targetValue: 1 })).toEqual({
      currentValue: 0.99,
      completed: false,
    });
    expect(evaluateGoalBindingValue({ binding: kgMeat, rawValue: 1000, targetValue: 1 })).toEqual({
      currentValue: 1,
      completed: true,
    });

    // Floating-point 0.1 + 0.2 vs 0.3 with eq
    const eqBinding = createMetricBinding('workout_distance_km', { comparison: 'eq' });
    expect(
      evaluateGoalBindingValue({ binding: eqBinding, rawValue: 0.1 + 0.2, targetValue: 0.3 })
    ).toEqual({ currentValue: 0.3, completed: true });

    // lte boundary
    const lteBinding = createMetricBinding('nutrition_sugar_g', { comparison: 'lte' });
    expect(evaluateGoalBindingValue({ binding: lteBinding, rawValue: 0, targetValue: 25 }).completed).toBe(true);
    expect(evaluateGoalBindingValue({ binding: lteBinding, rawValue: 25, targetValue: 25 }).completed).toBe(true);
    expect(evaluateGoalBindingValue({ binding: lteBinding, rawValue: 25.01, targetValue: 25 }).completed).toBe(false);

    // Non-finite guard
    expect(
      evaluateGoalBindingValue({ binding: lteBinding, rawValue: Number.NaN, targetValue: 10 })
    ).toEqual({ currentValue: 0, completed: false });
  });

  it('round-trips createMetricBinding -> bindingToLegacyFields -> bindingFromLegacyFields', () => {
    for (const source of ALL_METRIC_SOURCES) {
      if (source === 'nutrition_food_grams') continue; // explicit foodCategories cannot be inferred from legacy scalar fields
      for (const comparison of ['gte', 'lte', 'eq'] as const) {
        const binding = createMetricBinding(source, {
          comparison,
          ...(source.startsWith('workout_') ? { sport: 'cycling' } : {}),
        });
        const legacy = bindingToLegacyFields(binding);
        const restored = bindingFromLegacyFields({
          title: 'Custom Task',
          metricSource: legacy.metricSource,
          sportFilter: legacy.sportFilter,
          completionOperator: legacy.completionOperator,
        });
        expect(restored).toEqual(binding);
      }
    }

    // All food categories are valid in schema
    expect(GOAL_FOOD_CATEGORIES.length).toBeGreaterThanOrEqual(14);
  });
});

describe('Task System Stress — normalizeGoalSpec, Period Windows & Default Plans', () => {
  it('handles fuzz inputs in normalizeGoalSpec safely', () => {
    // Boolean with quantitative title degrades to manual instead of throwing
    const boolQuant = normalizeGoalSpec({
      title: '  Correr 10 km diarios  ',
      measurementType: 'boolean',
      targetValue: 10,
      targetUnit: 'km',
      isPrivate: true,
      order: 4,
    });
    expect(boolQuant.title).toBe('Correr 10 km diarios');
    expect(boolQuant.measurementType).toBe('boolean');
    expect(boolQuant.targetValue).toBe(1);
    expect(boolQuant.targetUnit).toBeNull();
    expect(boolQuant.binding.kind).toBe('manual');
    expect(boolQuant.isPrivate).toBe(true);
    expect(boolQuant.order).toBe(4);

    // Count rounds decimal targets to integer >= 1
    const fractionalCount = normalizeGoalSpec({
      title: 'Comidas',
      measurementType: 'count',
      targetValue: 2.6,
      completionOperator: 'lte',
    });
    expect(fractionalCount.targetValue).toBe(3);
    expect(fractionalCount.completionOperator).toBe('lte');

    // Invalid/NaN/negative target falls back to 1
    const nanTarget = normalizeGoalSpec({
      title: 'Leer',
      measurementType: 'numeric',
      targetValue: Number.NaN,
    });
    expect(nanTarget.targetValue).toBe(1);
  });

  it('computes exact weekly (W01..W11) and monthly (M01..M03) boundaries including leap years and year rollover', () => {
    const start = new Date(2028, 1, 25); // 2028-02-25 (leap year: Feb has 29 days)
    const w1 = getPeriodWindow('weekly', 1, start);
    expect(w1).toEqual({
      cadence: 'weekly',
      periodNumber: 1,
      periodKey: 'W01',
      startDate: '2028-02-25',
      endDate: '2028-03-02', // Feb 25,26,27,28,29, Mar 1,2
    });

    const w11 = getPeriodWindow('weekly', 75, start);
    expect(w11.periodKey).toBe('W11');
    expect(w11.periodNumber).toBe(11);
    // Day 71..75 (5 days only, capped at challenge length 75)
    const w11From71 = getPeriodWindow('weekly', 71, start);
    expect(w11From71).toEqual(w11);

    const m1 = getPeriodWindow('monthly', 30, start);
    const m2 = getPeriodWindow('monthly', 31, start);
    const m3 = getPeriodWindow('monthly', 75, start);
    expect(m1.periodKey).toBe('M01');
    expect(m2.periodKey).toBe('M02');
    expect(m3.periodKey).toBe('M03');

    // Year rollover
    const decStart = new Date(2026, 11, 30); // 2026-12-30
    const decW1 = getPeriodWindow('weekly', 1, decStart);
    expect(decW1.startDate).toBe('2026-12-30');
    expect(decW1.endDate).toBe('2027-01-05');
  });

  it('evaluates shouldBreakStreakOnPeriodFail across all difficulties', () => {
    expect(shouldBreakStreakOnPeriodFail('Soft', true)).toBe(false);
    expect(shouldBreakStreakOnPeriodFail('Medium', true)).toBe(false);
    expect(shouldBreakStreakOnPeriodFail('Hard', false)).toBe(true);
    expect(shouldBreakStreakOnPeriodFail('Custom', false)).toBe(false);
    expect(shouldBreakStreakOnPeriodFail('Custom', true)).toBe(true);
  });

  it('normalizes every template in DEFAULT_GOALS (Soft, Medium, Hard) cleanly', () => {
    for (const difficulty of ['Soft', 'Medium', 'Hard'] as const) {
      const defs = DEFAULT_GOALS[difficulty];
      expect(defs.length).toBeGreaterThan(0);
      defs.forEach((def, idx) => {
        expect(def.locked).toBe(true);
        const normalized = normalizeGoalSpec(def, idx);
        expect(normalized.title).toBe(def.title);
        expect(normalized.binding).toEqual(def.binding);
      });
    }
  });
});

describe('Task System Stress — computeNextGoalProgress & sortDailyGoals', () => {
  it('handles boolean/count/numeric x gte/lte/eq including lte uncheck and eq toggle', () => {
    // lte count: unchecking (nextCompleted: false) crosses target + 1 so completed === false
    const lteUncheck = computeNextGoalProgress({
      measurementType: 'count',
      targetValue: 2,
      currentValue: 1,
      completionOperator: 'lte',
      completed: true,
      nextCompleted: false,
    });
    expect(lteUncheck).toEqual({ currentValue: 3, completed: false });

    // lte count: re-checking (nextCompleted: true) brings back to target
    const lteRecheck = computeNextGoalProgress({
      measurementType: 'count',
      targetValue: 2,
      currentValue: 3,
      completionOperator: 'lte',
      completed: false,
      nextCompleted: true,
    });
    expect(lteRecheck).toEqual({ currentValue: 2, completed: true });

    // lte numeric: unchecking crosses target + 1
    const lteNumUncheck = computeNextGoalProgress({
      measurementType: 'numeric',
      targetValue: 2.5,
      currentValue: 1.2,
      completionOperator: 'lte',
      completed: true,
      nextCompleted: false,
    });
    expect(lteNumUncheck).toEqual({ currentValue: 3.5, completed: false });

    // eq toggle
    const eqCheck = computeNextGoalProgress({
      measurementType: 'count',
      targetValue: 3,
      currentValue: 0,
      completionOperator: 'eq',
      nextCompleted: true,
    });
    expect(eqCheck).toEqual({ currentValue: 3, completed: true });

    const eqUncheck = computeNextGoalProgress({
      measurementType: 'count',
      targetValue: 3,
      currentValue: 3,
      completionOperator: 'eq',
      nextCompleted: false,
    });
    expect(eqUncheck).toEqual({ currentValue: 0, completed: false });

    // Negative delta clamps to 0
    const clamped = computeNextGoalProgress({
      measurementType: 'numeric',
      targetValue: 5,
      currentValue: 2,
      completionOperator: 'gte',
      delta: -100,
    });
    expect(clamped).toEqual({ currentValue: 0, completed: false });

    // Floating point delta 0.1 + 0.2
    const floatDelta = computeNextGoalProgress({
      measurementType: 'numeric',
      targetValue: 0.3,
      currentValue: 0.1,
      completionOperator: 'eq',
      delta: 0.2,
    });
    expect(floatDelta).toEqual({ currentValue: 0.3, completed: true });
  });

  it('sorts daily goals deterministically regardless of MVCC row order', () => {
    const templates = [
      { id: 't1', title: 'Primero', order: 0 },
      { id: 't2', title: 'Segundo', order: 1 },
      { id: 't3', title: 'Tercero', order: 2 },
    ];
    const shuffled = [
      { id: 'g-b', templateId: null, title: 'Sin plantilla B' },
      { id: 'g-3', templateId: 't3', title: 'Tercero' },
      { id: 'g-a', templateId: null, title: 'Sin plantilla A' },
      { id: 'g-1', templateId: 't1', title: 'Primero' },
      { id: 'g-2', templateId: null, title: '  segundo ' }, // title fallback
    ];
    const sorted = sortDailyGoals(shuffled, templates);
    expect(sorted.map((g) => g.id)).toEqual(['g-1', 'g-2', 'g-3', 'g-a', 'g-b']);
  });
});
