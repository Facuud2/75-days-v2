import { beforeEach, describe, expect, it, vi } from 'vitest';
import { detectMetricSource, inferGoalMeasurement } from '../lib/utils/goalInference';
import { useActiveWorkoutStore } from '../store/useActiveWorkoutStore';
import { useChallengeStore } from '../store/useChallengeStore';
import { useHealthStore } from '../store/useHealthStore';
import { useQuestStore } from '../store/useQuestStore';
import { healthService } from '../lib/api/health';
import * as dbModule from '../lib/server/db';
import * as apiClientMod from '../lib/api/client';
import { syncHealthMetricsToGoals } from '../lib/server/utils/dynamicGoalSync';
import { syncWorkoutsToChallengeGoals } from '../lib/server/utils/workoutGoalSync';
import {
  SIDE_QUEST_DAY_BONUS_POINTS,
  SIDE_QUEST_RUN_BONUS_POINTS,
  syncSideQuestActionToChallenge,
} from '../lib/server/utils/questChallengeSync';

describe('module-interaction-sync — cross-module fitness, nutrition, quests & challenge', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useActiveWorkoutStore.getState().discardWorkout();
    useChallengeStore.getState().reset();
    useHealthStore.getState().reset();
    useQuestStore.getState().reset();
  });

  it('useActiveWorkoutStore preserves outdoor & indoor environment in buildSubmissionPayload', () => {
    useActiveWorkoutStore.getState().startCardioWorkout('running', 'Corrida outdoor');
    const outdoorPayload = useActiveWorkoutStore
      .getState()
      .buildSubmissionPayload('2026-12-02');
    expect(outdoorPayload.environment).toBe('outdoor');
    expect(outdoorPayload.sport).toBe('running');

    useActiveWorkoutStore
      .getState()
      .startFreeWorkout([], 'Fuerza en casa', 'home');
    const homePayload = useActiveWorkoutStore
      .getState()
      .buildSubmissionPayload('2026-12-02');
    expect(homePayload.environment).toBe('home');

    useActiveWorkoutStore.getState().startFromRoutine({
      id: 'routine-1',
      name: 'Rutina Gym',
      sport: 'strength',
      environment: 'gym',
      exercises: [],
    } as any);
    const routinePayload = useActiveWorkoutStore
      .getState()
      .buildSubmissionPayload('2026-12-02');
    expect(routinePayload.environment).toBe('gym');
  });

  it('goalInference counts both walking and running toward steps while keeping walking km filtered', () => {
    const stepsGoal = inferGoalMeasurement('Alcanzar 8.000 pasos');
    expect(stepsGoal).toMatchObject({
      metricSource: 'workout_steps',
      sportFilter: null,
      targetValue: 8000,
    });

    const walkingKm = detectMetricSource('Caminar 5 km', null, 'km');
    expect(walkingKm).toEqual({
      metricSource: 'workout_distance_km',
      sportFilter: 'walking',
    });
  });

  it('syncHealthMetricsToGoals completes boolean diet goal under calorie limit and reverts when exceeded', async () => {
    const mockDailyGoalUpdate = vi.fn().mockResolvedValue({});
    const mockDailyLogUpdate = vi.fn().mockResolvedValue({});
    const mockChallengeUpdate = vi.fn().mockResolvedValue({});

    let currentMeals = [{ date: '2026-12-02', calories: 600, proteinG: 40, carbG: 60, fatG: 15, fiberG: 5, sugarG: 5 }];
    let currentGoalCompleted = false;

    const mockCoreTx = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      dailyGoal: { update: mockDailyGoalUpdate },
      dailyLog: {
        findUnique: vi.fn().mockImplementation(async () => ({
          id: 'log-1',
          challengeId: 'ch-1',
          date: '2026-12-02',
          status: 'pending',
          challenge: { id: 'ch-1', points: 0, streak: 0 },
          goals: [
            {
              id: 'goal-diet',
              title: 'Dieta Estricta',
              description: 'Seguir una dieta sin comidas trampa ni alcohol.',
              icon: 'utensils',
              measurementType: 'boolean',
              targetValue: 1,
              targetUnit: null,
              currentValue: currentGoalCompleted ? 1 : 0,
              completed: currentGoalCompleted,
            },
          ],
        })),
        findMany: vi.fn().mockResolvedValue([{ date: '2026-12-02', status: 'success' }]),
        update: mockDailyLogUpdate,
      },
      challenge: { update: mockChallengeUpdate },
    };

    vi.spyOn(dbModule, 'getCorePrisma').mockReturnValue({
      challenge: {
        findFirst: vi.fn().mockImplementation(async () => ({
          id: 'ch-1',
          userId: 'u1',
          isActive: true,
          streak: 0,
          points: 0,
          dailyLogs: [
            {
              id: 'log-1',
              date: '2026-12-02',
              status: 'pending',
              goals: [
                {
                  id: 'goal-diet',
                  title: 'Dieta Estricta',
                  description: 'Seguir una dieta sin comidas trampa ni alcohol.',
                  icon: 'utensils',
                  measurementType: 'boolean',
                  targetValue: 1,
                  targetUnit: null,
                  currentValue: currentGoalCompleted ? 1 : 0,
                  completed: currentGoalCompleted,
                },
              ],
            },
          ],
          periodGoals: [],
        })),
      },
      user: { findUnique: vi.fn().mockResolvedValue({ weight: 75 }) },
      sideQuest: { findMany: vi.fn().mockResolvedValue([]) },
      $transaction: vi.fn(async (cb: any) => cb(mockCoreTx)),
    } as any);

    vi.spyOn(dbModule, 'getHealthPrisma').mockReturnValue({
      userHealthProfile: {
        findUnique: vi.fn().mockResolvedValue({ dailyCalorieGoal: 2000 }),
      },
      mealEntry: {
        findMany: vi.fn().mockImplementation(async () => currentMeals),
      },
      workoutEntry: {
        findMany: vi.fn().mockResolvedValue([]),
      },
    } as any);

    const resUnder = await syncHealthMetricsToGoals({
      userId: 'u1',
      date: '2026-12-02',
      sources: ['nutrition'],
    });

    expect(resUnder.synced).toBe(true);
    expect(resUnder.updatedDailyGoals).toBe(1);
    expect(resUnder.updatedLog?.goals[0].completed).toBe(true);
    expect(resUnder.updatedLog?.status).toBe('success');
    expect(resUnder.challengePoints).toBe(10);

    // Exceed calorie goal -> should revert diet goal to false
    currentGoalCompleted = true;
    currentMeals = [
      { date: '2026-12-02', calories: 600, proteinG: 40, carbG: 60, fatG: 15, fiberG: 5, sugarG: 5 },
      { date: '2026-12-02', calories: 1800, proteinG: 80, carbG: 150, fatG: 70, fiberG: 5, sugarG: 40 },
    ];

    const resOver = await syncHealthMetricsToGoals({
      userId: 'u1',
      date: '2026-12-02',
      sources: ['nutrition'],
    });
    expect(resOver.updatedDailyGoals).toBe(1);
    expect(resOver.updatedLog?.goals[0].completed).toBe(false);
  });

  it('reverses a custom max-meals goal immediately when the user exceeds its limit', async () => {
    let meals = [
      { date: '2026-12-02', calories: 500, proteinG: 20, carbG: 40, fatG: 10, fiberG: 3, sugarG: 2 },
      { date: '2026-12-02', calories: 600, proteinG: 25, carbG: 50, fatG: 15, fiberG: 4, sugarG: 3 },
    ];
    let goalValue = 0;
    let goalCompleted = false;
    let logStatus = 'pending';
    let challengePoints = 0;

    const dailyGoalUpdate = vi.fn(async ({ data }: any) => {
      goalValue = data.currentValue;
      goalCompleted = data.completed;
      return {};
    });
    const dailyLogUpdate = vi.fn(async ({ data }: any) => {
      logStatus = data.status;
      return {};
    });
    const challengeUpdate = vi.fn(async ({ data }: any) => {
      challengePoints = data.points;
      return {};
    });
    const freshGoal = () => ({
      id: 'goal-meals',
      title: 'Límite diario de ingestas',
      description: 'Control de comidas registradas en el día.',
      measurementType: 'count',
      targetValue: 2,
      targetUnit: 'comidas',
      completionOperator: 'lte',
      currentValue: goalValue,
      completed: goalCompleted,
    });

    const coreTx = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      dailyGoal: { update: dailyGoalUpdate },
      dailyLog: {
        findUnique: vi.fn(async () => ({
          id: 'log-meals',
          challengeId: 'challenge-meals',
          date: '2026-12-02',
          status: logStatus,
          challenge: { id: 'challenge-meals', points: challengePoints, streak: 0 },
          goals: [freshGoal()],
        })),
        findMany: vi.fn(async () => [{ date: '2026-12-02', status: logStatus }]),
        update: dailyLogUpdate,
      },
      challenge: { update: challengeUpdate },
    };

    vi.spyOn(dbModule, 'getCorePrisma').mockReturnValue({
      challenge: {
        update: vi.fn().mockResolvedValue({}),
        findFirst: vi.fn(async () => ({
          id: 'challenge-meals',
          userId: 'u1',
          difficulty: 'Custom',
          isActive: true,
          streak: 0,
          points: challengePoints,
          dailyLogs: [
            {
              id: 'log-meals',
              date: '2026-12-02',
              status: logStatus,
              goals: [freshGoal()],
            },
          ],
          periodGoals: [],
        })),
      },
      user: { findUnique: vi.fn().mockResolvedValue({ weight: 70 }) },
      sideQuest: { findMany: vi.fn().mockResolvedValue([]) },
      $transaction: vi.fn(async (callback: any) => callback(coreTx)),
    } as any);

    vi.spyOn(dbModule, 'getHealthPrisma').mockReturnValue({
      userHealthProfile: { findUnique: vi.fn().mockResolvedValue({ dailyCalorieGoal: 2000 }) },
      mealEntry: { findMany: vi.fn(async () => meals) },
      workoutEntry: { findMany: vi.fn().mockResolvedValue([]) },
    } as any);

    const withinLimit = await syncHealthMetricsToGoals({
      userId: 'u1',
      date: '2026-12-02',
      sources: ['nutrition'],
    });
    expect(withinLimit.updatedLog?.goals[0]).toMatchObject({ currentValue: 2, completed: true });
    expect(withinLimit.updatedLog?.status).toBe('success');

    meals = [...meals, { ...meals[0], calories: 450 }];
    const exceeded = await syncHealthMetricsToGoals({
      userId: 'u1',
      date: '2026-12-02',
      sources: ['nutrition'],
    });
    expect(exceeded.updatedLog?.goals[0]).toMatchObject({ currentValue: 3, completed: false });
    expect(exceeded.updatedLog?.status).toBe('fail');
    expect(exceeded.challengePoints).toBe(0);
  });

  it('syncHealthMetricsToGoals scopes weekly SideQuest workouts to the current week and updates outdoor steps quest', async () => {
    const mockUpsertLog = vi.fn().mockResolvedValue({});
    const mockTaskUpdate = vi.fn().mockResolvedValue({});
    const mockRunUpdate = vi.fn().mockResolvedValue({});
    const mockQuestUpdate = vi.fn().mockResolvedValue({});

    vi.spyOn(dbModule, 'getCorePrisma').mockReturnValue({
      challenge: { findFirst: vi.fn().mockResolvedValue(null) },
      user: { findUnique: vi.fn().mockResolvedValue({ weight: 70 }) },
      sideQuestTaskLog: { upsert: mockUpsertLog, deleteMany: vi.fn() },
      sideQuestTask: { update: mockTaskUpdate },
      sideQuestRun: { update: mockRunUpdate },
      sideQuest: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'sq-1',
            durationDays: 45,
            completionCount: 0,
            runs: [
              {
                id: 'run-1',
                runNumber: 1,
                startedAt: '2026-11-25T12:00:00.000Z',
                completed: false,
                tasks: [
                  {
                    id: 'task-steps',
                    title: 'Alcanzar 8.000 pasos',
                    description: 'Completa el objetivo antes de la medianoche.',
                    frequency: 'daily',
                    measurementType: 'numeric',
                    targetValue: 8000,
                    targetUnit: 'pasos',
                    logs: [],
                  },
                  {
                    id: 'task-weekly-km',
                    title: 'Correr 15 km por semana',
                    description: null,
                    frequency: 'weekly',
                    measurementType: 'numeric',
                    targetValue: 15,
                    targetUnit: 'km',
                    logs: [],
                  },
                ],
              },
            ],
          },
        ]),
        update: mockQuestUpdate,
      },
    } as any);

    // Date 2026-12-02 is day 8 (week 2, starting 2026-12-02).
    // Workout on 2026-11-26 (week 1) should NOT count toward week-2 weekly km!
    vi.spyOn(dbModule, 'getHealthPrisma').mockReturnValue({
      workoutEntry: {
        findMany: vi.fn().mockResolvedValue([
          {
            date: '2026-11-26',
            sport: 'running',
            durationMin: 60,
            distanceKm: 12,
            caloriesBurned: 650,
            environment: 'outdoor',
          },
          {
            date: '2026-12-02',
            sport: 'running',
            durationMin: 45,
            distanceKm: 6.5,
            caloriesBurned: 480,
            environment: 'outdoor',
          },
        ]),
      },
    } as any);

    const res = await syncWorkoutsToChallengeGoals({
      userId: 'u1',
      date: '2026-12-02',
      timezoneOffset: 180,
    });

    expect(res.synced).toBe(false);
    expect(res.reason).toBe('no_challenge');

    const dynamicRes = await syncHealthMetricsToGoals({
      userId: 'u1',
      date: '2026-12-02',
      timezoneOffset: 180,
      sources: ['workout'],
    });

    expect(dynamicRes.synced).toBe(true);
    expect(dynamicRes.updatedQuestsCount).toBe(1);
    // 6.5 km running * 1250 = 8125 steps (>= 8000) -> completed today!
    expect(mockUpsertLog).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { taskId_periodKey: { taskId: 'task-steps', periodKey: '2026-12-02' } },
        create: expect.objectContaining({ value: 8125 }),
      })
    );
    // Week 2 km should be 6.5 km (NOT 12 + 6.5 = 18.5 km from week 1)
    expect(mockUpsertLog).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { taskId_periodKey: { taskId: 'task-weekly-km', periodKey: 'week-2' } },
        create: expect.objectContaining({ value: 6.5 }),
      })
    );
  });

  it('useHealthStore propagates goalSync from logMealOptimistic to ChallengeStore and refreshes QuestStore', async () => {
    useChallengeStore.setState({
      isActive: true,
      points: 0,
      streak: 0,
      logs: {
        '2026-12-02': {
          date: '2026-12-02',
          status: 'pending',
          goals: [
            {
              id: 'g-diet',
              title: 'Dieta Estricta',
              completed: false,
              currentValue: 0,
            },
          ],
        },
      },
    });

    const fetchQuestsSpy = vi
      .spyOn(useQuestStore.getState(), 'fetchQuests')
      .mockResolvedValue();

    vi.spyOn(healthService, 'logMeal').mockResolvedValue({
      id: 'meal-1',
      goalSync: {
        synced: true,
        date: '2026-12-02',
        updatedQuestsCount: 1,
        challengePoints: 10,
        challengeStreak: 1,
        updatedLog: {
          id: 'log-1',
          date: '2026-12-02',
          status: 'success',
          goals: [
            {
              id: 'g-diet',
              title: 'Dieta Estricta',
              completed: true,
              currentValue: 1,
            },
          ],
        },
      },
    });

    await useHealthStore.getState().logMealOptimistic({
      date: '2026-12-02',
      mealType: 'lunch',
      name: 'Pollo con arroz',
      calories: 550,
      proteinG: 45,
      carbG: 50,
      fatG: 12,
    });

    const ch = useChallengeStore.getState();
    expect(ch.logs['2026-12-02'].goals[0].completed).toBe(true);
    expect(ch.logs['2026-12-02'].status).toBe('success');
    expect(ch.points).toBe(10);
    expect(fetchQuestsSpy).toHaveBeenCalledTimes(1);
  });

  it('syncSideQuestActionToChallenge awards +5/+25 pts and completes Hard 8000-step outdoor goal', async () => {
    const mockGoalUpdate = vi.fn().mockResolvedValue({});
    const mockLogUpdate = vi.fn().mockResolvedValue({});
    const mockChallengeUpdate = vi.fn().mockResolvedValue({});

    const mockTx = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      dailyGoal: { update: mockGoalUpdate },
      dailyLog: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'log-h1',
          challengeId: 'ch-hard',
          date: '2026-12-02',
          status: 'pending',
          challenge: { id: 'ch-hard', points: 0, streak: 0 },
          goals: [
            {
              id: 'g-1',
              title: 'Primer Entrenamiento',
              description: '45 minutos de actividad física.',
              icon: 'dumbbell',
              measurementType: 'boolean',
              targetValue: 1,
              targetUnit: null,
              currentValue: 1,
              completed: true,
            },
            {
              id: 'g-2',
              title: 'Segundo Entrenamiento',
              description: '45 minutos, debe ser al aire libre (O cumplir al menos 8000 pasos).',
              icon: 'sun',
              measurementType: 'boolean',
              targetValue: 1,
              targetUnit: null,
              currentValue: 0,
              completed: false,
            },
          ],
        }),
        findMany: vi.fn().mockResolvedValue([{ date: '2026-12-02', status: 'success' }]),
        update: mockLogUpdate,
      },
      challenge: { update: mockChallengeUpdate },
    };

    vi.spyOn(dbModule, 'getCorePrisma').mockReturnValue({
      challenge: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'ch-hard',
          userId: 'u1',
          isActive: true,
          points: 0,
          streak: 0,
          dailyLogs: [
            {
              id: 'log-h1',
              date: '2026-12-02',
              status: 'pending',
              goals: [],
            },
          ],
        }),
      },
      $transaction: vi.fn(async (cb: any) => cb(mockTx)),
    } as any);

    const res = await syncSideQuestActionToChallenge({
      userId: 'u1',
      date: '2026-12-02',
      todayStr: '2026-12-02',
      dayBonusDelta: SIDE_QUEST_DAY_BONUS_POINTS,
      runBonusDelta: SIDE_QUEST_RUN_BONUS_POINTS,
      task: {
        title: 'Alcanzar 8.000 pasos',
        description: 'Completa el objetivo antes de la medianoche.',
        targetUnit: 'pasos',
        value: 8000,
        completed: true,
      },
    });

    expect(res.synced).toBe(true);
    expect(res.updatedLog?.goals.find((g: any) => g.id === 'g-2')?.completed).toBe(true);
    expect(res.updatedLog?.status).toBe('success');
    // +5 day bonus + 25 run bonus + 10 daily log success = 40 pts
    expect(res.challengePoints).toBe(40);
  });

  it('useQuestStore.toggleTask applies returned goalSync to ChallengeStore without storing goalSync on quest', async () => {
    useChallengeStore.setState({
      isActive: true,
      points: 0,
      streak: 0,
      logs: {
        '2026-12-02': {
          date: '2026-12-02',
          status: 'pending',
          goals: [
            { id: 'g-2', title: 'Segundo Entrenamiento', completed: false, currentValue: 0 },
          ],
        },
      },
    });

    useQuestStore.setState({
      quests: [
        {
          id: 'q-steps',
          userId: 'u1',
          title: 'Caminante Constante (8K Steps)',
          description: null,
          difficulty: 'Medium',
          durationDays: 45,
          icon: 'footprints',
          startedAt: '2026-12-02T10:00:00.000Z',
          progress: 0,
          completed: false,
          todayCompleted: false,
          completionCount: 0,
          currentRun: {
            id: 'r-1',
            runNumber: 1,
            startedAt: '2026-12-02T10:00:00.000Z',
            completedAt: null,
            completed: false,
            tasks: [
              {
                id: 't-steps',
                title: 'Alcanzar 8.000 pasos',
                description: null,
                icon: 'footprints',
                order: 0,
                frequency: 'daily',
                measurementType: 'numeric',
                targetValue: 8000,
                targetUnit: 'pasos',
                completed: false,
                completedAt: null,
                currentValue: 0,
                periodTarget: 8000,
                periodKey: '2026-12-02',
              },
            ],
          },
        },
      ],
    });

    vi.spyOn(apiClientMod, 'apiClient').mockResolvedValue({
      ...useQuestStore.getState().quests[0],
      progress: 1,
      todayCompleted: true,
      goalSync: {
        synced: true,
        date: '2026-12-02',
        challengePoints: 5,
        challengeStreak: 0,
        updatedLog: {
          id: 'log-1',
          date: '2026-12-02',
          status: 'pending',
          goals: [
            { id: 'g-2', title: 'Segundo Entrenamiento', completed: true, currentValue: 1 },
          ],
        },
      },
    });

    await useQuestStore.getState().toggleTask('q-steps', 't-steps', 'set', { value: 8000, date: '2026-12-02' });

    const savedQuest = useQuestStore.getState().quests[0] as any;
    expect(savedQuest.goalSync).toBeUndefined();
    expect(useChallengeStore.getState().points).toBe(5);
    expect(useChallengeStore.getState().logs['2026-12-02'].goals[0].completed).toBe(true);
  });

  it('dynamicGoalSync marks "Registrar el total de pasos" completed when a walking/running workout has steps', async () => {
    const mockUpsertLog = vi.fn().mockResolvedValue({});
    const mockTaskUpdate = vi.fn().mockResolvedValue({});

    vi.spyOn(dbModule, 'getCorePrisma').mockReturnValue({
      challenge: { findFirst: vi.fn().mockResolvedValue(null) },
      user: { findUnique: vi.fn().mockResolvedValue({ weight: 70 }) },
      sideQuestTaskLog: { upsert: mockUpsertLog, deleteMany: vi.fn() },
      sideQuestTask: { update: mockTaskUpdate },
      sideQuestRun: { update: vi.fn().mockResolvedValue({}) },
      sideQuest: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'sq-steps',
            durationDays: 45,
            completionCount: 0,
            runs: [
              {
                id: 'r1',
                runNumber: 1,
                startedAt: '2026-12-02T10:00:00.000Z',
                completed: false,
                tasks: [
                  {
                    id: 't-log-steps',
                    title: 'Registrar el total de pasos',
                    description: 'Usa tu teléfono, reloj o aplicación de actividad.',
                    frequency: 'daily',
                    measurementType: 'boolean',
                    targetValue: null,
                    targetUnit: 'pasos',
                    logs: [],
                  },
                ],
              },
            ],
          },
        ]),
        update: vi.fn().mockResolvedValue({}),
      },
    } as any);

    vi.spyOn(dbModule, 'getHealthPrisma').mockReturnValue({
      workoutEntry: {
        findMany: vi.fn().mockResolvedValue([
          {
            date: '2026-12-02',
            sport: 'walking',
            durationMin: 20,
            distanceKm: 1.8,
            caloriesBurned: 90,
            environment: 'outdoor',
          },
        ]),
      },
    } as any);

    const res = await syncHealthMetricsToGoals({
      userId: 'u1',
      date: '2026-12-02',
      timezoneOffset: 180,
      sources: ['workout'],
    });

    expect(res.updatedSideQuestTasks).toBe(1);
    expect(mockTaskUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 't-log-steps' },
        data: expect.objectContaining({ completed: true }),
      })
    );
  });

  it('dynamicGoalSync preserves manual Caminante Constante steps and bonus points when logging indoor gym strength workout', async () => {
    const mockDeleteMany = vi.fn().mockResolvedValue({});
    const mockUpsertLog = vi.fn().mockResolvedValue({});
    const mockChallengeUpdate = vi.fn().mockResolvedValue({});

    vi.spyOn(dbModule, 'getCorePrisma').mockReturnValue({
      challenge: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'ch-1',
          userId: 'u1',
          points: 5,
          streak: 0,
          dailyLogs: [],
          periodGoals: [],
        }),
        update: mockChallengeUpdate,
      },
      user: { findUnique: vi.fn().mockResolvedValue({ weight: 70 }) },
      sideQuestTaskLog: { upsert: mockUpsertLog, deleteMany: mockDeleteMany },
      sideQuestTask: { update: vi.fn().mockResolvedValue({}) },
      sideQuestRun: { update: vi.fn().mockResolvedValue({}) },
      sideQuest: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'sq-steps',
            durationDays: 45,
            completionCount: 0,
            runs: [
              {
                id: 'r1',
                runNumber: 1,
                startedAt: '2026-12-02T10:00:00.000Z',
                completed: false,
                tasks: [
                  {
                    id: 't-steps',
                    title: 'Caminar o correr 8000 pasos',
                    description: 'Alcanzar 8000 pasos en el día.',
                    frequency: 'daily',
                    measurementType: 'numeric',
                    targetValue: 8000,
                    targetUnit: 'pasos',
                    completed: true,
                    logs: [{ id: 'l1', taskId: 't-steps', periodKey: '2026-12-02', value: 8000 }],
                  },
                  {
                    id: 't-log-steps',
                    title: 'Registrar el total de pasos',
                    description: 'Usa tu teléfono, reloj o aplicación de actividad.',
                    frequency: 'daily',
                    measurementType: 'boolean',
                    targetValue: null,
                    targetUnit: 'pasos',
                    completed: true,
                    logs: [{ id: 'l2', taskId: 't-log-steps', periodKey: '2026-12-02', value: 1 }],
                  },
                ],
              },
            ],
          },
        ]),
        update: vi.fn().mockResolvedValue({}),
      },
    } as any);

    vi.spyOn(dbModule, 'getHealthPrisma').mockReturnValue({
      workoutEntry: {
        findMany: vi.fn().mockResolvedValue([
          {
            date: '2026-12-02',
            sport: 'strength',
            durationMin: 45,
            distanceKm: null,
            caloriesBurned: 210,
            environment: 'gym',
          },
        ]),
      },
    } as any);

    const res = await syncHealthMetricsToGoals({
      userId: 'u1',
      date: '2026-12-02',
      timezoneOffset: 180,
      sources: ['workout'],
    });

    expect(res.updatedSideQuestTasks).toBe(0);
    expect(res.updatedQuestsCount).toBe(0);
    expect(mockDeleteMany).not.toHaveBeenCalled();
    expect(mockUpsertLog).not.toHaveBeenCalled();
    expect(mockChallengeUpdate).not.toHaveBeenCalled();
  });

  it('keeps inverse (lte / upper-bound) daily, period, and side-quest tasks completed at day start (0 <= target) and reverts when exceeded', async () => {
    let currentMeals: any[] = [];
    let dailyCompleted = false;
    let periodStatus = 'pending';
    let questTaskCompleted = false;

    const mockDailyGoalUpdate = vi.fn(async ({ data }: any) => {
      dailyCompleted = data.completed;
      return {};
    });
    const mockPeriodUpdate = vi.fn(async ({ data }: any) => {
      periodStatus = data.status;
      return { id: 'pg-kcal', currentValue: data.currentValue, status: data.status };
    });
    const mockQuestTaskUpdate = vi.fn(async ({ data }: any) => {
      questTaskCompleted = data.completed;
      return {};
    });

    const coreTx = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      dailyGoal: { update: mockDailyGoalUpdate },
      dailyLog: {
        findUnique: vi.fn(async () => ({
          id: 'log-lte',
          challengeId: 'ch-lte',
          date: '2026-12-02',
          status: 'pending',
          challenge: { id: 'ch-lte', points: 0, streak: 0 },
          goals: [
            {
              id: 'g-max-kcal',
              title: 'Máximo 2000 kcal',
              description: null,
              measurementType: 'numeric',
              targetValue: 2000,
              targetUnit: 'kcal',
              completionOperator: 'gte',
              currentValue: 0,
              completed: dailyCompleted,
            },
          ],
        })),
        findMany: vi.fn(async () => [{ date: '2026-12-02', status: dailyCompleted ? 'success' : 'pending' }]),
        update: vi.fn().mockResolvedValue({}),
      },
      periodGoalProgress: { update: mockPeriodUpdate },
      challenge: { update: vi.fn().mockResolvedValue({}) },
    };

    vi.spyOn(dbModule, 'getCorePrisma').mockReturnValue({
      challenge: {
        update: vi.fn().mockResolvedValue({}),
        findFirst: vi.fn(async () => ({
          id: 'ch-lte',
          userId: 'u1',
          difficulty: 'Custom',
          isActive: true,
          streak: 0,
          points: 0,
          dailyLogs: [
            {
              id: 'log-lte',
              date: '2026-12-02',
              status: 'pending',
              goals: [
                {
                  id: 'g-max-kcal',
                  title: 'Máximo 2000 kcal',
                  description: null,
                  measurementType: 'numeric',
                  targetValue: 2000,
                  targetUnit: 'kcal',
                  completionOperator: 'gte',
                  currentValue: 0,
                  completed: dailyCompleted,
                },
              ],
            },
          ],
          periodGoals: [
            {
              id: 'pg-kcal',
              title: 'Máximo 14000 kcal semanales',
              description: null,
              cadence: 'weekly',
              measurementType: 'numeric',
              targetValue: 14000,
              targetUnit: 'kcal',
              completionOperator: 'gte',
              currentValue: 0,
              status: periodStatus,
              startDate: '2026-12-01',
              endDate: '2026-12-07',
            },
          ],
        })),
      },
      user: { findUnique: vi.fn().mockResolvedValue({ weight: 70 }) },
      sideQuestTaskLog: { upsert: vi.fn().mockResolvedValue({}), deleteMany: vi.fn().mockResolvedValue({}) },
      sideQuestTask: { update: mockQuestTaskUpdate },
      sideQuestRun: { update: vi.fn().mockResolvedValue({}) },
      sideQuest: {
        findMany: vi.fn(async () => [
          {
            id: 'sq-lte',
            durationDays: 7,
            completionCount: 0,
            runs: [
              {
                id: 'run-lte',
                runNumber: 1,
                startedAt: '2026-12-02T12:00:00.000Z',
                completed: false,
                tasks: [
                  {
                    id: 'sqt-meals',
                    title: 'Máximo 2 comidas al día',
                    description: 'Registrar como máximo 2 comidas',
                    frequency: 'daily',
                    measurementType: 'count',
                    targetValue: 2,
                    targetUnit: 'comidas',
                    completionOperator: 'lte',
                    completed: questTaskCompleted,
                    logs: [],
                  },
                ],
              },
            ],
          },
        ]),
        update: vi.fn().mockResolvedValue({}),
      },
      $transaction: vi.fn(async (cb: any) => cb(coreTx)),
    } as any);

    vi.spyOn(dbModule, 'getHealthPrisma').mockReturnValue({
      userHealthProfile: { findUnique: vi.fn().mockResolvedValue({ dailyCalorieGoal: 2000 }) },
      mealEntry: { findMany: vi.fn(async () => currentMeals) },
      workoutEntry: { findMany: vi.fn().mockResolvedValue([]) },
    } as any);

    // Day start (0 meals, 0 kcal): all inverse tasks should be completed
    await syncHealthMetricsToGoals({
      userId: 'u1',
      date: '2026-12-02',
      sources: ['nutrition'],
    });
    expect(dailyCompleted).toBe(true);
    expect(periodStatus).toBe('success');
    expect(questTaskCompleted).toBe(true);

    // Exceed limit (3 meals, 2500 kcal on day -> 3 > 2 meals, 2500 > 2000 daily kcal)
    currentMeals = [
      { date: '2026-12-02', calories: 900, proteinG: 30, carbG: 80, fatG: 30, fiberG: 5, sugarG: 5 },
      { date: '2026-12-02', calories: 900, proteinG: 30, carbG: 80, fatG: 30, fiberG: 5, sugarG: 5 },
      { date: '2026-12-02', calories: 700, proteinG: 20, carbG: 70, fatG: 25, fiberG: 4, sugarG: 5 },
    ];
    await syncHealthMetricsToGoals({
      userId: 'u1',
      date: '2026-12-02',
      sources: ['nutrition'],
    });
    expect(dailyCompleted).toBe(false);
    expect(questTaskCompleted).toBe(false);
  });

  it('useHealthStore.logStepsOptimistic & updateStepGoal sync ChallengeStore, QuestStore, and active plan step target bidirectionally', async () => {
    const updateCustomGoalsSpy = vi.fn().mockResolvedValue(undefined);
    useChallengeStore.setState({
      isActive: true,
      points: 0,
      streak: 0,
      customGoalsTemplate: [
        {
          id: 'tpl-steps',
          title: 'Caminar 8.000 pasos',
          cadence: 'daily',
          measurementType: 'numeric',
          targetValue: 8000,
          targetUnit: 'pasos',
          metricSource: 'workout_steps',
          sportFilter: 'walking',
        },
      ],
      logs: {
        '2026-12-02': {
          date: '2026-12-02',
          status: 'pending',
          goals: [
            {
              id: 'g-steps',
              title: 'Caminar 8.000 pasos',
              completed: false,
              currentValue: 0,
              measurementType: 'numeric',
              targetValue: 8000,
              targetUnit: 'pasos',
            },
          ],
        },
      },
      updateCustomGoals: updateCustomGoalsSpy,
    } as any);

    const fetchQuestsSpy = vi
      .spyOn(useQuestStore.getState(), 'fetchQuests')
      .mockResolvedValue();

    vi.spyOn(healthService, 'logSteps').mockResolvedValue({
      date: '2026-12-02',
      stepGoal: 8000,
      source: 'manual',
      manualSteps: 8500,
      workoutSteps: 0,
      effectiveSteps: 8500,
      extraSteps: 8500,
      extraStepCalories: 340,
      goalSync: {
        synced: true,
        date: '2026-12-02',
        updatedQuestsCount: 1,
        challengePoints: 10,
        challengeStreak: 1,
        updatedLog: {
          id: 'log-steps',
          date: '2026-12-02',
          status: 'success',
          goals: [
            {
              id: 'g-steps',
              title: 'Caminar 8.000 pasos',
              completed: true,
              currentValue: 8500,
            },
          ],
        },
      },
    } as any);

    await useHealthStore.getState().logStepsOptimistic({
      date: '2026-12-02',
      steps: 8500,
      mode: 'set',
    });

    expect(useHealthStore.getState().dailyStatsByDate['2026-12-02'].steps).toBe(8500);
    expect(useChallengeStore.getState().logs['2026-12-02'].goals[0].completed).toBe(true);
    expect(useChallengeStore.getState().points).toBe(10);
    expect(fetchQuestsSpy).toHaveBeenCalledTimes(1);

    vi.spyOn(healthService, 'updateStepGoal').mockResolvedValue({ dailyStepGoal: 10000 });
    await useHealthStore.getState().updateStepGoal(10000);

    expect(useHealthStore.getState().dailyStatsByDate['2026-12-02'].stepGoal).toBe(10000);
    expect(updateCustomGoalsSpy).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          targetValue: 10000,
          title: 'Caminar 10.000 pasos',
        }),
      ])
    );

    vi.spyOn(healthService, 'updateStepGoal').mockResolvedValue({ dailyStepGoal: 12000 });
    await useHealthStore.getState().syncStepGoalFromPlan(12000);
    expect(useHealthStore.getState().dailyStatsByDate['2026-12-02'].stepGoal).toBe(12000);
  });

  it('useChallengeStore.logDailyGoalProgress & useQuestStore.toggleTask reactively update HealthStore steps (optimistic + stepsSync + rollback)', async () => {
    const { logService } = await import('@/lib/api/logs');
    const { apiClient } = await import('@/lib/api/client');

    useHealthStore.setState({
      dailyStatsByDate: {
        '2026-12-07': {
          date: '2026-12-07',
          consumed: 1500,
          burned: 200,
          netBalance: 1300,
          dailyGoal: 2000,
          remainingToGoal: 500,
          macros: { proteinG: 80, carbG: 150, fatG: 50, goals: { proteinG: 150, carbG: 200, fatG: 65 } },
          workoutsCount: 1,
          totalWorkoutMin: 30,
          steps: 0,
          manualSteps: 0,
          workoutSteps: 0,
          stepGoal: 10000,
          stepCalories: 0,
          workoutCalories: 200,
          meals: [],
        },
      },
    } as any);

    useChallengeStore.setState({
      isActive: true,
      streak: 0,
      points: 0,
      customGoalsTemplate: [],
      logs: {
        '2026-12-07': {
          date: '2026-12-07',
          status: 'pending',
          goals: [
            {
              id: 'g-pasos',
              title: '10.000 pasos diarios',
              description: 'Alcanzar al menos 10.000 pasos en el día',
              cadence: 'daily',
              measurementType: 'numeric',
              targetValue: 10000,
              targetUnit: 'pasos',
              completed: false,
              currentValue: 0,
            },
          ],
        },
      },
    } as any);

    let resolveGoalReq!: (v: any) => void;
    vi.spyOn(logService, 'updateGoalStatus').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveGoalReq = resolve;
        }) as any
    );

    const pendingGoalPromise = useChallengeStore
      .getState()
      .logDailyGoalProgress('2026-12-07', 'g-pasos', { completed: true });

    // Frame 0 optimistic update on HealthStore before server responds
    expect(useHealthStore.getState().dailyStatsByDate['2026-12-07'].steps).toBe(10000);
    expect(useHealthStore.getState().dailyStatsByDate['2026-12-07'].manualSteps).toBe(10000);

    resolveGoalReq({
      date: '2026-12-07',
      status: 'success',
      goals: [
        {
          id: 'g-pasos',
          title: '10.000 pasos diarios',
          completed: true,
          currentValue: 10000,
        },
      ],
      challengeStreak: 1,
      challengePoints: 10,
      stepsSync: {
        date: '2026-12-07',
        stepGoal: 10000,
        manualSteps: 10000,
        workoutSteps: 0,
        effectiveSteps: 10000,
        extraStepCalories: 400,
      },
    });
    await pendingGoalPromise;

    expect(useHealthStore.getState().dailyStatsByDate['2026-12-07'].steps).toBe(10000);
    expect(useHealthStore.getState().dailyStatsByDate['2026-12-07'].stepCalories).toBe(400);
    expect(useHealthStore.getState().dailyStatsByDate['2026-12-07'].burned).toBe(600);

    // Error rollback: reverting failed toggle restores previous HealthStore steps
    vi.spyOn(logService, 'updateGoalStatus').mockRejectedValueOnce(new Error('network fail'));
    await expect(
      useChallengeStore
        .getState()
        .logDailyGoalProgress('2026-12-07', 'g-pasos', { completed: false })
    ).rejects.toThrow('network fail');
    expect(useHealthStore.getState().dailyStatsByDate['2026-12-07'].steps).toBe(10000);

    // SideQuest daily steps task -> HealthStore reactive sync
    useQuestStore.setState({
      quests: [
        {
          id: 'q-daily-steps',
          userId: 'u-1',
          title: 'Pasos diarios',
          description: null,
          difficulty: 'Easy',
          durationDays: 7,
          icon: null,
          startedAt: '2026-12-07T00:00:00.000Z',
          progress: 0,
          completed: false,
          completionCount: 0,
          currentRun: {
            id: 'r-1',
            runNumber: 1,
            startedAt: '2026-12-07T00:00:00.000Z',
            completedAt: null,
            completed: false,
            tasks: [
              {
                id: 't-daily-steps',
                title: '10.000 pasos diarios',
                description: null,
                icon: null,
                order: 0,
                frequency: 'daily',
                measurementType: 'numeric',
                targetValue: 10000,
                targetUnit: 'pasos',
                completed: false,
                completedAt: null,
                currentValue: 0,
              },
            ],
          },
        },
      ],
    } as any);

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        id: 'q-daily-steps',
        userId: 'u-1',
        title: 'Pasos diarios',
        description: null,
        difficulty: 'Easy',
        durationDays: 7,
        icon: null,
        startedAt: '2026-12-07T00:00:00.000Z',
        progress: 0,
        completed: false,
        completionCount: 0,
        currentRun: null,
        stepsSync: {
          date: '2026-12-07',
          stepGoal: 10000,
          manualSteps: 5000,
          workoutSteps: 0,
          effectiveSteps: 5000,
          extraStepCalories: 200,
        },
      }),
    } as any);

    await useQuestStore
      .getState()
      .toggleTask('q-daily-steps', 't-daily-steps', 'set', { value: 5000, date: '2026-12-07' });

    expect(useHealthStore.getState().dailyStatsByDate['2026-12-07'].steps).toBe(5000);
    expect(useHealthStore.getState().dailyStatsByDate['2026-12-07'].stepCalories).toBe(200);
    fetchSpy.mockRestore();
  });

  it('useHealthStore.logStepsOptimistic updates ChallengeStore & QuestStore optimistically at Frame 0', async () => {
    useHealthStore.setState({
      dailyStatsByDate: {
        '2026-12-07': {
          date: '2026-12-07',
          consumed: 0,
          burned: 0,
          netBalance: 0,
          dailyGoal: 2000,
          remainingToGoal: 2000,
          macros: { proteinG: 0, carbG: 0, fatG: 0, goals: { proteinG: 150, carbG: 200, fatG: 65 } },
          workoutsCount: 0,
          totalWorkoutMin: 0,
          steps: 0,
          manualSteps: 0,
          workoutSteps: 0,
          stepGoal: 10000,
          stepCalories: 0,
          workoutCalories: 0,
          meals: [],
        },
      },
    } as any);

    useChallengeStore.setState({
      isActive: true,
      logs: {
        '2026-12-07': {
          date: '2026-12-07',
          status: 'pending',
          goals: [
            {
              id: 'g-pasos',
              title: '10.000 pasos diarios',
              cadence: 'daily',
              measurementType: 'numeric',
              targetValue: 10000,
              targetUnit: 'pasos',
              completed: false,
              currentValue: 0,
            },
          ],
        },
      },
    } as any);

    let resolveSteps!: (v: any) => void;
    vi.spyOn(healthService, 'logSteps').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveSteps = resolve;
        }) as any
    );

    const pending = useHealthStore.getState().logStepsOptimistic({
      date: '2026-12-07',
      steps: 1000,
      mode: 'add',
    });

    // Frame 0 optimistic update in ChallengeStore before API resolves
    expect(useChallengeStore.getState().logs['2026-12-07'].goals[0].currentValue).toBe(1000);
    expect(useChallengeStore.getState().logs['2026-12-07'].goals[0].completed).toBe(false);

    resolveSteps({
      date: '2026-12-07',
      stepGoal: 10000,
      source: 'manual',
      manualSteps: 1000,
      workoutSteps: 0,
      effectiveSteps: 1000,
      extraSteps: 1000,
      extraStepCalories: 40,
      goalSync: null,
    });
    await pending;
  });
});
