'use client';

import { useEffect } from 'react';
import { AnimatePresence, motion, useDragControls, useReducedMotion } from 'motion/react';
import { Clock, Dumbbell, Edit3, Play, Sparkles, Trash2, X } from 'lucide-react';
import type { WorkoutRoutineRecord } from '@/lib/api/health';
import { formatMuscleLabel } from '@/lib/constants/fitness';
import { pluralize } from '@/lib/utils/display';
import {
  REDUCED_MOTION_TRANSITION,
  SHEET_ENTER_SPRING,
  SHEET_EXIT_TRANSITION,
  shouldDismissSheet,
} from '@/lib/motion/sheetPhysics';

interface RoutinePreviewSheetProps {
  routine: WorkoutRoutineRecord | null;
  isSavedRoutine: boolean;
  onClose: () => void;
  onStart: (routine: WorkoutRoutineRecord) => void;
  onEdit: (routine: WorkoutRoutineRecord) => void;
  onAdaptWithAi?: (routine: WorkoutRoutineRecord) => void;
  onDelete?: (routineId: string) => void;
}

export function estimateRoutineDurationMin(routine: WorkoutRoutineRecord): number {
  const totalSets = routine.exercises.reduce(
    (sum, ex) => sum + Math.max(1, ex.targetSets || 3),
    0
  );
  // ~2.5 min per working set including rest + 5 min warmup
  return Math.max(15, Math.round((totalSets * 2.5 + 5) / 5) * 5);
}

export default function RoutinePreviewSheet({
  routine,
  isSavedRoutine,
  onClose,
  onStart,
  onEdit,
  onAdaptWithAi,
  onDelete,
}: RoutinePreviewSheetProps) {
  const dragControls = useDragControls();
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (!routine) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [routine, onClose]);

  const enterTransition = reduceMotion ? REDUCED_MOTION_TRANSITION : SHEET_ENTER_SPRING;
  const exitTransition = reduceMotion ? REDUCED_MOTION_TRANSITION : SHEET_EXIT_TRANSITION;

  const estMin = routine ? estimateRoutineDurationMin(routine) : 0;
  const totalSets = routine
    ? routine.exercises.reduce((sum, ex) => sum + Math.max(1, ex.targetSets || 3), 0)
    : 0;

  return (
    <AnimatePresence>
      {routine ? (
        <motion.div
          className="fixed inset-0 z-[110] flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="presentation"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0.1 : 0.18 }}
          onClick={onClose}
        >
          <motion.div
            className="flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[20px] border border-[var(--border-subtle)] bg-[var(--surface-card)] sm:rounded-2xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="routine-preview-title"
            initial={reduceMotion ? { opacity: 0 } : { y: '100%' }}
            animate={reduceMotion ? { opacity: 1 } : { y: 0, transition: enterTransition }}
            exit={reduceMotion ? { opacity: 0 } : { y: '100%', transition: exitTransition }}
            drag="y"
            dragListener={false}
            dragControls={dragControls}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.04, bottom: 0.4 }}
            dragTransition={{ bounceStiffness: 420, bounceDamping: 34 }}
            onDragEnd={(_, info) => {
              if (shouldDismissSheet(info.offset.y, info.velocity.y)) onClose();
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drag handle */}
            <div
              className="mx-auto mt-3 mb-1 h-1.5 w-11 shrink-0 cursor-grab touch-none rounded-full bg-[var(--border-control)]/40 active:cursor-grabbing sm:hidden"
              aria-hidden="true"
              onPointerDown={(e) => dragControls.start(e)}
            />

            {/* Header */}
            <div className="flex items-start justify-between gap-3 px-4 pt-3.5 pb-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-fill)]/12 text-[var(--accent-text)]">
                  <Dumbbell className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2
                    id="routine-preview-title"
                    className="truncate text-base font-bold tracking-[-0.015em] text-[var(--text-primary)]"
                  >
                    {routine.name}
                  </h2>
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--text-muted)] tabular-nums">
                    <span>{pluralize(routine.exercises.length, 'ejercicio', 'ejercicios')}</span>
                    <span aria-hidden="true">·</span>
                    <span>{pluralize(totalSets, 'serie', 'series')}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" aria-hidden="true" />~{estMin} min
                    </span>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar detalle de rutina"
                className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--surface-inset)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {routine.description && (
              <p className="px-4 pb-3 text-xs leading-relaxed text-[var(--text-muted)]">
                {routine.description}
              </p>
            )}

            {/* Exercise list */}
            <div className="flex-1 overflow-y-auto overscroll-contain border-y border-[var(--divider)] px-4 py-3">
              <ul className="divide-y divide-[var(--divider)]">
                {routine.exercises.map((ex, idx) => (
                  <li
                    key={`${ex.exerciseId}-${idx}`}
                    className="flex items-center justify-between gap-3 py-2.5 first:pt-0.5 last:pb-0.5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-inset)] text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                          {ex.exerciseName}
                        </p>
                        {ex.primaryMuscle && (
                          <p className="text-[11px] text-[var(--text-muted)]">
                            {formatMuscleLabel(ex.primaryMuscle)}
                          </p>
                        )}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-lg bg-[var(--surface-inset)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)] tabular-nums">
                      {ex.targetSets || 3} series
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Footer actions */}
            <div className="space-y-2 px-4 pt-3.5 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:pb-4">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStart(routine);
                }}
                className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--accent-fill)] text-sm font-semibold text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-fill-hover)] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                Empezar rutina
              </button>

              <div className="flex items-center gap-2">
                {onAdaptWithAi ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onAdaptWithAi(routine);
                    }}
                    className="flex min-h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--accent-fill)]/30 bg-[var(--accent-fill)]/10 px-3 text-xs font-semibold text-[var(--accent-text)] transition-colors hover:bg-[var(--accent-fill)]/15 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    Adaptar con IA
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onEdit(routine);
                  }}
                  className="flex min-h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-raised)] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                >
                  <Edit3 className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                  {isSavedRoutine ? 'Editar' : 'Personalizar'}
                </button>

                {isSavedRoutine && onDelete && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onDelete(routine.id);
                    }}
                    aria-label={`Eliminar ${routine.name}`}
                    className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-red-500/25 bg-red-500/10 text-red-500 transition-colors hover:bg-red-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
