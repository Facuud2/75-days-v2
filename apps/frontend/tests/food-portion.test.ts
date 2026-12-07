import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockMealCreate = vi.fn(async ({ data }: any) => ({ id: 'meal-created', ...data }));
const mockMealFindUnique = vi.fn(async ({ where }: any) => ({
  id: where.id,
  userId: 'user-1',
  date: '2026-12-02',
  mealType: 'lunch',
  name: 'Milanesa',
  calories: 500,
  proteinG: 30,
  carbG: 40,
  fatG: 20,
}));
const mockMealUpdate = vi.fn(async ({ where, data }: any) => ({
  id: where.id,
  userId: 'user-1',
  ...data,
}));

vi.mock('../lib/server/db', () => ({
  getHealthPrisma: () => ({
    mealEntry: {
      create: mockMealCreate,
      findUnique: mockMealFindUnique,
      update: mockMealUpdate,
    },
  }),
}));

import { inferFoodPortion, formatPortionValue } from '../lib/utils/foodPortion';
import { editMeal, logMeal } from '../lib/server/controllers/health/nutritionController';
import { useHealthStore } from '../store/useHealthStore';
import { healthService } from '../lib/api/health';

function makeRes() {
  const res: any = {
    statusCode: 200,
    body: null,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: any) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe('inferFoodPortion & formatPortionValue', () => {
  it('prioritizes persisted savedAmount and savedUnit when valid', () => {
    expect(inferFoodPortion('Café con leche', 320, 'ml')).toEqual({ unit: 'ml', amount: 320 });
    expect(inferFoodPortion('Milanesa de carne', 1.5, 'porcion')).toEqual({
      unit: 'porcion',
      amount: 1.5,
    });
  });

  it('infers ml for liquids and beverages', () => {
    expect(inferFoodPortion('Café con leche')).toEqual({ unit: 'ml', amount: 250 });
    expect(inferFoodPortion('Batido proteico de banana')).toEqual({ unit: 'ml', amount: 250 });
    expect(inferFoodPortion('Jugo de naranja natural')).toEqual({ unit: 'ml', amount: 250 });
  });

  it('infers u for countable items, explicit counts, and explicit unit strings', () => {
    expect(inferFoodPortion('Manzana roja')).toEqual({ unit: 'u', amount: 1 });
    expect(inferFoodPortion('2 huevos revueltos')).toEqual({ unit: 'u', amount: 2 });
    expect(inferFoodPortion('3 empanadas de carne')).toEqual({ unit: 'u', amount: 3 });
    expect(inferFoodPortion('4 unidades de panqueque')).toEqual({ unit: 'u', amount: 4 });
  });

  it('infers ml for additional beverages and liquids', () => {
    expect(inferFoodPortion('Limonada con menta')).toEqual({ unit: 'ml', amount: 250 });
    expect(inferFoodPortion('Latte frío')).toEqual({ unit: 'ml', amount: 250 });
  });

  it('infers g for solid foods and explicit gram/ml quantities in dish name', () => {
    expect(inferFoodPortion('Milanesa de carne con arroz guisado')).toEqual({
      unit: 'g',
      amount: 200,
    });
    expect(inferFoodPortion('Pollo grillado 180g')).toEqual({ unit: 'g', amount: 180 });
    expect(inferFoodPortion('Leche descremada 300 ml')).toEqual({ unit: 'ml', amount: 300 });
  });

  it('falls back to porcion when dish is generic', () => {
    expect(inferFoodPortion('Plato del día especial')).toEqual({ unit: 'porcion', amount: 1 });
  });

  it('formats portion values cleanly without trailing .0', () => {
    expect(formatPortionValue(250, 'g')).toBe('250');
    expect(formatPortionValue(1.5, 'u')).toBe('1.5');
    expect(formatPortionValue(0.75, 'porcion')).toBe('0.75');
  });
});

describe('Meal servingAmount & servingUnit persistence', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useHealthStore.setState({
      dailyStatsByDate: {},
      hasLoadedStats: false,
    });
  });

  it('nutritionController.logMeal accepts and persists valid servingAmount & servingUnit', async () => {
    const req: any = {
      user: { id: 'user-1' },
      body: {
        date: '2026-12-02',
        mealType: 'lunch',
        name: 'Milanesa de carne',
        calories: 506,
        proteinG: 27.8,
        carbG: 44.4,
        fatG: 22.5,
        servingAmount: 250,
        servingUnit: 'g',
      },
    };
    const res = makeRes();

    await logMeal(req, res);

    expect(res.statusCode).toBe(201);
    expect(res.body.servingAmount).toBe(250);
    expect(res.body.servingUnit).toBe('g');
  });

  it('nutritionController.editMeal rejects invalid servingUnit or non-positive servingAmount with 400', async () => {
    const resBadUnit = makeRes();
    await editMeal(
      {
        user: { id: 'user-1' },
        params: { id: 'meal-1' },
        body: {
          date: '2026-12-02',
          mealType: 'lunch',
          name: 'Milanesa',
          calories: 500,
          servingAmount: 200,
          servingUnit: 'oz',
        },
      } as any,
      resBadUnit
    );
    expect(resBadUnit.statusCode).toBe(400);

    const resBadAmount = makeRes();
    await editMeal(
      {
        user: { id: 'user-1' },
        params: { id: 'meal-1' },
        body: {
          date: '2026-12-02',
          mealType: 'lunch',
          name: 'Milanesa',
          calories: 500,
          servingAmount: -10,
          servingUnit: 'g',
        },
      } as any,
      resBadAmount
    );
    expect(resBadAmount.statusCode).toBe(400);
  });

  it('useHealthStore.updateMealOptimistic preserves serving fields and clears photoUrl when set to null', async () => {
    vi.spyOn(healthService, 'logMeal').mockResolvedValue({ id: 'meal-99' });
    vi.spyOn(healthService, 'updateLoggedMeal').mockResolvedValue({ id: 'meal-99' });

    await useHealthStore.getState().logMealOptimistic({
      date: '2026-12-02',
      mealType: 'lunch',
      name: 'Milanesa',
      calories: 500,
      proteinG: 28,
      carbG: 44,
      fatG: 22,
      photoUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
      servingAmount: 200,
      servingUnit: 'g',
    });

    await useHealthStore.getState().updateMealOptimistic('meal-99', {
      date: '2026-12-02',
      mealType: 'lunch',
      name: 'Milanesa',
      calories: 625,
      proteinG: 35,
      carbG: 55,
      fatG: 27.5,
      photoUrl: null,
      servingAmount: 250,
      servingUnit: 'g',
    });

    const updated = useHealthStore.getState().dailyStatsByDate['2026-12-02']?.meals[0];
    expect(updated?.servingAmount).toBe(250);
    expect(updated?.servingUnit).toBe('g');
    expect(updated?.photoUrl).toBeNull();
  });
});
