import type { DetectedMealItem } from '@/lib/utils/mealMath';
import type { MealFoodItem } from '@/lib/api/health';

export type MealTypeOption = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export type AnalyzerStage =
  | 'CAMERA'
  | 'TEXT_INPUT'
  | 'ANALYZING'
  | 'TRAY'
  | 'PREPARING'
  | 'CONFIRMED'
  | 'REVIEW';

export const MEAL_TYPE_LABELS: Record<MealTypeOption, string> = {
  breakfast: 'Desayuno',
  lunch: 'Almuerzo',
  snack: 'Snack',
  dinner: 'Cena',
};

export interface ScannedMealItem extends DetectedMealItem {
  photoUrl?: string;
}

export interface DailyProgressSnapshot {
  consumed: number;
  dailyGoal: number;
  proteinG: number;
  carbG: number;
  fatG: number;
  proteinGoal: number;
  carbGoal: number;
  fatGoal: number;
}

export interface ConfirmMealPayload {
  name: string;
  calories: number;
  proteinG: number;
  carbG: number;
  fatG: number;
  fiberG: number;
  sugarG: number;
  mealType: MealTypeOption;
  photoUrl?: string;
  existingMealId?: string;
  foodItems?: MealFoodItem[];
}
