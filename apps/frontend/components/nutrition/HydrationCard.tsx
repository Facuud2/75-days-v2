'use client';

import { useEffect, useState } from 'react';
import { Clock, Droplet, Plus, SlidersHorizontal } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  hydrationService,
  type HydrationDaySummary,
} from '@/lib/api/hydration';
import {
  DEFAULT_DAILY_WATER_GOAL_ML,
  formatHydrationVolume,
  getDrinkTypeMeta,
  HYDRATION_PRESETS,
  type HydrationDrinkType,
} from '@/lib/utils/hydration';
import { usePlan } from '@/hooks/usePlan';
import HydrationSheet from './HydrationSheet';

interface HydrationCardProps {
  selectedDate: string;
  isToday: boolean;
  onHydrationSynced?: () => void;
}

function formatTimeHHMM(isoString: string): string {
  try {
    const dt = new Date(isoString);
    if (Number.isNaN(dt.getTime())) return '--:--';
    return dt.toLocaleTimeString('es-AR', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    return '--:--';
  }
}

export default function HydrationCard({
  selectedDate,
  isToday,
  onHydrationSynced,
}: HydrationCardProps) {
  const { hasFeature, openUpgrade } = usePlan();
  const canUseHydration = hasFeature('detailedHydration');

  const [summary, setSummary] = useState<HydrationDaySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [submittingPreset, setSubmittingPreset] = useState<string | null>(null);
  const [isSheetOpen, setIsSheetOpen] = useState(false);

  useEffect(() => {
    let active = true;
    hydrationService
      .getDay(selectedDate)
      .then((data) => {
        if (active) setSummary(data);
      })
      .catch(() => {
        if (active) {
          setSummary((prev) =>
            prev ?? {
              date: selectedDate,
              totalMl: 0,
              goalMl: DEFAULT_DAILY_WATER_GOAL_ML,
              progressPct: 0,
              entriesCount: 0,
              entries: [],
            }
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedDate]);

  const handleQuickAdd = async (
    presetId: string,
    amountMl: number,
    drinkType: HydrationDrinkType
  ) => {
    if (!canUseHydration) {
      openUpgrade('La hidratación detallada con horarios requiere el plan Pro.');
      return;
    }

    try {
      setSubmittingPreset(presetId);
      const now = new Date();
      const loggedAt = isToday
        ? now.toISOString()
        : new Date(`${selectedDate}T12:00:00`).toISOString();

      const res = await hydrationService.log({
        date: selectedDate,
        amountMl,
        drinkType,
        loggedAt,
      });
      setSummary(res.summary);
      toast.success(`+${amountMl} ml registrados`);
      onHydrationSynced?.();
    } catch (error: any) {
      if (error?.code === 'PLAN_FEATURE_REQUIRED') {
        openUpgrade(error.message);
      } else {
        toast.error(error?.message || 'No se pudo registrar la hidratación');
      }
    } finally {
      setSubmittingPreset(null);
    }
  };

  const totalMl = summary?.totalMl ?? 0;
  const goalMl = summary?.goalMl ?? DEFAULT_DAILY_WATER_GOAL_ML;
  const progressPct = summary?.progressPct ?? 0;
  const recentEntries = (summary?.entries ?? []).slice(0, 3);

  return (
    <>
      <section
        className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 sm:p-5"
        aria-label="Hidratación detallada"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
              <Droplet size={18} strokeWidth={2} aria-hidden="true" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                Hidratación con horarios
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                {loading
                  ? 'Cargando registros...'
                  : `${formatHydrationVolume(totalMl)} de ${formatHydrationVolume(goalMl)} (${progressPct}%)`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsSheetOpen(true)}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-raised)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <SlidersHorizontal size={13} aria-hidden="true" />
            <span>Detalle</span>
          </button>
        </div>

        {/* Progress bar */}
        <div
          className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--surface-inset)]"
          role="progressbar"
          aria-label="Progreso diario de hidratación"
          aria-valuenow={progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="h-full rounded-full bg-sky-500 transition-all duration-300"
            style={{ width: `${Math.min(100, progressPct)}%` }}
          />
        </div>

        {/* Quick presets */}
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {HYDRATION_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              disabled={submittingPreset === preset.id}
              onClick={() =>
                handleQuickAdd(preset.id, preset.amountMl, preset.drinkType)
              }
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-2.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-raised)] active:scale-95 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <Plus size={13} className="text-sky-400" aria-hidden="true" />
              <span className="truncate">
                {preset.amountMl}ml · {preset.label.split(' ')[0]}
              </span>
            </button>
          ))}
        </div>

        {/* Recent entries with exact time */}
        {recentEntries.length > 0 ? (
          <div className="mt-3 space-y-1.5 border-t border-[var(--divider)] pt-3">
            {recentEntries.map((entry) => {
              const meta = getDrinkTypeMeta(entry.drinkType);
              return (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2 text-[var(--text-secondary)]">
                    <Clock size={12} className="shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                    <span className="font-mono text-[11px] font-semibold text-[var(--text-primary)]">
                      {formatTimeHHMM(entry.loggedAt)}
                    </span>
                    <span className="truncate">{meta.label}</span>
                    {entry.notes ? (
                      <span className="truncate text-[var(--text-muted)]">
                        · {entry.notes}
                      </span>
                    ) : null}
                  </div>
                  <span className="shrink-0 font-semibold text-sky-400">
                    +{entry.amountMl} ml
                  </span>
                </div>
              );
            })}
            {(summary?.entriesCount ?? 0) > 3 && (
              <button
                type="button"
                onClick={() => setIsSheetOpen(true)}
                className="pt-1 text-[11px] font-semibold text-[var(--accent-text)] hover:underline"
              >
                Ver los {summary?.entriesCount} registros del día →
              </button>
            )}
          </div>
        ) : (
          <p className="mt-3 border-t border-[var(--divider)] pt-2.5 text-xs text-[var(--text-muted)]">
            Todavía no registraste líquidos hoy. Usá los accesos rápidos o cargá un horario exacto.
          </p>
        )}
      </section>

      {isSheetOpen ? (
        <HydrationSheet
          open={isSheetOpen}
          onClose={() => setIsSheetOpen(false)}
          selectedDate={selectedDate}
          summary={summary}
          onSummaryChange={(next) => {
            setSummary(next);
            onHydrationSynced?.();
          }}
        />
      ) : null}
    </>
  );
}
