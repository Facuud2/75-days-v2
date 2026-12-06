import { getCorePrisma } from '../db';
import {
  FEATURE_LABELS,
  getEntitlements,
  hasFeature,
  normalizePlanTier,
  PLAN_LABELS,
  requiredTierForFeature,
  type PlanFeatureKey,
  type PlanLimitKey,
  type PlanTier,
} from '../../plans/entitlements';

const PLAN_CACHE_TTL_MS = 15_000;
const MAX_CACHE_ENTRIES = 2_000;
const planCache = new Map<string, { tier: PlanTier; expiresAt: number }>();

export function invalidateUserPlanTierCache(userId?: string): void {
  if (!userId) {
    planCache.clear();
    return;
  }
  planCache.delete(userId);
}

/**
 * Resolves the user's persisted plan tier from Core DB with a short in-memory TTL cache.
 * Falls back safely to 'basico' if the column is missing in an unmigrated DB.
 */
export async function getUserPlanTier(userId: string): Promise<PlanTier> {
  const now = Date.now();
  const cached = planCache.get(userId);
  if (cached && cached.expiresAt > now) {
    return cached.tier;
  }

  try {
    const prisma = getCorePrisma();
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { planTier: true },
    });
    const tier = normalizePlanTier(user?.planTier);
    if (planCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = planCache.keys().next().value;
      if (oldestKey) planCache.delete(oldestKey);
    }
    planCache.set(userId, { tier, expiresAt: now + PLAN_CACHE_TTL_MS });
    return tier;
  } catch (error) {
    console.warn('[planTier] Falling back to basico due to lookup error:', error);
    return 'basico';
  }
}

export interface PlanGateErrorPayload {
  error: string;
  code: 'PLAN_FEATURE_REQUIRED' | 'PLAN_LIMIT_REACHED' | 'PLAN_AI_QUOTA_EXCEEDED';
  currentTier: PlanTier;
  requiredTier: PlanTier;
  feature?: PlanFeatureKey;
  limitKey?: PlanLimitKey;
  used?: number;
  limit?: number;
}

export function buildPlanRequiredPayload(params: {
  code?: PlanGateErrorPayload['code'];
  feature?: PlanFeatureKey;
  limitKey?: PlanLimitKey;
  currentTier: PlanTier;
  requiredTier: PlanTier;
  message: string;
  used?: number;
  limit?: number;
}): PlanGateErrorPayload {
  return {
    error: params.message,
    code:
      params.code ??
      (params.feature ? 'PLAN_FEATURE_REQUIRED' : 'PLAN_LIMIT_REACHED'),
    currentTier: params.currentTier,
    requiredTier: params.requiredTier,
    ...(params.feature ? { feature: params.feature } : {}),
    ...(params.limitKey ? { limitKey: params.limitKey } : {}),
    ...(params.used !== undefined ? { used: params.used } : {}),
    ...(params.limit !== undefined ? { limit: params.limit } : {}),
  };
}

export function buildFeatureDeniedResponse(
  currentTier: PlanTier,
  feature: PlanFeatureKey
): Response | null {
  if (hasFeature(currentTier, feature)) return null;
  const requiredTier = requiredTierForFeature(feature);
  const label = FEATURE_LABELS[feature];
  const requiredLabel = PLAN_LABELS[requiredTier];
  return Response.json(
    buildPlanRequiredPayload({
      code: 'PLAN_FEATURE_REQUIRED',
      feature,
      currentTier,
      requiredTier,
      message: `${label} está disponible a partir del plan ${requiredLabel}.`,
    }),
    { status: 403 }
  );
}

export { getEntitlements, hasFeature, normalizePlanTier, requiredTierForFeature };
