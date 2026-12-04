'use client';

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useDragControls, useReducedMotion } from 'motion/react';
import { Apple, ChevronRight, Dumbbell, Flame, Footprints, Target, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { useHealthStore } from '@/store/useHealthStore';
import { computeFastingClock, formatDurationShort } from '@/lib/utils/fasting';
import { getLocalDateString } from '@/lib/utils/date';
import { DEFAULT_DAILY_STEP_GOAL } from '@/lib/utils/steps';
import {
  REDUCED_MOTION_TRANSITION,
  SHEET_ENTER_SPRING,
  SHEET_EXIT_TRANSITION,
  shouldDismissSheet,
} from '@/lib/motion/sheetPhysics';

interface QuickActionsSheetProps {
  isOpen: boolean;
  isActive: boolean;
  onClose: () => void;
  onMeal: () => void;
  onWorkout: () => void;
  onSteps: () => void;
  onPlans: () => void;
}

export default function QuickActionsSheet({
  isOpen,
  isActive,
  onClose,
  onMeal,
  onWorkout,
  onSteps,
  onPlans,
}: QuickActionsSheetProps) {
  const previousFocusedElement = useRef<HTMLElement | null>(null);
  const dragControls = useDragControls();
  const reduceMotion = useReducedMotion();
  const activeFasting = useHealthStore((s) => s.activeFasting);
  const endFasting = useHealthStore((s) => s.endFasting);
  const todayStr = getLocalDateString();
  const todayStats = useHealthStore((s) => s.dailyStatsByDate[todayStr]);
  const todaySteps = todayStats?.steps ?? 0;
  const stepGoal = todayStats?.stepGoal ?? DEFAULT_DAILY_STEP_GOAL;
  const [confirmBreakFast, setConfirmBreakFast] = useState(false);
  const [breakingFast, setBreakingFast] = useState(false);
  const showConfirmBreakFast = isOpen && confirmBreakFast;

  const fastingElapsedLabel = activeFasting
    ? formatDurationShort(computeFastingClock(activeFasting).elapsedMinutes)
    : null;

  useEffect(() => {
    if (!isOpen) return;

    previousFocusedElement.current = document.activeElement as HTMLElement;
    const bodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = bodyOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      previousFocusedElement.current?.focus();
    };
  }, [isOpen, onClose]);

  const handleAction = (action: () => void) => {
    onClose();
    action();
  };

  const enterTransition = reduceMotion ? REDUCED_MOTION_TRANSITION : SHEET_ENTER_SPRING;
  const exitTransition = reduceMotion ? REDUCED_MOTION_TRANSITION : SHEET_EXIT_TRANSITION;

  return (
    <AnimatePresence>
      {isOpen ? (
        <motion.div
          className="fixed inset-0 z-[90] flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="presentation"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0.1 : 0.18 }}
          onClick={onClose}
        >
          <motion.div
            className="max-h-[88dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-[20px] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] pt-3 sm:rounded-2xl sm:pb-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="quick-actions-title"
            initial={reduceMotion ? { opacity: 0 } : { y: '100%' }}
            animate={reduceMotion ? { opacity: 1 } : { y: 0, transition: enterTransition }}
            exit={reduceMotion ? { opacity: 0 } : { y: '100%', transition: exitTransition }}
            drag="y"
            dragListener={false}
            dragControls={dragControls}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.04, bottom: 0.42 }}
            dragTransition={{ bounceStiffness: 420, bounceDamping: 34 }}
            onDragEnd={(_, info) => {
              if (shouldDismissSheet(info.offset.y, info.velocity.y)) onClose();
            }}
            onClick={(event) => event.stopPropagation()}
          >
            <div
              className="mx-auto mb-3 h-1.5 w-11 cursor-grab touch-none rounded-full bg-[var(--border-control)]/40 active:cursor-grabbing sm:hidden"
              aria-hidden="true"
              onPointerDown={(event) => dragControls.start(event)}
            />
            <div className="flex items-center justify-between gap-3 px-1">
              <div className="min-w-0">
                <h2
                  id="quick-actions-title"
                  className="text-lg font-bold tracking-[-0.015em] text-[var(--text-primary)]"
                >
                  {isActive ? '¿Qué querés registrar?' : 'Comenzá tu desafío'}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  {isActive ? 'Elegí una actividad para continuar.' : 'Elegí un plan para empezar a avanzar.'}
                </p>
              </div>
              <button
                type="button"
                aria-label="Cerrar acciones rápidas"
                onClick={onClose}
                className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--surface-inset)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <X size={18} strokeWidth={2} />
              </button>
            </div>

            <div className="mt-4 grid gap-2">
              {showConfirmBreakFast && activeFasting ? (
                <div className="space-y-3 rounded-2xl border border-[#b8d420]/35 bg-[var(--surface-inset)] p-4">
                  <div className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
                    <Flame size={16} className="text-[#b8d420]" aria-hidden="true" />
                    <span>Seguís en ayuno ({fastingElapsedLabel})</span>
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                    ¿Querés finalizar el ayuno ahora para registrar una comida, o preferís seguir ayunando?
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={breakingFast}
                      onClick={onClose}
                      className="min-h-[44px] flex-1 cursor-pointer rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 text-xs font-bold text-[var(--text-primary)]"
                    >
                      Seguir en ayuno
                    </button>
                    <button
                      type="button"
                      disabled={breakingFast}
                      onClick={async () => {
                        setBreakingFast(true);
                        try {
                          await endFasting({ discard: false });
                          toast.success('Ayuno finalizado');
                          handleAction(onMeal);
                        } catch {
                          toast.error('No se pudo finalizar el ayuno');
                        } finally {
                          setBreakingFast(false);
                        }
                      }}
                      className="min-h-[44px] flex-1 cursor-pointer rounded-full bg-[var(--accent-fill)] px-3 text-xs font-bold text-[var(--on-accent)] disabled:opacity-60"
                    >
                      {breakingFast ? 'Finalizando…' : 'Finalizar y cargar'}
                    </button>
                  </div>
                </div>
              ) : isActive ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      if (activeFasting) {
                        setConfirmBreakFast(true);
                      } else {
                        handleAction(onMeal);
                      }
                    }}
                    className="flex min-h-[64px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3.5 text-left transition-colors hover:bg-[var(--surface-raised)] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-fill)]/12 text-[var(--accent-text)]">
                        <Apple size={20} strokeWidth={2} aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                          <span>Registrar comida</span>
                          {activeFasting && fastingElapsedLabel ? (
                            <span className="rounded-full bg-[#b8d420]/15 px-2 py-0.5 text-[10px] font-bold text-[#657900] dark:text-[#b8d420] tabular-nums">
                              En ayuno · {fastingElapsedLabel}
                            </span>
                          ) : null}
                        </span>
                        <span className="mt-0.5 block text-xs text-[var(--text-muted)]">
                          {activeFasting
                            ? 'Requiere finalizar el ayuno activo'
                            : 'Añadí una comida al día actual'}
                        </span>
                      </span>
                    </span>
                    <ChevronRight size={17} className="shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleAction(onWorkout)}
                    className="flex min-h-[64px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3.5 text-left transition-colors hover:bg-[var(--surface-raised)] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-fill)]/12 text-[var(--accent-text)]">
                        <Dumbbell size={20} strokeWidth={2} aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-[var(--text-primary)]">
                          Entrenamiento
                        </span>
                        <span className="mt-0.5 block text-xs text-[var(--text-muted)]">
                          Sesión en vivo, IA o registro rápido
                        </span>
                      </span>
                    </span>
                    <ChevronRight size={17} className="shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleAction(onSteps)}
                    className="flex min-h-[60px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3.5 text-left transition-colors hover:bg-[var(--surface-raised)] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500">
                        <Footprints size={20} strokeWidth={2} aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-[var(--text-primary)]">
                          Registrar pasos
                        </span>
                        <span className="mt-0.5 block text-xs text-[var(--text-muted)] tabular-nums">
                          {todaySteps > 0
                            ? `${todaySteps.toLocaleString('es-AR')} / ${stepGoal.toLocaleString('es-AR')} pasos hoy`
                            : `Meta global: ${stepGoal.toLocaleString('es-AR')} pasos`}
                        </span>
                      </span>
                    </span>
                    <ChevronRight size={17} className="shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleAction(onPlans)}
                    className="flex min-h-[56px] cursor-pointer items-center justify-between gap-3 rounded-xl px-3.5 text-left transition-colors hover:bg-[var(--surface-inset)] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-inset)] text-[var(--text-muted)]">
                        <Target size={19} strokeWidth={2} aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-[var(--text-secondary)]">
                          Cambiar plan del desafío
                        </span>
                        <span className="mt-0.5 block text-xs text-[var(--text-muted)]">
                          Revisá o ajustá tus reglas diarias
                        </span>
                      </span>
                    </span>
                    <ChevronRight size={17} className="shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => handleAction(onSteps)}
                    className="flex min-h-[60px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3.5 text-left transition-colors hover:bg-[var(--surface-raised)] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500">
                        <Footprints size={20} strokeWidth={2} aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-[var(--text-primary)]">
                          Registrar pasos
                        </span>
                        <span className="mt-0.5 block text-xs text-[var(--text-muted)] tabular-nums">
                          {todaySteps > 0
                            ? `${todaySteps.toLocaleString('es-AR')} / ${stepGoal.toLocaleString('es-AR')} pasos hoy`
                            : `Meta global: ${stepGoal.toLocaleString('es-AR')} pasos`}
                        </span>
                      </span>
                    </span>
                    <ChevronRight size={17} className="shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleAction(onPlans)}
                  className="flex min-h-[64px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-[var(--accent-fill)]/35 bg-[var(--accent-fill)]/10 px-3.5 text-left transition-colors hover:bg-[var(--accent-fill)]/15 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-fill)] text-[var(--on-accent)]">
                      <Target size={20} strokeWidth={2} aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-[var(--text-primary)]">
                        Elegir un plan
                      </span>
                      <span className="mt-0.5 block text-xs text-[var(--text-muted)]">
                        Iniciá un nuevo desafío de 75 días
                      </span>
                    </span>
                  </span>
                  <ChevronRight size={17} className="shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
                </button>
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
