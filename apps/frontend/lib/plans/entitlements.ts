export type PlanTier = 'basico' | 'pro' | 'elite';

export type PlanFeatureKey =
  | 'stravaSync'
  | 'intermittentFasting'
  | 'mealRoutines'
  | 'detailedMacros'
  | 'detailedHydration'
  | 'customPalettes'
  | 'advancedTelemetry'
  | 'eliteBadge';

export type PlanLimitKey =
  | 'aiDailyQuota'
  | 'maxWorkoutRoutines'
  | 'maxCustomFoods'
  | 'maxActiveSideQuests'
  | 'historyWindowDays';

export interface PlanEntitlements {
  tier: PlanTier;
  aiDailyQuota: number;
  maxWorkoutRoutines: number;
  maxCustomFoods: number;
  maxActiveSideQuests: number;
  historyWindowDays: number;
  features: Record<PlanFeatureKey, boolean>;
}

export interface PlanCatalogItem {
  id: PlanTier;
  name: string;
  tagline: string;
  badge: string | null;
  priceLabel: string;
  features: string[];
}

export const PLAN_TIERS: readonly PlanTier[] = ['basico', 'pro', 'elite'] as const;

export const PLAN_LABELS: Record<PlanTier, string> = {
  basico: 'Básico',
  pro: 'Pro',
  elite: 'Elite',
};

const TIER_RANK: Record<PlanTier, number> = {
  basico: 0,
  pro: 1,
  elite: 2,
};

export function normalizePlanTier(raw?: string | null): PlanTier {
  if (!raw) return 'basico';
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'elite') return 'elite';
  if (normalized === 'pro' || normalized === 'plus') return 'pro';
  // Legacy alias 'free' -> 'basico'
  return 'basico';
}

export function isTierAtLeast(current: PlanTier, required: PlanTier): boolean {
  return TIER_RANK[current] >= TIER_RANK[required];
}

export const PLAN_ENTITLEMENTS: Record<PlanTier, PlanEntitlements> = {
  basico: {
    tier: 'basico',
    aiDailyQuota: 3,
    maxWorkoutRoutines: 3,
    maxCustomFoods: 3,
    maxActiveSideQuests: 2,
    historyWindowDays: 14,
    features: {
      stravaSync: false,
      intermittentFasting: false,
      mealRoutines: false,
      detailedMacros: false,
      detailedHydration: false,
      customPalettes: false,
      advancedTelemetry: false,
      eliteBadge: false,
    },
  },
  pro: {
    tier: 'pro',
    aiDailyQuota: 25,
    maxWorkoutRoutines: Infinity,
    maxCustomFoods: Infinity,
    maxActiveSideQuests: 5,
    historyWindowDays: 90,
    features: {
      stravaSync: true,
      intermittentFasting: true,
      mealRoutines: true,
      detailedMacros: true,
      detailedHydration: true,
      customPalettes: true,
      advancedTelemetry: true,
      eliteBadge: false,
    },
  },
  elite: {
    tier: 'elite',
    aiDailyQuota: 100,
    maxWorkoutRoutines: Infinity,
    maxCustomFoods: Infinity,
    maxActiveSideQuests: Infinity,
    historyWindowDays: Infinity,
    features: {
      stravaSync: true,
      intermittentFasting: true,
      mealRoutines: true,
      detailedMacros: true,
      detailedHydration: true,
      customPalettes: true,
      advancedTelemetry: true,
      eliteBadge: true,
    },
  },
};

export const FEATURE_LABELS: Record<PlanFeatureKey, string> = {
  stravaSync: 'Sincronización con Strava',
  intermittentFasting: 'Ayuno intermitente',
  mealRoutines: 'Rutinas de comidas',
  detailedMacros: 'Macros detallados (fibra y azúcar)',
  detailedHydration: 'Hidratación detallada con horarios',
  customPalettes: 'Paletas de color personalizadas',
  advancedTelemetry: 'Telemetría avanzada',
  eliteBadge: 'Insignia Elite',
};

export function getEntitlements(tier?: string | PlanTier | null): PlanEntitlements {
  return PLAN_ENTITLEMENTS[normalizePlanTier(tier)];
}

export function hasFeature(
  tier: string | PlanTier | null | undefined,
  feature: PlanFeatureKey
): boolean {
  return getEntitlements(tier).features[feature];
}

export function getPlanLimit(
  tier: string | PlanTier | null | undefined,
  limitKey: PlanLimitKey
): number {
  return getEntitlements(tier)[limitKey];
}

export function requiredTierForFeature(feature: PlanFeatureKey): PlanTier {
  if (PLAN_ENTITLEMENTS.basico.features[feature]) return 'basico';
  if (PLAN_ENTITLEMENTS.pro.features[feature]) return 'pro';
  return 'elite';
}

const CALENDAR_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function parseCalendarUtcMs(dateStr: string): number | null {
  if (!CALENDAR_DATE_REGEX.test(dateStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const utc = Date.UTC(y, m - 1, d);
  if (!Number.isFinite(utc)) return null;
  const check = new Date(utc);
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    return null;
  }
  return utc;
}

/**
 * Checks whether a YYYY-MM-DD date falls within the plan's historyWindowDays
 * relative to todayStr (inclusive of `limit` days ago; future dates are allowed).
 */
export function isDateWithinHistoryWindow(
  dateStr: string,
  tier: string | PlanTier | null | undefined,
  todayStr: string
): boolean {
  const limit = getPlanLimit(tier, 'historyWindowDays');
  if (!Number.isFinite(limit)) return true;

  const targetUtc = parseCalendarUtcMs(dateStr);
  const todayUtc = parseCalendarUtcMs(todayStr);
  if (targetUtc === null || todayUtc === null) return false;

  const diffDays = Math.floor((todayUtc - targetUtc) / 86_400_000);
  return diffDays <= limit;
}

/**
 * Returns the minimum plan tier required to access a given calendar date.
 */
export function requiredTierForHistoryDate(
  dateStr: string,
  todayStr: string
): PlanTier {
  if (isDateWithinHistoryWindow(dateStr, 'basico', todayStr)) return 'basico';
  if (isDateWithinHistoryWindow(dateStr, 'pro', todayStr)) return 'pro';
  return 'elite';
}

export const PLAN_CATALOG: PlanCatalogItem[] = [
  {
    id: 'basico',
    name: 'Básico',
    tagline: 'Seguimiento esencial para sostener tu reto diario',
    badge: null,
    priceLabel: 'Acceso abierto',
    features: [
      'Reto de 75 días completo y registro diario',
      '3 usos de IA por día (escáner, voz o coach)',
      'Hasta 3 rutinas, 3 comidas custom y 2 misiones activas',
      'Historial de los últimos 14 días',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    tagline: 'Uso intensivo con detalle, horarios y automatización',
    badge: 'Recomendado',
    priceLabel: 'Acceso abierto (Testing)',
    features: [
      '25 usos de IA por día',
      'Hidratación detallada con horarios y tipos de bebida',
      'Ayuno intermitente, rutinas de comidas y fibra/azúcar',
      'Rutinas y comidas custom ilimitadas + Strava sync',
      'Telemetría avanzada (tablero visual de progreso)',
      'Hasta 5 misiones activas, 90 días de historial y todas las paletas',
    ],
  },
  {
    id: 'elite',
    name: 'Elite',
    tagline: 'Máxima capacidad, trazabilidad e identidad exclusiva',
    badge: 'Máximo nivel',
    priceLabel: 'Acceso abierto (Testing)',
    features: [
      'Todo lo incluido en Pro',
      '100 usos de IA por día para uso intensivo',
      'Misiones secundarias e historial ilimitados',
      'Insignia Elite y cosméticos exclusivos en tu perfil',
    ],
  },
];
