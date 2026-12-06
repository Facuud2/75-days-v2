'use client';

import type { ReactNode } from 'react';
import { Lock } from 'lucide-react';
import {
  FEATURE_LABELS,
  PLAN_LABELS,
  type PlanFeatureKey,
} from '@/lib/plans/entitlements';
import { usePlan } from '@/hooks/usePlan';

interface FeatureGateProps {
  feature: PlanFeatureKey;
  children: ReactNode;
  mode?: 'lock' | 'badge';
  reason?: string;
  className?: string;
}

/**
 * Renders children normally when unlocked by the user's current plan.
 * When locked (including after a downgrade), keeps existing data visible in
 * grayscale + reduced opacity without deleting anything, and opens MembershipSheet on tap.
 */
export function FeatureGate({
  feature,
  children,
  mode = 'lock',
  reason,
  className = '',
}: FeatureGateProps) {
  const { hasFeature, requiredTierForFeature, openUpgrade } = usePlan();

  if (hasFeature(feature)) {
    return <>{children}</>;
  }

  const requiredTier = requiredTierForFeature(feature);
  const requiredLabel = PLAN_LABELS[requiredTier];
  const featureLabel = FEATURE_LABELS[feature];
  const upgradeMessage =
    reason ?? `${featureLabel} requiere el plan ${requiredLabel}.`;

  if (mode === 'badge') {
    return (
      <button
        type="button"
        onClick={() => openUpgrade(upgradeMessage)}
        className={`inline-flex max-w-full min-w-0 min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-2.5 py-1 text-xs font-medium text-[var(--text-muted)] grayscale opacity-75 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${className}`}
        aria-label={`${featureLabel} — Disponible en ${requiredLabel}`}
      >
        <Lock size={12} strokeWidth={2} className="shrink-0" aria-hidden="true" />
        <span className="truncate">{children}</span>
        <span className="shrink-0 rounded-md bg-[var(--surface-raised)] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
          {requiredLabel}
        </span>
      </button>
    );
  }

  return (
    <div className={`relative overflow-hidden rounded-2xl ${className}`}>
      <div
        className="pointer-events-none select-none grayscale opacity-55 transition-all"
        aria-hidden="true"
        inert
      >
        {children}
      </div>

      <div className="absolute inset-0 flex items-center justify-center bg-[var(--surface-card)]/35 p-3 backdrop-blur-[1px]">
        <button
          type="button"
          onClick={() => openUpgrade(upgradeMessage)}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)]/95 px-4 py-2 text-xs font-semibold text-[var(--text-primary)] shadow-md transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <Lock size={14} className="shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
          <span>Disponible en {requiredLabel}</span>
        </button>
      </div>
    </div>
  );
}
