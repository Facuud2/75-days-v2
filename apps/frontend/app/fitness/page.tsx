'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Activity,
  Award,
  ChevronDown,
  ChevronRight,
  Clock,
  Dumbbell,
  Flame,
  Footprints,
  Lock,
  Play,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  FitnessOverviewResponse,
  healthService,
  TrainingPlanPayload,
  TrainingPlanRecord,
  TrainingPlanSlotRecord,
  WorkoutEntryRecord,
  WorkoutRoutineRecord,
} from '@/lib/api/health';
import { useActiveWorkoutStore } from '@/store/useActiveWorkoutStore';
import { useUIStore } from '@/store/useUIStore';
import { usePlan } from '@/hooks/usePlan';
import { AiQuotaPill } from '@/components/plans/AiQuotaPill';
import { useHealthStore } from '@/store/useHealthStore';
import { useChallengeStore } from '@/store/useChallengeStore';
import { getLocalDateString } from '@/lib/utils/date';
import { extractActiveStepGoalTarget } from '@/lib/utils/steps';
import {
  formatMuscleLabel,
  SPORT_LABELS_ES,
  STARTER_ROUTINES,
} from '@/lib/constants/fitness';
import FitnessBalanceHero, {
  type DailyActivityPoint,
} from '@/components/fitness/FitnessBalanceHero';
import FitnessActivitySheet, {
  type FitnessActivityFocus,
} from '@/components/fitness/FitnessActivitySheet';
import WeeklyActivityChartCard from '@/components/fitness/WeeklyActivityChartCard';
import TodayPlanHeroCard from '@/components/fitness/TodayPlanHeroCard';
import RoutinePreviewSheet, {
  estimateRoutineDurationMin,
} from '@/components/fitness/RoutinePreviewSheet';
import FitnessSkeleton from '@/components/fitness/FitnessSkeleton';
import { readDevDataset } from '@/components/dev/DevDatasetPicker';
import type { DevDataset } from '@/components/dev/DevDatasetPicker';
import { buildDevFitnessData } from '@/components/dev/fitnessFixtures';

const RoutineBuilderSheet = dynamic(
  () => import('@/components/fitness/RoutineBuilderSheet'),
  { ssr: false }
);
const WorkoutSessionDetailSheet = dynamic(
  () => import('@/components/fitness/WorkoutSessionDetailSheet'),
  { ssr: false }
);
const AiRoutinePlannerSheet = dynamic(
  () => import('@/components/fitness/AiRoutinePlannerSheet'),
  { ssr: false }
);
const TrainingPlanBuilderSheet = dynamic(
  () => import('@/components/fitness/TrainingPlanBuilderSheet'),
  { ssr: false }
);
const DevDatasetPicker = dynamic(() => import('@/components/dev/DevDatasetPicker'), { ssr: false });

const IS_DEV_BUILD = process.env.NODE_ENV === 'development';

const WEEKDAY_SHORT_ES = ['D', 'L', 'M', 'X', 'J', 'V', 'S'] as const;
const WEEKDAY_FULL_ES = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
] as const;

function getRoutineCategoryBadge(routine: WorkoutRoutineRecord): {
  label: string;
  className: string;
  iconBg: string;
} {
  const sport = (routine.sport || 'strength').toLowerCase();
  if (sport === 'running' || sport === 'cycling' || sport === 'walking' || sport === 'cardio') {
    return {
      label: SPORT_LABELS_ES[sport] || 'Cardio',
      className: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
      iconBg: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
    };
  }
  const firstMuscle = routine.exercises.find((e) => e.primaryMuscle)?.primaryMuscle;
  if (firstMuscle) {
    return {
      label: formatMuscleLabel(firstMuscle),
      className: 'bg-sky-500/15 text-sky-600 dark:text-sky-400',
      iconBg: 'bg-[var(--accent-fill)]/12 text-[var(--accent-text)]',
    };
  }
  return {
    label: 'Fuerza',
    className: 'bg-violet-500/15 text-violet-600 dark:text-violet-400',
    iconBg: 'bg-[var(--accent-fill)]/12 text-[var(--accent-text)]',
  };
}

function getRoutineSummaryLine(routine: WorkoutRoutineRecord): string {
  const estMin = estimateRoutineDurationMin(routine);
  const muscles = Array.from(
    new Set(
      routine.exercises
        .map((e) => (e.primaryMuscle ? formatMuscleLabel(e.primaryMuscle) : ''))
        .filter(Boolean)
    )
  ).slice(0, 2);
  const countLabel = `${routine.exercises.length} ${routine.exercises.length === 1 ? 'ej.' : 'ejs.'}`;
  return muscles.length > 0
    ? `${countLabel} · ~${estMin} min · ${muscles.join(', ')}`
    : `${countLabel} · ~${estMin} min`;
}

function formatShortDate(dateStr: string): string {
  try {
    const [y, m, d] = dateStr.split('-').map(Number);
    if (!y || !m || !d) return dateStr;
    return new Intl.DateTimeFormat('es-ES', {
      day: 'numeric',
      month: 'short',
    }).format(new Date(y, m - 1, d));
  } catch {
    return dateStr;
  }
}

function buildLast7DaysSeries(
  todayStr: string,
  workouts: WorkoutEntryRecord[],
  todayMinutes: number,
  todayCalories: number
): DailyActivityPoint[] {
  const [y, m, d] = todayStr.split('-').map(Number);
  const anchor = y && m && d ? new Date(y, m - 1, d) : new Date();

  const byDate = new Map<string, { minutes: number; calories: number; workouts: number }>();
  for (const w of workouts) {
    const prev = byDate.get(w.date) ?? { minutes: 0, calories: 0, workouts: 0 };
    byDate.set(w.date, {
      minutes: prev.minutes + (w.durationMin || 0),
      calories: prev.calories + (w.caloriesBurned || 0),
      workouts: prev.workouts + 1,
    });
  }

  const series: DailyActivityPoint[] = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const dt = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - offset);
    const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
      dt.getDate()
    ).padStart(2, '0')}`;
    const isToday = offset === 0;
    const agg = byDate.get(iso) ?? { minutes: 0, calories: 0, workouts: 0 };
    const dayOfWeek = dt.getDay();

    series.push({
      date: iso,
      shortLabel: WEEKDAY_SHORT_ES[dayOfWeek],
      fullLabel: WEEKDAY_FULL_ES[dayOfWeek],
      minutes: isToday ? Math.max(agg.minutes, todayMinutes) : agg.minutes,
      calories: isToday ? Math.max(agg.calories, todayCalories) : agg.calories,
      workouts: agg.workouts,
      isToday,
    });
  }

  return series;
}

export default function FitnessPage() {
  const [overview, setOverview] = useState<FitnessOverviewResponse | null>(null);
  const [routines, setRoutines] = useState<WorkoutRoutineRecord[]>([]);
  const [trainingPlans, setTrainingPlans] = useState<TrainingPlanRecord[]>([]);
  const [historyWorkouts, setHistoryWorkouts] = useState<WorkoutEntryRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [showTemplates, setShowTemplates] = useState<boolean | null>(null);
  const [visibleHistoryCount, setVisibleHistoryCount] = useState(5);
  const [devDataset, setDevDataset] = useState<DevDataset>(() => readDevDataset());
  const isDevDataset = IS_DEV_BUILD && devDataset !== 'demo';

  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingRoutine, setEditingRoutine] = useState<WorkoutRoutineRecord | null>(null);
  const [previewRoutine, setPreviewRoutine] = useState<{
    routine: WorkoutRoutineRecord;
    isSaved: boolean;
  } | null>(null);
  const [selectedWorkout, setSelectedWorkout] = useState<WorkoutEntryRecord | null>(null);
  const [activitySheetFocus, setActivitySheetFocus] = useState<FitnessActivityFocus | null>(null);

  // AI & Manual Dynamic Training Plan modals
  const [aiPlannerOpen, setAiPlannerOpen] = useState(false);
  const [aiInitialPrompt, setAiInitialPrompt] = useState<string | undefined>(undefined);
  const [aiEditingPlan, setAiEditingPlan] = useState<TrainingPlanRecord | null>(null);

  const [manualPlanOpen, setManualPlanOpen] = useState(false);
  const [manualEditingPlan, setManualEditingPlan] = useState<TrainingPlanRecord | null>(null);
  const [manualDraft, setManualDraft] = useState<TrainingPlanPayload | null>(null);
  const [manualExistingPlanId, setManualExistingPlanId] = useState<string | undefined>(undefined);

  const historySectionRef = useRef<HTMLElement | null>(null);

  const {
    isActive: hasActiveWorkout,
    openPreStartPicker,
    startFromRoutine,
    startFreeWorkout,
    startCardioWorkout,
    setMinimized,
  } = useActiveWorkoutStore();
  const openLogWorkoutModal = useUIStore((s) => s.openLogWorkoutModal);
  const openLogStepsSheet = useUIStore((s) => s.openLogStepsSheet);
  const { getLimit, openUpgrade } = usePlan();
  const maxWorkoutRoutines = getLimit('maxWorkoutRoutines');

  const today = useMemo(() => getLocalDateString(), []);
  const storeTodayStats = useHealthStore((s) => s.dailyStatsByDate[today]);
  const hasLoadedStats = useHealthStore((s) => s.hasLoadedStats);
  const logStepsOptimistic = useHealthStore((s) => s.logStepsOptimistic);
  const syncStepGoalFromPlan = useHealthStore((s) => s.syncStepGoalFromPlan);
  const storeTodayWorkoutMin = storeTodayStats?.totalWorkoutMin;
  const todaySteps = storeTodayStats?.steps ?? 0;
  const stepGoal = storeTodayStats?.stepGoal ?? 8000;
  const stepCalories = storeTodayStats?.stepCalories ?? 0;
  const stepProgressPct = stepGoal > 0 ? Math.min(100, Math.round((todaySteps / stepGoal) * 100)) : 0;
  const stepsDone = todaySteps >= stepGoal && stepGoal > 0;
  const recentWorkoutsInStore = useHealthStore((s) => s.recentWorkouts);
  const [quickAddingSteps, setQuickAddingSteps] = useState(false);
  const lastSyncedPlanStepRef = useRef<number | null>(null);

  const isChallengeActive = useChallengeStore((s) => s.isActive);
  const customGoalsTemplate = useChallengeStore((s) => s.customGoalsTemplate);
  const challengeLogs = useChallengeStore((s) => s.logs);

  const activePlanStepTarget = useMemo(() => {
    if (!isChallengeActive) return null;
    const source =
      customGoalsTemplate.length > 0
        ? customGoalsTemplate
        : challengeLogs[today]?.goals ?? [];
    return extractActiveStepGoalTarget(source);
  }, [isChallengeActive, customGoalsTemplate, challengeLogs, today]);

  useEffect(() => {
    if (!hasLoadedStats || !activePlanStepTarget || !storeTodayStats?.stepGoal) return;
    if (activePlanStepTarget === storeTodayStats.stepGoal) {
      lastSyncedPlanStepRef.current = activePlanStepTarget;
      return;
    }
    if (lastSyncedPlanStepRef.current === activePlanStepTarget) return;
    lastSyncedPlanStepRef.current = activePlanStepTarget;
    void syncStepGoalFromPlan(activePlanStepTarget).catch(() => {});
  }, [hasLoadedStats, activePlanStepTarget, storeTodayStats?.stepGoal, syncStepGoalFromPlan]);

  const handleQuickAddSteps = async (e: React.MouseEvent, amount: number) => {
    e.stopPropagation();
    if (quickAddingSteps) return;
    setQuickAddingSteps(true);
    try {
      await logStepsOptimistic({ date: today, steps: amount, mode: 'add' });
      toast.success(`+${amount.toLocaleString('es-AR')} pasos`);
    } catch {
      toast.error('No se pudieron sumar los pasos');
    } finally {
      setQuickAddingSteps(false);
    }
  };

  const devData = useMemo(
    () =>
      IS_DEV_BUILD
        ? buildDevFitnessData(devDataset, today, {
            overview,
            routines,
            trainingPlans,
            historyWorkouts,
          })
        : { overview, routines, trainingPlans, historyWorkouts },
    [devDataset, today, overview, routines, trainingPlans, historyWorkouts]
  );

  const effectiveOverview = devData.overview;
  const effectiveRoutines = devData.routines;
  const allowedRoutineIds = useMemo(() => {
    if (!Number.isFinite(maxWorkoutRoutines)) return null;
    const sorted = [...effectiveRoutines].sort((a, b) =>
      String(a.createdAt ?? '').localeCompare(String(b.createdAt ?? ''))
    );
    return new Set(sorted.slice(0, maxWorkoutRoutines).map((r) => r.id));
  }, [effectiveRoutines, maxWorkoutRoutines]);
  const effectivePlans = devData.trainingPlans;
  const effectiveHistory = devData.historyWorkouts;

  const loadFitnessData = useCallback(async () => {
    try {
      const [overviewRes, routinesRes, workoutsRes, plansRes] = await Promise.all([
        healthService.getFitnessOverview(today).catch(() => null),
        healthService.getRoutines().catch(() => ({ routines: [] })),
        healthService.getRecentWorkouts(30).catch(() => ({ workouts: [] })),
        healthService.getTrainingPlans().catch(() => ({ plans: [] })),
      ]);
      if (overviewRes) setOverview(overviewRes);
      setRoutines(routinesRes.routines || []);
      setHistoryWorkouts(workoutsRes.workouts || []);
      setTrainingPlans(plansRes.plans || []);
    } finally {
      setLoading(false);
    }
  }, [today]);

  const didInitialMountRef = useRef(false);

  useEffect(() => {
    void loadFitnessData();
  }, [loadFitnessData]);

  // Deep link support from global LogWorkoutMenu (?ai=1)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('ai') === '1') {
      params.delete('ai');
      const nextUrl = params.toString()
        ? `${window.location.pathname}?${params.toString()}`
        : window.location.pathname;
      window.history.replaceState({}, '', nextUrl);
      const timer = window.setTimeout(() => {
        setAiInitialPrompt(undefined);
        setAiEditingPlan(null);
        setAiPlannerOpen(true);
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, []);

  useEffect(() => {
    if (!didInitialMountRef.current) {
      didInitialMountRef.current = true;
      return;
    }
    if (!recentWorkoutsInStore.length && storeTodayWorkoutMin === undefined) return;
    const timer = window.setTimeout(() => {
      void loadFitnessData();
    }, 650);
    return () => window.clearTimeout(timer);
  }, [recentWorkoutsInStore, storeTodayWorkoutMin, loadFitnessData]);

  const activePlan = useMemo(
    () => effectivePlans.find((p) => p.isActive) ?? effectivePlans[0] ?? null,
    [effectivePlans]
  );

  const handleOpenHistory = useCallback(() => {
    historySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const handlePlanSaved = useCallback((saved: TrainingPlanRecord) => {
    setTrainingPlans((prev) => {
      const deactivated = saved.isActive
        ? prev.map((p) => ({ ...p, isActive: false }))
        : prev;
      const exists = deactivated.some((p) => p.id === saved.id);
      return exists
        ? deactivated.map((p) => (p.id === saved.id ? saved : p))
        : [saved, ...deactivated];
    });
  }, []);

  const handlePlanDeleted = useCallback((deletedId: string) => {
    setTrainingPlans((prev) => {
      const remaining = prev.filter((p) => p.id !== deletedId);
      if (remaining.length > 0 && !remaining.some((p) => p.isActive)) {
        remaining[0] = { ...remaining[0], isActive: true };
      }
      return remaining;
    });
  }, []);

  const handleSelectActivePlan = async (planId: string) => {
    try {
      const updated = await healthService.updateTrainingPlan(planId, { isActive: true });
      handlePlanSaved(updated);
      toast.success(`Plan activo: ${updated.name}`);
    } catch {
      toast.error('No se pudo cambiar el plan activo');
    }
  };

  const handleStartSlot = (slot: TrainingPlanSlotRecord) => {
    if (hasActiveWorkout) {
      toast('Ya tenés una sesión en vivo abierta.');
      setMinimized(false);
      return;
    }

    if (slot.slotType === 'cardio') {
      startCardioWorkout(slot.sport || 'walking', slot.title);
      return;
    }

    if (slot.routineId) {
      const linked = routines.find((r) => r.id === slot.routineId);
      if (linked) {
        startFromRoutine(linked);
        return;
      }
    }

    if (slot.exercises && slot.exercises.length > 0) {
      startFreeWorkout(
        slot.exercises.map((ex) => ({
          exerciseId: ex.exerciseId,
          exerciseName: ex.exerciseName,
          primaryMuscle: ex.primaryMuscle ?? null,
          equipment: ex.equipment ?? null,
          targetSets: ex.targetSets ?? 3,
          defaultRestSec: ex.defaultRestSec ?? 90,
        })),
        slot.title,
        slot.environment ?? null
      );
      return;
    }

    startFreeWorkout([], slot.title, slot.environment ?? null);
  };

  const handleStartRoutine = (routine: WorkoutRoutineRecord) => {
    if (hasActiveWorkout) {
      toast('Ya tenés una sesión abierta.');
      setMinimized(false);
      return;
    }
    startFromRoutine(routine);
  };

  const handleAdaptRoutineWithAi = (routine: WorkoutRoutineRecord) => {
    const exerciseNames = routine.exercises
      .slice(0, 6)
      .map((ex) => ex.exerciseName)
      .join(', ');
    const prompt = exerciseNames
      ? `Tomá como base la rutina "${routine.name}" (${exerciseNames}) y adaptala a mi semana para cumplir ${requiredMin} min por día.`
      : `Tomá como base la rutina "${routine.name}" y adaptala a mi plan semanal.`;
    setAiInitialPrompt(prompt);
    setAiEditingPlan(activePlan);
    setAiPlannerOpen(true);
  };

  const handleStartFree = () => {
    if (hasActiveWorkout) {
      setMinimized(false);
      return;
    }
    openPreStartPicker();
  };

  const handleDeleteRoutine = async (id: string) => {
    if (!confirm('¿Eliminar esta rutina?')) return;
    try {
      await healthService.deleteRoutine(id);
      setRoutines((prev) => prev.filter((r) => r.id !== id));
      toast.success('Rutina eliminada');
    } catch {
      toast.error('No se pudo eliminar la rutina');
    }
  };

  const handleDeleteWorkout = async (id: string) => {
    if (!confirm('¿Eliminar este entrenamiento del historial?')) return;
    try {
      await healthService.deleteWorkout(id);
      setHistoryWorkouts((prev) => prev.filter((w) => w.id !== id));
      setSelectedWorkout((prev) => (prev?.id === id ? null : prev));
      toast.success('Entrenamiento eliminado');
      void loadFitnessData();
    } catch {
      toast.error('No se pudo eliminar el entrenamiento');
    }
  };

  const handleRepeatWorkout = (workout: WorkoutEntryRecord) => {
    if (!workout.exercises || workout.exercises.length === 0) {
      openLogWorkoutModal(true);
      return;
    }
    startFromRoutine({
      id: `template-repeat-${workout.id}`,
      name: workout.title || 'Sesión repetida',
      sport: workout.sport || 'strength',
      exercises: workout.exercises.map((ex, idx) => ({
        exerciseId: ex.exerciseId,
        exerciseName: ex.exerciseName,
        primaryMuscle: ex.primaryMuscle,
        equipment: ex.equipment,
        order: idx,
        targetSets: Math.max(1, ex.sets?.length || 3),
        defaultRestSec: 90,
      })),
    });
  };

  const handleOptimizeFromProgress = () => {
    const trainedMuscles = (effectiveOverview?.muscleDistribution ?? [])
      .slice(0, 4)
      .map((m) => `${formatMuscleLabel(m.muscle)} (${m.sets} series)`)
      .join(', ');
    const weeklyWorkouts = effectiveOverview?.weekly.workouts ?? 0;
    const weeklyMinutes = effectiveOverview?.weekly.minutes ?? 0;

    const prompt = trainedMuscles
      ? `Esta semana llevo ${weeklyWorkouts} sesiones (${weeklyMinutes} min) con foco en ${trainedMuscles}. Revisá mi plan y equilibralo para cubrir los grupos musculares que menos trabajé.`
      : `Esta semana llevo ${weeklyWorkouts} sesiones (${weeklyMinutes} min). Armame o ajustá un plan progresivo para llegar cómodo a ${requiredMin} min diarios.`;

    setAiInitialPrompt(prompt);
    setAiEditingPlan(activePlan);
    setAiPlannerOpen(true);
  };

  const todayMinutes = isDevDataset
    ? (effectiveOverview?.todayMinutes ?? 0)
    : Math.max(effectiveOverview?.todayMinutes ?? 0, storeTodayStats?.totalWorkoutMin ?? 0);
  const requiredMin = effectiveOverview?.requiredWorkoutMin ?? 45;

  const todayCalories = useMemo(() => {
    const fromHistory = effectiveHistory
      .filter((w) => w.date === today)
      .reduce((acc, w) => acc + (w.caloriesBurned || 0), 0);
    return isDevDataset ? fromHistory : Math.max(fromHistory, storeTodayStats?.burned ?? 0);
  }, [effectiveHistory, today, storeTodayStats?.burned, isDevDataset]);

  const dailySeries = useMemo(
    () => buildLast7DaysSeries(today, effectiveHistory, todayMinutes, todayCalories),
    [today, effectiveHistory, todayMinutes, todayCalories]
  );

  const weeklyWorkouts = effectiveOverview?.weekly.workouts ?? 0;
  const weeklyMinutes = effectiveOverview?.weekly.minutes ?? 0;
  const weeklyVolumeKg = effectiveOverview?.weekly.volumeKg ?? 0;
  const weeklyCalories = effectiveOverview?.weekly.caloriesBurned ?? 0;
  const avgKcalPerSession =
    weeklyWorkouts > 0 ? Math.round(weeklyCalories / weeklyWorkouts) : 0;

  const maxMuscleSets = useMemo(() => {
    if (!effectiveOverview?.muscleDistribution?.length) return 1;
    return Math.max(1, ...effectiveOverview.muscleDistribution.map((m) => m.sets));
  }, [effectiveOverview]);

  const hasSavedRoutines = effectiveRoutines.length > 0;
  const templatesExpanded = showTemplates ?? !hasSavedRoutines;
  const visibleHistory = effectiveHistory.slice(0, visibleHistoryCount);

  const devToggle = IS_DEV_BUILD ? (
    <DevDatasetPicker
      selected={devDataset}
      onSelect={setDevDataset}
      positionClassName="bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-6"
    />
  ) : null;

  if (!isDevDataset && loading && !overview && routines.length === 0 && !storeTodayStats) {
    return (
      <>
        <FitnessSkeleton />
        {devToggle}
      </>
    );
  }

  return (
    <div className="mx-auto w-full min-w-0 max-w-3xl space-y-6 overflow-x-clip pb-8">
      {devToggle}
      {/* Clean Minimalist Header (no forced tab chrome) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="min-w-0 text-[28px] font-extrabold leading-[1.1] tracking-[-0.03em] text-[var(--text-primary)]">
          Fitness
        </h1>

        <button
          type="button"
          onClick={() => {
            setEditingRoutine(null);
            setBuilderOpen(true);
          }}
          className="inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-raised)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <Plus className="h-3.5 w-3.5 shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
          Nueva rutina
        </button>
      </div>

      {/* 1. HERO: Bento Balance & Concentric Rings + 2-Col Bento Strip */}
      <FitnessBalanceHero
        todayMinutes={todayMinutes}
        requiredMin={requiredMin}
        todayCalories={todayCalories}
        weeklyWorkouts={weeklyWorkouts}
        weeklyMinutes={weeklyMinutes}
        dailySeries={dailySeries}
        hasActiveWorkout={hasActiveWorkout}
        onStartPrimary={handleStartFree}
        onOpenLogModal={() => openLogWorkoutModal(true)}
        onOpenHistory={handleOpenHistory}
        onOpenTodayDetail={() => setActivitySheetFocus('today')}
        onOpenWeeklyDetail={() => setActivitySheetFocus('week')}
      />

      {/* 1b. PROMINENT STEPS CARD */}
      <div
        className={`rounded-2xl border p-4 transition-colors ${
          stepsDone
            ? 'border-emerald-500/35 bg-emerald-500/10'
            : 'border-[var(--border-subtle)] bg-[var(--surface-card)]'
        }`}
      >
        <button
          type="button"
          onClick={() => openLogStepsSheet(today)}
          className="w-full cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-xl"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500 ring-1 ring-emerald-500/25">
                <Footprints className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">
                    Pasos de hoy
                  </span>
                  {stepCalories > 0 ? (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-300 tabular-nums">
                      <Flame className="h-2.5 w-2.5" aria-hidden="true" />+{stepCalories.toLocaleString('es-AR')} kcal
                    </span>
                  ) : null}
                </div>
                <div className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
                  <span className="text-lg font-extrabold tracking-tight text-[var(--text-primary)]">
                    {todaySteps.toLocaleString('es-AR')}
                  </span>
                  <span className="text-xs font-medium text-[var(--text-muted)]">
                    / {stepGoal.toLocaleString('es-AR')} pasos
                  </span>
                </div>
              </div>
            </div>

            <span
              className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ${
                stepsDone
                  ? 'bg-emerald-500 text-white'
                  : 'bg-[var(--surface-inset)] text-[var(--text-secondary)]'
              }`}
            >
              {stepProgressPct}%
            </span>
          </div>

          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--surface-inset)]">
            <div
              className="h-full rounded-full bg-emerald-500 transition-[width] duration-300"
              style={{ width: `${stepProgressPct}%` }}
            />
          </div>
        </button>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {[500, 1000, 2500].map((amt) => (
              <button
                key={amt}
                type="button"
                disabled={quickAddingSteps}
                onClick={(e) => void handleQuickAddSteps(e, amt)}
                className="min-h-[44px] min-w-[44px] cursor-pointer rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3 text-xs font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-raised)] active:scale-95 disabled:opacity-50 tabular-nums"
              >
                +{amt >= 1000 ? `${(amt / 1000).toLocaleString('es-AR')}k` : amt}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openLogStepsSheet(today);
            }}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 rounded-xl bg-emerald-500/15 px-3.5 text-xs font-bold text-emerald-600 transition-colors hover:bg-emerald-500/25 dark:text-emerald-400"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {todaySteps > 0 ? 'Editar' : 'Registrar'}
          </button>
        </div>
      </div>

      {/* 2. ACTIVE PLAN & AI COACH */}
      <TodayPlanHeroCard
        plans={effectivePlans}
        activePlan={activePlan}
        todayMinutes={todayMinutes}
        requiredMin={requiredMin}
        onOpenAiPlanner={(opts) => {
          setAiInitialPrompt(opts?.initialPrompt);
          setAiEditingPlan(opts?.editActivePlan ? activePlan : null);
          setAiPlannerOpen(true);
        }}
        onOpenManualBuilder={(plan) => {
          setManualEditingPlan(plan ?? null);
          setManualDraft(null);
          setManualExistingPlanId(plan?.id);
          setManualPlanOpen(true);
        }}
        onSelectActivePlan={handleSelectActivePlan}
        onStartSlot={handleStartSlot}
      />

      {/* 3. RUTINAS (Saved + Collapsible Starter Templates) */}
      <section className="space-y-3" aria-label="Rutinas de entrenamiento">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2">
            <h2 className="text-[16px] font-bold tracking-[-0.015em] text-[var(--text-primary)]">
              Mis rutinas
            </h2>
            {hasSavedRoutines ? (
              <span className="rounded-full bg-[var(--surface-raised)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-muted)] tabular-nums">
                {effectiveRoutines.length}
              </span>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <AiQuotaPill />
            <button
              type="button"
              onClick={() => {
                setAiInitialPrompt(undefined);
                setAiEditingPlan(activePlan);
                setAiPlannerOpen(true);
              }}
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full bg-[var(--accent-fill)]/12 px-3 text-xs font-semibold text-[var(--accent-text)] transition-colors hover:bg-[var(--accent-fill)]/20 active:scale-95"
            >
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              Crear con IA
            </button>
            <button
              type="button"
              onClick={() => setShowTemplates(!templatesExpanded)}
              aria-expanded={templatesExpanded}
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
            >
              <span>Plantillas</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-200 ${
                  templatesExpanded ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>
          </div>
        </div>

        {hasSavedRoutines && (
          <div className="divide-y divide-[var(--divider)] overflow-hidden rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface-card)]">
            {effectiveRoutines.map((routine) => {
              const badge = getRoutineCategoryBadge(routine);
              const isLockedByPlan =
                allowedRoutineIds !== null && !allowedRoutineIds.has(routine.id);
              const handleLockedTap = () =>
                openUpgrade(
                  `Tu plan Básico permite hasta ${maxWorkoutRoutines} rutinas activas. Cambiá a Pro para desbloquear todas tus rutinas.`
                );
              return (
                <article
                  key={routine.id}
                  className={`flex items-center gap-3 px-3.5 py-3 transition-colors sm:px-4 ${
                    isLockedByPlan
                      ? 'grayscale opacity-60 bg-[var(--surface-inset)]/40'
                      : 'hover:bg-[var(--surface-inset)]/60'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      isLockedByPlan
                        ? handleLockedTap()
                        : setPreviewRoutine({ routine, isSaved: true })
                    }
                    className="flex min-h-[48px] min-w-0 flex-1 cursor-pointer items-center gap-3.5 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                  >
                    <span
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${badge.iconBg}`}
                    >
                      <Dumbbell className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h3 className="truncate text-sm font-bold text-[var(--text-primary)]">
                          {routine.name}
                        </h3>
                        {isLockedByPlan ? (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-2 py-0.5 text-[10px] font-bold uppercase text-[var(--text-muted)]">
                            <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                            Pro
                          </span>
                        ) : (
                          <span
                            className={`hidden shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold sm:inline-block ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-[var(--text-muted)] tabular-nums">
                        {getRoutineSummaryLine(routine)}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      isLockedByPlan ? handleLockedTap() : handleStartRoutine(routine)
                    }
                    aria-label={
                      isLockedByPlan
                        ? `${routine.name} bloqueada en plan Básico`
                        : `Empezar ${routine.name}`
                    }
                    className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--surface-raised)] text-[var(--text-primary)] transition-colors hover:bg-[var(--accent-fill)] hover:text-[var(--on-accent)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                  >
                    {isLockedByPlan ? (
                      <Lock className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                    )}
                  </button>
                </article>
              );
            })}
          </div>
        )}

        {templatesExpanded && (
          <div className="space-y-2">
            {hasSavedRoutines && (
              <p className="px-1 text-xs font-semibold text-[var(--text-muted)]">
                Plantillas sugeridas
              </p>
            )}
            <div className="divide-y divide-[var(--divider)] overflow-hidden rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface-card)]">
              {STARTER_ROUTINES.map((tpl) => {
                const badge = getRoutineCategoryBadge(tpl);
                return (
                  <article
                    key={tpl.id}
                    className="flex items-center gap-3 px-3.5 py-3 transition-colors hover:bg-[var(--surface-inset)]/60 sm:px-4"
                  >
                    <button
                      type="button"
                      onClick={() => setPreviewRoutine({ routine: tpl, isSaved: false })}
                      className="flex min-h-[48px] min-w-0 flex-1 cursor-pointer items-center gap-3.5 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                    >
                      <span
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${badge.iconBg}`}
                      >
                        <Dumbbell className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <h3 className="truncate text-sm font-bold text-[var(--text-primary)]">
                            {tpl.name}
                          </h3>
                          <span
                            className={`hidden shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold sm:inline-block ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-[var(--text-muted)] tabular-nums">
                          {getRoutineSummaryLine(tpl)}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleStartRoutine(tpl)}
                      aria-label={`Empezar ${tpl.name}`}
                      className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--surface-raised)] text-[var(--text-primary)] transition-colors hover:bg-[var(--accent-fill)] hover:text-[var(--on-accent)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                    >
                      <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                    </button>
                  </article>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* 4. PROGRESO SEMANAL (7-Day Chart + Energy/Volume + Muscles/PRs) */}
      <div className="space-y-3">
        <WeeklyActivityChartCard
          dailySeries={dailySeries}
          requiredMin={requiredMin}
          weeklyMinutes={weeklyMinutes}
          weeklyWorkouts={weeklyWorkouts}
        />

        <section
          aria-label="Resumen de energía y volumen semanal"
          className="grid grid-cols-2 gap-3"
        >
          <div className="min-w-0 overflow-hidden rounded-[22px] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400">
                <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <p className="truncate text-xs font-semibold text-[var(--text-secondary)]">
                Energía (7d)
              </p>
            </div>
            <p className="mt-2.5 truncate text-2xl font-extrabold tracking-[-0.025em] text-[var(--text-primary)] tabular-nums">
              {Math.round(weeklyCalories).toLocaleString('es-AR')}
              <span className="ml-1 text-xs font-semibold text-[var(--text-muted)]">kcal</span>
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)] tabular-nums">
              {avgKcalPerSession > 0
                ? `~${avgKcalPerSession.toLocaleString('es-AR')} kcal por sesión`
                : 'Sin sesiones esta semana'}
            </p>
          </div>

          <div className="min-w-0 overflow-hidden rounded-[22px] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                <Dumbbell className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <p className="truncate text-xs font-semibold text-[var(--text-secondary)]">
                Volumen (7d)
              </p>
            </div>
            <p className="mt-2.5 truncate text-2xl font-extrabold tracking-[-0.025em] text-[var(--text-primary)] tabular-nums">
              {new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 }).format(weeklyVolumeKg)}
              <span className="ml-1 text-xs font-semibold text-[var(--text-muted)]">kg</span>
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              {weeklyVolumeKg > 0 ? 'Carga total en fuerza' : 'Registrá series con peso'}
            </p>
          </div>
        </section>

        {effectiveOverview &&
          (effectiveOverview.muscleDistribution.length > 0 || effectiveOverview.topLifts.length > 0) && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {effectiveOverview.muscleDistribution.length > 0 && (
                <section className="min-w-0 overflow-hidden rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
                      <Activity className="h-4 w-4 shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
                      Músculos (7d)
                    </h2>
                    <button
                      type="button"
                      onClick={handleOptimizeFromProgress}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full bg-[var(--accent-fill)]/12 px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-text)] transition-colors hover:bg-[var(--accent-fill)]/20"
                    >
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                      Equilibrar IA
                    </button>
                  </div>
                  <div className="mt-3.5 space-y-3">
                    {effectiveOverview.muscleDistribution.map((item) => (
                      <div key={item.muscle}>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="min-w-0 truncate font-semibold text-[var(--text-primary)]">
                            {formatMuscleLabel(item.muscle)}
                          </span>
                          <span className="shrink-0 font-semibold text-[var(--text-muted)] tabular-nums">
                            {item.sets.toLocaleString('es-AR')}{' '}
                            {item.sets === 1 ? 'serie' : 'series'}
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[var(--progress-track)]">
                          <div
                            className="h-full rounded-full bg-[var(--accent-fill)]"
                            style={{
                              width: `${Math.round((item.sets / maxMuscleSets) * 100)}%`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {effectiveOverview.topLifts.length > 0 && (
                <section className="min-w-0 overflow-hidden rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 sm:p-5">
                  <h2 className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
                    <Award className="h-4 w-4 shrink-0 text-amber-500 dark:text-amber-400" aria-hidden="true" />
                    Mejores marcas (30d)
                  </h2>
                  <ul className="mt-3.5 divide-y divide-[var(--divider)]">
                    {effectiveOverview.topLifts.map((lift) => (
                      <li
                        key={lift.exerciseId}
                        className="flex items-center justify-between gap-2 py-2.5 text-xs first:pt-0 last:pb-0"
                      >
                        <span
                          dir="auto"
                          className="min-w-0 flex-1 truncate font-semibold text-[var(--text-primary)]"
                        >
                          {lift.exerciseName}
                        </span>
                        <span className="shrink-0 whitespace-nowrap rounded-full bg-amber-500/15 px-2.5 py-0.5 font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                          {new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 }).format(
                            lift.maxWeightKg
                          )}{' '}
                          kg
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}
      </div>

      {/* 5. HISTORIAL DE SESIONES (Anchor for Balance de hoy Clock icon) */}
      <section
        id="historial-sesiones"
        ref={historySectionRef}
        className="scroll-mt-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2">
            <h2 className="text-[16px] font-bold tracking-[-0.015em] text-[var(--text-primary)]">
              Historial de sesiones
            </h2>
            {effectiveHistory.length > 0 ? (
              <span className="rounded-full bg-[var(--surface-raised)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-muted)] tabular-nums">
                {effectiveHistory.length}
              </span>
            ) : null}
          </div>

          <button
            type="button"
            onClick={() => openLogWorkoutModal(true)}
            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-raised)]"
          >
            <Plus className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
            Registrar
          </button>
        </div>

        {!isDevDataset && loading ? (
          <div className="h-24 animate-pulse rounded-[22px] border border-[var(--border-subtle)] bg-[var(--surface-card)]" />
        ) : effectiveHistory.length === 0 ? (
          <div className="rounded-[24px] border border-dashed border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 text-center">
            <p className="text-sm font-bold text-[var(--text-primary)]">
              Aún no tenés entrenamientos registrados
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Empezá tu primera sesión desde arriba o registrá una actividad pasada.
            </p>
            <button
              type="button"
              onClick={() => openLogWorkoutModal(true)}
              className="mt-3.5 inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--accent-fill)] px-4 text-xs font-bold text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-fill-hover)]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Registrar entrenamiento
            </button>
          </div>
        ) : (
          <div className="overflow-hidden rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface-card)]">
            <div className="divide-y divide-[var(--divider)]">
              {visibleHistory.map((workout) => (
                <article
                  key={workout.id}
                  className="flex items-center gap-1 px-2 py-1.5"
                >
                  <button
                    type="button"
                    data-session-trigger
                    onClick={() => setSelectedWorkout(workout)}
                    className="flex min-h-[56px] min-w-0 flex-1 cursor-pointer items-center justify-between gap-2.5 rounded-2xl px-3 py-2 text-left touch-manipulation select-none transition-colors hover:bg-[var(--surface-inset)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3
                          dir="auto"
                          className="truncate text-sm font-bold text-[var(--text-primary)]"
                        >
                          {workout.title || SPORT_LABELS_ES[workout.sport] || workout.sport}
                        </h3>
                        {workout.date === today && (
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                            Hoy
                          </span>
                        )}
                        {workout.source === 'strava' && (
                          <span className="rounded-full bg-orange-500/15 px-2 py-0.5 text-[10px] font-bold text-orange-600 dark:text-orange-400">
                            Strava
                          </span>
                        )}
                        {workout.source === 'tracker' && (
                          <span className="rounded-full bg-[var(--accent-fill)]/12 px-2 py-0.5 text-[10px] font-bold text-[var(--accent-text)]">
                            En vivo
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)] tabular-nums">
                        <span>{formatShortDate(workout.date)}</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          {workout.durationMin.toLocaleString('es-AR')} min
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Flame className="h-3.5 w-3.5 text-rose-500 dark:text-rose-400" aria-hidden="true" />
                          {Math.round(workout.caloriesBurned).toLocaleString('es-AR')} kcal
                        </span>
                        {workout.loadVolumeKg ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                            <Dumbbell className="h-3.5 w-3.5" aria-hidden="true" />
                            {Math.round(workout.loadVolumeKg).toLocaleString('es-AR')} kg
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDeleteWorkout(workout.id)}
                    aria-label="Eliminar entrenamiento"
                    className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--text-muted)] transition-colors active:scale-95 hover:bg-red-500/10 hover:text-red-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </article>
              ))}
            </div>

            {effectiveHistory.length > 5 && (
              <div className="flex items-center justify-center gap-3 border-t border-[var(--divider)] bg-[var(--surface-inset)]/60 px-4 py-2">
                {visibleHistoryCount < effectiveHistory.length && (
                  <button
                    type="button"
                    onClick={() => setVisibleHistoryCount((c) => c + 20)}
                    className="flex min-h-10 cursor-pointer items-center justify-center gap-1.5 text-xs font-bold text-[var(--accent-text)] transition-colors hover:underline"
                  >
                    Ver más sesiones (
                    {(effectiveHistory.length - visibleHistoryCount).toLocaleString('es-AR')}{' '}
                    restantes)
                  </button>
                )}
                {visibleHistoryCount > 5 && (
                  <button
                    type="button"
                    onClick={() => setVisibleHistoryCount(5)}
                    className="flex min-h-10 cursor-pointer items-center justify-center px-2 text-xs font-semibold text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
                  >
                    Mostrar menos
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Routine Preview Sheet (Workout Details + Adaptar con IA) */}
      <RoutinePreviewSheet
        routine={previewRoutine?.routine ?? null}
        isSavedRoutine={previewRoutine?.isSaved ?? false}
        onClose={() => setPreviewRoutine(null)}
        onStart={handleStartRoutine}
        onAdaptWithAi={handleAdaptRoutineWithAi}
        onEdit={(routine) => {
          setEditingRoutine(routine);
          setBuilderOpen(true);
        }}
        onDelete={handleDeleteRoutine}
      />

      {/* AI Dynamic Routine Planner Sheet */}
      <AiRoutinePlannerSheet
        isOpen={aiPlannerOpen}
        initialPrompt={aiInitialPrompt}
        editingPlan={aiEditingPlan}
        onClose={() => {
          setAiPlannerOpen(false);
          setAiInitialPrompt(undefined);
        }}
        onPlanSaved={handlePlanSaved}
        onEditDraftManually={(draft, existingId) => {
          setAiPlannerOpen(false);
          setManualEditingPlan(null);
          setManualDraft(draft);
          setManualExistingPlanId(existingId);
          setManualPlanOpen(true);
        }}
      />

      {/* Manual Daily/Weekly Training Plan Builder Sheet */}
      <TrainingPlanBuilderSheet
        isOpen={manualPlanOpen}
        initialPlan={manualEditingPlan}
        initialDraft={manualDraft}
        existingPlanId={manualExistingPlanId}
        savedRoutines={routines}
        onClose={() => setManualPlanOpen(false)}
        onSaved={handlePlanSaved}
        onDeleted={handlePlanDeleted}
        onSwitchToAi={() => {
          setManualPlanOpen(false);
          setAiInitialPrompt(undefined);
          setAiEditingPlan(null);
          setAiPlannerOpen(true);
        }}
      />

      {/* Individual Strength Routine Builder Sheet */}
      <RoutineBuilderSheet
        isOpen={builderOpen}
        initialRoutine={editingRoutine}
        onClose={() => setBuilderOpen(false)}
        onSaved={(saved) => {
          setRoutines((prev) => {
            const exists = prev.some((r) => r.id === saved.id);
            return exists
              ? prev.map((r) => (r.id === saved.id ? saved : r))
              : [saved, ...prev];
          });
        }}
      />

      <FitnessActivitySheet
        focus={activitySheetFocus}
        dailySeries={dailySeries}
        workouts={effectiveHistory}
        todayMinutes={todayMinutes}
        requiredMin={requiredMin}
        todayCalories={todayCalories}
        weeklyMinutes={weeklyMinutes}
        weeklyWorkouts={weeklyWorkouts}
        weeklyCalories={weeklyCalories}
        hasActiveWorkout={hasActiveWorkout}
        isTopmost={!selectedWorkout}
        onClose={() => setActivitySheetFocus(null)}
        onSelectWorkout={(workout) => setSelectedWorkout(workout)}
        onStartPrimary={() => {
          setActivitySheetFocus(null);
          handleStartFree();
        }}
        onOpenLogModal={() => {
          setActivitySheetFocus(null);
          openLogWorkoutModal(true);
        }}
      />

      <WorkoutSessionDetailSheet
        workout={selectedWorkout}
        onClose={() => setSelectedWorkout(null)}
        onRepeat={handleRepeatWorkout}
        onDelete={handleDeleteWorkout}
      />
    </div>
  );
}
