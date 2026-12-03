'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useDragControls, useReducedMotion } from 'motion/react';
import { format, isToday, isTomorrow, isYesterday } from 'date-fns';
import { es } from 'date-fns/locale';
import {
  ArrowRight,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  Clock,
  Flame,
  Minus,
  Plus,
  SlidersHorizontal,
  Target,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  FASTING_PRESETS,
  getFastingPhase,
  MAX_FASTING_HOURS,
  type FastingMode,
} from '@/lib/utils/fasting';
import type { FastingSession, StartFastingPayload, UpdateFastingPayload } from '@/lib/api/health';
import { useChallengeStore } from '@/store/useChallengeStore';
import {
  REDUCED_MOTION_TRANSITION,
  SHEET_ENTER_SPRING,
  SHEET_EXIT_TRANSITION,
  shouldDismissSheet,
} from '@/lib/motion/sheetPhysics';

interface StartFastingSheetProps {
  isOpen: boolean;
  todayDate: string;
  activeSession: FastingSession | null;
  onClose: () => void;
  onStart: (payload: StartFastingPayload) => Promise<void>;
  onUpdate: (payload: UpdateFastingPayload) => Promise<void>;
}

type StartPreset = 'now' | '30m' | '1h' | '2h' | 'custom';

const QUICK_START_OPTIONS: ReadonlyArray<{ key: Exclude<StartPreset, 'custom'>; label: string; min: number }> = [
  { key: 'now', label: 'Ahora', min: 0 },
  { key: '30m', label: '-30m', min: 30 },
  { key: '1h', label: '-1h', min: 60 },
  { key: '2h', label: '-2h', min: 120 },
];

function toDatetimeLocalValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

function formatFriendlyDateTime(date: Date): string {
  if (isToday(date)) return `Hoy, ${format(date, 'HH:mm')}`;
  if (isYesterday(date)) return `Ayer, ${format(date, 'HH:mm')}`;
  if (isTomorrow(date)) return `Mañana, ${format(date, 'HH:mm')}`;
  return format(date, 'd MMM, HH:mm', { locale: es });
}

export default function StartFastingSheet(props: StartFastingSheetProps) {
  const { isOpen, onClose } = props;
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
            aria-labelledby="start-fasting-title"
            className="max-h-[90dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-[24px] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] pt-3 sm:rounded-[24px] sm:pb-5"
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
            <StartFastingSheetBody {...props} reduceMotion={Boolean(reduceMotion)} />
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

function StartFastingSheetBody({
  todayDate,
  activeSession,
  onClose,
  onStart,
  onUpdate,
  reduceMotion,
}: StartFastingSheetProps & { reduceMotion: boolean }) {
  const isEditing = Boolean(activeSession);

  const logs = useChallengeStore((s) => s.logs);
  const customGoalsTemplate = useChallengeStore((s) => s.customGoalsTemplate);
  const isChallengeActive = useChallengeStore((s) => s.isActive);

  const dailyGoals = useMemo(() => {
    const todayLog = logs[todayDate];
    if (todayLog?.goals?.length) return todayLog.goals;
    if (!isChallengeActive) return [];
    return customGoalsTemplate
      .filter((g) => (g.cadence || 'daily') === 'daily' && Boolean(g.id))
      .map((g) => ({
        id: g.id!,
        title: g.title,
        completed: false,
      }));
  }, [logs, todayDate, customGoalsTemplate, isChallengeActive]);

  const [mode, setMode] = useState<FastingMode>(() =>
    activeSession ? (activeSession.mode === 'countup' ? 'countup' : 'countdown') : 'countdown'
  );
  const [targetHours, setTargetHours] = useState<number>(() =>
    activeSession ? (activeSession.targetHours ?? 16) : 16
  );
  const [startedAtInput, setStartedAtInput] = useState<string>(() =>
    toDatetimeLocalValue(activeSession ? new Date(activeSession.startedAt) : new Date())
  );
  const [linkedGoalId, setLinkedGoalId] = useState<string | null>(() => {
    if (activeSession) return activeSession.linkedGoalId ?? null;
    const autoSuggested = dailyGoals.find((g) => /ayuno/i.test(g.title));
    return autoSuggested?.id ?? null;
  });
  const [saving, setSaving] = useState(false);

  const [step, setStep] = useState<1 | 2>(1);
  const [startPreset, setStartPreset] = useState<StartPreset>(() =>
    activeSession ? 'custom' : 'now'
  );
  const [showCustomSlider, setShowCustomSlider] = useState(false);
  const [showCustomStart, setShowCustomStart] = useState(() => Boolean(activeSession));
  const [showGoalPicker, setShowGoalPicker] = useState(false);

  const targetPhase = useMemo(() => getFastingPhase(targetHours * 60), [targetHours]);

  const parsedStart = useMemo(() => {
    const dt = new Date(startedAtInput);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }, [startedAtInput]);

  const estimatedEnd = useMemo(() => {
    if (mode !== 'countdown' || !parsedStart) return null;
    return new Date(parsedStart.getTime() + targetHours * 3600 * 1000);
  }, [mode, parsedStart, targetHours]);

  const selectedGoal = useMemo(
    () => dailyGoals.find((g) => g.id === linkedGoalId) ?? null,
    [dailyGoals, linkedGoalId]
  );

  const applyQuickOffset = useCallback(
    (preset: Exclude<StartPreset, 'custom'>, offsetMin: number) => {
      const dt = new Date(Date.now() - offsetMin * 60000);
      setStartedAtInput(toDatetimeLocalValue(dt));
      setStartPreset(preset);
      setShowCustomStart(false);
    },
    []
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step === 1) {
      setStep(2);
      return;
    }

    const startDt = new Date(startedAtInput);
    if (Number.isNaN(startDt.getTime())) {
      toast.error('Elegí una hora de inicio válida.');
      return;
    }
    const nowMs = Date.now();
    if (startDt.getTime() > nowMs + 60_000) {
      toast.error('La hora de inicio no puede ser futura.');
      return;
    }
    if (nowMs - startDt.getTime() > (MAX_FASTING_HOURS - 1) * 3600 * 1000) {
      toast.error('El inicio no puede superar las 47 horas hacia atrás.');
      return;
    }

    const clampedHours = Math.min(MAX_FASTING_HOURS, Math.max(1, Math.round(targetHours) || 16));
    setSaving(true);
    try {
      if (isEditing) {
        await onUpdate({
          mode,
          targetHours: mode === 'countdown' ? clampedHours : null,
          startedAt: startDt.toISOString(),
          linkedGoalId,
        });
        toast.success('Ayuno actualizado');
      } else {
        await onStart({
          mode,
          targetHours: mode === 'countdown' ? clampedHours : null,
          startedAt: startDt.toISOString(),
          date: todayDate,
          linkedGoalId,
        });
        toast.success(
          mode === 'countdown'
            ? `Ayuno de ${clampedHours}h iniciado`
            : 'Contador libre de ayuno iniciado'
        );
      }
      onClose();
    } catch (err: any) {
      toast.error(err?.message || 'No se pudo guardar el ayuno.');
    } finally {
      setSaving(false);
    }
  };

  const stepTransition = { duration: reduceMotion ? 0.1 : 0.18 };

  return (
    <>

            {/* Header */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {step === 2 && (
                  <button
                    type="button"
                    aria-label="Volver al paso anterior"
                    onClick={() => setStep(1)}
                    className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--surface-inset)] text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
                  >
                    <ChevronLeft size={18} />
                  </button>
                )}
                <h2
                  id="start-fasting-title"
                  className="text-lg font-extrabold tracking-[-0.02em] text-[var(--text-primary)]"
                >
                  {isEditing ? 'Ajustar ayuno' : 'Configurar ayuno'}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Cerrar"
                onClick={onClose}
                className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--surface-inset)] text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
              >
                <X size={18} />
              </button>
            </div>

            {/* 2-Step Progress Tabs */}
            <div className="mt-3 grid grid-cols-2 gap-2" role="tablist" aria-label="Pasos de configuración">
              <button
                type="button"
                role="tab"
                aria-selected={step === 1}
                onClick={() => setStep(1)}
                className="group flex cursor-pointer flex-col gap-1.5 text-left"
              >
                <span
                  className={`text-xs font-bold transition-colors ${
                    step === 1 ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)] group-hover:text-[var(--text-secondary)]'
                  }`}
                >
                  1. Objetivo
                </span>
                <span className="h-1 w-full rounded-full bg-[var(--accent-fill)]" />
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={step === 2}
                onClick={() => setStep(2)}
                className="group flex cursor-pointer flex-col gap-1.5 text-left"
              >
                <span
                  className={`text-xs font-bold transition-colors ${
                    step === 2 ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)] group-hover:text-[var(--text-secondary)]'
                  }`}
                >
                  2. Inicio
                </span>
                <span
                  className={`h-1 w-full rounded-full transition-colors ${
                    step === 2 ? 'bg-[var(--accent-fill)]' : 'bg-[var(--border-subtle)]'
                  }`}
                />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5">
              <AnimatePresence mode="wait" initial={false}>
                {step === 1 ? (
                  <motion.div
                    key="step-1"
                    initial={reduceMotion ? { opacity: 0 } : { opacity: 0, x: -16 }}
                    animate={reduceMotion ? { opacity: 1 } : { opacity: 1, x: 0 }}
                    exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: -16 }}
                    transition={stepTransition}
                    className="space-y-4"
                  >
                    {/* Segmented Mode Switch */}
                    <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[var(--surface-inset)] p-1">
                      <button
                        type="button"
                        onClick={() => setMode('countdown')}
                        className={`min-h-[44px] cursor-pointer rounded-xl px-3 text-xs font-bold transition-colors ${
                          mode === 'countdown'
                            ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-sm'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        Cuenta regresiva
                      </button>
                      <button
                        type="button"
                        onClick={() => setMode('countup')}
                        className={`min-h-[44px] cursor-pointer rounded-xl px-3 text-xs font-bold transition-colors ${
                          mode === 'countup'
                            ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-sm'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        Contador libre
                      </button>
                    </div>

                    {mode === 'countdown' ? (
                      <div className="space-y-3.5">
                        {/* Hero Duration Card */}
                        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] p-4">
                          <div className="flex items-center justify-between gap-4">
                            <button
                              type="button"
                              aria-label="Restar 1 hora"
                              onClick={() => setTargetHours((h) => Math.max(1, h - 1))}
                              disabled={targetHours <= 1}
                              className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-raised)] disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <Minus size={18} />
                            </button>

                            <div className="text-center">
                              <div className="text-4xl font-extrabold tracking-tight text-[var(--text-primary)] tabular-nums">
                                {targetHours}h
                              </div>
                              <div className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[var(--text-muted)]">
                                <Flame size={13} className="text-[#b8d420]" aria-hidden="true" />
                                <span>Meta: {targetPhase.label}</span>
                              </div>
                            </div>

                            <button
                              type="button"
                              aria-label="Sumar 1 hora"
                              onClick={() => setTargetHours((h) => Math.min(MAX_FASTING_HOURS, h + 1))}
                              disabled={targetHours >= MAX_FASTING_HOURS}
                              className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-raised)] disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <Plus size={18} />
                            </button>
                          </div>
                        </div>

                        {/* Single-Row Presets */}
                        <div className="grid grid-cols-6 gap-1.5">
                          {FASTING_PRESETS.map((preset) => {
                            const active = targetHours === preset;
                            return (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => setTargetHours(preset)}
                                className={`min-h-[42px] cursor-pointer rounded-xl border text-xs font-bold tabular-nums transition-colors ${
                                  active
                                    ? 'border-[var(--accent-fill)] bg-[var(--accent-fill)]/15 text-[var(--accent-text)]'
                                    : 'border-[var(--border-subtle)] bg-[var(--surface-inset)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                }`}
                              >
                                {preset}h
                              </button>
                            );
                          })}
                        </div>

                        {/* Progressive Disclosure for Custom Slider */}
                        <div>
                          <button
                            type="button"
                            onClick={() => setShowCustomSlider((v) => !v)}
                            className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
                          >
                            <SlidersHorizontal size={13} aria-hidden="true" />
                            <span>{showCustomSlider ? 'Ocultar deslizador' : `Ajuste libre (1–${MAX_FASTING_HOURS}h)`}</span>
                          </button>

                          {showCustomSlider && (
                            <div className="mt-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3.5 py-3">
                              <input
                                type="range"
                                min={1}
                                max={MAX_FASTING_HOURS}
                                value={targetHours}
                                onChange={(e) => setTargetHours(Number(e.target.value))}
                                aria-label="Horas de ayuno personalizadas"
                                className="h-2 w-full cursor-pointer accent-[var(--accent-fill)]"
                              />
                              <div className="mt-1 flex justify-between text-[11px] font-medium text-[var(--text-muted)] tabular-nums">
                                <span>1h</span>
                                <span>{MAX_FASTING_HOURS}h</span>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-4 py-6 text-center">
                        <div className="text-3xl font-extrabold text-[var(--text-primary)] tabular-nums">
                          00:00:00
                        </div>
                        <p className="text-xs font-medium text-[var(--text-secondary)]">
                          Sin meta fija. Avanza hasta que decidas finalizarlo.
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          Cierre automático a las {MAX_FASTING_HOURS}h.
                        </p>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[var(--accent-fill)] px-5 text-sm font-bold text-[var(--on-accent)] transition-opacity hover:opacity-95"
                    >
                      <span>Continuar</span>
                      <ArrowRight size={16} aria-hidden="true" />
                    </button>
                  </motion.div>
                ) : (
                  <motion.div
                    key="step-2"
                    initial={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 16 }}
                    animate={reduceMotion ? { opacity: 1 } : { opacity: 1, x: 0 }}
                    exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 16 }}
                    transition={stepTransition}
                    className="space-y-4"
                  >
                    {/* Step 1 Summary Row */}
                    <div className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3.5 py-2.5">
                      <span className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                        <Flame size={14} className="text-[#b8d420]" aria-hidden="true" />
                        {mode === 'countdown'
                          ? `Cuenta regresiva · ${targetHours}h`
                          : `Contador libre · máx. ${MAX_FASTING_HOURS}h`}
                      </span>
                      <button
                        type="button"
                        onClick={() => setStep(1)}
                        className="cursor-pointer text-xs font-semibold text-[var(--accent-text)] hover:underline"
                      >
                        Cambiar
                      </button>
                    </div>

                    {/* Start Time Section */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                          <Clock size={14} aria-hidden="true" />
                          ¿Cuándo empezaste?
                        </span>
                        <span className="text-xs font-bold text-[var(--text-primary)] tabular-nums">
                          {parsedStart ? formatFriendlyDateTime(parsedStart) : 'Fecha inválida'}
                        </span>
                      </div>

                      <div className="grid grid-cols-4 gap-1.5">
                        {QUICK_START_OPTIONS.map((opt) => {
                          const active = startPreset === opt.key;
                          return (
                            <button
                              key={opt.key}
                              type="button"
                              onClick={() => applyQuickOffset(opt.key, opt.min)}
                              className={`min-h-[42px] cursor-pointer rounded-xl border text-xs font-semibold transition-colors ${
                                active
                                  ? 'border-[var(--accent-fill)] bg-[var(--accent-fill)]/15 text-[var(--accent-text)]'
                                  : 'border-[var(--border-subtle)] bg-[var(--surface-inset)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>

                      <div>
                        <button
                          type="button"
                          onClick={() => setShowCustomStart((v) => !v)}
                          className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
                        >
                          <Calendar size={13} aria-hidden="true" />
                          <span>Elegir otra fecha u hora</span>
                          <ChevronDown
                            size={14}
                            aria-hidden="true"
                            className={`transition-transform ${showCustomStart ? 'rotate-180' : ''}`}
                          />
                        </button>

                        {showCustomStart && (
                          <input
                            id="fasting-start-input"
                            type="datetime-local"
                            value={startedAtInput}
                            onChange={(e) => {
                              setStartedAtInput(e.target.value);
                              setStartPreset('custom');
                            }}
                            aria-label="Fecha y hora de inicio personalizada"
                            className="mt-2 h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3 text-sm font-semibold text-[var(--text-primary)] tabular-nums"
                          />
                        )}
                      </div>

                      {estimatedEnd && (
                        <p className="text-xs text-[var(--text-muted)]">
                          Finaliza estimadamente:{' '}
                          <span className="font-semibold text-[var(--text-secondary)] tabular-nums">
                            {formatFriendlyDateTime(estimatedEnd)}
                          </span>
                        </p>
                      )}
                    </div>

                    {/* Optional Dashboard Daily Goal Selector */}
                    {dailyGoals.length > 0 && (
                      <div className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)]">
                        <button
                          type="button"
                          onClick={() => setShowGoalPicker((v) => !v)}
                          aria-expanded={showGoalPicker}
                          className="flex min-h-[48px] w-full cursor-pointer items-center justify-between gap-2 px-3.5 py-3 text-left"
                        >
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                            <Target size={14} aria-hidden="true" />
                            <span>Meta diaria</span>
                            <span className="font-normal text-[var(--text-muted)]">(opcional)</span>
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                            <span
                              className={`max-w-[140px] truncate ${
                                selectedGoal ? 'text-[var(--accent-text)]' : 'text-[var(--text-muted)]'
                              }`}
                            >
                              {selectedGoal?.title ?? 'Sin vincular'}
                            </span>
                            <ChevronDown
                              size={14}
                              aria-hidden="true"
                              className={`text-[var(--text-muted)] transition-transform ${
                                showGoalPicker ? 'rotate-180' : ''
                              }`}
                            />
                          </span>
                        </button>

                        {showGoalPicker && (
                          <div className="max-h-44 divide-y divide-[var(--border-subtle)]/60 overflow-y-auto border-t border-[var(--border-subtle)]">
                            <button
                              type="button"
                              onClick={() => {
                                setLinkedGoalId(null);
                                setShowGoalPicker(false);
                              }}
                              className="flex min-h-[44px] w-full cursor-pointer items-center justify-between px-3.5 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-raised)]"
                            >
                              <span>Sin vincular</span>
                              {linkedGoalId === null && (
                                <Check size={14} className="text-[var(--accent-text)]" aria-hidden="true" />
                              )}
                            </button>
                            {dailyGoals.map((goal) => {
                              const active = linkedGoalId === goal.id;
                              return (
                                <button
                                  key={goal.id}
                                  type="button"
                                  onClick={() => {
                                    setLinkedGoalId(goal.id);
                                    setShowGoalPicker(false);
                                  }}
                                  className="flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2 px-3.5 text-left text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-raised)]"
                                >
                                  <span className="truncate">{goal.title}</span>
                                  {active && (
                                    <Check size={14} className="shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={saving}
                      className="min-h-[48px] w-full cursor-pointer rounded-full bg-[var(--accent-fill)] px-5 text-sm font-bold text-[var(--on-accent)] transition-opacity hover:opacity-95 disabled:opacity-60"
                    >
                      {saving
                        ? 'Guardando…'
                        : isEditing
                          ? 'Guardar cambios'
                          : startPreset === 'now'
                            ? 'Empezar ayuno ahora'
                            : 'Empezar ayuno'}
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </form>
    </>
  );
}
