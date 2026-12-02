'use client';

import {
  Check,
  CheckCircle2,
  ChevronDown,
  Flame,
  Info,
  Layers,
  ListChecks,
  Plus,
  RotateCcw,
  SkipForward,
  Smartphone,
  Timer,
} from 'lucide-react';
import toast from 'react-hot-toast';
import type { CatalogExercise } from '@/lib/api/exerciseCatalog';
import { formatDurationClock, formatMuscleLabel } from '@/lib/constants/fitness';
import type { ActiveExerciseState } from '@/store/useActiveWorkoutStore';
import ExerciseImagePreview from './ExerciseImagePreview';
import type { GuidedRestState } from './ActiveExerciseCard';
import type { HudExerciseSegment } from './WorkoutHudHeader';

interface ImmersiveStrengthStageProps {
  exercise: ActiveExerciseState;
  catalogEntry?: CatalogExercise;
  imageBaseUrl?: string;
  elapsedSec: number;
  elapsedMin: number;
  estimatedKcal: number;
  completedSets: number;
  totalSets: number;
  completedReps: number;
  exerciseSegments: HudExerciseSegment[];
  activeSegmentIndex: number;
  totalExercises: number;
  pausePreview: boolean;
  justConfirmedSetNumber: number | null;
  guidedRest: GuidedRestState | null;
  wakeLockSupported: boolean;
  keepScreenAwake: boolean;
  isFinishing: boolean;
  onMinimize: () => void;
  onToggleWakeLock: (next: boolean) => void;
  onOpenFinish: () => void;
  onOpenRoutineList: () => void;
  onAddExtraSet: () => void;
  onInspectExercise?: (catalogExercise: CatalogExercise) => void;
  onCompleteActiveSet: (uid: string, setId: string, setNumber: number) => void;
}

function formatShortRest(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * Full-Bleed Immersive Stage + Floating Telemetry Dock for live strength sessions.
 * Uses literal #ffffff on dark photographic scrims and semantic --surface-* tokens
 * on the dock so light mode (which inverts --color-white) and dark mode both stay high-contrast.
 */
export default function ImmersiveStrengthStage({
  exercise,
  catalogEntry,
  imageBaseUrl,
  elapsedSec,
  elapsedMin,
  estimatedKcal,
  completedSets,
  totalSets,
  completedReps,
  exerciseSegments,
  activeSegmentIndex,
  totalExercises,
  pausePreview,
  justConfirmedSetNumber,
  guidedRest,
  wakeLockSupported,
  keepScreenAwake,
  isFinishing,
  onMinimize,
  onToggleWakeLock,
  onOpenFinish,
  onOpenRoutineList,
  onAddExtraSet,
  onInspectExercise,
  onCompleteActiveSet,
}: ImmersiveStrengthStageProps) {
  const isResting = Boolean(guidedRest && guidedRest.remainingSec > 0);
  const isConfirming = justConfirmedSetNumber !== null;
  const completedCount = exercise.sets.filter((s) => s.completed).length;
  const totalCount = exercise.sets.length;
  const activeSet = exercise.sets.find((s) => !s.completed) ?? null;
  const goalReached = elapsedMin >= 45;

  const restPct =
    isResting && guidedRest && guidedRest.totalSec > 0
      ? Math.max(0, Math.min(100, Math.round((guidedRest.remainingSec / guidedRest.totalSec) * 100)))
      : 0;

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[var(--surface-page)] text-[var(--text-primary)]">
      {/* TOP HALF: Edge-to-Edge Exercise Stage (always dark photographic backdrop) */}
      <div className="relative min-h-[220px] flex-1 w-full overflow-hidden bg-[#09090b]">
        <ExerciseImagePreview
          images={catalogEntry?.images}
          imageBaseUrl={imageBaseUrl}
          alt={exercise.exerciseName}
          animate={!pausePreview}
          showControls={false}
          className="h-full w-full rounded-none border-0"
        />

        {/* Top scrim for guaranteed contrast on floating header in both light & dark modes */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/75 via-black/30 to-transparent"
          aria-hidden="true"
        />

        {/* Bottom fade seamlessly bridging the stage into the active theme's page ground */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[var(--surface-page)] via-[var(--surface-page)]/50 to-transparent"
          aria-hidden="true"
        />

        {/* Floating Minimalist 3-Element Header */}
        <header className="absolute inset-x-0 top-0 z-20 mx-auto max-w-xl px-4 pt-[calc(0.75rem+env(safe-area-inset-top,0px))]">
          <div className="flex items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={onMinimize}
              aria-label="Minimizar entrenamiento"
              className="flex h-11 w-11 shrink-0 cursor-pointer select-none touch-manipulation items-center justify-center rounded-full border border-[#ffffff]/20 bg-black/55 text-[#ffffff] backdrop-blur-md transition-transform duration-100 ease-out active:scale-95 hover:bg-black/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffffff]"
            >
              <ChevronDown className="h-5 w-5" strokeWidth={2.25} aria-hidden="true" />
            </button>

            <div className="min-w-0 flex-1 text-center">
              <p className="truncate text-[15px] font-bold tracking-[-0.015em] text-[#ffffff] drop-shadow-xs">
                {exercise.exerciseName}
              </p>
              <p className="truncate text-[11px] font-medium text-[#ffffff]/85 drop-shadow-xs">
                {formatMuscleLabel(exercise.primaryMuscle)}
                {isResting && guidedRest?.isExerciseTransition ? ' · Siguiente' : ''}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {wakeLockSupported && (
                <button
                  type="button"
                  onClick={() => {
                    const next = !keepScreenAwake;
                    onToggleWakeLock(next);
                    toast(
                      next
                        ? 'Pantalla siempre encendida activada'
                        : 'Pantalla siempre encendida desactivada',
                      { duration: 1600 }
                    );
                  }}
                  aria-pressed={keepScreenAwake}
                  aria-label={
                    keepScreenAwake
                      ? 'Desactivar pantalla siempre encendida'
                      : 'Mantener pantalla siempre encendida'
                  }
                  className={`relative flex h-11 w-11 cursor-pointer select-none touch-manipulation items-center justify-center rounded-full border backdrop-blur-md transition-transform duration-100 ease-out active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffffff] ${
                    keepScreenAwake
                      ? 'border-emerald-400/60 bg-emerald-600/45 text-[#ffffff]'
                      : 'border-[#ffffff]/20 bg-black/55 text-[#ffffff]/90 hover:bg-black/75'
                  }`}
                >
                  <Smartphone className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                  {keepScreenAwake && (
                    <span
                      className="absolute top-2 right-2 h-2 w-2 rounded-full bg-emerald-400"
                      aria-hidden="true"
                    />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={onOpenRoutineList}
                aria-label="Abrir lista de rutina"
                className="flex h-11 w-11 shrink-0 cursor-pointer select-none touch-manipulation items-center justify-center rounded-full border border-[#ffffff]/20 bg-black/55 text-[#ffffff] backdrop-blur-md transition-transform duration-100 ease-out active:scale-95 hover:bg-black/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffffff]"
              >
                <ListChecks className="h-4 w-4" strokeWidth={2.25} aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Hairline Segmented Exercise Progress Bar */}
          {exerciseSegments.length > 0 && (
            <div
              className="mt-2.5 flex items-center gap-1.5"
              role="progressbar"
              aria-label="Progreso de ejercicios de la rutina"
              aria-valuemin={0}
              aria-valuemax={totalSets || 1}
              aria-valuenow={completedSets}
            >
              {exerciseSegments.map((seg, idx) => {
                const segRatio =
                  seg.totalSets > 0 ? Math.min(1, seg.completedSets / seg.totalSets) : 0;
                const isDone = seg.totalSets > 0 && seg.completedSets >= seg.totalSets;
                const isActive = idx === activeSegmentIndex;
                return (
                  <div
                    key={seg.uid}
                    className="h-1 flex-1 overflow-hidden rounded-full bg-[#ffffff]/30"
                  >
                    <div
                      className={`h-full rounded-full transition-[width] duration-300 ease-out motion-reduce:transition-none ${
                        isDone
                          ? 'bg-emerald-400'
                          : isActive
                            ? 'bg-[var(--accent-fill)]'
                            : 'bg-[#ffffff]/75'
                      }`}
                      style={{
                        width: isDone
                          ? '100%'
                          : `${Math.max(isActive ? 18 : 0, Math.round(segRatio * 100))}%`,
                      }}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </header>

        {/* Floating Technique Chip on Stage */}
        {catalogEntry && onInspectExercise && (
          <button
            type="button"
            onClick={() => onInspectExercise(catalogEntry)}
            className="absolute right-4 bottom-8 z-20 inline-flex min-h-9 cursor-pointer select-none touch-manipulation items-center gap-1.5 rounded-full border border-[#ffffff]/20 bg-black/65 px-3.5 text-xs font-semibold text-[#ffffff] backdrop-blur-md transition-colors hover:bg-black/85 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffffff]"
          >
            <Info className="h-3.5 w-3.5 text-[#ffffff]/90" strokeWidth={2} aria-hidden="true" />
            Técnica
          </button>
        )}
      </div>

      {/* BOTTOM HALF: Floating Telemetry & Action Dock */}
      <div className="relative z-20 mx-auto -mt-5 w-full max-w-xl shrink-0 px-3.5 pb-[calc(0.9rem+env(safe-area-inset-bottom,0px))]">
        <section
          aria-label="Panel de control del entrenamiento"
          className="flex flex-col gap-3 rounded-[28px] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3.5 shadow-xl sm:p-4"
        >
          {/* 1. Live Timer Capsule (morphs smoothly into Rest Countdown Capsule during rest) */}
          {isResting && guidedRest ? (
            <div className="relative overflow-hidden rounded-[20px] border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-4 py-3">
              <div
                className="pointer-events-none absolute inset-y-0 left-0 bg-[var(--accent-fill)]/15 transition-[width] duration-500 ease-linear motion-reduce:transition-none"
                style={{ width: `${restPct}%` }}
                aria-hidden="true"
              />
              <div className="relative flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-fill)]/15 text-[var(--accent-text)]">
                    <Timer className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[22px] font-extrabold leading-none tracking-[-0.03em] text-[var(--text-primary)] tabular-nums">
                      {formatShortRest(guidedRest.remainingSec)}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] font-semibold text-[var(--text-muted)]">
                      {guidedRest.nextLabel}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {guidedRest.canUndo && (
                    <button
                      type="button"
                      onClick={guidedRest.onUndo}
                      aria-label="Deshacer serie completada"
                      className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] active:scale-95"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => guidedRest.onAddSeconds(15)}
                    className="inline-flex h-9 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 text-xs font-bold text-[var(--text-primary)] tabular-nums transition-colors hover:bg-[var(--surface-inset)] active:scale-95"
                  >
                    +15s
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3 rounded-[20px] bg-emerald-500 px-4 py-2.5 text-[#052e16] dark:bg-emerald-400 dark:text-[#052e16]">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full bg-[#052e16]"
                    aria-hidden="true"
                  />
                  <span className="text-[24px] font-extrabold leading-none tracking-[-0.03em] tabular-nums">
                    {formatDurationClock(elapsedSec)}
                  </span>
                </div>
                <p className="mt-1 text-[11px] font-bold text-[#052e16]/80 tabular-nums">
                  {goalReached ? 'Meta de 45 min cumplida' : `${elapsedMin} / 45 min · Reto 75 Days`}
                </p>
              </div>

              <button
                type="button"
                onClick={onOpenFinish}
                disabled={isFinishing}
                className="inline-flex h-10 shrink-0 cursor-pointer select-none touch-manipulation items-center justify-center rounded-full bg-[#052e16] px-4 text-xs font-bold text-[#ffffff] transition-transform duration-100 ease-out active:scale-95 hover:bg-[#064e3b] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#052e16]"
              >
                {isFinishing ? 'Guardando...' : 'Terminar'}
              </button>
            </div>
          )}

          {/* 2. Two Crisp Telemetry Tiles (Calories & Sets) */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-[18px] border border-[var(--border-subtle)]/75 bg-[var(--surface-raised)] px-3.5 py-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-muted)]">
                <Flame className="h-3.5 w-3.5 text-rose-500 dark:text-rose-400" aria-hidden="true" />
                <span>Energía</span>
              </div>
              <p className="mt-1 text-xl font-extrabold leading-tight tracking-[-0.02em] text-[var(--text-primary)] tabular-nums">
                {estimatedKcal}{' '}
                <span className="text-xs font-semibold text-[var(--text-muted)]">kcal</span>
              </p>
            </div>

            <div className="rounded-[18px] border border-[var(--border-subtle)]/75 bg-[var(--surface-raised)] px-3.5 py-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-muted)]">
                <Layers className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span>Series</span>
              </div>
              <p className="mt-1 text-xl font-extrabold leading-tight tracking-[-0.02em] text-[var(--text-primary)] tabular-nums">
                {completedSets}
                <span className="text-xs font-semibold text-[var(--text-muted)]">
                  /{totalSets}
                  {completedReps > 0 ? ` · ${completedReps}r` : ''}
                </span>
              </p>
            </div>
          </div>

          {/* 3. Active Set Identity + Visual Set Dots */}
          <div className="flex items-center justify-between gap-3 px-1 pt-0.5">
            {activeSet ? (
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-[var(--text-muted)] tabular-nums">
                  Serie {activeSet.setNumber} de {totalCount}
                  {activeSet.previousLabel ? ` · Ant: ${activeSet.previousLabel}` : ''}
                </p>
                <p className="mt-0.5 text-[24px] font-extrabold leading-none tracking-[-0.03em] text-[var(--text-primary)] tabular-nums">
                  {activeSet.reps || '—'}{' '}
                  <span className="text-sm font-semibold text-[var(--text-muted)]">reps</span>
                </p>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-sm font-bold leading-tight">Ejercicio completado</p>
                  <p className="text-xs text-[var(--text-muted)] tabular-nums">
                    {completedCount}/{totalCount} series listas
                  </p>
                </div>
              </div>
            )}

            <div
              className="flex shrink-0 items-center gap-1.5"
              aria-label={`${completedCount} de ${totalCount} series completadas`}
            >
              {exercise.sets.map((s) => {
                const isCurrentDot = !isResting && activeSet?.id === s.id;
                return (
                  <span
                    key={s.id}
                    className={`h-2.5 rounded-full transition-all duration-300 motion-reduce:transition-none ${
                      s.completed
                        ? 'w-2.5 bg-emerald-500'
                        : isCurrentDot
                          ? 'w-6 bg-[var(--accent-fill)]'
                          : 'w-2.5 bg-[var(--progress-track)]'
                    }`}
                  />
                );
              })}
            </div>
          </div>

          {/* 4. Primary Thumb-Zone Pill CTA */}
          {isResting && guidedRest ? (
            <button
              type="button"
              onClick={guidedRest.onSkip}
              className="flex h-[52px] w-full cursor-pointer select-none touch-manipulation items-center justify-center gap-2 rounded-full bg-[var(--accent-fill)] px-5 text-[15px] font-bold text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-fill-hover)] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <SkipForward className="h-4 w-4 shrink-0" strokeWidth={2.25} aria-hidden="true" />
              <span className="truncate">{guidedRest.skipButtonLabel}</span>
            </button>
          ) : activeSet ? (
            <button
              type="button"
              disabled={isConfirming}
              onClick={() => onCompleteActiveSet(exercise.uid, activeSet.id, activeSet.setNumber)}
              className={`flex h-[52px] w-full cursor-pointer select-none touch-manipulation items-center justify-center gap-2 rounded-full px-5 text-[15px] font-bold transition-all duration-150 ease-out active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                isConfirming
                  ? 'bg-emerald-500 text-[#052e16]'
                  : 'bg-[var(--accent-fill)] text-[var(--on-accent)] hover:bg-[var(--accent-fill-hover)]'
              }`}
            >
              <Check className="h-4 w-4 shrink-0" strokeWidth={2.75} aria-hidden="true" />
              <span>
                {isConfirming
                  ? `Serie ${justConfirmedSetNumber} lista`
                  : `Completar Serie ${activeSet.setNumber}`}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenFinish}
              className="flex h-[52px] w-full cursor-pointer select-none touch-manipulation items-center justify-center gap-2 rounded-full bg-emerald-500 px-5 text-[15px] font-bold text-[#052e16] transition-colors hover:bg-emerald-400 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <Check className="h-4 w-4 shrink-0" strokeWidth={2.75} aria-hidden="true" />
              <span>Finalizar sesión</span>
            </button>
          )}

          {/* 5. Integrated Secondary Actions Row */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onAddExtraSet}
              className="inline-flex h-10 cursor-pointer select-none touch-manipulation items-center justify-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-3.5 text-xs font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-inset)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <Plus className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={2.25} aria-hidden="true" />
              <span>Añadir serie</span>
            </button>

            <button
              type="button"
              onClick={onOpenRoutineList}
              className="inline-flex h-10 cursor-pointer select-none touch-manipulation items-center justify-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-3.5 text-xs font-bold text-[var(--text-primary)] tabular-nums transition-colors hover:bg-[var(--surface-inset)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <ListChecks className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={2} aria-hidden="true" />
              <span>
                Rutina · {activeSegmentIndex + 1}/{totalExercises}
              </span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
