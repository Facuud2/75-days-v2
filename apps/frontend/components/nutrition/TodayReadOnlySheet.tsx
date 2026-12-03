'use client';

import { useEffect } from 'react';
import { AnimatePresence, motion, useDragControls, useReducedMotion } from 'motion/react';
import { Lock, Utensils, X } from 'lucide-react';
import type { DailyStats } from '@/lib/api/health';
import {
  REDUCED_MOTION_TRANSITION,
  SHEET_ENTER_SPRING,
  SHEET_EXIT_TRANSITION,
  shouldDismissSheet,
} from '@/lib/motion/sheetPhysics';

interface TodayReadOnlySheetProps {
  isOpen: boolean;
  stats: DailyStats | undefined;
  onClose: () => void;
}

const MEAL_TYPE_LABELS: Record<string, string> = {
  breakfast: 'Desayuno',
  lunch: 'Almuerzo',
  snack: 'Merienda',
  dinner: 'Cena',
};

export default function TodayReadOnlySheet({
  isOpen,
  stats,
  onClose,
}: TodayReadOnlySheetProps) {
  const dragControls = useDragControls();
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const enterTransition = reduceMotion ? REDUCED_MOTION_TRANSITION : SHEET_ENTER_SPRING;
  const exitTransition = reduceMotion ? REDUCED_MOTION_TRANSITION : SHEET_EXIT_TRANSITION;

  const consumed = Math.round(stats?.consumed ?? 0);
  const dailyGoal = Math.round(stats?.dailyGoal ?? 2000);
  const meals = stats?.meals ?? [];

  return (
    <AnimatePresence>
      {isOpen ? (
        <motion.div
          className="fixed inset-0 z-[95] flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="presentation"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0.1 : 0.18 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="readonly-today-title"
            className="max-h-[88dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-[24px] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] pt-3 sm:rounded-[24px] sm:pb-5"
            initial={reduceMotion ? { opacity: 0 } : { y: '100%' }}
            animate={reduceMotion ? { opacity: 1 } : { y: 0, transition: enterTransition }}
            exit={reduceMotion ? { opacity: 0 } : { y: '100%', transition: exitTransition }}
            drag="y"
            dragListener={false}
            dragControls={dragControls}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.04, bottom: 0.42 }}
            onDragEnd={(_, info) => {
              if (shouldDismissSheet(info.offset.y, info.velocity.y)) onClose();
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="mx-auto mb-3 h-1.5 w-11 cursor-grab touch-none rounded-full bg-[var(--border-control)]/40 active:cursor-grabbing sm:hidden"
              aria-hidden="true"
              onPointerDown={(e) => dragControls.start(e)}
            />

            <div className="flex items-center justify-between gap-3">
              <div>
                <h2
                  id="readonly-today-title"
                  className="text-lg font-extrabold tracking-[-0.02em] text-[var(--text-primary)]"
                >
                  Resumen de hoy
                </h2>
                <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-[var(--text-muted)]">
                  <Lock size={11} aria-hidden="true" />
                  Solo lectura mientras seguís en ayuno
                </p>
              </div>
              <button
                type="button"
                aria-label="Cerrar resumen"
                onClick={onClose}
                className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--surface-inset)] text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] p-3.5">
                <div className="text-[11px] font-semibold text-[var(--text-muted)]">Consumidas hoy</div>
                <div className="mt-1 text-xl font-extrabold text-[var(--text-primary)] tabular-nums">
                  {consumed} kcal
                </div>
              </div>
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] p-3.5">
                <div className="text-[11px] font-semibold text-[var(--text-muted)]">Meta diaria</div>
                <div className="mt-1 text-xl font-extrabold text-[var(--text-primary)] tabular-nums">
                  {dailyGoal} kcal
                </div>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] p-2.5 text-center">
                <div className="text-[11px] text-[var(--text-muted)]">Carbos</div>
                <div className="text-sm font-bold text-[var(--text-primary)] tabular-nums">
                  {Math.round(stats?.macros?.carbG ?? 0)}g
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] p-2.5 text-center">
                <div className="text-[11px] text-[var(--text-muted)]">Grasas</div>
                <div className="text-sm font-bold text-[var(--text-primary)] tabular-nums">
                  {Math.round(stats?.macros?.fatG ?? 0)}g
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] p-2.5 text-center">
                <div className="text-[11px] text-[var(--text-muted)]">Proteínas</div>
                <div className="text-sm font-bold text-[var(--text-primary)] tabular-nums">
                  {Math.round(stats?.macros?.proteinG ?? 0)}g
                </div>
              </div>
            </div>

            <div className="mt-4">
              <h3 className="text-xs font-bold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                Comidas previas de hoy ({meals.length})
              </h3>
              {meals.length === 0 ? (
                <div className="mt-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] p-4 text-center text-xs text-[var(--text-muted)]">
                  No registraste comidas hoy todavía.
                </div>
              ) : (
                <div className="mt-2 space-y-2">
                  {meals.map((meal) => (
                    <div
                      key={meal.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3.5 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Utensils size={14} className="shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-[var(--text-primary)]">
                            {meal.name}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)]">
                            {MEAL_TYPE_LABELS[meal.mealType] ?? meal.mealType}
                          </div>
                        </div>
                      </div>
                      <span className="shrink-0 text-xs font-bold text-[var(--text-primary)] tabular-nums">
                        {Math.round(meal.calories)} kcal
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
