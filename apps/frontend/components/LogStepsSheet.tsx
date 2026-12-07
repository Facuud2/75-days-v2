'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useDragControls, useReducedMotion } from 'motion/react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Flame,
  Footprints,
  Info,
  Plus,
  Target,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useHealthStore } from '@/store/useHealthStore';
import { useChallengeStore } from '@/store/useChallengeStore';
import { useQuestStore } from '@/store/useQuestStore';
import { getLocalDateString } from '@/lib/utils/date';
import {
  DEFAULT_DAILY_STEP_GOAL,
  MAX_DAILY_STEP_GOAL,
  MAX_DAILY_STEPS,
  MIN_DAILY_STEP_GOAL,
  detectStepGoalMismatch,
  estimateCaloriesFromSteps,
  extractActiveStepGoalTarget,
} from '@/lib/utils/steps';
import {
  REDUCED_MOTION_TRANSITION,
  SHEET_ENTER_SPRING,
  SHEET_EXIT_TRANSITION,
  shouldDismissSheet,
} from '@/lib/motion/sheetPhysics';

interface LogStepsSheetProps {
  isOpen: boolean;
  date?: string | null;
  onClose: () => void;
}

const STEP_GOAL_PRESETS = [6000, 8000, 10000, 12000] as const;
const QUICK_ADD_AMOUNTS = [500, 1000, 2500] as const;
const MISMATCH_DISMISS_STORAGE_KEY = 'steps_goal_mismatch_dismissed';

export default function LogStepsSheet({ isOpen, date, onClose }: LogStepsSheetProps) {
  const previousFocusedElement = useRef<HTMLElement | null>(null);
  const dragControls = useDragControls();
  const reduceMotion = useReducedMotion();

  const targetDate = date || getLocalDateString();
  const dayStats = useHealthStore((s) => s.dailyStatsByDate[targetDate]);
  const profileData = useHealthStore((s) => s.profileData);
  const logStepsOptimistic = useHealthStore((s) => s.logStepsOptimistic);
  const updateStepGoal = useHealthStore((s) => s.updateStepGoal);

  const targetDayLog = useChallengeStore((s) => s.logs[targetDate]);
  const customGoalsTemplate = useChallengeStore((s) => s.customGoalsTemplate);
  const isChallengeActive = useChallengeStore((s) => s.isActive);
  const quests = useQuestStore((s) => s.quests);

  const activePlanStepTarget = useMemo(() => {
    if (!isChallengeActive) return null;
    const source =
      customGoalsTemplate.length > 0 ? customGoalsTemplate : targetDayLog?.goals ?? [];
    return extractActiveStepGoalTarget(source);
  }, [isChallengeActive, customGoalsTemplate, targetDayLog]);

  const currentSteps = dayStats?.steps ?? 0;
  const workoutSteps = dayStats?.workoutSteps ?? 0;
  const globalStepGoal = dayStats?.stepGoal ?? DEFAULT_DAILY_STEP_GOAL;
  const weightHistory = profileData?.user?.weightHistory;
  const weightKg =
    weightHistory && weightHistory.length > 0
      ? weightHistory[weightHistory.length - 1].weight
      : 70;
  const heightCm = profileData?.user?.height ?? 170;

  const [stepsInput, setStepsInput] = useState('');
  const [savingSteps, setSavingSteps] = useState(false);

  const [isGoalEditorOpen, setIsGoalEditorOpen] = useState(false);
  const [goalInput, setGoalInput] = useState('');
  const [savingGoal, setSavingGoal] = useState(false);

  const [dismissedMismatchKeys, setDismissedMismatchKeys] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(MISMATCH_DISMISS_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (!isOpen) return;
    setStepsInput(currentSteps > 0 ? String(currentSteps) : '');
    setGoalInput(String(globalStepGoal));
    setIsGoalEditorOpen(false);
  }, [isOpen, targetDate, currentSteps, globalStepGoal]);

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

  const mismatches = useMemo(() => {
    const activeDailyQuestTasks = quests
      .filter((q) => !q.completed && q.currentRun && !q.currentRun.completed)
      .flatMap((q) => q.currentRun?.tasks ?? []);

    return detectStepGoalMismatch({
      globalStepGoal,
      dailyGoals: targetDayLog?.goals ?? [],
      sideQuestTasks: activeDailyQuestTasks,
    }).filter((m) => !dismissedMismatchKeys.includes(`${m.key}@${globalStepGoal}`));
  }, [targetDayLog, quests, globalStepGoal, dismissedMismatchKeys]);

  const activeMismatch = mismatches[0] ?? null;

  const parsedInputSteps = useMemo(() => {
    const num = Number(stepsInput.replace(/[^\d]/g, ''));
    if (!Number.isFinite(num) || num < 0) return currentSteps;
    return Math.min(MAX_DAILY_STEPS, Math.round(num));
  }, [stepsInput, currentSteps]);

  const previewSteps = Math.max(parsedInputSteps, workoutSteps);
  const progressPct = Math.min(
    100,
    globalStepGoal > 0 ? Math.round((currentSteps / globalStepGoal) * 100) : 0
  );
  const estimatedNeatKcal = estimateCaloriesFromSteps(
    Math.max(0, currentSteps - workoutSteps),
    weightKg,
    heightCm
  );

  const handleSaveTotal = async (nextTotal: number) => {
    const clamped = Math.max(0, Math.min(MAX_DAILY_STEPS, Math.round(nextTotal)));
    setSavingSteps(true);
    try {
      await logStepsOptimistic({ date: targetDate, steps: clamped, mode: 'set' });
      toast.success(`${clamped.toLocaleString('es-AR')} pasos guardados`);
      onClose();
    } catch {
      toast.error('No se pudieron guardar los pasos');
    } finally {
      setSavingSteps(false);
    }
  };

  const handleQuickAdd = async (delta: number) => {
    setSavingSteps(true);
    try {
      await logStepsOptimistic({ date: targetDate, steps: delta, mode: 'add' });
      toast.success(`+${delta.toLocaleString('es-AR')} pasos sumados`);
    } catch {
      toast.error('No se pudieron sumar los pasos');
    } finally {
      setSavingSteps(false);
    }
  };

  const handleSaveGlobalGoal = async (nextGoal: number) => {
    const clamped = Math.max(
      MIN_DAILY_STEP_GOAL,
      Math.min(MAX_DAILY_STEP_GOAL, Math.round(nextGoal))
    );
    setSavingGoal(true);
    try {
      await updateStepGoal(clamped);
      setGoalInput(String(clamped));
      setIsGoalEditorOpen(false);
      toast.success(`Meta global actualizada a ${clamped.toLocaleString('es-AR')} pasos`);
    } catch {
      toast.error('No se pudo actualizar la meta global');
    } finally {
      setSavingGoal(false);
    }
  };

  const handleDismissMismatch = (key: string) => {
    const storageEntry = `${key}@${globalStepGoal}`;
    const next = [...dismissedMismatchKeys, storageEntry];
    setDismissedMismatchKeys(next);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(MISMATCH_DISMISS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
    }
  };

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
            className="max-h-[90dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-[24px] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] pt-3 sm:rounded-2xl sm:pb-5"
            role="dialog"
            aria-modal="true"
            aria-labelledby="log-steps-title"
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

            {/* Header */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500 ring-1 ring-emerald-500/30">
                  <Footprints className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2
                    id="log-steps-title"
                    className="text-lg font-bold tracking-[-0.015em] text-[var(--text-primary)]"
                  >
                    Pasos del día
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    {activePlanStepTarget !== null
                      ? `Sincronizada con tu plan (${activePlanStepTarget.toLocaleString('es-AR')} pasos)`
                      : 'Métrica universal · independiente de tu plan'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Cerrar registro de pasos"
                onClick={onClose}
                className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--surface-inset)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <X size={18} strokeWidth={2} />
              </button>
            </div>

            {/* Live progress summary */}
            <div className="mt-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] p-4">
              <div className="flex items-baseline justify-between gap-2 tabular-nums">
                <div>
                  <span className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">
                    {currentSteps.toLocaleString('es-AR')}
                  </span>
                  <span className="ml-1.5 text-xs font-medium text-[var(--text-muted)]">
                    / {globalStepGoal.toLocaleString('es-AR')} pasos
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {progressPct}%
                </span>
              </div>

              <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[var(--surface-card)]">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-[width] duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                {workoutSteps > 0 ? (
                  <span>
                    Incluye{' '}
                    <strong className="font-semibold text-[var(--text-secondary)]">
                      {workoutSteps.toLocaleString('es-AR')}
                    </strong>{' '}
                    de entrenamientos
                  </span>
                ) : (
                  <span>Sincronizable con tus metas y nutrición</span>
                )}
                {estimatedNeatKcal > 0 ? (
                  <span className="inline-flex items-center gap-1 font-medium text-[var(--text-secondary)] tabular-nums">
                    <Flame className="h-3 w-3 text-amber-500" aria-hidden="true" />+
                    {estimatedNeatKcal.toLocaleString('es-AR')} kcal extra
                  </span>
                ) : null}
              </div>
            </div>

            {/* Mismatch suggestion banner (Global goal vs Task target) */}
            {activeMismatch ? (
              <div className="mt-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5">
                <div className="flex items-start gap-2.5">
                  <Info
                    className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[var(--text-primary)]">
                      Tu meta global ({globalStepGoal.toLocaleString('es-AR')}) difiere de «
                      {activeMismatch.title}» ({activeMismatch.targetSteps.toLocaleString('es-AR')})
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                      Ambas funcionan de forma independiente. Podés igualar tu meta global a este
                      desafío o mantenerlas separadas.
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={savingGoal}
                        onClick={() => void handleSaveGlobalGoal(activeMismatch.targetSteps)}
                        className="min-h-8 cursor-pointer rounded-full bg-[var(--accent-fill)] px-3 text-[11px] font-bold text-[var(--on-accent)] transition-opacity hover:opacity-90 disabled:opacity-50"
                      >
                        Cambiar meta global a {activeMismatch.targetSteps.toLocaleString('es-AR')}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDismissMismatch(activeMismatch.key)}
                        className="min-h-8 cursor-pointer rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 text-[11px] font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-raised)]"
                      >
                        Mantener ambas
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            {/* Quick-add pills */}
            <div className="mt-4">
              <p className="mb-2 text-xs font-semibold text-[var(--text-secondary)]">
                Sumar rápido
              </p>
              <div className="grid grid-cols-3 gap-2">
                {QUICK_ADD_AMOUNTS.map((amount) => (
                  <button
                    key={amount}
                    type="button"
                    disabled={savingSteps}
                    onClick={() => void handleQuickAdd(amount)}
                    className="flex min-h-11 cursor-pointer items-center justify-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-2 text-xs font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-raised)] active:scale-95 disabled:opacity-50 tabular-nums"
                  >
                    <Plus className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                    {amount.toLocaleString('es-AR')}
                  </button>
                ))}
              </div>
            </div>

            {/* Direct total input */}
            <form
              className="mt-4 space-y-2.5"
              onSubmit={(e) => {
                e.preventDefault();
                void handleSaveTotal(parsedInputSteps);
              }}
            >
              <label
                htmlFor="daily-steps-total-input"
                className="block text-xs font-semibold text-[var(--text-secondary)]"
              >
                Total del día (reloj / celular)
              </label>
              <div className="flex gap-2">
                <input
                  id="daily-steps-total-input"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={MAX_DAILY_STEPS}
                  value={stepsInput}
                  onChange={(e) => setStepsInput(e.target.value)}
                  placeholder={String(currentSteps || 8000)}
                  className="h-11 min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3.5 text-base font-bold text-[var(--text-primary)] tabular-nums focus:border-[var(--focus-ring)] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={savingSteps}
                  className="flex h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-fill)] px-4 text-sm font-bold text-[var(--on-accent)] transition-opacity hover:opacity-90 active:scale-95 disabled:opacity-50"
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  Guardar
                </button>
              </div>
              {workoutSteps > 0 && parsedInputSteps < workoutSteps ? (
                <p className="text-[11px] text-[var(--text-muted)]">
                  Se mantendrán al menos {previewSteps.toLocaleString('es-AR')} pasos por tus
                  entrenamientos registrados hoy.
                </p>
              ) : null}
            </form>

            {/* Collapsible global step goal editor */}
            <div className="mt-4 border-t border-[var(--border-subtle)] pt-3">
              <button
                type="button"
                onClick={() => setIsGoalEditorOpen((prev) => !prev)}
                className="flex w-full cursor-pointer items-center justify-between rounded-xl px-1 py-1.5 text-left text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Target className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                  Meta global diaria:{' '}
                  <strong className="text-[var(--text-primary)] tabular-nums">
                    {globalStepGoal.toLocaleString('es-AR')} pasos
                  </strong>
                </span>
                {isGoalEditorOpen ? (
                  <ChevronUp className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                )}
              </button>

              {isGoalEditorOpen ? (
                <div className="mt-2.5 space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] p-3">
                  <div className="grid grid-cols-4 gap-1.5">
                    {STEP_GOAL_PRESETS.map((preset) => {
                      const active = preset === globalStepGoal;
                      return (
                        <button
                          key={preset}
                          type="button"
                          disabled={savingGoal}
                          onClick={() => void handleSaveGlobalGoal(preset)}
                          className={`min-h-9 cursor-pointer rounded-lg px-2 text-xs font-bold tabular-nums transition-colors ${
                            active
                              ? 'bg-emerald-500 text-white'
                              : 'border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] hover:bg-[var(--surface-raised)]'
                          }`}
                        >
                          {(preset / 1000).toLocaleString('es-AR')}k
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      inputMode="numeric"
                      min={MIN_DAILY_STEP_GOAL}
                      max={MAX_DAILY_STEP_GOAL}
                      step={500}
                      value={goalInput}
                      onChange={(e) => setGoalInput(e.target.value)}
                      aria-label="Meta global personalizada en pasos"
                      className="h-9 min-w-0 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 text-xs font-bold text-[var(--text-primary)] tabular-nums focus:border-[var(--focus-ring)] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={savingGoal}
                      onClick={() => {
                        const parsed = Number(goalInput);
                        if (Number.isFinite(parsed) && parsed >= MIN_DAILY_STEP_GOAL) {
                          void handleSaveGlobalGoal(parsed);
                        }
                      }}
                      className="h-9 shrink-0 cursor-pointer rounded-lg bg-[var(--accent-fill)] px-3 text-xs font-bold text-[var(--on-accent)] disabled:opacity-50"
                    >
                      Aplicar
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
