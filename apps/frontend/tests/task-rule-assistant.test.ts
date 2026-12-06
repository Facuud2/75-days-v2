import { describe, expect, it, vi, afterEach } from 'vitest';
import {
  createMetricBinding,
  describeGoalRule,
  proposalToBinding,
  type GoalBinding,
} from '@/lib/utils/goalBinding';
import {
  buildUpdatedGoalTemplates,
  type ContextTaskTarget,
} from '@/components/tasks/taskTemplates';
import type { GoalTemplate } from '@/store/useChallengeStore';
import { syncHydrationToGoals } from '@/lib/server/utils/hydrationGoalSync';
import { updateCustomGoals } from '@/lib/server/controllers/core/challengeController';
import * as dbModule from '@/lib/server/db';

const MANUAL: GoalBinding = { version: 1, kind: 'manual', comparison: 'gte' };

describe('asistente de reglas', () => {
  it('convierte una propuesta manual sin filtros', () => {
    const binding = proposalToBinding({
      metricSource: 'manual',
      comparison: 'lte',
    });
    expect(binding).toEqual({ version: 1, kind: 'manual', comparison: 'lte' });
  });

  it('convierte una propuesta de gramos por categoría en binding métrico', () => {
    const binding = proposalToBinding({
      metricSource: 'nutrition_food_grams',
      comparison: 'lte',
      targetValue: 1000,
      targetUnit: 'g',
      foodCategories: ['meat'],
    });
    expect(binding).toMatchObject({
      version: 1,
      kind: 'metric',
      source: 'nutrition_food_grams',
      aggregation: 'sum',
      comparison: 'lte',
      filters: { foodCategories: ['meat'] },
    });
  });

  it('genera un resumen legible con fuente, filtros y comparador', () => {
    const binding = createMetricBinding('workout_steps', {
      comparison: 'gte',
      sport: 'walking',
    });
    const summary = describeGoalRule(binding, 8000, 'pasos');
    expect(summary).toContain('pasos de entrenamiento');
    expect(summary).toContain('solo caminata');
    expect(summary).toContain('≥ 8000 pasos');
  });

  it('preserva los bindings de las tareas no editadas al reconstruir plantillas', () => {
    const stepsBinding = createMetricBinding('workout_steps');
    const templates: GoalTemplate[] = [
      {
        id: 'steps',
        title: 'Pasos diarios',
        cadence: 'daily',
        measurementType: 'numeric',
        targetValue: 10000,
        targetUnit: 'pasos',
        binding: stepsBinding,
        order: 0,
      },
      {
        id: 'meditate',
        title: 'Meditar',
        cadence: 'daily',
        measurementType: 'boolean',
        targetValue: 1,
        binding: MANUAL,
        order: 1,
      },
    ];
    const target: ContextTaskTarget = {
      kind: 'daily',
      id: 'meditate',
      templateId: 'meditate',
      title: 'Meditar',
      cadence: 'daily',
      measurementType: 'boolean',
      targetValue: 1,
      binding: MANUAL,
      currentValue: 0,
      completed: false,
    };

    const updated = buildUpdatedGoalTemplates({
      currentTemplates: templates,
      target,
      mode: 'edit',
      patch: {
        title: 'Meditar',
        description: '',
        icon: 'brain',
        measurementType: 'boolean',
        targetValue: 1,
        targetUnit: null,
        binding: MANUAL,
      },
    });

    expect(updated[0].binding).toEqual(stepsBinding);
    expect(updated[1].binding).toEqual(MANUAL);
  });

  it('reemplaza el binding de la tarea editada y sincroniza los campos puente', () => {
    const templates: GoalTemplate[] = [
      {
        id: 'meals',
        title: 'Comidas',
        cadence: 'daily',
        measurementType: 'count',
        targetValue: 3,
        targetUnit: 'comidas',
        binding: createMetricBinding('nutrition_meals'),
        metricSource: 'nutrition_meals',
        completionOperator: 'gte',
        order: 0,
      },
    ];
    const target: ContextTaskTarget = {
      kind: 'daily',
      id: 'meals',
      templateId: 'meals',
      title: 'Comidas',
      cadence: 'daily',
      measurementType: 'count',
      targetValue: 3,
      targetUnit: 'comidas',
      binding: createMetricBinding('nutrition_meals'),
      currentValue: 0,
      completed: false,
    };
    const nextBinding = createMetricBinding('nutrition_meals', {
      comparison: 'lte',
    });

    const updated = buildUpdatedGoalTemplates({
      currentTemplates: templates,
      target,
      mode: 'edit',
      patch: {
        title: 'Comidas',
        description: '',
        icon: 'utensils',
        measurementType: 'count',
        targetValue: 2,
        targetUnit: 'comidas',
        binding: nextBinding,
      },
    });

    expect(updated[0]).toMatchObject({
      targetValue: 2,
      binding: nextBinding,
      metricSource: 'nutrition_meals',
      completionOperator: 'lte',
    });
  });
});

describe('syncHydrationToGoals y updateCustomGoals', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('syncHydrationToGoals evalúa gte correctamente y omite metas marcadas como manual en plan Custom', async () => {
    const dailyGoalUpdate = vi.fn().mockResolvedValue({});
    const mockCorePrisma = {
      challenge: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'ch-1',
          difficulty: 'Custom',
          streak: 0,
        }),
      },
      dailyLog: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'log-1',
          status: 'pending',
          goals: [
            {
              id: 'g-auto',
              title: 'Agua (3L)',
              icon: 'droplet',
              measurementType: 'numeric',
              targetValue: 3,
              targetUnit: 'L',
              currentValue: 0,
              completed: false,
              metricSource: null,
              binding: null,
              completionOperator: 'gte',
            },
            {
              id: 'g-manual',
              title: 'Agua manual',
              icon: 'droplet',
              measurementType: 'numeric',
              targetValue: 3,
              targetUnit: 'L',
              currentValue: 0,
              completed: false,
              metricSource: 'manual',
              binding: { version: 1, kind: 'manual', comparison: 'gte' },
              completionOperator: 'gte',
            },
          ],
        }),
        update: vi.fn().mockResolvedValue({}),
        findMany: vi.fn().mockResolvedValue([]),
      },
      dailyGoal: {
        update: dailyGoalUpdate,
        findMany: vi.fn().mockResolvedValue([
          { id: 'g-auto', completed: true },
          { id: 'g-manual', completed: false },
        ]),
      },
    };
    const mockHealthPrisma = {
      hydrationLog: {
        aggregate: vi.fn().mockResolvedValue({ _sum: { amountMl: 3200 } }),
      },
    };

    vi.spyOn(dbModule, 'getCorePrisma').mockReturnValue(mockCorePrisma as any);
    vi.spyOn(dbModule, 'getHealthPrisma').mockReturnValue(mockHealthPrisma as any);

    const res = await syncHydrationToGoals({ userId: 'u-1', date: '2026-12-05' });

    expect(res.synced).toBe(true);
    expect(res.updatedDailyGoals).toBe(1);
    expect(dailyGoalUpdate).toHaveBeenCalledTimes(1);
    expect(dailyGoalUpdate).toHaveBeenCalledWith({
      where: { id: 'g-auto' },
      data: { currentValue: 3.2, completed: true },
    });
  });

  it('updateCustomGoals reinicia currentValue cuando cambia la regla (binding) de la meta', async () => {
    const createManyPeriod = vi.fn().mockResolvedValue({});
    const createManyDaily = vi.fn().mockResolvedValue({});

    const tx = {
      challenge: {
        update: vi.fn().mockResolvedValue({}),
        findUnique: vi.fn().mockResolvedValue({
          id: 'ch-1',
          difficulty: 'Custom',
          customGoalsTemplate: [],
          dailyLogs: [],
          periodGoals: [],
        }),
      },
      goalTemplate: {
        updateMany: vi.fn().mockResolvedValue({}),
        create: vi.fn().mockImplementation(({ data }: any) =>
          Promise.resolve({ id: `tpl-${data.title}`, ...data })
        ),
      },
      dailyLog: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'log-1',
          status: 'pending',
          goals: [
            {
              id: 'dg-1',
              title: 'Carne semanal',
              completed: false,
              currentValue: 1,
              binding: { version: 1, kind: 'manual', comparison: 'gte' },
              metricSource: 'manual',
              sportFilter: null,
              completionOperator: 'gte',
            },
          ],
        }),
        update: vi.fn().mockResolvedValue({}),
      },
      dailyGoal: {
        deleteMany: vi.fn().mockResolvedValue({}),
        createMany: createManyDaily,
      },
      periodGoalProgress: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'pg-1',
            periodKey: 'W01',
            title: '1kg de carne semanal',
            currentValue: 38.5,
            status: 'success',
            binding: createMetricBinding('weight_target_kg'),
            metricSource: 'weight_target_kg',
            sportFilter: null,
            completionOperator: 'gte',
          },
        ]),
        deleteMany: vi.fn().mockResolvedValue({}),
        createMany: createManyPeriod,
      },
    };

    const mockCorePrisma = {
      challenge: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'ch-1',
          userId: 'u-1',
          difficulty: 'Custom',
          startDate: new Date('2026-12-01T12:00:00Z'),
          customGoalsTemplate: [],
        }),
      },
      $transaction: vi.fn().mockImplementation((fn: any) => fn(tx)),
    };

    vi.spyOn(dbModule, 'getCorePrisma').mockReturnValue(mockCorePrisma as any);

    const newMeatBinding = createMetricBinding('nutrition_food_grams', {
      unitScale: 0.001,
      foodCategories: ['meat'],
    });

    let jsonPayload: any = null;
    const req: any = {
      user: { id: 'u-1' },
      body: {
        customGoalsTemplate: [
          {
            title: '1kg de carne semanal',
            description: 'Comer al menos 1kg de carne por semana',
            icon: 'utensils',
            cadence: 'weekly',
            measurementType: 'numeric',
            targetValue: 1,
            targetUnit: 'kg',
            binding: newMeatBinding,
          },
        ],
      },
    };
    const res: any = {
      status() {
        return res;
      },
      json(payload: unknown) {
        jsonPayload = payload;
        return res;
      },
    };

    await updateCustomGoals(req, res);

    expect(jsonPayload).toBeTruthy();
    expect(createManyPeriod).toHaveBeenCalledTimes(1);
    const createdPeriodRows = createManyPeriod.mock.calls[0][0].data;
    expect(createdPeriodRows[0]).toMatchObject({
      title: '1kg de carne semanal',
      currentValue: 0,
      status: 'pending',
      metricSource: 'nutrition_food_grams',
    });
  });
});
