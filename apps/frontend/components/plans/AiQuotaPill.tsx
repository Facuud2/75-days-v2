'use client';

import { Sparkles } from 'lucide-react';
import { usePlan } from '@/hooks/usePlan';

interface AiQuotaPillProps {
  className?: string;
}

export function AiQuotaPill({ className = '' }: AiQuotaPillProps) {
  const { aiUsage, entitlements, tierLabel, openUpgrade } = usePlan();

  const limit = aiUsage?.limit ?? entitlements.aiDailyQuota;
  const used = aiUsage?.used ?? 0;
  const remaining = aiUsage?.remaining ?? Math.max(0, limit - used);
  const exhausted = remaining <= 0;

  return (
    <button
      type="button"
      onClick={() =>
        openUpgrade(
          exhausted
            ? `Usaste ${used}/${limit} consultas IA hoy en tu plan ${tierLabel}. Cambiá de plan para ampliar tu cuota diaria.`
            : `Tenés ${remaining} de ${limit} usos de IA hoy en tu plan ${tierLabel}. Cada escaneo por foto, transcripción por voz, recomendación o rutina IA consume 1 uso.`
        )
      }
      className={`inline-flex min-h-[28px] items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
        exhausted
          ? 'border-amber-500/40 bg-amber-500/15 text-amber-400'
          : 'border-[var(--border-subtle)] bg-[var(--surface-inset)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
      } ${className}`}
      title="Cuota diaria de IA según tu plan actual"
    >
      <Sparkles size={11} strokeWidth={2} aria-hidden="true" />
      <span>
        IA: {used}/{limit} hoy
      </span>
    </button>
  );
}
