'use client';

import { Check, Crown, Shield, Sparkles } from 'lucide-react';
import BottomSheet from './BottomSheet';

export type MembershipTier = 'basico' | 'pro' | 'elite';

export const MEMBERSHIP_STORAGE_KEY = '75days:membership-tier';

interface TierOption {
  id: MembershipTier;
  name: string;
  tagline: string;
  priceLabel: string;
  features: string[];
  icon: typeof Shield;
}

const TIER_OPTIONS: TierOption[] = [
  {
    id: 'basico',
    name: 'Básico',
    tagline: 'Seguimiento esencial para sostener el reto diario',
    priceLabel: 'Incluido',
    features: [
      'Reto de 75 días y registro de hábitos diarios',
      'Control de peso, IMC y comidas del día',
      'Logros y resumen de progreso',
    ],
    icon: Shield,
  },
  {
    id: 'pro',
    name: 'Pro',
    tagline: 'Entrenador IA y análisis completo de salud',
    priceLabel: 'Recomendado',
    features: [
      'Todo lo incluido en Básico',
      'Planes semanales y rutinas con entrenador IA',
      'Sincronización con Strava y análisis nutricional',
    ],
    icon: Sparkles,
  },
  {
    id: 'elite',
    name: 'Elite',
    tagline: 'Telemetría avanzada e identidad personalizada',
    priceLabel: 'Máximo nivel',
    features: [
      'Todo lo incluido en Pro',
      'Métricas avanzadas de rendimiento y recuperación',
      'Exportación y tarjetas de perfil personalizadas',
    ],
    icon: Crown,
  },
];

/** Devuelve el nombre legible de la membresía seleccionada. */
export function membershipLabel(tier: MembershipTier): string {
  if (tier === 'elite') return 'Elite';
  if (tier === 'pro') return 'Pro';
  return 'Básico';
}

interface MembershipSheetProps {
  open: boolean;
  onClose: () => void;
  currentTier: MembershipTier;
  onSelectTier: (tier: MembershipTier) => void;
}

/**
 * Selector de plan/membresía (Básico, Pro, Elite) persistido en el dispositivo.
 */
export default function MembershipSheet({
  open,
  onClose,
  currentTier,
  onSelectTier,
}: MembershipSheetProps) {
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Tu membresía"
      description="Elige el nivel de plan que quieres mostrar y usar en tu perfil."
    >
      <div className="space-y-3" role="radiogroup" aria-label="Planes de membresía">
        {TIER_OPTIONS.map((option) => {
          const Icon = option.icon;
          const selected = currentTier === option.id;

          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => {
                onSelectTier(option.id);
                onClose();
              }}
              className="w-full rounded-2xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2"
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
        La selección del plan se guarda en este dispositivo como preferencia visual de tu perfil.
      </p>
    </BottomSheet>
  );
}
