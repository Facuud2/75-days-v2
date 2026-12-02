'use client';

import { useState } from 'react';
import type { DailyActivityPoint } from './FitnessBalanceHero';

interface WeeklyActivityChartCardProps {
  dailySeries: DailyActivityPoint[];
  requiredMin: number;
  weeklyMinutes: number;
  weeklyWorkouts: number;
}

/**
 * Interactive 7-day vertical pill-bar hero chart for the Progreso tab.
 * Integrates weekly totals cleanly into the header and lets users inspect any day.
 */
export default function WeeklyActivityChartCard({
  dailySeries,
  requiredMin,
  weeklyMinutes,
  weeklyWorkouts,
}: WeeklyActivityChartCardProps) {
  const defaultIdx = Math.max(0, dailySeries.length - 1);
  const [selectedIdx, setSelectedIdx] = useState<number>(defaultIdx);

  const activePoint = dailySeries[selectedIdx] ?? dailySeries[defaultIdx];
  const maxMin = Math.max(requiredMin, ...dailySeries.map((d) => d.minutes), 1);
  const goalLineBottomPct = Math.min(92, Math.round((requiredMin / maxMin) * 100));

  return (
    <section
      aria-label="Actividad de los últimos 7 días"
      className="rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-bold tracking-[-0.015em] text-[var(--text-primary)]">
            Ritmo semanal
          </h2>
          <div className="mt-1 flex flex-wrap items-baseline gap-2 tabular-nums">
            <span className="text-3xl font-extrabold tracking-[-0.03em] text-[var(--text-primary)]">
              {weeklyMinutes.toLocaleString('es-AR')}
            </span>
            <span className="text-xs font-semibold text-[var(--text-muted)]">
              min · {weeklyWorkouts.toLocaleString('es-AR')}{' '}
              {weeklyWorkouts === 1 ? 'sesión' : 'sesiones'} (7d)
            </span>
          </div>
        </div>

        {activePoint ? (
          <div className="rounded-2xl border border-[var(--border-subtle)]/75 bg-[var(--surface-raised)] px-3 py-1.5 text-right tabular-nums">
            <p className="text-[11px] font-medium text-[var(--text-muted)]">
              {activePoint.fullLabel}
              {activePoint.isToday ? ' · Hoy' : ''}
            </p>
            <p className="text-sm font-bold text-[var(--text-primary)]">
              {activePoint.minutes.toLocaleString('es-AR')} min
              {activePoint.calories > 0 ? (
                <span className="ml-1.5 text-xs font-medium text-[var(--text-muted)]">
                  · {Math.round(activePoint.calories).toLocaleString('es-AR')} kcal
                </span>
              ) : null}
            </p>
          </div>
        ) : null}
      </div>

      {/* Vertical Pill Bars with Daily Goal Reference Line */}
      <div className="relative mt-5 pt-2">
        <div
          className="pointer-events-none absolute inset-x-0 top-1 bottom-7"
          aria-hidden="true"
        >
          <div
            className="absolute right-0 left-0 flex items-center justify-end border-t border-dashed border-[var(--border-control)]/45"
            style={{ bottom: `${Math.min(100, Math.max(0, goalLineBottomPct))}%` }}
          >
            <span className="-mt-4 rounded bg-[var(--surface-card)] px-1 text-[10px] font-semibold text-[var(--text-muted)] tabular-nums">
              {requiredMin.toLocaleString('es-AR')}m
            </span>
          </div>
        </div>

        <div className="grid h-36 grid-cols-7 items-end gap-2 sm:gap-4">
          {dailySeries.map((point, idx) => {
            const isSelected = idx === selectedIdx;
            const heightPct =
              point.minutes > 0
                ? Math.max(14, Math.round((point.minutes / maxMin) * 100))
                : 8;
            const metGoal = point.minutes >= requiredMin;

            return (
              <button
                key={point.date}
                type="button"
                onClick={() => setSelectedIdx(idx)}
                aria-pressed={isSelected}
                aria-label={`${point.fullLabel}: ${point.minutes} minutos`}
                className="group flex h-full cursor-pointer flex-col items-center justify-end gap-2 rounded-xl py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <div className="flex w-full flex-1 items-end justify-center">
                  <span
                    className={`w-3 rounded-full transition-all duration-300 sm:w-3.5 ${
                      isSelected
                        ? 'bg-[var(--accent-fill)]'
                        : metGoal
                          ? 'bg-emerald-500/75 group-hover:bg-emerald-500'
                          : point.minutes > 0
                            ? 'bg-[var(--text-muted)]/40 group-hover:bg-[var(--text-muted)]/65'
                            : 'bg-[var(--progress-track)] group-hover:bg-[var(--border-control)]/50'
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                </div>
                <span
                  className={`text-[11px] font-semibold tabular-nums ${
                    isSelected
                      ? 'text-[var(--accent-text)]'
                      : point.isToday
                        ? 'text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)]'
                  }`}
                >
                  {point.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
