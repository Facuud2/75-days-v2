import type {
  FitnessOverviewResponse,
  TrainingPlanRecord,
  TrainingPlanSlotRecord,
  WorkoutEntryRecord,
  WorkoutRoutineRecord,
} from '@/lib/api/health';
import type { DevDataset } from '@/components/dev/DevDatasetPicker';

function getTodayIsoDay(): number {
  return (new Date().getDay() + 6) % 7;
}

function shiftIsoDate(baseYyyyMmDd: string, deltaDays: number): string {
  const [y, m, d] = baseYyyyMmDd.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
}

function buildWorstFitnessData(today: string) {
  const todayIso = getTodayIsoDay();

  const overview: FitnessOverviewResponse = {
    date: today,
    todayMinutes: 1440,
    requiredWorkoutMin: 45,
    weekly: {
      workouts: 1284,
      minutes: 9840,
      caloriesBurned: 148520,
      volumeKg: 499850.30000000005,
    },
    muscleDistribution: [
      { muscle: 'chest', sets: 1284 },
      { muscle: 'quadriceps', sets: 420 },
      { muscle: 'sternocleidomastoideo_profundo_bilateral', sets: 88 },
      { muscle: 'lats', sets: 12 },
      { muscle: 'biceps', sets: 1 },
      { muscle: 'calves', sets: 1 },
    ],
    topLifts: [
      {
        exerciseId: 'worst-lift-1',
        exerciseName:
          'Press inclinado con barra olímpica en banco de competición — Aleksandra Wiśniewska-Kowalczyk (agarre ancho pausado 3 segundos)',
        maxWeightKg: 1999.75,
        bestEstimated1RM: 2450.5,
        date: today,
      },
      {
        exerciseId: 'worst-lift-2',
        exerciseName: '<script>window.__xssFitness=1</script> **Sentadilla** &amp; <b>Peso</b>',
        maxWeightKg: 102.30000000000001,
        bestEstimated1RM: 125.6,
        date: today,
      },
      {
        exerciseId: 'worst-lift-3',
        exerciseName: 'Đặng Thị Ngọc Hân — Kéo xà đơn nặng biến thể rộng',
        maxWeightKg: 45,
        bestEstimated1RM: 60,
        date: today,
      },
      {
        exerciseId: 'worst-lift-4',
        exerciseName: 'Benachrichtigungseinstellungen-Kreuzheben-Variante',
        maxWeightKg: 260,
        bestEstimated1RM: 300,
        date: today,
      },
      {
        exerciseId: 'worst-lift-5',
        exerciseName: 'J',
        maxWeightKg: 0.1 + 0.2,
        bestEstimated1RM: 0.3,
        date: today,
      },
    ],
  };

  const worstExercises = Array.from({ length: 12 }, (_, idx) => ({
    exerciseId: `worst-ex-${idx + 1}`,
    exerciseName:
      idx === 0
        ? 'Press de banca plano con barra — Aleksandra Wiśniewska-Kowalczyk (tempo 3-1-1)'
        : idx === 1
          ? 'Benachrichtigungseinstellungen-Kniebeuge'
          : `Ejercicio compuesto de fuerza #${idx + 1}`,
    primaryMuscle: idx % 2 === 0 ? 'chest' : 'quadriceps',
    equipment: 'barbell',
    targetSets: 4,
    targetReps: '8-12',
    defaultRestSec: 90,
  }));

  const slots: TrainingPlanSlotRecord[] = [
    {
      id: 'worst-slot-1',
      planId: 'worst-plan-1',
      dayOfWeek: todayIso,
      timeOfDay: 'morning',
      order: 0,
      slotType: 'routine',
      title:
        'Bloque Empuje Hipertrófico Extremo — Aleksandra Wiśniewska-Kowalczyk · Semana 12 Descarga Controlada',
      focusMuscles: [
        'chest',
        'shoulders',
        'triceps',
        'quadriceps',
        'hamstrings',
        'glutes',
        'lats',
        'biceps',
        'abdominals',
        'calves',
      ],
      environment: 'gym',
      sport: 'strength',
      targetDurationMin: 360,
      targetSteps: null,
      routineId: null,
      notes:
        'Mantener RPE 8-9 en todas las series principales, pausar 2 segundos en el pecho y controlar la fase excéntrica en 3 segundos durante todo el bloque sin acortar los descansos.',
      exercises: worstExercises,
    },
    {
      id: 'worst-slot-2',
      planId: 'worst-plan-1',
      dayOfWeek: todayIso,
      timeOfDay: 'afternoon',
      order: 1,
      slotType: 'cardio',
      title: 'Benachrichtigungseinstellungen-Ausdauertraining-100K',
      focusMuscles: [],
      environment: 'outdoor',
      sport: 'running',
      targetDurationMin: 360,
      targetSteps: 100000,
      routineId: null,
      notes:
        'Carrera continua de ultra resistencia con hidratación cada 20 minutos, electrolitos y monitoreo constante de frecuencia cardíaca en zona 2 durante las primeras 4 horas.',
      exercises: [],
    },
    {
      id: 'worst-slot-3',
      planId: 'worst-plan-1',
      dayOfWeek: todayIso,
      timeOfDay: 'evening',
      order: 2,
      slotType: 'routine',
      title: '<script>window.__xssSlot=1</script> **Tracción** &amp; Core',
      focusMuscles: ['lats', 'middle back'],
      environment: 'home',
      sport: 'strength',
      targetDurationMin: 45,
      targetSteps: null,
      routineId: null,
      notes: 'نور الهدى عبد الرحمن — تمرين مسائي',
      exercises: worstExercises.slice(0, 3),
    },
    {
      id: 'worst-slot-4',
      planId: 'worst-plan-1',
      dayOfWeek: (todayIso + 1) % 7,
      timeOfDay: 'any',
      order: 0,
      slotType: 'rest',
      title: 'Descanso activo',
      focusMuscles: [],
      environment: null,
      sport: 'walking',
      targetDurationMin: null,
      targetSteps: null,
      routineId: null,
      notes: null,
      exercises: [],
    },
  ];

  const trainingPlans: TrainingPlanRecord[] = [
    {
      id: 'worst-plan-1',
      userId: 'dev-user',
      challengeId: null,
      name: 'Plan Semanal Híbrido Alto Rendimiento — Aleksandra Wiśniewska-Kowalczyk · Ciclo 75 Días',
      goalSummary:
        'Objetivo integral de 400 caracteres aproximados: combinar fuerza máxima en gimnasio, resistencia aeróbica al aire libre y movilidad articular sin perder consistencia diaria, validando títulos extensos, múltiples músculos y notas detalladas.',
      scheduleType: 'weekly',
      environment: 'mixed',
      isActive: true,
      slots,
      createdAt: '2026-11-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
    },
    {
      id: 'worst-plan-2',
      userId: 'dev-user',
      challengeId: null,
      name: 'Benachrichtigungseinstellungen-Plan-Alternativo-Superlargo',
      goalSummary: null,
      scheduleType: 'daily',
      environment: 'home',
      isActive: false,
      slots: [],
      createdAt: '2026-11-02T10:00:00.000Z',
      updatedAt: '2026-11-28T10:00:00.000Z',
    },
    {
      id: 'worst-plan-3',
      userId: 'dev-user',
      challengeId: null,
      name: '👩🏽‍💻 Priya · 王秀英Plan',
      goalSummary: null,
      scheduleType: 'sequential',
      environment: 'outdoor',
      isActive: false,
      slots: [],
      createdAt: '2026-11-03T10:00:00.000Z',
      updatedAt: '2026-11-27T10:00:00.000Z',
    },
    {
      id: 'worst-plan-4',
      userId: 'dev-user',
      challengeId: null,
      name: 'نور الهدى عبد الرحمن — خطة تدريب',
      goalSummary: null,
      scheduleType: 'weekly',
      environment: 'gym',
      isActive: false,
      slots: [],
      createdAt: '2026-11-04T10:00:00.000Z',
      updatedAt: '2026-11-26T10:00:00.000Z',
    },
  ];

  const routines: WorkoutRoutineRecord[] = [
    {
      id: 'worst-routine-1',
      name: 'Rutina Empuje Completo — Aleksandra Wiśniewska-Kowalczyk · Edición 100 Caracteres Extremos',
      description: 'Rutina de fuerza con 25 ejercicios para probar el preview y el resumen.',
      sport: 'strength',
      exercises: Array.from({ length: 25 }, (_, i) => ({
        id: `wr1-ex-${i}`,
        exerciseId: `Barbell_Bench_Press_${i}`,
        exerciseName:
          i === 0
            ? 'Aleksandra Wiśniewska-Kowalczyk Press de Banca con Pausa Larga'
            : `Ejercicio de Rutina #${i + 1}`,
        primaryMuscle: i % 2 === 0 ? 'chest' : 'triceps',
        equipment: 'barbell',
        order: i,
        targetSets: 4,
        targetReps: '8-12',
        defaultRestSec: 90,
      })),
    },
    {
      id: 'worst-routine-2',
      name: 'Benachrichtigungseinstellungen-Krafttraining-Ganzkörper',
      description: null,
      sport: 'running',
      exercises: [
        {
          id: 'wr2-ex-1',
          exerciseId: 'Trail_Running',
          exerciseName: 'Trail Running',
          primaryMuscle: 'quadriceps',
          equipment: 'none',
          order: 0,
          targetSets: 1,
          targetReps: '45 min',
          defaultRestSec: 30,
        },
      ],
    },
    {
      id: 'worst-routine-3',
      name: '<script>alert(1)</script> **Core** &amp; <b>Movilidad</b>',
      description: null,
      sport: 'strength',
      exercises: [
        {
          id: 'wr3-ex-1',
          exerciseId: 'Plank',
          exerciseName: 'Plancha abdominal',
          primaryMuscle: 'abdominals',
          equipment: 'body only',
          order: 0,
          targetSets: 3,
          targetReps: '60s',
          defaultRestSec: 45,
        },
      ],
    },
    {
      id: 'worst-routine-4',
      name: 'نور الهدى عبد الرحمن — تمرين القوة',
      description: null,
      sport: 'strength',
      exercises: [
        {
          id: 'wr4-ex-1',
          exerciseId: 'Pullup',
          exerciseName: 'Dominadas',
          primaryMuscle: 'lats',
          equipment: 'body only',
          order: 0,
          targetSets: 4,
          targetReps: '8',
          defaultRestSec: 90,
        },
      ],
    },
    {
      id: 'worst-routine-5',
      name: 'J',
      description: null,
      sport: 'strength',
      exercises: [
        {
          id: 'wr5-ex-1',
          exerciseId: 'Pushup',
          exerciseName: 'Flexiones',
          primaryMuscle: 'chest',
          equipment: 'body only',
          order: 0,
          targetSets: 1,
          targetReps: '10',
          defaultRestSec: 60,
        },
      ],
    },
  ];

  const historyWorkouts: WorkoutEntryRecord[] = [
    {
      id: 'worst-w-1',
      date: today,
      title:
        'Sesión Empuje Hipertrófico — Aleksandra Wiśniewska-Kowalczyk · Ciclo de Fuerza Máxima Semana 12 (2026)',
      sport: 'strength',
      durationMin: 1440,
      intensity: 'high',
      caloriesBurned: 14999,
      isManualCalories: true,
      loadVolumeKg: 499999,
      source: 'tracker',
      notes: '  Seán O\'Brien-Ó Súilleabháin · Nota con <b>HTML</b> y\nsalto de línea  ',
      exercises: [
        {
          id: 'ww1-ex-1',
          exerciseId: 'Barbell_Bench_Press',
          exerciseName: 'Press de banca plano con barra — Aleksandra Wiśniewska-Kowalczyk',
          primaryMuscle: 'chest',
          equipment: 'barbell',
          order: 0,
          sets: [
            { setNumber: 1, setType: 'warmup', weightKg: 60, reps: 12, completed: true },
            { setNumber: 2, setType: 'normal', weightKg: 102.30000000000001, reps: 8, completed: true },
            { setNumber: 3, setType: 'failure', weightKg: 110, reps: 5, rpe: 9.5, completed: true },
          ],
        },
      ],
      createdAt: `${today}T11:00:00.000Z`,
    },
    {
      id: 'worst-w-2',
      date: today,
      title: 'Benachrichtigungseinstellungen-Marathonlauf-Strava-Sync',
      sport: 'running',
      durationMin: 245,
      intensity: 'high',
      caloriesBurned: 2840,
      distanceKm: 42.195,
      source: 'strava',
      createdAt: `${today}T07:00:00.000Z`,
    },
    {
      id: 'worst-w-3',
      date: shiftIsoDate(today, -1),
      title: '<script>window.__xssWorkout=1</script> **Fuerza** &amp; <b>Core</b>',
      sport: 'strength',
      durationMin: 60,
      intensity: 'medium',
      caloriesBurned: 420.1 + 0.2,
      loadVolumeKg: 12840,
      source: 'manual',
      createdAt: `${shiftIsoDate(today, -1)}T18:00:00.000Z`,
    },
    {
      id: 'worst-w-4',
      date: shiftIsoDate(today, -2),
      title: 'نور الهدى عبد الرحمن — جري صباحي',
      sport: 'cycling',
      durationMin: 90,
      intensity: 'medium',
      caloriesBurned: 780,
      source: 'strava',
      createdAt: `${shiftIsoDate(today, -2)}T08:00:00.000Z`,
    },
    {
      id: 'worst-w-5',
      date: shiftIsoDate(today, -3),
      title: '👩🏽‍💻 Priya · 王秀英特製Yoga',
      sport: 'yoga',
      durationMin: 1,
      intensity: 'low',
      caloriesBurned: 1,
      source: 'tracker',
      createdAt: `${shiftIsoDate(today, -3)}T19:00:00.000Z`,
    },
    {
      id: 'worst-w-6',
      date: shiftIsoDate(today, -4),
      title: 'J',
      sport: 'walking',
      durationMin: 45,
      intensity: 'low',
      caloriesBurned: 185,
      source: 'manual',
      createdAt: `${shiftIsoDate(today, -4)}T17:00:00.000Z`,
    },
    {
      id: 'worst-w-7',
      date: '1970-01-01',
      title: null,
      sport: 'other',
      durationMin: 30,
      intensity: 'medium',
      caloriesBurned: 210,
      source: 'manual',
      createdAt: '1970-01-01T00:00:00.000Z',
    },
  ];

  return { overview, routines, trainingPlans, historyWorkouts };
}

function buildThousandFitnessData(today: string) {
  const historyWorkouts: WorkoutEntryRecord[] = Array.from({ length: 1000 }, (_, i) => {
    const dt = shiftIsoDate(today, -(i % 90));
    const sports = ['strength', 'running', 'cycling', 'walking', 'yoga'];
    const sport = sports[i % sports.length];
    return {
      id: `thousand-w-${i + 1}`,
      date: dt,
      title: `Sesión de entrenamiento #${i + 1}`,
      sport,
      durationMin: 30 + (i % 60),
      intensity: i % 3 === 0 ? 'high' : 'medium',
      caloriesBurned: 220 + ((i * 13) % 500),
      loadVolumeKg: sport === 'strength' ? 2400 + (i % 4000) : undefined,
      source: i % 4 === 0 ? 'tracker' : i % 4 === 1 ? 'strava' : 'manual',
      createdAt: `${dt}T10:00:00.000Z`,
    };
  });

  const routines: WorkoutRoutineRecord[] = Array.from({ length: 50 }, (_, i) => ({
    id: `thousand-r-${i + 1}`,
    name: `Rutina de fuerza #${i + 1}`,
    sport: i % 5 === 0 ? 'running' : 'strength',
    exercises: [
      {
        id: `tr-ex-${i}`,
        exerciseId: 'Barbell_Bench_Press',
        exerciseName: 'Press de banca',
        primaryMuscle: 'chest',
        equipment: 'barbell',
        order: 0,
        targetSets: 3,
        targetReps: '10',
        defaultRestSec: 90,
      },
    ],
  }));

  const trainingPlans: TrainingPlanRecord[] = Array.from({ length: 20 }, (_, i) => ({
    id: `thousand-plan-${i + 1}`,
    userId: 'dev-user',
    challengeId: null,
    name: `Plan #${i + 1}`,
    goalSummary: 'Plan de volumen para stress test.',
    scheduleType: 'weekly',
    environment: 'mixed',
    isActive: i === 0,
    slots: [
      {
        id: `thousand-slot-${i + 1}`,
        planId: `thousand-plan-${i + 1}`,
        dayOfWeek: getTodayIsoDay(),
        timeOfDay: 'morning',
        order: 0,
        slotType: 'routine',
        title: `Bloque del día #${i + 1}`,
        focusMuscles: ['chest', 'triceps'],
        environment: 'gym',
        sport: 'strength',
        targetDurationMin: 45,
        targetSteps: null,
        routineId: null,
        notes: null,
        exercises: [],
      },
    ],
    createdAt: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
  }));

  const overview: FitnessOverviewResponse = {
    date: today,
    todayMinutes: 180,
    requiredWorkoutMin: 45,
    weekly: {
      workouts: 42,
      minutes: 2150,
      caloriesBurned: 18420,
      volumeKg: 84500,
    },
    muscleDistribution: [
      { muscle: 'chest', sets: 48 },
      { muscle: 'lats', sets: 42 },
      { muscle: 'quadriceps', sets: 36 },
      { muscle: 'shoulders', sets: 28 },
    ],
    topLifts: [
      {
        exerciseId: 'Barbell_Squat',
        exerciseName: 'Sentadilla con barra',
        maxWeightKg: 145,
        bestEstimated1RM: 174,
        date: today,
      },
    ],
  };

  return { overview, routines, trainingPlans, historyWorkouts };
}

export function buildDevFitnessData(
  dataset: DevDataset,
  today: string,
  real: {
    overview: FitnessOverviewResponse | null;
    routines: WorkoutRoutineRecord[];
    trainingPlans: TrainingPlanRecord[];
    historyWorkouts: WorkoutEntryRecord[];
  }
): {
  overview: FitnessOverviewResponse | null;
  routines: WorkoutRoutineRecord[];
  trainingPlans: TrainingPlanRecord[];
  historyWorkouts: WorkoutEntryRecord[];
} {
  if (dataset === 'demo') return real;

  if (dataset === 'empty') {
    return {
      overview: {
        date: today,
        todayMinutes: 0,
        requiredWorkoutMin: 45,
        weekly: { workouts: 0, minutes: 0, caloriesBurned: 0, volumeKg: 0 },
        muscleDistribution: [],
        topLifts: [],
      },
      routines: [],
      trainingPlans: [],
      historyWorkouts: [],
    };
  }

  if (dataset === 'one') {
    const todayIso = getTodayIsoDay();
    return {
      overview: {
        date: today,
        todayMinutes: 1,
        requiredWorkoutMin: 45,
        weekly: { workouts: 1, minutes: 1, caloriesBurned: 1, volumeKg: 1 },
        muscleDistribution: [{ muscle: 'chest', sets: 1 }],
        topLifts: [
          {
            exerciseId: 'Barbell_Bench_Press',
            exerciseName: 'Press de banca',
            maxWeightKg: 1,
            bestEstimated1RM: 1,
            date: today,
          },
        ],
      },
      routines: [
        {
          id: 'one-routine-1',
          name: 'Rutina rápida',
          sport: 'strength',
          exercises: [
            {
              id: 'one-r-ex-1',
              exerciseId: 'Pushup',
              exerciseName: 'Flexiones',
              primaryMuscle: 'chest',
              equipment: 'body only',
              order: 0,
              targetSets: 1,
              targetReps: '10',
              defaultRestSec: 60,
            },
          ],
        },
      ],
      trainingPlans: [
        {
          id: 'one-plan-1',
          userId: 'dev-user',
          challengeId: null,
          name: 'Plan mínimo',
          goalSummary: 'Una sola sesión hoy.',
          scheduleType: 'weekly',
          environment: 'home',
          isActive: true,
          slots: [
            {
              id: 'one-slot-1',
              planId: 'one-plan-1',
              dayOfWeek: todayIso,
              timeOfDay: 'morning',
              order: 0,
              slotType: 'routine',
              title: 'Empuje corto',
              focusMuscles: ['chest'],
              environment: 'home',
              sport: 'strength',
              targetDurationMin: 15,
              targetSteps: null,
              routineId: null,
              notes: null,
              exercises: [
                {
                  exerciseId: 'Pushup',
                  exerciseName: 'Flexiones',
                  primaryMuscle: 'chest',
                  equipment: 'body only',
                  targetSets: 1,
                  targetReps: '10',
                  defaultRestSec: 60,
                },
              ],
            },
          ],
          createdAt: '2026-12-01T10:00:00.000Z',
          updatedAt: '2026-12-01T10:00:00.000Z',
        },
      ],
      historyWorkouts: [
        {
          id: 'one-w-1',
          date: today,
          title: 'Sesión única',
          sport: 'strength',
          durationMin: 1,
          intensity: 'low',
          caloriesBurned: 1,
          loadVolumeKg: 1,
          source: 'manual',
          createdAt: `${today}T10:00:00.000Z`,
        },
      ],
    };
  }

  if (dataset === 'thousand') {
    return buildThousandFitnessData(today);
  }

  return buildWorstFitnessData(today);
}
