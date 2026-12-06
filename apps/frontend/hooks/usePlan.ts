'use client';

import { useCallback, useMemo } from 'react';
import {
  getEntitlements,
  getPlanLimit,
  hasFeature,
  normalizePlanTier,
  PLAN_LABELS,
  requiredTierForFeature,
  type PlanFeatureKey,
  type PlanLimitKey,
  type PlanTier,
} from '@/lib/plans/entitlements';
import { useAuthStore } from '@/store/useAuthStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useUIStore } from '@/store/useUIStore';

export function usePlan() {
  const userPlanTier = useAuthStore((s) => s.user?.planTier);
  const selectedPlan = useSettingsStore((s) => s.selectedPlan);
  const aiUsage = useSettingsStore((s) => s.aiUsage);
  const isUpdatingPlan = useSettingsStore((s) => s.isUpdatingPlan);
  const syncPlanFromServer = useSettingsStore((s) => s.syncPlanFromServer);
  const changePlanTier = useSettingsStore((s) => s.changePlanTier);
  const openMembershipSheet = useUIStore((s) => s.openMembershipSheet);

  const tier: PlanTier = useMemo(
    () => normalizePlanTier(userPlanTier ?? selectedPlan),
    [userPlanTier, selectedPlan]
  );

  const entitlements = useMemo(() => getEntitlements(tier), [tier]);

  const canUse = useCallback(
    (feature: PlanFeatureKey) => hasFeature(tier, feature),
    [tier]
  );

  const getLimit = useCallback(
    (limitKey: PlanLimitKey) => getPlanLimit(tier, limitKey),
    [tier]
  );

  const openUpgrade = useCallback(
    (reason?: string) => {
      openMembershipSheet(reason);
    },
    [openMembershipSheet]
  );

  return {
    tier,
    tierLabel: PLAN_LABELS[tier],
    entitlements,
    aiUsage,
    isUpdatingPlan,
    hasFeature: canUse,
    getLimit,
    requiredTierForFeature,
    openUpgrade,
    refreshPlan: syncPlanFromServer,
    changePlanTier,
  };
}
