'use client';

import { useId } from 'react';
import {
  Activity,
  Check,
  ChevronRight,
  Clock,
  Flame,
  History,
  Play,
  Plus,
} from 'lucide-react';

export interface DailyActivityPoint {
  date: string;
  shortLabel: string;
  fullLabel: string;
  minutes: number;
  calories: number;
  workouts: number;
  isToday: boolean;
}

interface FitnessBalanceHeroProps {
  todayMinutes: number;
  requiredMin: number;
  todayCalories: number;
  weeklyWorkouts: number;
  weeklyMinutes: number;
  dailySeries: DailyActivityPoint[];
  hasActiveWorkout: boolean;
  onStartPrimary: () => void;
  onOpenLogModal: () => void;
  onOpenHistory: () => void;
  onOpenTodayDetail: () => void;
  onOpenWeeklyDetail: () => void;
}

function clampRatio(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(1, value);
}

/**
 * Bento Balance & Anillos hero for /fitness.
 * Combines concentric 3-ring activity telemetry, quick history access,
 * balanced primary/secondary pill actions, and a 2-column bento strip.
 */
export default function FitnessBalanceHero({
  todayMinutes,
  requiredMin,
  todayCalories,
  weeklyWorkouts,
  weeklyMinutes,
  dailySeries,
  hasActiveWorkout,
  onStartPrimary,
  onOpenLogModal,
  onOpenHistory,
  onOpenTodayDetail,
  onOpenWeeklyDetail,
}: FitnessBalanceHeroProps) {
  const uid = useId();
  const energyGradId = `${uid}-energy`;
  const timeGradId = `${uid}-time`;
  const rhythmGradId = `${uid}-rhythm`;

  const timeRatio = clampRatio(requiredMin > 0 ? todayMinutes / requiredMin : 0);
  const progressPct = Math.min(100, Math.round(timeRatio * 100));
  const dailyDone = todayMinutes >= requiredMin;
  const remainingMin = Math.max(0, requiredMin - todayMinutes);

  // Energy ring targets 500 active kcal (or mirrors time progress if kcal wasn't logged)
  const energyTargetKcal = 500;
  const energyRatio =
    todayCalories > 0
      ? clampRatio(todayCalories / energyTargetKcal)
      : todayMinutes > 0
        ? clampRatio(timeRatio * 0.85)
        : 0;

  // Weekly consistency ring targets 5 active days in the last 7 days
  const activeDaysCount = dailySeries.filter((d) => d.minutes > 0 || d.workouts > 0).length;
  const rhythmRatio = clampRatio(Math.max(activeDaysCount, weeklyWorkouts > 0 ? 1 : 0) / 5);

  const ringSize = 136;
  const center = ringSize / 2;
  const strokeWidth = 10.5;

  const rOuter = 57;
  const cOuter = 2 * Math.PI * rOuter;
  const offsetOuter = cOuter * (1 - Math.max(0.025, energyRatio));

  const rMiddle = 43.5;
  const cMiddle = 2 * Math.PI * rMiddle;
  const offsetMiddle = cMiddle * (1 - Math.max(0.025, timeRatio));

  const rInner = 30;
  const cInner = 2 * Math.PI * rInner;
  const offsetInner = cInner * (1 - Math.max(0.025, rhythmRatio));

  const maxDayMin = Math.max(requiredMin, ...dailySeries.map((d) => d.minutes), 1);

  return (
    <div className="space-y-3">
      {/* Main Balance & Concentric Rings Card */}
      <section
        aria-label="Balance diario de entrenamiento"
        className="rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 sm:p-5"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-[15px] font-bold tracking-[-0.015em] text-[var(--text-primary)]">
              Balance de hoy
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Meta diaria de {requiredMin} min · Reto 75 Days
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold tabular-nums ${
                dailyDone
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'bg-[var(--surface-raised)] text-[var(--text-secondary)]'
              }`}
            >
              {dailyDone ? (
                <>
                  <Check className="h-3 w-3" strokeWidth={2.5} aria-hidden="true" />
                  Cumplido
                </>
              ) : (
                `Faltan ${remainingMin}m`
              )}
            </span>

            <button
              type="button"
              onClick={onOpenHistory}
              aria-label="Ver historial de entrenamientos pasados"
              title="Ver historial de entrenamientos"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-inset)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <History className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Left: 3 Color-Coded Telemetry Rows | Right: Concentric 3-Ring Gauge */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-[140px] flex-1 space-y-3">
            <div className="flex items-center gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                <Clock className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[var(--text-muted)]">Tiempo</p>
                <p className="truncate text-base font-bold leading-tight text-[var(--text-primary)] tabular-nums">
                  {todayMinutes.toLocaleString('es-AR')}{' '}
                  <span className="text-xs font-medium text-[var(--text-muted)]">
                    / {requiredMin.toLocaleString('es-AR')} min
                  </span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400">
                <Flame className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[var(--text-muted)]">Energía</p>
                <p className="truncate text-base font-bold leading-tight text-[var(--text-primary)] tabular-nums">
                  {Math.round(todayCalories).toLocaleString('es-AR')}{' '}
                  <span className="text-xs font-medium text-[var(--text-muted)]">kcal</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400">
                <Activity className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[var(--text-muted)]">Constancia 7d</p>
                <p className="truncate text-base font-bold leading-tight text-[var(--text-primary)] tabular-nums">
                  {weeklyWorkouts.toLocaleString('es-AR')}{' '}
                  <span className="text-xs font-medium text-[var(--text-muted)]">
                    {weeklyWorkouts === 1 ? 'sesión' : 'sesiones'}
                  </span>
                </p>
              </div>
            </div>
          </div>

          {/* Concentric 3-Ring Activity Gauge */}
          <div
            className="relative flex h-[136px] w-[136px] shrink-0 items-center justify-center sm:h-[144px] sm:w-[144px]"
            role="img"
            aria-label={`Progreso diario ${progressPct}%, ${todayMinutes} de ${requiredMin} minutos, ${Math.round(todayCalories)} kilocalorías, ${activeDaysCount} de 7 días activos`}
          >
            <svg
              viewBox={`0 0 ${ringSize} ${ringSize}`}
              className="h-full w-full -rotate-90"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id={energyGradId} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FA114F" />
                  <stop offset="100%" stopColor="#FF5277" />
                </linearGradient>
                <linearGradient id={timeGradId} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#22C55E" />
                  <stop offset="100%" stopColor="#92E82A" />
                </linearGradient>
                <linearGradient id={rhythmGradId} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#0EA5E9" />
                  <stop offset="100%" stopColor="#38BDF8" />
                </linearGradient>
              </defs>

              {/* Outer Ring: Energy */}
              <circle
                cx={center}
                cy={center}
                r={rOuter}
                fill="none"
                stroke="#FA114F"
                strokeOpacity={0.16}
                strokeWidth={strokeWidth}
              />
              <circle
                cx={center}
                cy={center}
                r={rOuter}
                fill="none"
                stroke={`url(#${energyGradId})`}
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                strokeDasharray={cOuter}
                strokeDashoffset={offsetOuter}
                className="transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none"
              />

              {/* Middle Ring: Daily Time Goal */}
              <circle
                cx={center}
                cy={center}
                r={rMiddle}
                fill="none"
                stroke="#22C55E"
                strokeOpacity={0.16}
                strokeWidth={strokeWidth}
              />
              <circle
                cx={center}
                cy={center}
                r={rMiddle}
                fill="none"
                stroke={`url(#${timeGradId})`}
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                strokeDasharray={cMiddle}
                strokeDashoffset={offsetMiddle}
                className="transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none"
              />

              {/* Inner Ring: Weekly Rhythm */}
              <circle
                cx={center}
                cy={center}
                r={rInner}
                fill="none"
                stroke="#0EA5E9"
                strokeOpacity={0.16}
                strokeWidth={strokeWidth}
              />
              <circle
                cx={center}
                cy={center}
                r={rInner}
                fill="none"
                stroke={`url(#${rhythmGradId})`}
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                strokeDasharray={cInner}
                strokeDashoffset={offsetInner}
                className="transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none"
              />
            </svg>

            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-[22px] font-extrabold leading-none tracking-[-0.03em] text-[var(--text-primary)] tabular-nums">
                {progressPct}%
              </span>
              <span className="mt-1 text-[10px] font-semibold text-[var(--text-muted)]">
                {dailyDone ? 'cumplido' : 'meta hoy'}
              </span>
            </div>
          </div>
        </div>

        {/* Balanced Action Row: Matching Height, Geometry & Visual Weight */}
        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onStartPrimary}
            className="inline-flex h-12 min-w-[140px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-[var(--accent-fill)] px-5 text-sm font-bold text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-fill-hover)] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface-card)]"
          >
            <Play className="h-4 w-4 shrink-0 fill-current" aria-hidden="true" />
            <span className="truncate">
              {hasActiveWorkout ? 'Seguir sesión' : 'Entrenar ahora'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenLogModal}
            className="inline-flex h-12 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-4 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-raised)] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <Plus className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
            <span>Registrar</span>
          </button>
        </div>
      </section>

      {/* 2-Column Bento Strip: Daily Goal Bar + 7-Day Rhythm Mini Bars */}
      <div className="grid grid-cols-2 gap-3">
        {/* Left Bento KPI: Daily Goal */}
        <button
          type="button"
          onClick={onOpenTodayDetail}
          aria-label={`Tiempo hoy: ${todayMinutes.toLocaleString('es-AR')} de ${requiredMin.toLocaleString('es-AR')} minutos, ${
            dailyDone
              ? 'objetivo diario cerrado'
              : `te faltan ${remainingMin.toLocaleString('es-AR')} minutos`
          }. Tocá para ver el detalle por hora de hoy.`}
          className="group flex min-w-0 cursor-pointer flex-col justify-between overflow-hidden rounded-[22px] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 text-left transition-[background-color,border-color,transform] duration-150 hover:border-[var(--border-control)]/45 hover:bg-[var(--surface-inset)]/40 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <div className="w-full min-w-0">
            <div className="flex items-center justify-between gap-1.5">
              <p className="truncate text-xs font-semibold text-[var(--text-secondary)]">
                Tiempo hoy
              </p>
              <ChevronRight
                className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform duration-150 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </div>
            <div className="mt-2 flex flex-wrap items-baseline gap-x-1 tabular-nums">
              <span className="text-2xl font-extrabold tracking-[-0.025em] text-[var(--text-primary)]">
                {todayMinutes.toLocaleString('es-AR')}
              </span>
              <span className="text-xs font-semibold text-[var(--text-muted)]">
                / {requiredMin.toLocaleString('es-AR')} min
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              {dailyDone
                ? 'Objetivo diario cerrado'
                : `Te faltan ${remainingMin.toLocaleString('es-AR')} min`}
            </p>
          </div>

          <div
            aria-hidden="true"
            className="mt-3.5 h-2 w-full overflow-hidden rounded-full bg-[var(--progress-track)]"
          >
            <div
              className={`h-full rounded-full transition-[width] duration-500 ease-out motion-reduce:transition-none ${
                dailyDone ? 'bg-emerald-500' : 'bg-[var(--accent-fill)]'
              }`}
              style={{ width: `${Math.max(progressPct, todayMinutes > 0 ? 6 : 0)}%` }}
            />
          </div>
        </button>

        {/* Right Bento KPI: 7-Day Activity Pill Bars */}
        <button
          type="button"
          onClick={onOpenWeeklyDetail}
          aria-label={`Últimos 7 días: ${weeklyMinutes.toLocaleString('es-AR')} minutos en total, ${activeDaysCount} de 7 días activos. Tocá para ver el detalle diario.`}
          className="group flex min-w-0 cursor-pointer flex-col justify-between overflow-hidden rounded-[22px] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 text-left transition-[background-color,border-color,transform] duration-150 hover:border-[var(--border-control)]/45 hover:bg-[var(--surface-inset)]/40 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <div className="w-full min-w-0">
            <div className="flex items-center justify-between gap-1.5">
              <p className="truncate text-xs font-semibold text-[var(--text-secondary)]">
                Últimos 7 días
              </p>
              <ChevronRight
                className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform duration-150 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </div>
            <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-1.5 gap-y-1">
              <div className="flex items-baseline gap-1 tabular-nums">
                <span className="text-2xl font-extrabold tracking-[-0.025em] text-[var(--text-primary)]">
                  {weeklyMinutes.toLocaleString('es-AR')}
                </span>
                <span className="text-xs font-semibold text-[var(--text-muted)]">min</span>
              </div>
              <span className="shrink-0 rounded-full bg-[var(--surface-raised)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-muted)] tabular-nums">
                {activeDaysCount}/7d
              </span>
            </div>
          </div>

          <div
            className="mt-3 flex h-11 w-full items-end justify-between gap-1.5"
            aria-hidden="true"
          >
            {dailySeries.map((point) => {
              const heightPct =
                point.minutes > 0
                  ? Math.max(22, Math.round((point.minutes / maxDayMin) * 100))
                  : 12;
              return (
                <div
                  key={point.date}
                  className="flex h-full flex-1 flex-col items-center justify-end gap-1"
                  title={`${point.fullLabel}: ${point.minutes} min`}
                >
                  <span
                    className={`w-full max-w-[10px] rounded-full transition-[height] duration-300 ${
                      point.isToday
                        ? 'bg-[var(--accent-fill)]'
                        : point.minutes >= requiredMin
                          ? 'bg-emerald-500/75'
                          : point.minutes > 0
                            ? 'bg-[var(--text-muted)]/45'
                            : 'bg-[var(--progress-track)]'
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                  <span
                    className={`text-[9px] font-semibold leading-none ${
                      point.isToday
                        ? 'text-[var(--accent-text)]'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {point.shortLabel}
                  </span>
                </div>
              );
            })}
          </div>
        </button>
      </div>
    </div>
  );
}
