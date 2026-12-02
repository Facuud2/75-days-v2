'use client';

import { useEffect, useRef } from 'react';
import { AnimatePresence, motion, useDragControls, useReducedMotion } from 'motion/react';
import { ChevronRight, History, Play, Sparkles, X } from 'lucide-react';
import {
  REDUCED_MOTION_TRANSITION,
  SHEET_ENTER_SPRING,
  SHEET_EXIT_TRANSITION,
  shouldDismissSheet,
} from '@/lib/motion/sheetPhysics';

interface LogWorkoutMenuProps {
  isOpen: boolean;
  onClose: () => void;
  onNewWorkout: () => void;
  onQuickLog: () => void;
  onAiPlanner?: () => void;
}

export default function LogWorkoutMenu({
  isOpen,
  onClose,
  onNewWorkout,
  onQuickLog,
  onAiPlanner,
}: LogWorkoutMenuProps) {
  const previousFocusedElement = useRef<HTMLElement | null>(null);
  const dragControls = useDragControls();
  const reduceMotion = useReducedMotion();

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

  const enterTransition = reduceMotion ? REDUCED_MOTION_TRANSITION : SHEET_ENTER_SPRING;
  const exitTransition = reduceMotion ? REDUCED_MOTION_TRANSITION : SHEET_EXIT_TRANSITION;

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
            className="w-full max-w-md overflow-hidden rounded-t-[20px] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] pt-3 sm:rounded-2xl sm:pb-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="log-workout-menu-title"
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
                  id="log-workout-menu-title"
                  className="text-lg font-bold tracking-[-0.015em] text-[var(--text-primary)]"
                >
                  Entrenamiento
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Elegí cómo querés registrar o planificar hoy.
                </p>
              </div>
              <button
                type="button"
                aria-label="Cerrar menú de entrenamiento"
                onClick={onClose}
                className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--surface-inset)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <X size={18} strokeWidth={2} />
              </button>
            </div>

            <div className="mt-4 grid gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNewWorkout();
                }}
                className="flex min-h-[64px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-[var(--accent-fill)]/35 bg-[var(--accent-fill)]/10 px-3.5 text-left transition-colors hover:bg-[var(--accent-fill)]/15 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-fill)] text-[var(--on-accent)]">
                    <Play size={16} className="ml-0.5 fill-current" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-[var(--text-primary)]">
                      Entrenar ahora en vivo
                    </span>
                    <span className="mt-0.5 block text-xs text-[var(--text-muted)]">
                      Cronómetro, series y descansos en tiempo real
                    </span>
                  </span>
                </span>
                <ChevronRight size={17} className="shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
              </button>

              {onAiPlanner ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onAiPlanner();
                  }}
                  className="flex min-h-[64px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3.5 text-left transition-colors hover:bg-[var(--surface-raised)] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-fill)]/12 text-[var(--accent-text)]">
                      <Sparkles size={18} strokeWidth={2} aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-[var(--text-primary)]">
                        Pedir rutina al Entrenador IA
                      </span>
                      <span className="mt-0.5 block text-xs text-[var(--text-muted)]">
                        Creá o ajustá tu plan por texto o voz
                      </span>
                    </span>
                  </span>
                  <ChevronRight size={17} className="shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                </button>
              ) : null}

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onQuickLog();
                }}
                className="flex min-h-[64px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3.5 text-left transition-colors hover:bg-[var(--surface-raised)] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
                    <History size={18} strokeWidth={2} aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-[var(--text-primary)]">
                      Registrar actividad pasada
                    </span>
                    <span className="mt-0.5 block text-xs text-[var(--text-muted)]">
                      Deporte, duración y guardar en segundos
                    </span>
                  </span>
                </span>
                <ChevronRight size={17} className="shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
