import { baseRequest, HEALTH_API_BASE_URL, type RequestOptions } from './base';
import type { FastingMode, FastingStats, FastingStatus } from '@/lib/utils/fasting';

export type { FastingMode, FastingStats, FastingStatus };

export interface FastingSession {
  id: string;
  userId?: string;
  date: string;
  mode: FastingMode;
  targetHours: number | null;
  startedAt: string;
  endedAt: string | null;
  durationMin: number | null;
  status: FastingStatus;
  linkedGoalId?: string | null;
  notes?: string | null;
  createdAt?: string;
}

export interface FastingOverviewResponse {
  activeSession: FastingSession | null;
  recentSessions: FastingSession[];
  stats: FastingStats;
  autoCappedSession: FastingSession | null;
}

export interface StartFastingPayload {
  mode: FastingMode;
  targetHours?: number | null;
  startedAt?: string;
  date?: string;
  linkedGoalId?: string | null;
  notes?: string | null;
}

export interface UpdateFastingPayload {
  mode?: FastingMode;
  targetHours?: number | null;
  startedAt?: string;
  linkedGoalId?: string | null;
  notes?: string | null;
}

export async function healthClient<T>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<T> {
  return baseRequest<T>(endpoint, { baseUrl: HEALTH_API_BASE_URL, ...options });
}

export type ServingUnit = 'g' | 'ml' | 'u' | 'porcion';

export type MealFoodCategory =
  | 'meat'
  | 'poultry'
  | 'fish_seafood'
  | 'egg'
  | 'dairy'
  | 'vegetable'
  | 'fruit'
  | 'grain'
  | 'legume'
  | 'nuts_seeds'
  | 'oil_fat'
  | 'sweet'
  | 'beverage'
  | 'other';

export interface MealFoodItem {
  id?: string;
  name: string;
  category: MealFoodCategory;
  weightGrams: number;
  confidence?: number | null;
  source?: 'manual' | 'ai' | 'catalog';
}

export interface Meal {
  id: string;
  mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  name: string;
  calories: number;
  proteinG: number;
  carbG: number;
  fatG: number;
  fiberG?: number;
  sugarG?: number;
  photoUrl?: string | null;
  servingAmount?: number | null;
  servingUnit?: ServingUnit | null;
  routineItemId?: string | null;
  foodItems?: MealFoodItem[];
  createdAt?: string;
}

export interface DailyStats {
  date: string;
  consumed: number;
  burned: number;
  netBalance: number;
  dailyGoal: number;
  remainingToGoal: number;
  macros: {
    proteinG: number;
    carbG: number;
    fatG: number;
    fiberG?: number;
    sugarG?: number;
    goals: {
      proteinG: number;
      carbG: number;
      fatG: number;
    };
  };
  workoutsCount: number;
  totalWorkoutMin: number;
  steps?: number;
  manualSteps?: number;
  workoutSteps?: number;
  stepGoal?: number;
  stepCalories?: number;
  workoutCalories?: number;
  meals: Meal[];
  fastingSessions?: FastingSession[];
}

export interface DailyStepsResponse {
  date: string;
  stepGoal: number;
  source: string;
  manualSteps: number;
  workoutSteps: number;
  effectiveSteps: number;
  extraSteps: number;
  extraStepCalories: number;
  goalSync?: any;
}

export interface LogStepsPayload {
  date: string;
  steps: number;
  mode?: 'set' | 'add';
  source?: 'manual' | 'workout' | 'strava' | 'apple_health' | 'health_connect';
  timezoneOffset?: number;
}

export interface Ingredient {
  id: string;
  name: string;
  caloriesPer100g: number;
  proteinPer100g: number;
  carbPer100g: number;
  fatPer100g: number;
}

export interface CustomFoodIngredient {
  id: string;
  ingredientId: string;
  weightGrams: number;
  ingredient?: Ingredient;
}

export interface CustomFood {
  id: string;
  userId: string;
  name: string;
  description: string | null;
  calories: number;
  proteinG: number;
  carbG: number;
  fatG: number;
  servingSize: string | null;
  ingredients?: CustomFoodIngredient[];
}

export interface CreateCustomFoodPayload {
  name: string;
  description?: string | null;
  servingSize?: string | null;
  ingredients: { ingredientId: string; weightGrams: number }[];
}

export interface LogMealPayload {
  date: string;
  mealType: string;
  name: string;
  calories: number;
  proteinG: number;
  carbG: number;
  fatG: number;
  fiberG?: number;
  sugarG?: number;
  photoUrl?: string | null;
  servingAmount?: number | null;
  servingUnit?: ServingUnit | null;
  routineItemId?: string | null;
  foodItems?: MealFoodItem[];
  createdAt?: string;
}

export type MealRoutineMode = 'daily' | 'weekly';
export type MealRoutineGoalTag =
  | 'high_protein'
  | 'deficit'
  | 'maintenance'
  | 'lean_bulk'
  | 'custom';

export interface MealRoutineItem {
  id?: string;
  dayOfWeek: number | null;
  mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  name: string;
  calories: number;
  proteinG: number;
  carbG: number;
  fatG: number;
  fiberG?: number;
  sugarG?: number;
  prepTimeMin?: number | null;
  customFoodId?: string | null;
  notes?: string | null;
  order?: number;
}

export interface MealRoutine {
  id: string;
  userId: string;
  name: string;
  description: string | null;
  mode: MealRoutineMode;
  goalTag: MealRoutineGoalTag | null;
  isActive: boolean;
  items: MealRoutineItem[];
  createdAt: string;
  updatedAt: string;
}

export interface MealRoutinePayload {
  name: string;
  description?: string | null;
  mode: MealRoutineMode;
  goalTag?: MealRoutineGoalTag | null;
  isActive?: boolean;
  items: MealRoutineItem[];
}

export interface AiMealProposalItem {
  id: string;
  dayOfWeek: number | null;
  mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  name: string;
  calories: number;
  proteinG: number;
  carbG: number;
  fatG: number;
  prepTimeMin: number;
  reason: string;
}

export interface AiMealRecommendationResponse {
  assistantMessage: string;
  mode: 'single_meal' | 'daily' | 'weekly';
  routineName: string;
  routineDescription: string;
  items: AiMealProposalItem[];
}

export interface WorkoutSetItem {
  id?: string;
  setNumber: number;
  setType: 'warmup' | 'normal' | 'dropset' | 'failure';
  weightKg?: number | null;
  reps?: number | null;
  durationSec?: number | null;
  distanceM?: number | null;
  rpe?: number | null;
  completed: boolean;
}

export interface WorkoutExerciseItem {
  id?: string;
  exerciseId: string;
  exerciseName: string;
  primaryMuscle?: string | null;
  equipment?: string | null;
  order?: number;
  notes?: string | null;
  sets: WorkoutSetItem[];
}

export interface WorkoutPersonalRecord {
  exerciseId: string;
  exerciseName: string;
  metric: 'weight' | 'estimated1RM' | 'volume';
  previousBest: number;
  newBest: number;
}

export interface WorkoutEntryRecord {
  id: string;
  date: string;
  title?: string | null;
  sport: string;
  durationMin: number;
  intensity: string;
  caloriesBurned: number;
  isManualCalories?: boolean;
  distanceKm?: number | null;
  loadVolumeKg?: number | null;
  notes?: string | null;
  routineId?: string | null;
  source?: string;
  exercises?: WorkoutExerciseItem[];
  personalRecords?: WorkoutPersonalRecord[];
  createdAt?: string;
}

export interface RoutineExerciseItem {
  id?: string;
  exerciseId: string;
  exerciseName: string;
  primaryMuscle?: string | null;
  equipment?: string | null;
  order?: number;
  targetSets: number;
  targetReps?: string | null;
  defaultRestSec: number;
}

export interface WorkoutRoutineRecord {
  id: string;
  name: string;
  description?: string | null;
  sport: string;
  exercises: RoutineExerciseItem[];
  createdAt?: string;
  updatedAt?: string;
}

export interface CustomExerciseRecord {
  id: string;
  name: string;
  bodyZone: string;
  primaryMuscle: string;
  equipment: string;
  category: string;
  metValue: number;
  notes?: string | null;
  createdAt?: string;
}

export interface ExerciseHistoryResponse {
  exerciseId: string;
  personalBest: {
    maxWeightKg: number;
    bestEstimated1RM: number;
    maxSessionVolumeKg: number;
  };
  lastSession: {
    workoutId: string;
    date: string;
    title: string | null;
    sets: WorkoutSetItem[];
    stats: {
      maxWeightKg: number;
      bestEstimated1RM: number;
      totalVolumeKg: number;
      completedSets: number;
    };
  } | null;
  sessions: Array<{
    workoutId: string;
    date: string;
    title: string | null;
    sets: WorkoutSetItem[];
    stats: {
      maxWeightKg: number;
      bestEstimated1RM: number;
      totalVolumeKg: number;
      completedSets: number;
    };
  }>;
}

export interface FitnessOverviewResponse {
  date: string;
  todayMinutes: number;
  requiredWorkoutMin: number;
  weekly: {
    workouts: number;
    minutes: number;
    caloriesBurned: number;
    volumeKg: number;
  };
  muscleDistribution: Array<{ muscle: string; sets: number }>;
  topLifts: Array<{
    exerciseId: string;
    exerciseName: string;
    maxWeightKg: number;
    bestEstimated1RM: number;
    date: string;
  }>;
}

export interface HealthSyncBundle {
  syncVersion?: number;
  dailyStats: DailyStats;
  stravaConnected: boolean;
  recentWorkouts: WorkoutEntryRecord[];
  customFoods?: CustomFood[];
  systemIngredients?: Ingredient[];
}

const tzHeaders = () => ({
  'x-timezone-offset': String(new Date().getTimezoneOffset()),
});

export const healthService = {
  getSyncBundle: (date: string, includeCatalog = true) =>
    healthClient<HealthSyncBundle>(
      `/sync/${date}?includeCatalog=${includeCatalog ? 'true' : 'false'}`
    ),
  getDailyStats: (date: string) =>
    healthClient<DailyStats>(`/stats/daily/${date}`),
  updateGoals: (payload: {
    dailyCalorieGoal?: number;
    proteinGoalG?: number;
    carbGoalG?: number;
    fatGoalG?: number;
    weightKg?: number;
  }) =>
    healthClient<{ message: string }>('/nutrition/goals', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  logMeal: (payload: LogMealPayload) =>
    healthClient<{ id: string; createdAt?: string; goalSync?: any }>('/nutrition/meals', {
      method: 'POST',
      headers: tzHeaders(),
      body: JSON.stringify(payload),
      timeoutMs: 30_000,
    }),
  updateLoggedMeal: (id: string, payload: LogMealPayload) =>
    healthClient<{ id: string; goalSync?: any }>(`/nutrition/meals/${id}`, {
      method: 'PUT',
      headers: tzHeaders(),
      body: JSON.stringify(payload),
      timeoutMs: 30_000,
    }),
  deleteLoggedMeal: (id: string) =>
    healthClient<{ message?: string; goalSync?: any } | void>(`/nutrition/meals/${id}`, {
      method: 'DELETE',
      headers: tzHeaders(),
    }),
  // Custom Foods CRUD
  getSystemIngredients: () =>
    healthClient<Ingredient[]>('/nutrition/custom-foods/ingredients'),
  getCustomFoods: () =>
    healthClient<CustomFood[]>('/nutrition/custom-foods'),
  createCustomFood: (payload: CreateCustomFoodPayload) =>
    healthClient<CustomFood>('/nutrition/custom-foods', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateCustomFood: (id: string, payload: CreateCustomFoodPayload) =>
    healthClient<CustomFood>(`/nutrition/custom-foods/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteCustomFood: (id: string) =>
    healthClient<void>(`/nutrition/custom-foods/${id}`, {
      method: 'DELETE',
    }),

  // Strava Integration
  getStravaAuthUrl: () =>
    healthClient<{ url: string }>('/strava/auth'),
  getStravaStatus: () =>
    healthClient<{ connected: boolean }>('/strava/status'),
  syncStravaWorkouts: () =>
    healthClient<{ success: boolean; message: string; count: number }>('/strava/sync', {
      method: 'POST',
    }),

  // Workouts (general & structured)
  logWorkout: (payload: any) =>
    healthClient<WorkoutEntryRecord>('/workouts', {
      method: 'POST',
      headers: tzHeaders(),
      body: JSON.stringify(payload),
    }),
  updateWorkout: (id: string, payload: any) =>
    healthClient<WorkoutEntryRecord>(`/workouts/${id}`, {
      method: 'PUT',
      headers: tzHeaders(),
      body: JSON.stringify(payload),
    }),
  deleteWorkout: (id: string, timezoneOffset?: number) =>
    healthClient<{ message: string; goalSync?: any }>(
      typeof timezoneOffset === 'number'
        ? `/workouts/${id}?timezoneOffset=${encodeURIComponent(String(timezoneOffset))}`
        : `/workouts/${id}`,
      {
        method: 'DELETE',
        headers: tzHeaders(),
      }
    ),
  getRecentWorkouts: (limit = 20) =>
    healthClient<{ workouts: WorkoutEntryRecord[] }>(`/workouts/recent?limit=${limit}`),
  getWorkoutsForDay: (date: string) =>
    healthClient<{ workouts: WorkoutEntryRecord[]; totals: any }>(`/workouts/${date}`),
  getExerciseHistory: (exerciseId: string) =>
    healthClient<ExerciseHistoryResponse>(
      `/workouts/exercise-history/${encodeURIComponent(exerciseId)}`
    ),
  getLastSetsBatch: (exerciseIds: string[]) =>
    healthClient<{
      lastByExercise: Record<
        string,
        {
          date: string;
          sets: Array<{
            setNumber: number;
            setType: string;
            weightKg: number | null;
            reps: number | null;
            durationSec: number | null;
          }>;
        }
      >;
    }>(`/workouts/last-sets?ids=${encodeURIComponent(exerciseIds.join(','))}`),
  getFitnessOverview: (date?: string) =>
    healthClient<FitnessOverviewResponse>(
      date ? `/workouts/overview?date=${encodeURIComponent(date)}` : '/workouts/overview'
    ),

  // Workout Routines CRUD
  getRoutines: () => healthClient<{ routines: WorkoutRoutineRecord[] }>('/workouts/routines'),
  createRoutine: (payload: {
    name: string;
    description?: string | null;
    sport?: string;
    exercises: RoutineExerciseItem[];
  }) =>
    healthClient<WorkoutRoutineRecord>('/workouts/routines', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateRoutine: (
    id: string,
    payload: {
      name: string;
      description?: string | null;
      sport?: string;
      exercises: RoutineExerciseItem[];
    }
  ) =>
    healthClient<WorkoutRoutineRecord>(`/workouts/routines/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteRoutine: (id: string) =>
    healthClient<{ message: string }>(`/workouts/routines/${id}`, {
      method: 'DELETE',
    }),

  // Meal Routines CRUD
  getMealRoutines: () =>
    healthClient<{ routines: MealRoutine[] }>('/nutrition/routines'),
  createMealRoutine: (payload: MealRoutinePayload) =>
    healthClient<MealRoutine>('/nutrition/routines', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateMealRoutine: (id: string, payload: Partial<MealRoutinePayload>) =>
    healthClient<MealRoutine>(`/nutrition/routines/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteMealRoutine: (id: string) =>
    healthClient<{ deleted: boolean; id: string }>(`/nutrition/routines/${id}`, {
      method: 'DELETE',
    }),
  applyMealRoutineToDate: (id: string, date: string) =>
    healthClient<{ created: Meal[]; skippedCount: number; goalSync?: any }>(
      `/nutrition/routines/${id}/apply`,
      {
        method: 'POST',
        headers: tzHeaders(),
        body: JSON.stringify({ date }),
      }
    ),
  getAiMealRecommendations: (payload: {
    textInput: string;
    scope?: 'single_meal' | 'full_day' | 'weekly';
    targetSlot?: 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'any';
    history?: Array<{ role: 'user' | 'assistant'; text: string }>;
    currentDraft?: {
      routineName?: string;
      routineDescription?: string;
      mode?: 'single_meal' | 'daily' | 'weekly';
      items: AiMealProposalItem[];
    } | null;
    consumedToday?: {
      calories: number;
      proteinG: number;
      carbG: number;
      fatG: number;
    };
  }) =>
    baseRequest<AiMealRecommendationResponse>('/ai/meal-recommendations', {
      method: 'POST',
      body: JSON.stringify(payload),
      timeoutMs: 45_000,
    }),

  // Custom Exercises CRUD
  getCustomExercises: () =>
    healthClient<{ exercises: CustomExerciseRecord[] }>('/exercises/custom'),
  createCustomExercise: (payload: {
    name: string;
    bodyZone: string;
    primaryMuscle: string;
    equipment: string;
    category?: string;
    metValue?: number;
    notes?: string | null;
  }) =>
    healthClient<CustomExerciseRecord>('/exercises/custom', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteCustomExercise: (id: string) =>
    healthClient<{ message: string }>(`/exercises/custom/${id}`, {
      method: 'DELETE',
    }),

  // Dynamic Training Plans (daily / weekly / sequential)
  getTrainingPlans: () =>
    healthClient<{ plans: TrainingPlanRecord[] }>('/workouts/plans'),
  createTrainingPlan: (payload: TrainingPlanPayload) =>
    healthClient<TrainingPlanRecord>('/workouts/plans', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateTrainingPlan: (id: string, payload: Partial<TrainingPlanPayload>) =>
    healthClient<TrainingPlanRecord>(`/workouts/plans/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteTrainingPlan: (id: string) =>
    healthClient<{ deleted: boolean; id: string }>(`/workouts/plans/${id}`, {
      method: 'DELETE',
    }),
  getFastingOverview: (timezoneOffset?: number) => {
    const query =
      typeof timezoneOffset === 'number'
        ? `?timezoneOffset=${encodeURIComponent(String(timezoneOffset))}`
        : '';
    return healthClient<FastingOverviewResponse>(`/nutrition/fasting${query}`);
  },
  startFasting: (payload: StartFastingPayload, timezoneOffset?: number) => {
    const query =
      typeof timezoneOffset === 'number'
        ? `?timezoneOffset=${encodeURIComponent(String(timezoneOffset))}`
        : '';
    return healthClient<FastingOverviewResponse & { session: FastingSession }>(
      `/nutrition/fasting/start${query}`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },
  updateActiveFasting: (payload: UpdateFastingPayload) =>
    healthClient<{ session: FastingSession }>('/nutrition/fasting/active', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  endFasting: (payload: { discard?: boolean; notes?: string | null } = {}, timezoneOffset?: number) => {
    const query =
      typeof timezoneOffset === 'number'
        ? `?timezoneOffset=${encodeURIComponent(String(timezoneOffset))}`
        : '';
    return healthClient<FastingOverviewResponse & { session: FastingSession; goalSync?: any }>(
      `/nutrition/fasting/end${query}`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  getSteps: (date: string) =>
    healthClient<DailyStepsResponse>(`/steps?date=${encodeURIComponent(date)}`),

  logSteps: (payload: LogStepsPayload) =>
    healthClient<DailyStepsResponse>('/steps', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  updateStepGoal: (dailyStepGoal: number) =>
    healthClient<{ dailyStepGoal: number }>('/steps/goal', {
      method: 'PUT',
      body: JSON.stringify({ dailyStepGoal }),
    }),
};

export type TrainingPlanScheduleType = 'daily' | 'weekly' | 'sequential';
export type TrainingPlanEnvironment = 'home' | 'gym' | 'outdoor' | 'mixed';
export type TrainingSlotTimeOfDay = 'morning' | 'afternoon' | 'evening' | 'any';
export type TrainingSlotType = 'routine' | 'focus' | 'cardio' | 'rest';

export interface TrainingPlanSlotExercise {
  exerciseId: string;
  exerciseName: string;
  primaryMuscle?: string | null;
  equipment?: string | null;
  targetSets: number;
  targetReps?: string | null;
  defaultRestSec: number;
}

export interface TrainingPlanSlotRecord {
  id?: string;
  planId?: string;
  dayOfWeek: number | null;
  timeOfDay: TrainingSlotTimeOfDay;
  order: number;
  slotType: TrainingSlotType;
  title: string;
  focusMuscles: string[];
  environment?: 'home' | 'gym' | 'outdoor' | null;
  sport: 'strength' | 'walking' | 'running' | 'cycling' | 'swimming' | 'yoga' | 'other';
  targetDurationMin?: number | null;
  targetSteps?: number | null;
  routineId?: string | null;
  notes?: string | null;
  exercises?: TrainingPlanSlotExercise[];
}

export interface TrainingPlanRecord {
  id: string;
  userId?: string;
  challengeId?: string | null;
  name: string;
  goalSummary?: string | null;
  scheduleType: TrainingPlanScheduleType;
  environment: TrainingPlanEnvironment;
  isActive: boolean;
  slots: TrainingPlanSlotRecord[];
  createdAt?: string;
  updatedAt?: string;
}

export interface TrainingPlanPayload {
  name: string;
  goalSummary?: string | null;
  challengeId?: string | null;
  scheduleType: TrainingPlanScheduleType;
  environment: TrainingPlanEnvironment;
  isActive?: boolean;
  slots: Omit<TrainingPlanSlotRecord, 'id' | 'planId'>[];
}
