'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useDragControls, useReducedMotion } from 'motion/react';
import { Calendar, Check, Minus, Plus, Scale, Target, X } from 'lucide-react';
import toast from 'react-hot-toast';
import RulerPicker from '@/components/onboarding/RulerPicker';
import { useChallengeStore } from '@/store/useChallengeStore';
import { useAuthStore } from '@/store/useAuthStore';
import { useHealthStore } from '@/store/useHealthStore';
import { userService } from '@/lib/api/users';
import { getLocalDateString } from '@/lib/utils/date';
import {
  REDUCED_MOTION_TRANSITION,
  SHEET_ENTER_SPRING,
  SHEET_EXIT_TRANSITION,
  shouldDismissSheet,
} from '@/lib/motion/sheetPhysics';

interface LogWeightModalProps {
  isOpen: boolean;
  onClose: () => void;
  date: string; // YYYY-MM-DD
  onSaved?: () => void;
}

const MIN_WEIGHT_KG = 20;
const MAX_WEIGHT_KG = 500;
const DEFAULT_WEIGHT_KG = 70;

function clampWeight(val: number): number {
  const clamped = Math.min(MAX_WEIGHT_KG, Math.max(MIN_WEIGHT_KG, val));
  return Math.round(clamped * 10) / 10;
}

export default function LogWeightModal(props: LogWeightModalProps) {
  return (
    <AnimatePresence>
      {props.isOpen ? (
        <LogWeightModalContent
          key={props.date}
          onClose={props.onClose}
          date={props.date}
          onSaved={props.onSaved}
        />
      ) : null}
    </AnimatePresence>
  );
}

function LogWeightModalContent({
  onClose,
  date,
  onSaved,
}: Omit<LogWeightModalProps, 'isOpen'>) {
  const { isActive, logs, logDailyMetrics, checkDailyReset } = useChallengeStore();
  const { user, updateProfile } = useAuthStore();
  const profileData = useHealthStore((s) => s.profileData);
  const fetchProfileBundle = useHealthStore((s) => s.fetchProfileBundle);
  const applyOptimisticProfilePatch = useHealthStore(
    (s) => s.applyOptimisticProfilePatch
  );

  const dragControls = useDragControls();
  const reduceMotion = useReducedMotion();

  const todayStr = getLocalDateString();
  const [selectedDate, setSelectedDate] = useState<string>(
    date && date <= todayStr ? date : todayStr
  );
  const isFutureDate = Boolean(selectedDate && selectedDate > todayStr);

  const latestLoggedEntry = useMemo(() => {
    const entries = Object.values(logs)
      .filter((entry) => typeof entry.weight === 'number' && entry.weight > 0)
      .sort((a, b) => b.date.localeCompare(a.date));
    return entries[0] ?? null;
  }, [logs]);
  const latestLoggedWeight = latestLoggedEntry?.weight ?? null;

  const fallbackWeight =
    logs[selectedDate]?.weight ??
    latestLoggedWeight ??
    profileData?.user?.currentWeight ??
    user?.weight ??
    null;

  const [weightInput, setWeightInput] = useState<string>(() =>
    fallbackWeight ? String(clampWeight(fallbackWeight)) : String(DEFAULT_WEIGHT_KG)
  );
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const previousFocusedRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    previousFocusedRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      previousFocusedRef.current?.focus?.();
    };
  }, [onClose]);

  const handleDateChange = (nextDate: string) => {
    setSelectedDate(nextDate);
    if (!nextDate || nextDate > todayStr) {
      setError('No puedes registrar peso en fechas futuras.');
      return;
    }
    setError(null);
    const existingWeight = logs[nextDate]?.weight;
    if (typeof existingWeight === 'number' && existingWeight > 0) {
      setWeightInput(String(clampWeight(existingWeight)));
    }
  };

  const parsedWeight = Number.parseFloat(weightInput.replace(',', '.'));
  const hasValidWeight =
    Number.isFinite(parsedWeight) &&
    parsedWeight >= MIN_WEIGHT_KG &&
    parsedWeight <= MAX_WEIGHT_KG;

  const rulerValue = hasValidWeight
    ? clampWeight(parsedWeight)
    : clampWeight(fallbackWeight ?? DEFAULT_WEIGHT_KG);

  const handleRulerChange = (nextVal: number) => {
    setError(null);
    setWeightInput(clampWeight(nextVal).toFixed(1));
  };

  const stepWeight = (delta: number) => {
    setError(null);
    const base = hasValidWeight ? parsedWeight : (fallbackWeight ?? DEFAULT_WEIGHT_KG);
    const next = clampWeight(base + delta);
    setWeightInput(next.toFixed(1));
  };

  const targetWeight =
    profileData?.user?.targetWeight && profileData.user.targetWeight > 0
      ? profileData.user.targetWeight
      : user?.targetWeight && user.targetWeight > 0
        ? user.targetWeight
        : null;

  const targetDelta = useMemo(() => {
    if (targetWeight === null || !hasValidWeight) return null;
    const diff = Math.round((parsedWeight - targetWeight) * 10) / 10;
    const absDiff = Math.abs(diff);
    if (absDiff < 0.05) {
      return {
        kind: 'reached' as const,
        label: '¡En tu meta!',
      };
    }
    if (diff > 0) {
      return {
        kind: 'above' as const,
        label: `+${diff.toFixed(1)} kg sobre meta`,
      };
    }
    return {
      kind: 'below' as const,
      label: `${diff.toFixed(1)} kg vs meta`,
    };
  }, [targetWeight, hasValidWeight, parsedWeight]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedDate || selectedDate > todayStr) {
      setError('No puedes registrar peso en fechas futuras.');
      return;
    }
    if (!hasValidWeight) {
      setError(`Ingresa un peso válido entre ${MIN_WEIGHT_KG} y ${MAX_WEIGHT_KG} kg.`);
      return;
    }

    const roundedWeight = clampWeight(parsedWeight);
    setIsSaving(true);
    setError(null);

    try {
      let savedInChallengeLog = false;

      if (isActive) {
        if (!useChallengeStore.getState().logs[selectedDate] && selectedDate === todayStr) {
          await checkDailyReset().catch(() => {});
        }

        await logDailyMetrics(selectedDate, { weight: roundedWeight });
        savedInChallengeLog = true;
      }

      if (!savedInChallengeLog) {
        await userService.updateProfile({ weight: roundedWeight }).catch(() => {});
        updateProfile({ weight: roundedWeight });
        applyOptimisticProfilePatch({ weight: roundedWeight });
      } else if (!latestLoggedEntry || selectedDate >= latestLoggedEntry.date) {
        applyOptimisticProfilePatch({ weight: roundedWeight });
      }

      void fetchProfileBundle(todayStr);
      toast.success('Peso registrado');
      onSaved?.();
      onClose();
    } catch {
      toast.error('No se pudo guardar el peso.');
    } finally {
      setIsSaving(false);
    }
  };

  const enterTransition = reduceMotion ? REDUCED_MOTION_TRANSITION : SHEET_ENTER_SPRING;
  const exitTransition = reduceMotion ? REDUCED_MOTION_TRANSITION : SHEET_EXIT_TRANSITION;

  return (
    <motion.div
      className="mobile-sheet-root fixed inset-0 z-[100] flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="presentation"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduceMotion ? 0.1 : 0.18 }}
      onClick={onClose}
    >
      <motion.div
        className="mobile-sheet-panel flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-2xl sm:rounded-[28px]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="weight-modal-title"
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
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag Handle */}
        <div
          className="mx-auto mt-2.5 mb-1 h-1.5 w-11 shrink-0 cursor-grab touch-none rounded-full bg-[var(--border-control)]/40 active:cursor-grabbing sm:hidden"
          aria-hidden="true"
          onPointerDown={(event) => dragControls.start(event)}
        />

        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 px-5 pt-2 pb-3 sm:pt-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface-inset)] text-[var(--accent-text)]">
              <Scale className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--accent-text)]">
                Seguimiento corporal
              </p>
              <h2
                id="weight-modal-title"
                className="text-lg font-bold tracking-[-0.015em] text-[var(--text-primary)]"
              >
                Registrar peso
              </h2>
            </div>
          </div>

          <button
            type="button"
            aria-label="Cerrar registro de peso"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--surface-inset)] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <form
          onSubmit={handleSubmit}
          className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 pt-1 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]"
        >
          {/* Target Weight & Delta Summary */}
          {targetWeight !== null ? (
            <div className="flex items-center justify-between gap-2 px-0.5 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)] tabular-nums">
                <Target className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
                Meta:{' '}
                <strong className="font-bold text-[var(--text-primary)]">
                  {targetWeight} kg
                </strong>
              </span>

              {targetDelta ? (
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums ${
                    targetDelta.kind === 'reached'
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      : targetDelta.kind === 'above'
                        ? 'bg-[var(--surface-inset)] text-[var(--text-secondary)]'
                        : 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                  }`}
                >
                  {targetDelta.label}
                </span>
              ) : null}
            </div>
          ) : null}

          {/* Tactile Scale / Ruler Surface */}
          <div className="rounded-[24px] bg-[var(--surface-inset)] p-4">
            {/* Direct Editable Weight Readout */}
            <div className="flex items-baseline justify-center gap-1.5">
              <label htmlFor="weight-modal-input" className="sr-only">
                Peso en kilogramos
              </label>
              <input
                id="weight-modal-input"
                type="number"
                inputMode="decimal"
                min={MIN_WEIGHT_KG}
                max={MAX_WEIGHT_KG}
                step="0.1"
                placeholder={fallbackWeight ? String(fallbackWeight) : '70.0'}
                value={weightInput}
                onChange={(e) => {
                  setWeightInput(e.target.value);
                  setError(null);
                }}
                className="w-32 rounded-xl bg-transparent py-0.5 text-center text-[38px] font-extrabold leading-none tracking-[-0.03em] text-[var(--text-primary)] tabular-nums placeholder:text-[var(--text-muted)] focus:bg-[var(--surface-card)] focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)] [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
              <span className="text-sm font-semibold text-[var(--text-muted)]">kg</span>
            </div>

            <p className="mt-0.5 text-center text-[11px] font-medium text-[var(--text-muted)]">
              Desliza la regla o toca el número para escribir
            </p>

            {/* Tactile Ruler Picker */}
            <div className="mt-3 [&>div>div:first-child]:hidden">
              <RulerPicker
                value={rulerValue}
                onChange={handleRulerChange}
                min={MIN_WEIGHT_KG}
                max={MAX_WEIGHT_KG}
                step={0.1}
                unit="kg"
                label="Selector táctil de peso en kilogramos"
                majorEvery={10}
                midEvery={5}
                tickSpacing={12}
                formatValue={(v) => v.toFixed(1)}
                formatTickLabel={(v) => String(Math.round(v))}
              />
            </div>

            {/* Quick Step Pills */}
            <div className="mt-3 grid grid-cols-4 gap-2">
              {[-0.5, -0.1, 0.1, 0.5].map((delta) => (
                <button
                  key={delta}
                  type="button"
                  onClick={() => stepWeight(delta)}
                  aria-label={`${delta < 0 ? 'Restar' : 'Sumar'} ${Math.abs(delta).toFixed(1)} kg`}
                  className="flex min-h-10 cursor-pointer items-center justify-center gap-1 rounded-xl bg-[var(--surface-card)] text-xs font-bold text-[var(--text-primary)] tabular-nums transition-transform hover:opacity-90 active:scale-95"
                >
                  {delta < 0 ? (
                    <Minus className="h-3 w-3 text-[var(--status-danger)]" aria-hidden="true" />
                  ) : (
                    <Plus className="h-3 w-3 text-emerald-500" aria-hidden="true" />
                  )}
                  <span>{Math.abs(delta).toFixed(1)}</span>
                </button>
              ))}
            </div>
          </div>

          {error ? (
            <p role="alert" className="text-xs font-medium text-[var(--status-danger)]">
              {error}
            </p>
          ) : null}

          {/* Clean Date Control */}
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--surface-inset)] px-4 py-2.5">
            <label
              htmlFor="weight-modal-date"
              className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]"
            >
              <Calendar className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
              Fecha del registro
            </label>
            <input
              id="weight-modal-date"
              type="date"
              max={todayStr}
              value={selectedDate}
              onChange={(e) => handleDateChange(e.target.value)}
              className="rounded-lg bg-transparent px-1.5 py-1 text-right text-xs font-semibold text-[var(--text-primary)] tabular-nums focus:bg-[var(--surface-card)] focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]"
            />
          </div>

          {/* Submit */}
          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-12 flex-1 cursor-pointer rounded-full bg-[var(--surface-inset)] px-4 text-sm font-semibold text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] active:scale-95"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSaving || isFutureDate}
              className="flex min-h-12 flex-[1.5] cursor-pointer items-center justify-center gap-2 rounded-full bg-[var(--accent-fill)] px-5 text-sm font-bold text-[var(--on-accent)] shadow-md transition-transform active:scale-95 disabled:opacity-50"
            >
              <Check className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
              <span>{isSaving ? 'Guardando...' : 'Guardar peso'}</span>
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}
