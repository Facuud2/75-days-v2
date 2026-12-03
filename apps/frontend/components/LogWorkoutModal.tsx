'use client';

import React, { useMemo, useState } from 'react';
import {
  Activity,
  Bike,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Flame,
  Footprints,
  Home,
  Minus,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Trees,
  Waves,
  X,
} from 'lucide-react';
import {
  AnimatePresence,
  LayoutGroup,
  motion,
  useDragControls,
  useReducedMotion,
} from 'motion/react';
import toast from 'react-hot-toast';
import {
  estimateWorkoutCaloriesClient,
  useHealthStore,
} from '@/store/useHealthStore';
import { useActiveWorkoutStore } from '@/store/useActiveWorkoutStore';
import { useChallengeStore } from '@/store/useChallengeStore';
import {
  classifyExerciseGoal,
  pickAutomaticGoalForWorkout,
} from '@/lib/utils/workoutGoalMatcher';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import {
  REDUCED_MOTION_TRANSITION,
  SHEET_ENTER_SPRING,
  SHEET_EXIT_TRANSITION,
  shouldDismissSheet,
} from '@/lib/motion/sheetPhysics';

interface LogWorkoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  date: string; // YYYY-MM-DD
  onSaved: () => void;
  initialData?: any;
  onDelete?: (id: string) => void;
  quickLog?: boolean;
}

const SPORT_OPTIONS = [
  { value: 'strength', label: 'Fuerza', icon: Dumbbell },
  { value: 'running', label: 'Running', icon: Footprints },
  { value: 'walking', label: 'Caminata', icon: Activity },
  { value: 'cycling', label: 'Ciclismo', icon: Bike },
  { value: 'swimming', label: 'Natación', icon: Waves },
  { value: 'yoga', label: 'Yoga', icon: Sparkles },
  { value: 'other', label: 'Otro', icon: Flame },
];

type LogEnvironment = 'all' | 'gym' | 'home' | 'outdoor';

const ENVIRONMENT_SPORTS: Record<Exclude<LogEnvironment, 'all'>, string[]> = {
  gym: ['strength', 'running', 'cycling', 'other'],
  home: ['strength', 'yoga', 'other'],
  outdoor: ['running', 'walking', 'cycling', 'swimming', 'yoga', 'other'],
};

const ENVIRONMENT_SHORT_LABELS: Record<LogEnvironment, string> = {
  all: 'Todas',
  gym: 'Gimnasio',
  home: 'Casa',
  outdoor: 'Aire libre',
};

const DURATION_PRESETS = [20, 30, 45, 60, 90];
const DAILY_GOAL_MINUTES = 45;

const INTENSITY_OPTIONS = [
  { value: 'low', label: 'Suave' },
  { value: 'medium', label: 'Moderada' },
  { value: 'high', label: 'Intensa' },
] as const;

export default function LogWorkoutModal(props: LogWorkoutModalProps) {
  if (!props.isOpen) return null;
  return (
    <LogWorkoutModalContent
      key={props.initialData?.id ?? 'new'}
      onClose={props.onClose}
      date={props.date}
      onSaved={props.onSaved}
      initialData={props.initialData}
      onDelete={props.onDelete}
      quickLog={props.quickLog}
    />
  );
}

function LogWorkoutModalContent({
  onClose,
  date,
  onSaved,
  initialData,
  onDelete,
  quickLog,
}: Omit<LogWorkoutModalProps, 'isOpen'>) {
  const {
    profileData,
    logWorkoutOptimistic,
    updateWorkoutOptimistic,
    deleteWorkoutOptimistic,
  } = useHealthStore();
  const openPreStartPicker = useActiveWorkoutStore((s) => s.openPreStartPicker);
  const hasActiveWorkout = useActiveWorkoutStore((s) => s.isActive);
  const setMinimized = useActiveWorkoutStore((s) => s.setMinimized);

  const dragControls = useDragControls();
  const isDesktop = useMediaQuery('(min-width: 640px)');
  const reduceMotion = useReducedMotion();

  const [step, setStep] = useState<'environment' | 'details'>(() =>
    quickLog ? 'details' : initialData ? 'details' : 'environment'
  );
  const [stepDirection, setStepDirection] = useState<1 | -1>(1);
  const [environment, setEnvironment] = useState<LogEnvironment>(
    () => (initialData?.environment as LogEnvironment) || 'all'
  );
  const [linkedGoalId, setLinkedGoalId] = useState<string | null>(
    () => initialData?.linkedGoalId ?? null
  );
  const dailyLog = useChallengeStore((s) => s.logs[date]);

  const initialDuration = Number(initialData?.durationMin) || 45;
  const [sport, setSport] = useState<string>(() => initialData?.sport || 'strength');
  const [durationMin, setDurationMin] = useState<number>(initialDuration);
  const [isEditingDuration, setIsEditingDuration] = useState(false);
  const [intensity, setIntensity] = useState<'low' | 'medium' | 'high'>(
    () => initialData?.intensity || 'medium'
  );
  const [title, setTitle] = useState<string>(() => initialData?.title || '');
  const [caloriesBurned, setCaloriesBurned] = useState<string>(() =>
    initialData?.isManualCalories && initialData?.caloriesBurned
      ? String(initialData.caloriesBurned)
      : ''
  );
  const [distanceKm, setDistanceKm] = useState<string>(() =>
    initialData?.distanceKm ? String(initialData.distanceKm) : ''
  );
  const [notes, setNotes] = useState<string>(() => initialData?.notes || '');
  const [showMoreDetails, setShowMoreDetails] = useState<boolean>(() =>
    Boolean(
      initialData?.title ||
        initialData?.distanceKm ||
        (initialData?.isManualCalories && initialData?.caloriesBurned) ||
        initialData?.notes
    )
  );
  const [error, setError] = useState<string | null>(null);
  const isSubmittingRef = React.useRef(false);

  React.useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const dailyGoals = useMemo(() => dailyLog?.goals ?? [], [dailyLog]);
  const autoMatchedGoal = useMemo(() => {
    if (dailyGoals.length === 0) return null;
    const classified = dailyGoals
      .map((goal) => ({
        goal: {
          ...goal,
          measurementType: goal.measurementType ?? 'boolean',
          targetValue: goal.targetValue ?? 1,
          currentValue: goal.currentValue ?? 0,
        },
        classification: classifyExerciseGoal(goal),
      }))
      .filter((entry) => entry.classification.isExerciseGoal);
    return (
      pickAutomaticGoalForWorkout(
        {
          sport,
          environment: environment === 'all' ? null : environment,
        },
        classified
      )?.goal ?? null
    );
  }, [dailyGoals, sport, environment]);

  const estimatedCalories = useMemo(() => {
    const weightKg = Number(profileData?.user?.currentWeight) || 70;
    const heightCm = Number(profileData?.user?.height) || 170;
    return Math.round(
      estimateWorkoutCaloriesClient(sport, durationMin, intensity, weightKg, heightCm)
    );
  }, [sport, durationMin, intensity, profileData]);

  const visibleSports = useMemo(
    () =>
      SPORT_OPTIONS.filter((opt) =>
        environment === 'all'
          ? true
          : ENVIRONMENT_SPORTS[environment].includes(opt.value)
      ),
    [environment]
  );

  const selectEnvironment = (nextEnv: LogEnvironment) => {
    setEnvironment(nextEnv);
    if (nextEnv !== 'all') {
      const allowed = ENVIRONMENT_SPORTS[nextEnv];
      if (!allowed.includes(sport)) {
        setSport(allowed[0]);
      }
    }
  };

  const goToDetails = (nextEnv: LogEnvironment) => {
    selectEnvironment(nextEnv);
    setStepDirection(1);
    setStep('details');
  };

  const goBackToEnvironment = () => {
    setStepDirection(-1);
    setStep('environment');
  };

  const handleOpenLiveTracker = () => {
    onClose();
    if (hasActiveWorkout) {
      setMinimized(false);
    } else {
      openPreStartPicker();
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current) return;
    setError(null);

    if (!Number.isFinite(durationMin) || durationMin <= 0) {
      setError('La duración debe ser mayor a 0 minutos.');
      return;
    }

    if (Math.round(durationMin) > 1440) {
      setError('La duración máxima es de 1440 minutos.');
      return;
    }

    const parseOptionalPositive = (raw: string) => {
      const cleaned = raw.replace(',', '.').trim();
      if (!cleaned) return { present: false as const, value: undefined };
      const parsed = Number(cleaned);
      return { present: true as const, value: parsed };
    };

    const caloriesInput = parseOptionalPositive(caloriesBurned);
    if (caloriesInput.present) {
      if (
        !Number.isFinite(caloriesInput.value) ||
        caloriesInput.value <= 0 ||
        caloriesInput.value > 15000
      ) {
        setError('Las calorías quemadas deben estar entre 1 y 15.000 kcal.');
        return;
      }
    }

    const distanceInput = parseOptionalPositive(distanceKm);
    if (distanceInput.present) {
      if (
        !Number.isFinite(distanceInput.value) ||
        distanceInput.value <= 0 ||
        distanceInput.value > 500
      ) {
        setError('La distancia debe estar entre 0,1 y 500 km.');
        return;
      }
    }

    isSubmittingRef.current = true;
    const payload = {
      date,
      title: title.trim() || undefined,
      sport,
      durationMin: Math.round(durationMin),
      intensity,
      environment: environment === 'all' ? null : environment,
      linkedGoalId: linkedGoalId || null,
      notes: notes.trim() || undefined,
      caloriesBurned:
        caloriesInput.present && caloriesInput.value !== undefined
          ? Math.round(caloriesInput.value)
          : undefined,
      distanceKm:
        distanceInput.present && distanceInput.value !== undefined
          ? Math.round(distanceInput.value * 100) / 100
          : undefined,
    };

    onClose();

    if (initialData?.id) {
      toast.success('Entrenamiento actualizado');
      void updateWorkoutOptimistic(initialData.id, payload)
        .then(() => {
          onSaved();
        })
        .catch(() => {
          toast.error('Error al actualizar el entrenamiento.');
        })
        .finally(() => {
          isSubmittingRef.current = false;
        });
    } else {
      toast.success(
        payload.title ? `"${payload.title}" registrado` : 'Entrenamiento registrado'
      );
      void logWorkoutOptimistic(payload)
        .then(() => {
          onSaved();
        })
        .catch(() => {
          toast.error('Error al guardar el entrenamiento.');
        })
        .finally(() => {
          isSubmittingRef.current = false;
        });
    }
  };

  const handleDelete = () => {
    if (!initialData?.id || !onDelete) return;
    if (!confirm('¿Estás seguro de que deseas eliminar este entrenamiento?')) return;

    const workoutId = initialData.id;
    onDelete(workoutId);
    onClose();
    toast.success('Entrenamiento eliminado');
    void deleteWorkoutOptimistic(workoutId, date).catch(() => {
      toast.error('Error al eliminar el entrenamiento.');
    });
  };

  const enterTransition = reduceMotion ? REDUCED_MOTION_TRANSITION : SHEET_ENTER_SPRING;
  const exitTransition = reduceMotion ? REDUCED_MOTION_TRANSITION : SHEET_EXIT_TRANSITION;
  const stepTransition = reduceMotion
    ? REDUCED_MOTION_TRANSITION
    : { type: 'spring' as const, bounce: 0, duration: 0.32 };

  const supportsDistance = sport !== 'strength' && sport !== 'yoga';
  const safeDuration = Number.isFinite(durationMin) && durationMin > 0 ? Math.round(durationMin) : 0;
  const remainingGoalMin = Math.max(1, DAILY_GOAL_MINUTES - safeDuration);

  const selectedGoalTitle = useMemo(() => {
    if (linkedGoalId) {
      return dailyGoals.find((g) => g.id === linkedGoalId)?.title ?? null;
    }
    return autoMatchedGoal?.title ?? null;
  }, [linkedGoalId, dailyGoals, autoMatchedGoal]);

  const optionalFilledCount = [
    title.trim(),
    caloriesBurned.trim(),
    supportsDistance ? distanceKm.trim() : '',
    notes.trim(),
  ].filter(Boolean).length;

  return (
    <motion.div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="workout-modal-title"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduceMotion ? 0.12 : 0.2 }}
      onClick={onClose}
    >
      <motion.div
        onClick={(e) => e.stopPropagation()}
        drag={!isDesktop && !reduceMotion ? 'y' : false}
        dragControls={dragControls}
        dragListener={false}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0.06, bottom: 0.45 }}
        onDragEnd={(_, info) => {
          if (shouldDismissSheet(info.offset.y, info.velocity.y)) {
            onClose();
          }
        }}
        initial={
          reduceMotion
            ? { opacity: 0 }
            : isDesktop
              ? { opacity: 0, scale: 0.96, y: 12 }
              : { y: '100%' }
        }
        animate={
          reduceMotion
            ? { opacity: 1 }
            : isDesktop
              ? { opacity: 1, scale: 1, y: 0 }
              : { y: 0 }
        }
        exit={
          reduceMotion
            ? { opacity: 0 }
            : isDesktop
              ? { opacity: 0, scale: 0.97, y: 8, transition: exitTransition }
              : { y: '100%', transition: exitTransition }
        }
        transition={enterTransition}
        className="relative flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] border-t border-zinc-800/80 bg-zinc-950 shadow-2xl sm:rounded-[24px] sm:border sm:border-zinc-800"
      >
        {/* Drag Handle + Clean Header */}
        <div
          onPointerDown={(e) => {
            if (!isDesktop && !reduceMotion) {
              dragControls.start(e);
            }
          }}
          className="shrink-0 touch-pan-x select-none px-5 pt-2.5 pb-2"
        >
          {!isDesktop && (
            <div className="mb-3 flex justify-center">
              <span
                aria-hidden="true"
                className="h-1 w-9 rounded-full bg-zinc-500/35"
              />
            </div>
          )}

          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              {step === 'details' && !initialData && !quickLog && (
                <button
                  type="button"
                  onClick={goBackToEnvironment}
                  aria-label="Volver a elegir entorno"
                  className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-zinc-900 text-zinc-400 transition-transform duration-100 hover:bg-zinc-800 hover:text-white active:scale-90"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              )}
              <h2
                id="workout-modal-title"
                className="truncate text-[20px] font-bold tracking-[-0.02em] text-white"
              >
                {initialData
                  ? 'Editar actividad'
                  : step === 'environment'
                    ? '¿Dónde entrenaste?'
                    : 'Ya entrené'}
              </h2>
            </div>

            <button
              type="button"
              aria-label="Cerrar registro de entrenamiento"
              onClick={onClose}
              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-zinc-900 text-zinc-400 transition-transform duration-100 hover:bg-zinc-800 hover:text-white active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-5 pt-2 pb-5">
          {error && (
            <div className="mb-4 rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-center text-xs font-medium text-red-400">
              {error}
            </div>
          )}

          <AnimatePresence mode="wait" initial={false}>
            {step === 'environment' && !initialData ? (
              <motion.div
                key="step-environment"
                initial={
                  reduceMotion
                    ? { opacity: 0 }
                    : { opacity: 0, x: stepDirection * 24 }
                }
                animate={{ opacity: 1, x: 0 }}
                exit={
                  reduceMotion
                    ? { opacity: 0 }
                    : { opacity: 0, x: -24 }
                }
                transition={stepTransition}
                className="space-y-4"
              >
                <p className="text-xs leading-relaxed text-zinc-400">
                  Elegí el entorno para filtrar las actividades más rápidas:
                </p>

                <div className="divide-y divide-zinc-800/70">
                  {[
                    {
                      value: 'gym' as const,
                      label: 'En gimnasio',
                      desc: 'Pesas, máquinas, cinta o bici fija',
                      icon: Dumbbell,
                    },
                    {
                      value: 'home' as const,
                      label: 'En casa',
                      desc: 'Sin maquinaria, core, yoga o movilidad',
                      icon: Home,
                    },
                    {
                      value: 'outdoor' as const,
                      label: 'Al aire libre',
                      desc: 'Running, caminata, bici o natación',
                      icon: Trees,
                    },
                  ].map((env) => {
                    const Icon = env.icon;
                    return (
                      <button
                        key={env.value}
                        type="button"
                        onClick={() => goToDetails(env.value)}
                        className="group flex w-full cursor-pointer items-center justify-between gap-3 py-3.5 text-left transition-opacity active:opacity-80"
                      >
                        <div className="flex items-center gap-3.5">
                          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-rose-500/15 text-rose-400 transition-colors group-hover:bg-rose-600 group-hover:text-white">
                            <Icon className="h-5 w-5" />
                          </span>
                          <div>
                            <p className="text-sm font-bold text-white">{env.label}</p>
                            <p className="mt-0.5 text-xs text-zinc-400">{env.desc}</p>
                          </div>
                        </div>
                        <ChevronRight className="h-4 w-4 shrink-0 text-zinc-500 transition-transform group-hover:translate-x-0.5 group-hover:text-white" />
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-2 border-t border-zinc-800/70 pt-3">
                  <button
                    type="button"
                    onClick={handleOpenLiveTracker}
                    className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl bg-zinc-900/70 px-4 py-3 text-left transition-transform duration-100 hover:bg-zinc-900 active:scale-[0.98]"
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-rose-600 text-white">
                        <Play className="h-3.5 w-3.5 fill-current" />
                      </span>
                      <span className="text-xs font-semibold text-zinc-200">
                        {hasActiveWorkout
                          ? 'Volver a tu sesión en vivo'
                          : '¿Vas a entrenar ahora con series?'}
                      </span>
                    </div>
                    <span className="shrink-0 text-xs font-bold text-rose-500">
                      Iniciar →
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => goToDetails('all')}
                    className="w-full cursor-pointer py-2 text-center text-xs font-medium text-zinc-400 transition-colors hover:text-zinc-200"
                  >
                    Ver todas las actividades
                  </button>
                </div>
              </motion.div>
            ) : (
              <motion.form
                key="step-details"
                id="workout-form"
                onSubmit={handleSubmit}
                initial={
                  reduceMotion
                    ? { opacity: 0 }
                    : { opacity: 0, x: stepDirection * 24 }
                }
                animate={{ opacity: 1, x: 0 }}
                exit={
                  reduceMotion
                    ? { opacity: 0 }
                    : { opacity: 0, x: 24 }
                }
                transition={stepTransition}
                className="space-y-6"
              >
                <LayoutGroup id="log-workout-controls">
                  {/* Block 1: Hero Duration Readout + Live Telemetry + Borderless Presets */}
                  <div className="flex flex-col items-center pt-1">
                    <div className="flex items-center gap-6">
                      <button
                        type="button"
                        onClick={() => {
                          setIsEditingDuration(false);
                          setDurationMin((prev) =>
                            Math.max(5, (Number.isFinite(prev) ? prev : 45) - 5)
                          );
                        }}
                        aria-label="Restar 5 minutos"
                        className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-zinc-900 text-zinc-200 transition-transform duration-100 hover:bg-zinc-800 hover:text-white active:scale-90"
                      >
                        <Minus className="h-4 w-4" />
                      </button>

                      {isEditingDuration ? (
                        <div className="flex items-baseline justify-center">
                          <input
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={1440}
                            required
                            autoFocus
                            value={Number.isFinite(durationMin) && durationMin > 0 ? durationMin : ''}
                            onChange={(e) => setDurationMin(Number(e.target.value))}
                            onBlur={() => {
                              setDurationMin((prev) =>
                                Number.isFinite(prev) && prev >= 1 ? Math.min(1440, prev) : 45
                              );
                              setIsEditingDuration(false);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                setIsEditingDuration(false);
                              }
                            }}
                            aria-label="Duración en minutos"
                            className="w-28 bg-transparent text-center text-[54px] leading-none font-extrabold tracking-[-0.03em] text-white tabular-nums focus:outline-none"
                          />
                          <span className="ml-1 text-base font-semibold text-zinc-400">
                            min
                          </span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setIsEditingDuration(true)}
                          title="Tocar para ingresar minutos exactos"
                          className="flex cursor-pointer items-baseline justify-center rounded-2xl px-2 py-1 transition-opacity hover:opacity-85 active:scale-[0.98]"
                        >
                          <span className="text-[54px] leading-none font-extrabold tracking-[-0.03em] text-white tabular-nums">
                            {safeDuration}
                          </span>
                          <span className="ml-1.5 text-base font-semibold text-zinc-400">
                            min
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setIsEditingDuration(false);
                          setDurationMin((prev) =>
                            Math.min(1440, (Number.isFinite(prev) ? prev : 45) + 5)
                          );
                        }}
                        aria-label="Sumar 5 minutos"
                        className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-zinc-900 text-zinc-200 transition-transform duration-100 hover:bg-zinc-800 hover:text-white active:scale-90"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>

                    {/* Live Telemetry Subline */}
                    <div className="mt-2.5 flex items-center justify-center gap-2.5 text-xs font-semibold tabular-nums">
                      <span className="inline-flex items-center gap-1 text-amber-400">
                        <Flame className="h-3.5 w-3.5" />
                        ~{caloriesBurned ? Number(caloriesBurned) : estimatedCalories} kcal
                      </span>
                      <span className="text-zinc-700" aria-hidden="true">
                        ·
                      </span>
                      {safeDuration >= DAILY_GOAL_MINUTES ? (
                        <span className="inline-flex items-center gap-1.5 text-emerald-400">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                          Meta {DAILY_GOAL_MINUTES}m cumplida
                        </span>
                      ) : (
                        <span className="text-zinc-400">
                          Faltan {remainingGoalMin}m para la meta
                        </span>
                      )}
                    </div>

                    {/* Borderless Typographic Preset Strip */}
                    <div className="mt-4 flex items-center justify-center gap-3">
                      {DURATION_PRESETS.map((preset) => {
                        const active = safeDuration === preset && !isEditingDuration;
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => {
                              setDurationMin(preset);
                              setIsEditingDuration(false);
                            }}
                            className={`relative cursor-pointer px-3 py-1.5 text-sm font-semibold tabular-nums transition-colors active:scale-95 ${
                              active
                                ? 'text-white'
                                : 'text-zinc-500 hover:text-zinc-300'
                            }`}
                          >
                            <span>{preset}</span>
                            {active && (
                              <motion.span
                                layoutId="workout-duration-dot"
                                transition={
                                  reduceMotion
                                    ? REDUCED_MOTION_TRANSITION
                                    : { type: 'spring', bounce: 0.2, duration: 0.3 }
                                }
                                className="absolute bottom-0 left-1/2 h-[5px] w-[5px] -translate-x-1/2 rounded-full bg-rose-500"
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Block 2: Actividad (Borderless Horizontal Icon Rail) */}
                  <div>
                    <span className="mb-3 block text-[11px] font-bold uppercase tracking-[0.08em] text-zinc-400">
                      Actividad
                    </span>
                    <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                      {visibleSports.map((opt) => {
                        const Icon = opt.icon;
                        const active = sport === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setSport(opt.value)}
                            className="flex min-w-[62px] shrink-0 cursor-pointer flex-col items-center gap-1.5 transition-transform duration-100 active:scale-95"
                          >
                            <span className="relative flex h-12 w-12 items-center justify-center rounded-full">
                              {active ? (
                                <motion.span
                                  layoutId="workout-sport-circle"
                                  transition={
                                    reduceMotion
                                      ? REDUCED_MOTION_TRANSITION
                                      : { type: 'spring', bounce: 0.15, duration: 0.32 }
                                  }
                                  className="absolute inset-0 rounded-full bg-rose-500/15"
                                />
                              ) : (
                                <span className="absolute inset-0 rounded-full bg-zinc-900 transition-colors hover:bg-zinc-800" />
                              )}
                              <Icon
                                className={`relative z-10 h-5 w-5 transition-colors ${
                                  active ? 'text-rose-400' : 'text-zinc-400'
                                }`}
                              />
                            </span>
                            <span
                              className={`text-[11.5px] font-semibold transition-colors ${
                                active ? 'text-white' : 'text-zinc-400'
                              }`}
                            >
                              {opt.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Block 3: Intensidad (Minimalist 3-Node Track) */}
                  <div>
                    <span className="mb-3 block text-[11px] font-bold uppercase tracking-[0.08em] text-zinc-400">
                      Intensidad
                    </span>
                    <div className="relative grid grid-cols-3">
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute top-[10px] right-[16.66%] left-[16.66%] h-[2px] bg-zinc-800"
                      />
                      {INTENSITY_OPTIONS.map((opt) => {
                        const active = intensity === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setIntensity(opt.value)}
                            className="relative z-10 flex cursor-pointer flex-col items-center gap-2 py-0.5 transition-opacity active:opacity-80"
                          >
                            <span className="flex h-5 w-5 items-center justify-center">
                              <span
                                className={`rounded-full transition-all duration-150 ${
                                  active
                                    ? 'h-4 w-4 bg-rose-500 shadow-sm ring-4 ring-rose-500/20'
                                    : 'h-2.5 w-2.5 bg-zinc-700 hover:bg-zinc-500'
                                }`}
                              />
                            </span>
                            <span
                              className={`text-xs font-semibold transition-colors ${
                                active ? 'text-white' : 'text-zinc-400'
                              }`}
                            >
                              {opt.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Block 4: Single Collapsible Disclosure Row (Más detalles) */}
                  <div className="border-t border-zinc-800/80 pt-3.5">
                    <button
                      type="button"
                      aria-expanded={showMoreDetails}
                      onClick={() => setShowMoreDetails((prev) => !prev)}
                      className="flex w-full cursor-pointer items-center justify-between gap-3 py-1 text-left transition-opacity hover:opacity-90"
                    >
                      <span className="truncate text-[13px] text-zinc-400">
                        <span className="font-semibold text-zinc-200">
                          {ENVIRONMENT_SHORT_LABELS[environment]}
                        </span>
                        {selectedGoalTitle && (
                          <>
                            <span className="mx-1.5 text-zinc-600">·</span>
                            <span>Meta: {selectedGoalTitle}</span>
                          </>
                        )}
                        <span className="mx-1.5 text-zinc-600">·</span>
                        <span>
                          {optionalFilledCount > 0
                            ? `${optionalFilledCount} ${optionalFilledCount === 1 ? 'extra' : 'extras'}`
                            : '+ Notas'}
                        </span>
                      </span>
                      <ChevronRight
                        className={`h-4 w-4 shrink-0 text-zinc-500 transition-transform duration-200 ${
                          showMoreDetails ? 'rotate-90 text-zinc-300' : ''
                        }`}
                      />
                    </button>

                    <AnimatePresence initial={false}>
                      {showMoreDetails && (
                        <motion.div
                          initial={reduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                          animate={reduceMotion ? { opacity: 1 } : { opacity: 1, height: 'auto' }}
                          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                          className="overflow-hidden"
                        >
                          <div className="space-y-3.5 pt-3.5">
                            {/* Entorno inline segmented bar */}
                            <div>
                              <span className="mb-1.5 block text-[11px] font-medium text-zinc-400">
                                Entorno
                              </span>
                              <div className="grid grid-cols-4 gap-1 rounded-xl bg-zinc-900/70 p-1">
                                {(
                                  ['all', 'gym', 'home', 'outdoor'] as const
                                ).map((envKey) => {
                                  const active = environment === envKey;
                                  return (
                                    <button
                                      key={envKey}
                                      type="button"
                                      onClick={() => selectEnvironment(envKey)}
                                      className={`min-h-8 cursor-pointer rounded-lg px-2 text-[11px] font-semibold transition-colors ${
                                        active
                                          ? 'bg-zinc-800 text-white shadow-xs'
                                          : 'text-zinc-400 hover:text-zinc-200'
                                      }`}
                                    >
                                      {ENVIRONMENT_SHORT_LABELS[envKey]}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Full-width Meta select (never truncated) */}
                            {dailyGoals.length > 0 && (
                              <div>
                                <label
                                  htmlFor="workout-linked-goal"
                                  className="mb-1.5 block text-[11px] font-medium text-zinc-400"
                                >
                                  Meta asociada
                                </label>
                                <select
                                  id="workout-linked-goal"
                                  value={linkedGoalId ?? ''}
                                  onChange={(e) => setLinkedGoalId(e.target.value || null)}
                                  className="min-h-10 w-full cursor-pointer rounded-xl bg-zinc-900 px-3 text-xs font-medium text-zinc-100 focus:outline-none focus:ring-1 focus:ring-rose-500"
                                >
                                  <option value="">
                                    {autoMatchedGoal
                                      ? `Automática: ${autoMatchedGoal.title}`
                                      : 'Sin meta asociada'}
                                  </option>
                                  {dailyGoals.map((g) => (
                                    <option key={g.id} value={g.id}>
                                      {g.title}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}

                            {/* Título */}
                            <div>
                              <label
                                htmlFor="workout-title-input"
                                className="mb-1.5 block text-[11px] font-medium text-zinc-400"
                              >
                                Título
                              </label>
                              <input
                                id="workout-title-input"
                                type="text"
                                maxLength={120}
                                value={title}
                                onChange={(e) => setTitle(e.target.value)}
                                placeholder="Título opcional (ej: Piernas en gym)"
                                className="min-h-10 w-full rounded-xl bg-zinc-900 px-3.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-rose-500"
                              />
                            </div>

                            {/* Calorías manuales & Distancia */}
                            <div
                              className={`grid gap-2.5 ${
                                supportsDistance ? 'grid-cols-2' : 'grid-cols-1'
                              }`}
                            >
                              <div>
                                <label
                                  htmlFor="workout-calories-input"
                                  className="mb-1.5 block text-[11px] font-medium text-zinc-400"
                                >
                                  Calorías manuales
                                </label>
                                <input
                                  id="workout-calories-input"
                                  type="number"
                                  inputMode="numeric"
                                  min="1"
                                  placeholder={`Auto (${estimatedCalories})`}
                                  value={caloriesBurned}
                                  onChange={(e) => setCaloriesBurned(e.target.value)}
                                  className="min-h-10 w-full rounded-xl bg-zinc-900 px-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-rose-500"
                                />
                              </div>

                              {supportsDistance && (
                                <div>
                                  <label
                                    htmlFor="workout-distance-input"
                                    className="mb-1.5 block text-[11px] font-medium text-zinc-400"
                                  >
                                    Distancia (km)
                                  </label>
                                  <input
                                    id="workout-distance-input"
                                    type="number"
                                    inputMode="decimal"
                                    step="0.1"
                                    min="0.1"
                                    placeholder="0.0"
                                    value={distanceKm}
                                    onChange={(e) => setDistanceKm(e.target.value)}
                                    className="min-h-10 w-full rounded-xl bg-zinc-900 px-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-rose-500"
                                  />
                                </div>
                              )}
                            </div>

                            {/* Notas */}
                            <div>
                              <label
                                htmlFor="workout-notes-input"
                                className="mb-1.5 block text-[11px] font-medium text-zinc-400"
                              >
                                Notas
                              </label>
                              <textarea
                                id="workout-notes-input"
                                rows={2}
                                maxLength={500}
                                value={notes}
                                onChange={(e) => setNotes(e.target.value)}
                                placeholder="Notas rápidas..."
                                className="w-full resize-none rounded-xl bg-zinc-900 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-rose-500"
                              />
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </LayoutGroup>
              </motion.form>
            )}
          </AnimatePresence>
        </div>

        {/* Footer (only when on Step 2 or editing) */}
        {(step === 'details' || Boolean(initialData)) && (
          <div className="flex shrink-0 gap-2.5 border-t border-zinc-900 px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
            {initialData && (
              <button
                type="button"
                onClick={handleDelete}
                aria-label="Eliminar entrenamiento"
                className="flex min-h-[50px] cursor-pointer items-center justify-center rounded-full border border-red-500/30 px-4 text-sm font-semibold text-red-400 transition-transform duration-100 hover:bg-red-500/10 active:scale-95"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            <button
              type="submit"
              form="workout-form"
              className="min-h-[50px] flex-1 cursor-pointer rounded-full bg-rose-600 px-4 text-sm font-bold text-white shadow-[0_8px_20px_rgba(225,29,72,0.25)] transition-transform duration-100 hover:bg-rose-700 active:scale-[0.98]"
            >
              {initialData ? 'Actualizar actividad' : 'Guardar actividad'}
            </button>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}
