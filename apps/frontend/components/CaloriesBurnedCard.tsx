'use client';

import { Plus, Footprints, CheckCircle2 } from 'lucide-react';

interface CaloriesBurnedCardProps {
  caloriesBurned: number;
  goalReached: number;
  steps?: number;
  stepGoal?: number;
  workoutsCount?: number;
  onPressAdd: () => void;
  onPressSteps?: () => void;
  className?: string;
}

/**
 * Tarjeta compacta de actividad / calorías quemadas estilo BitePal.
 */
export default function CaloriesBurnedCard({
  caloriesBurned,
  goalReached,
  steps = 0,
  stepGoal = 8000,
  workoutsCount = 0,
  onPressAdd,
  onPressSteps,
  className,
}: CaloriesBurnedCardProps) {
  const metaAlcanzada = goalReached > 0 || (stepGoal > 0 && steps >= stepGoal);
  const stepPct = stepGoal > 0 ? Math.min(100, Math.round((steps / stepGoal) * 100)) : 0;
  const activitySubtitle =
    steps > 0
      ? `${steps.toLocaleString('es-AR')} / ${stepGoal.toLocaleString('es-AR')} pasos`
      : workoutsCount > 0
        ? `${workoutsCount} ${workoutsCount === 1 ? 'entrenamiento' : 'entrenamientos'}`
        : 'Toca para sumar pasos';

  return (
    <section
      aria-label="Calorías por quemar"
      className={`rounded-[22px] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 py-3.5 shadow-[0_2px_12px_rgba(0,0,0,0.03)] dark:shadow-none ${className ?? ''}`}
    >
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onPressSteps}
          disabled={!onPressSteps}
          className={`flex min-w-0 flex-1 items-center gap-3 text-left ${
            onPressSteps ? 'cursor-pointer rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]' : ''
          }`}
        >
          <div
            aria-hidden="true"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--status-success)]/15 text-[var(--status-success)] ring-1 ring-[var(--status-success)]/30"
          >
            <Footprints className="h-5 w-5" />
          </div>

          <div className="min-w-0 flex-1 tabular-nums">
            <div className="flex flex-wrap items-baseline gap-1.5">
              <span className="text-[18px] font-extrabold leading-tight tracking-[-0.02em] text-[var(--text-primary)]">
                {caloriesBurned.toLocaleString('es-AR')}
              </span>
              <span className="text-[13px] font-semibold text-[var(--text-secondary)]">
                kcal quemadas
              </span>
            </div>

            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-[var(--text-muted)]">
              <span>{activitySubtitle}</span>
              {metaAlcanzada ? (
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--status-success)]">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Meta alcanzada
                </span>
              ) : null}
            </div>

            {steps > 0 ? (
              <div className="mt-1.5 h-1 w-full max-w-[180px] overflow-hidden rounded-full bg-[var(--surface-inset)]">
                <div
                  className="h-full rounded-full bg-[var(--status-success)] transition-[width] duration-300"
                  style={{ width: `${stepPct}%` }}
                />
              </div>
            ) : null}
          </div>
        </button>

        <button
          type="button"
          onClick={onPressAdd}
          aria-label="Agregar actividad"
          className="flex h-11 w-11 sm:h-10 sm:w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-inset)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
