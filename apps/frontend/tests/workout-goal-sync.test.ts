import { describe, expect, it, vi } from 'vitest';
import {
  classifyExerciseGoal,
  computeDailyWorkoutGoalUpdates,
  isDietComplianceGoal,
  resolveEffectiveEnvironment,
  type ExerciseGoalCandidate,
  type WorkoutForSync,
} from '../lib/utils/workoutGoalMatcher';
import {
  getTodayStringForUser,
  syncWorkoutsToChallengeGoals,
} from '../lib/server/utils/workoutGoalSync';

describe('workoutGoalMatcher — entorno, acumulación y override', () => {
  const hardGoals: ExerciseGoalCandidate[] = [
    {
      id: 'goal-diet',
      title: 'Dieta Estricta',
      description: 'Seguir una dieta sin comidas trampa ni alcohol.',
      icon: 'utensils',
      measurementType: 'boolean',
      targetValue: 1,
      currentValue: 0,
      completed: false,
    },
    {
      id: 'goal-1',
      title: 'Primer Entrenamiento',
      description: '45 minutos de actividad física.',
      icon: 'dumbbell',
      measurementType: 'boolean',
      targetValue: 1,
      currentValue: 0,
      completed: false,
    },
    {
      id: 'goal-2',
      title: 'Segundo Entrenamiento',
      description: '45 minutos, debe ser al aire libre (O cumplir al menos 8000 pasos).',
      icon: 'sun',
      measurementType: 'boolean',
      targetValue: 1,
      currentValue: 0,
      completed: false,
    },
  ];

  it('clasifica home y gym como indoor, y outdoor como outdoor', () => {
    expect(resolveEffectiveEnvironment('strength', 'home')).toBe('indoor');
    expect(resolveEffectiveEnvironment('strength', 'gym')).toBe('indoor');
    expect(resolveEffectiveEnvironment('running', 'outdoor')).toBe('outdoor');
    expect(resolveEffectiveEnvironment('strength', 'outdoor')).toBe('outdoor');
  });

  it('no confunde metas de dieta, lectura o agua con metas de ejercicio', () => {
    expect(
      classifyExerciseGoal({ title: 'Dieta Estricta', icon: 'utensils' }).isExerciseGoal
    ).toBe(false);
    expect(
      classifyExerciseGoal({ title: 'Agua (3.7L)', icon: 'droplet' }).isExerciseGoal
    ).toBe(false);
    expect(
      classifyExerciseGoal({ title: 'Lectura (10 págs)', icon: 'book' }).isExerciseGoal
    ).toBe(false);
  });

  it('acumula múltiples sesiones indoor (en casa + gimnasio) hasta completar 45 min', () => {
    const partialWorkouts: WorkoutForSync[] = [
      { id: 'w1', sport: 'yoga', durationMin: 20, environment: 'home' },
    ];
    expect(computeDailyWorkoutGoalUpdates(partialWorkouts, hardGoals)).toEqual([]);

    const accumulatedWorkouts: WorkoutForSync[] = [
      { id: 'w1', sport: 'yoga', durationMin: 20, environment: 'home' },
      { id: 'w2', sport: 'strength', durationMin: 25, environment: 'gym' },
    ];
    const updates = computeDailyWorkoutGoalUpdates(accumulatedWorkouts, hardGoals);
    expect(updates).toEqual([
      {
        goalId: 'goal-1',
        title: 'Primer Entrenamiento',
        completed: true,
        currentValue: 1,
        accumulatedMinutes: 45,
        requiredMinutes: 45,
      },
    ]);
  });

  it('asigna entrenamientos al aire libre al Segundo Entrenamiento automáticamente', () => {
    const workouts: WorkoutForSync[] = [
      { id: 'w1', sport: 'running', durationMin: 45, environment: 'outdoor' },
    ];
    const updates = computeDailyWorkoutGoalUpdates(workouts, hardGoals);
    expect(updates).toEqual([
      {
        goalId: 'goal-2',
        title: 'Segundo Entrenamiento',
        completed: true,
        currentValue: 1,
        accumulatedMinutes: 45,
        requiredMinutes: 45,
      },
    ]);
  });

  it('respeta el override manual (linkedGoalId) aunque el entorno sea distinto', () => {
    const workouts: WorkoutForSync[] = [
      {
        id: 'w1',
        sport: 'strength',
        durationMin: 45,
        environment: 'home',
        linkedGoalId: 'goal-2',
      },
    ];
    const updates = computeDailyWorkoutGoalUpdates(workouts, hardGoals);
    expect(updates).toEqual([
      {
        goalId: 'goal-2',
        title: 'Segundo Entrenamiento',
        completed: true,
        currentValue: 1,
        accumulatedMinutes: 45,
        requiredMinutes: 45,
      },
    ]);
  });

  it('revierte una meta completada si se borra o reduce el entrenamiento del día', () => {
    const completedGoals = hardGoals.map((g) =>
      g.id === 'goal-1' ? { ...g, completed: true, currentValue: 1 } : g
    );
    const afterDelete: WorkoutForSync[] = [
      { id: 'w1', sport: 'yoga', durationMin: 20, environment: 'home' },
    ];
    const updates = computeDailyWorkoutGoalUpdates(afterDelete, completedGoals);
    expect(updates).toEqual([
      {
        goalId: 'goal-1',
        title: 'Primer Entrenamiento',
        completed: false,
        currentValue: 0,
        accumulatedMinutes: 20,
        requiredMinutes: 45,
      },
    ]);
  });

  it('actualiza metas numéricas en minutos dinámicamente', () => {
    const numericGoals: ExerciseGoalCandidate[] = [
      {
        id: 'goal-min',
        title: 'Ejercicio en casa',
        description: 'Acumular 60 minutos diarios',
        icon: 'dumbbell',
        measurementType: 'numeric',
        targetValue: 60,
        targetUnit: 'min',
        currentValue: 0,
        completed: false,
      },
    ];
    const updates = computeDailyWorkoutGoalUpdates(
      [{ id: 'w1', sport: 'strength', durationMin: 35, environment: 'home' }],
      numericGoals
    );
    expect(updates).toEqual([
      {
        goalId: 'goal-min',
        title: 'Ejercicio en casa',
        completed: false,
        currentValue: 35,
        accumulatedMinutes: 35,
        requiredMinutes: 60,
      },
    ]);
  });

  it('cumple Segundo Entrenamiento con 35 min de carrera si supera 8000 pasos estimados', () => {
    const updates = computeDailyWorkoutGoalUpdates(
      [{ id: 'w-run', sport: 'running', durationMin: 35, distanceKm: 6.5, environment: 'outdoor' }],
      hardGoals
    );
    expect(updates).toEqual([
      {
        goalId: 'goal-2',
        title: 'Segundo Entrenamiento',
        completed: true,
        currentValue: 1,
        accumulatedMinutes: 35,
        requiredMinutes: 45,
      },
    ]);
  });

  it('no sobreescribe metas numéricas basadas en distancia o pasos (km / pasos)', () => {
    const distanceAndStepsGoals: ExerciseGoalCandidate[] = [
      {
        id: 'goal-km',
        title: 'Correr 5 km diarios',
        description: null,
        icon: 'footprints',
        measurementType: 'numeric',
        targetValue: 5,
        targetUnit: 'km',
        currentValue: 0,
        completed: false,
      },
      {
        id: 'goal-steps',
        title: 'Alcanzar 8.000 pasos',
        description: null,
        icon: 'footprints',
        measurementType: 'numeric',
        targetValue: 8000,
        targetUnit: 'pasos',
        currentValue: 0,
        completed: false,
      },
    ];

    expect(classifyExerciseGoal(distanceAndStepsGoals[0]).isExerciseGoal).toBe(false);
    expect(classifyExerciseGoal(distanceAndStepsGoals[1]).isExerciseGoal).toBe(false);
    expect(
      computeDailyWorkoutGoalUpdates(
        [{ id: 'w1', sport: 'running', durationMin: 45, environment: 'outdoor' }],
        distanceAndStepsGoals
      )
    ).toEqual([]);
  });

  it('identifica correctamente metas booleanas de dieta sin falsos positivos', () => {
    expect(isDietComplianceGoal({ title: 'Comer Saludable', icon: 'utensils', measurementType: 'boolean' })).toBe(true);
    expect(isDietComplianceGoal({ title: 'Dieta Saludable', icon: 'utensils', measurementType: 'boolean' })).toBe(true);
    expect(isDietComplianceGoal({ title: 'Dieta Estricta', icon: 'utensils', measurementType: 'boolean' })).toBe(true);
    expect(isDietComplianceGoal({ title: 'Consumir 150g de proteína', icon: 'utensils', measurementType: 'numeric' })).toBe(false);
    expect(isDietComplianceGoal({ title: 'Agua (3.7L)', icon: 'droplet', measurementType: 'boolean' })).toBe(false);
    expect(isDietComplianceGoal({ title: 'Cumplir 12 horas de ayuno', icon: 'clock', measurementType: 'boolean' })).toBe(false);
  });

  it('mantiene Segundo Entrenamiento completado por 8000 pasos externos (SideQuest) al registrar entrenamiento indoor', () => {
    const goals = [
      {
        id: 'primer-entreno',
        title: 'Primer Entrenamiento',
        description: '45 minutos de actividad física.',
        icon: 'dumbbell',
        measurementType: 'boolean',
        targetValue: 1,
        currentValue: 0,
        completed: false,
      },
      {
        id: 'segundo-entreno',
        title: 'Segundo Entrenamiento',
        description: '45 minutos, debe ser al aire libre (O cumplir al menos 8000 pasos).',
        icon: 'sun',
        measurementType: 'boolean',
        targetValue: 1,
        currentValue: 1,
        completed: true,
      },
    ];

    const updates = computeDailyWorkoutGoalUpdates(
      [{ id: 'w-gym', sport: 'strength', durationMin: 45, environment: 'gym' }],
      goals,
      { externalSteps: 8000 }
    );

    expect(updates).toEqual([
      {
        goalId: 'primer-entreno',
        title: 'Primer Entrenamiento',
        completed: true,
        currentValue: 1,
        accumulatedMinutes: 45,
        requiredMinutes: 45,
      },
    ]);
  });
});

describe('syncWorkoutsToChallengeGoals — protección de días futuros', () => {
  it('no modifica metas ni racha cuando la fecha es posterior a hoy', async () => {
    const today = getTodayStringForUser(180);
    const [y, m, d] = today.split('-').map(Number);
    const tomorrowDate = new Date(Date.UTC(y, m - 1, d + 1))
      .toISOString()
      .slice(0, 10);

    const res = await syncWorkoutsToChallengeGoals({
      userId: 'user-1',
      date: tomorrowDate,
      timezoneOffset: 180,
    });

    expect(res).toEqual({
      synced: false,
      reason: 'future_day',
      date: tomorrowDate,
      updatedGoals: [],
    });
  });
});

describe('computeDailyWorkoutGoalUpdates — planes comunes vs Custom con metricSource manual', () => {
  it('auto-completa metas booleanas de ejercicio en planes comunes (allowBooleanAutoLink: true) aunque tengan metricSource manual', () => {
    const updates = computeDailyWorkoutGoalUpdates(
      [
        {
          id: 'w1',
          sport: 'strength',
          durationMin: 50,
          environment: 'gym',
        },
      ],
      [
        {
          id: 'g-medium',
          title: 'Entrenamiento',
          description: '45 minutos de actividad física.',
          icon: 'dumbbell',
          measurementType: 'boolean',
          targetValue: 1,
          currentValue: 0,
          completed: false,
          metricSource: 'manual',
        },
      ],
      { allowBooleanAutoLink: true }
    );

    expect(updates).toHaveLength(1);
    expect(updates[0]).toMatchObject({
      goalId: 'g-medium',
      completed: true,
      currentValue: 1,
    });
  });

  it('respeta metricSource manual en plan Custom (allowBooleanAutoLink: false)', () => {
    const updates = computeDailyWorkoutGoalUpdates(
      [
        {
          id: 'w1',
          sport: 'strength',
          durationMin: 50,
          environment: 'gym',
        },
      ],
      [
        {
          id: 'g-custom',
          title: 'Entrenamiento',
          description: '45 minutos de actividad física.',
          icon: 'dumbbell',
          measurementType: 'boolean',
          targetValue: 1,
          currentValue: 0,
          completed: false,
          metricSource: 'manual',
        },
      ],
      { allowBooleanAutoLink: false }
    );

    expect(updates).toEqual([]);
  });
});
