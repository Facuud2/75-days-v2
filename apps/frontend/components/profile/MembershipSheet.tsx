'use client';

import { Check, Crown, Shield, Sparkles } from 'lucide-react';
import BottomSheet from './BottomSheet';
import {
  PLAN_CATALOG,
  PLAN_LABELS,
  type PlanTier,
} from '@/lib/plans/entitlements';

export type MembershipTier = PlanTier;

export const MEMBERSHIP_STORAGE_KEY = '75days:membership-tier';

const TIER_ICONS: Record<PlanTier, typeof Shield> = {
  basico: Shield,
  pro: Sparkles,
  elite: Crown,
};

/** Devuelve el nombre legible de la membresía seleccionada. */
export function membershipLabel(tier: MembershipTier): string {
  return PLAN_LABELS[tier] ?? 'Básico';
}

interface MembershipSheetProps {
  open: boolean;
  onClose: () => void;
  currentTier: MembershipTier;
  onSelectTier: (tier: MembershipTier) => void | Promise<void>;
  reason?: string | null;
  isUpdating?: boolean;
}

/**
 * Selector unificado de plan/membresía (Básico, Pro, Elite) persistido en el servidor.
 */
export default function MembershipSheet({
  open,
  onClose,
  currentTier,
  onSelectTier,
  reason,
  isUpdating = false,
}: MembershipSheetProps) {
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Tu membresía"
      description="Elegí el plan activo para probar sus beneficios y límites reales en toda la app."
    >
      {reason ? (
        <div
          className="mb-3 rounded-xl border px-3 py-2.5 text-xs leading-relaxed"
          style={{
            backgroundColor: 'var(--surface-inset)',
            borderColor: 'var(--accent-fill)',
            color: 'var(--text-primary)',
          }}
          role="status"
        >
          {reason}
        </div>
      ) : null}

      <div className="space-y-3" role="radiogroup" aria-label="Planes de membresía">
        {PLAN_CATALOG.map((option) => {
          const Icon = TIER_ICONS[option.id];
          const selected = currentTier === option.id;

          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={isUpdating}
              onClick={async () => {
                if (!selected) {
                  await onSelectTier(option.id);
                }
                onClose();
              }}
              className="w-full rounded-2xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 disabled:opacity-60"
              style={{
                backgroundColor: selected ? 'var(--surface-inset)' : 'var(--surface-card)',
                borderColor: selected ? 'var(--accent-fill)' : 'var(--border-subtle)',
              }}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
                    style={{
                      backgroundColor: selected ? 'var(--accent-fill)' : 'var(--surface-inset)',
                      borderColor: selected ? 'var(--accent-fill)' : 'var(--border-subtle)',
                      color: selected ? 'var(--on-accent)' : 'var(--accent-text)',
                    }}
                    aria-hidden="true"
                  >
                    <Icon size={18} strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {option.name}
                      </span>
                      <span
                        className="pv2-chip"
                        style={
                          selected
                            ? {
                                borderColor: 'var(--accent-fill)',
                                color: 'var(--accent-text)',
                              }
                            : undefined
                        }
                      >
                        {option.priceLabel}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs leading-snug" style={{ color: 'var(--text-muted)' }}>
                      {option.tagline}
                    </p>
                  </div>
                </div>

                <span
                  className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border"
                  style={{
                    backgroundColor: selected ? 'var(--accent-fill)' : 'transparent',
                    borderColor: selected ? 'var(--accent-fill)' : 'var(--border-control)',
                    color: selected ? 'var(--on-accent)' : 'transparent',
                  }}
                  aria-hidden="true"
                >
                  <Check size={14} strokeWidth={2.5} />
                </span>
              </div>

              <ul className="mt-3 space-y-1.5 border-t pt-3" style={{ borderColor: 'var(--divider)' }}>
                {option.features.map((feature) => (
                  <li
                    key={feature}
                    className="flex items-center gap-2 text-xs leading-snug"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    <Check
                      size={13}
                      strokeWidth={2}
                      className="shrink-0"
                      style={{ color: selected ? 'var(--accent-text)' : 'var(--text-muted)' }}
                      aria-hidden="true"
                    />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            </button>
          );
        })}
      </div>

      <p className="mt-4 text-center text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
        Acceso abierto sin pagos durante testing. Si bajás a un plan menor, tus datos se conservan y los módulos superiores quedan bloqueados en gris.
      </p>
    </BottomSheet>
  );
}
