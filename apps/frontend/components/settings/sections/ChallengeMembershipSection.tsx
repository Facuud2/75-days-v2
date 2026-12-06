'use client';

import React from 'react';
import { Check, Crown, Infinity as InfinityIcon, Shield, Sparkles, Target } from 'lucide-react';
import { useChallengeStore } from '@/store/useChallengeStore';
import { useUIStore } from '@/store/useUIStore';
import { usePlan } from '@/hooks/usePlan';
import { PLAN_CATALOG, type PlanTier } from '@/lib/plans/entitlements';
import { SettingsGroup } from '../SettingsGroup';
import { SettingsRow } from '../SettingsRow';

const PLAN_VISUALS: Record<
  PlanTier,
  { icon: React.ElementType; iconColor: string; iconBg: string }
> = {
  basico: {
    icon: Shield,
    iconColor: 'text-[var(--text-muted)]',
    iconBg: 'bg-[var(--surface-inset)]',
  },
  pro: {
    icon: Sparkles,
    iconColor: 'text-amber-500',
    iconBg: 'bg-amber-500/15',
  },
  elite: {
    icon: InfinityIcon,
    iconColor: 'text-[var(--accent-text)]',
    iconBg: 'bg-rose-500/15',
  },
};

export const MEMBERSHIP_PLANS = PLAN_CATALOG;

export function ChallengeMembershipDetails() {
  const { isActive } = useChallengeStore();
  const { openPlansModal } = useUIStore();
  const { tier, changePlanTier, isUpdatingPlan } = usePlan();

  return (
    <div className="space-y-6">
      <SettingsGroup
        title="Desafío"
        footer={
          isActive
            ? 'Si elegís un nuevo programa, tu progreso de días actual regresará a cero y empezarás desde el día 1.'
            : undefined
        }
      >
        <SettingsRow
          icon={Target}
          iconBgClass="bg-rose-500/15"
          iconColorClass="text-[var(--accent-text)]"
          title={isActive ? 'Cambiar o reiniciar plan' : 'Sin desafío activo'}
          subtitle={
            isActive
              ? 'Gestioná tu programa en curso'
              : 'Explorá y seleccioná un nuevo desafío para comenzar'
          }
          detail={isActive ? 'Explorar' : 'Ver planes'}
          onClick={openPlansModal}
        />
      </SettingsGroup>

      <div className="space-y-2">
        <h3 className="px-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
          Membresía (Modo Testing)
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {PLAN_CATALOG.map((plan) => {
            const visual = PLAN_VISUALS[plan.id];
            const Icon = visual.icon;
            const isCurrent = tier === plan.id;
            return (
              <div
                key={plan.id}
                className={`relative flex flex-col rounded-2xl border p-4 transition-all duration-150 ${
                  isCurrent
                    ? 'border-[var(--accent-fill)] bg-rose-500/10 shadow-sm'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-card)]'
                }`}
              >
                {plan.badge && !isCurrent && (
                  <span className="absolute -top-2.5 right-3 rounded-full bg-amber-500 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-950 shadow-sm">
                    {plan.badge}
                  </span>
                )}
                {isCurrent && (
                  <span className="absolute -top-2.5 right-3 rounded-full bg-[var(--accent-fill)] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--on-accent)] shadow-sm">
                    Actual
                  </span>
                )}

                <div
                  className={`${visual.iconBg} mb-3 flex h-9 w-9 items-center justify-center rounded-xl`}
                >
                  <Icon className={`h-4 w-4 ${visual.iconColor}`} />
                </div>

                <h4 className="text-sm font-bold text-[var(--text-primary)]">
                  {plan.name}
                </h4>
                <p
                  className={`mt-0.5 mb-3 text-xs font-semibold ${
                    isCurrent
                      ? 'text-[var(--accent-text)]'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  {plan.priceLabel}
                </p>

                <ul className="mb-4 flex-1 space-y-1.5">
                  {plan.features.map((feature) => (
                    <li
                      key={feature}
                      className="flex items-start gap-2 text-xs text-[var(--text-secondary)]"
                    >
                      <Check
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--status-success)]"
                        aria-hidden="true"
                      />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>

                {isCurrent ? (
                  <div className="flex min-h-[40px] items-center justify-center rounded-xl border border-[var(--accent-fill)]/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-[var(--accent-text)]">
                    Plan actual
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={isUpdatingPlan}
                    onClick={() => changePlanTier(plan.id)}
                    className="min-h-[40px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-raised)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:opacity-60"
                  >
                    Elegir {plan.name}
                  </button>
                )}
              </div>
            );
          })}
        </div>
        <p className="px-1 pt-1 text-center text-xs text-[var(--text-muted)]">
          Cambiá de plan libremente para probar cuotas de IA, hidratación con horarios y comportamiento de downgrade.
        </p>
      </div>
    </div>
  );
}

interface ChallengeMembershipSummaryProps {
  onOpenPlansSheet: () => void;
}

export function ChallengeMembershipSummary({
  onOpenPlansSheet,
}: ChallengeMembershipSummaryProps) {
  const { isActive } = useChallengeStore();
  const { openPlansModal } = useUIStore();
  const { tierLabel } = usePlan();

  return (
    <SettingsGroup title="Desafío y Membresía">
      <SettingsRow
        icon={Target}
        iconBgClass="bg-rose-500/15"
        iconColorClass="text-[var(--accent-text)]"
        title={isActive ? 'Desafío actual' : 'Sin desafío activo'}
        subtitle={
          isActive ? 'Cambiar o reiniciar programa' : 'Explorá los desafíos'
        }
        detail={isActive ? 'Explorar' : 'Ver planes'}
        onClick={openPlansModal}
      />
      <SettingsRow
        icon={Crown}
        iconBgClass="bg-amber-500/15"
        iconColorClass="text-amber-500"
        title="Plan de Membresía"
        subtitle="Probá Básico, Pro o Elite sin pagos"
        detail={tierLabel}
        onClick={onOpenPlansSheet}
      />
    </SettingsGroup>
  );
}
