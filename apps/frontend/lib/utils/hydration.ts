export const HYDRATION_DRINK_TYPES = [
  'water',
  'mate',
  'tea',
  'coffee',
  'infusion',
  'electrolyte',
  'other',
] as const;

export type HydrationDrinkType = (typeof HYDRATION_DRINK_TYPES)[number];

export interface DrinkTypeMeta {
  id: HydrationDrinkType;
  label: string;
  shortLabel: string;
  hydrationFactor: number;
}

export const DRINK_TYPE_META: Record<HydrationDrinkType, DrinkTypeMeta> = {
  water: { id: 'water', label: 'Agua', shortLabel: 'Agua', hydrationFactor: 1 },
  mate: { id: 'mate', label: 'Mate', shortLabel: 'Mate', hydrationFactor: 1 },
  tea: { id: 'tea', label: 'Té', shortLabel: 'Té', hydrationFactor: 1 },
  coffee: { id: 'coffee', label: 'Café', shortLabel: 'Café', hydrationFactor: 0.8 },
  infusion: { id: 'infusion', label: 'Infusión', shortLabel: 'Infusión', hydrationFactor: 1 },
  electrolyte: {
    id: 'electrolyte',
    label: 'Electrolitos',
    shortLabel: 'Electrol.',
    hydrationFactor: 1,
  },
  other: { id: 'other', label: 'Otra bebida', shortLabel: 'Otra', hydrationFactor: 1 },
};

export interface HydrationPreset {
  id: string;
  label: string;
  amountMl: number;
  drinkType: HydrationDrinkType;
}

export const HYDRATION_PRESETS: HydrationPreset[] = [
  { id: 'glass', label: 'Vaso', amountMl: 250, drinkType: 'water' },
  { id: 'bottle', label: 'Botella', amountMl: 500, drinkType: 'water' },
  { id: 'mate', label: 'Mate / Infusión', amountMl: 150, drinkType: 'mate' },
  { id: 'thermos', label: 'Termo', amountMl: 750, drinkType: 'water' },
];

export const DEFAULT_DAILY_WATER_GOAL_ML = 2500;
export const MIN_WATER_GOAL_ML = 500;
export const MAX_WATER_GOAL_ML = 10000;
export const MAX_SINGLE_HYDRATION_ML = 5000;

export function getDrinkTypeMeta(raw?: string | null): DrinkTypeMeta {
  if (raw && raw in DRINK_TYPE_META) {
    return DRINK_TYPE_META[raw as HydrationDrinkType];
  }
  return DRINK_TYPE_META.water;
}

export function convertWaterMlToGoalUnit(
  totalMl: number,
  targetUnit?: string | null
): number {
  const safeMl = Math.max(0, Number.isFinite(totalMl) ? totalMl : 0);
  const unit = (targetUnit ?? '').trim().toLowerCase();

  if (unit === 'ml' || unit === 'mililitros') {
    return Math.round(safeMl);
  }
  if (unit === 'vaso' || unit === 'vasos' || unit === 'glass' || unit === 'glasses') {
    return Math.round((safeMl / 250) * 10) / 10;
  }
  // Default: Liters ('L', 'l', 'litros', '')
  return Math.round((safeMl / 1000) * 100) / 100;
}

export function isHydrationDailyGoal(goal: {
  icon?: string | null;
  title?: string | null;
  measurementType?: string | null;
}): boolean {
  if (goal.measurementType === 'boolean') return false;
  if (goal.icon === 'droplet') return true;
  const title = (goal.title ?? '').toLowerCase();
  return /\b(agua|water|hidrataci[oó]n|l[ií]quido)\b/.test(title);
}

export function formatHydrationVolume(ml: number): string {
  if (ml >= 1000) {
    const liters = Math.round((ml / 1000) * 100) / 100;
    return `${liters} L`;
  }
  return `${Math.round(ml)} ml`;
}
