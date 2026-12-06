'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { addDays, format } from 'date-fns';
import { es } from 'date-fns/locale';
import {
  BarChart3,
  Bookmark,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Droplet,
  Dumbbell,
  Flame,
  SlidersHorizontal,
  Wheat,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { healthService, Meal, MealRoutineItem, MealRoutineMode } from '@/lib/api/health';
import { useHealthStore } from '@/store/useHealthStore';
import { useUIStore } from '@/store/useUIStore';
import { getLocalDateString } from '@/lib/utils/date';
import { buildMealTimestamp, defaultTimeForMealSlot } from '@/lib/utils/mealTime';

import FoodPhotoGrid from '@/components/FoodPhotoGrid';
import CaloriesBurnedCard from '@/components/CaloriesBurnedCard';
import MealsPlanCard from '@/components/MealsPlanCard';
import HydrationCard from '@/components/nutrition/HydrationCard';
import { FeatureGate } from '@/components/plans/FeatureGate';
import { AiQuotaPill } from '@/components/plans/AiQuotaPill';
import { usePlan } from '@/hooks/usePlan';
import NutritionSkeleton from '@/components/nutrition/NutritionSkeleton';
import { readDevDataset } from '@/components/dev/DevDatasetPicker';
import type { DevDataset } from '@/components/dev/DevDatasetPicker';
import { buildDevNutritionData } from '@/components/dev/nutritionFixtures';

const LogMealModal = dynamic(() => import('@/components/LogMealModal'), { ssr: false });
const EditMealModal = dynamic(() => import('@/components/EditMealModal'), { ssr: false });
const MealRoutineBuilderSheet = dynamic(
  () => import('@/components/nutrition/MealRoutineBuilderSheet'),
  { ssr: false }
);
const MealRecommendationsSheet = dynamic(
  () => import('@/components/nutrition/MealRecommendationsSheet'),
  { ssr: false }
);
const FastingActiveStage = dynamic(
  () => import('@/components/nutrition/FastingActiveStage'),
  { ssr: false }
);
const StartFastingSheet = dynamic(
  () => import('@/components/nutrition/StartFastingSheet'),
  { ssr: false }
);
const FastingStatsSheet = dynamic(
  () => import('@/components/nutrition/FastingStatsSheet'),
  { ssr: false }
);
const TodayReadOnlySheet = dynamic(
  () => import('@/components/nutrition/TodayReadOnlySheet'),
  { ssr: false }
);
const DevDatasetPicker = dynamic(() => import('@/components/dev/DevDatasetPicker'), { ssr: false });

const IS_DEV_BUILD = process.env.NODE_ENV === 'development';

type MealSlotId = 'breakfast' | 'lunch' | 'snack' | 'dinner';

function parseLocalDate(yyyyMmDd: string): Date {
  const [y, m, d] = yyyyMmDd.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function isValidCalendarDateString(yyyyMmDd: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(yyyyMmDd)) return false;
  const [y, m, d] = yyyyMmDd.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

function shiftDateString(yyyyMmDd: string, deltaDays: number): string {
  const shifted = addDays(parseLocalDate(yyyyMmDd), deltaDays);
  const y = shifted.getFullYear();
  const m = String(shifted.getMonth() + 1).padStart(2, '0');
  const d = String(shifted.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDayLabel(selectedDate: string, today: string): string {
  if (selectedDate === today) return 'Hoy';
  if (selectedDate === shiftDateString(today, -1)) return 'Ayer';
  return format(parseLocalDate(selectedDate), "EEE, d 'de' MMM", { locale: es });
}

function NutritionPageInner() {
  const searchParams = useSearchParams();
  const today = useMemo(() => getLocalDateString(), []);
  const queryDate = searchParams.get('date');

  const [selectedDate, setSelectedDate] = useState<string>(() =>
    queryDate && isValidCalendarDateString(queryDate) && queryDate <= today
      ? queryDate
      : today
  );
  const [logModalSlot, setLogModalSlot] = useState<MealSlotId | undefined>(undefined);
  const [logModalTab, setLogModalTab] = useState<'AI' | 'CUSTOM'>('AI');
  const [isLogModalOpen, setIsLogModalOpen] = useState(false);
  const [editingMeal, setEditingMeal] = useState<Meal | null>(null);
  const [isRoutineBuilderOpen, setIsRoutineBuilderOpen] = useState(false);
  const [isAiRecommendationsOpen, setIsAiRecommendationsOpen] = useState(false);
  const [isStartFastingOpen, setIsStartFastingOpen] = useState(false);
  const [isFastingStatsOpen, setIsFastingStatsOpen] = useState(false);
  const { hasFeature, openUpgrade } = usePlan();
  const [isReadOnlyTodayOpen, setIsReadOnlyTodayOpen] = useState(false);
  const [routineBuilderDraft, setRoutineBuilderDraft] = useState<{
    name: string;
    description: string;
    mode: MealRoutineMode;
    items: MealRoutineItem[];
  } | null>(null);

  // Toggle vista central del arco calórico (consumidas ↔ restantes)
  const [calorieViewMode, setCalorieViewMode] = useState<'consumed' | 'remaining'>('consumed');

  // Inline Nutritional Goals Editor
  const [isEditingGoals, setIsEditingGoals] = useState(false);
  const [savingGoals, setSavingGoals] = useState(false);
  const [goalsDraft, setGoalsDraft] = useState({
    dailyCalorieGoal: '2000',
    proteinGoalG: '150',
    carbGoalG: '200',
    fatGoalG: '65',
  });

  const stats = useHealthStore((s) => s.dailyStatsByDate[selectedDate]);
  const isLoadingStats = useHealthStore((s) => s.isLoadingStats);
  const mealRoutines = useHealthStore((s) => s.mealRoutines);
  const activeFasting = useHealthStore((s) => s.activeFasting);
  const fastingHistory = useHealthStore((s) => s.fastingHistory);
  const fastingStats = useHealthStore((s) => s.fastingStats);
  const autoCappedFasting = useHealthStore((s) => s.autoCappedFasting);
  const fetchFastingOverview = useHealthStore((s) => s.fetchFastingOverview);
  const startFasting = useHealthStore((s) => s.startFasting);
  const updateActiveFasting = useHealthStore((s) => s.updateActiveFasting);
  const endFasting = useHealthStore((s) => s.endFasting);
  const clearAutoCappedFasting = useHealthStore((s) => s.clearAutoCappedFasting);
  const [devDataset, setDevDataset] = useState<DevDataset>(() => readDevDataset());
  const isDevDataset = IS_DEV_BUILD && devDataset !== 'demo';
  const fetchProfileBundle = useHealthStore((s) => s.fetchProfileBundle);
  const fetchMealRoutines = useHealthStore((s) => s.fetchMealRoutines);
  const logMealOptimistic = useHealthStore((s) => s.logMealOptimistic);
  const applyMealRoutineToDate = useHealthStore((s) => s.applyMealRoutineToDate);
  const openLogWorkoutModal = useUIStore((s) => s.openLogWorkoutModal);
  const openLogStepsSheet = useUIStore((s) => s.openLogStepsSheet);

  const { stats: effectiveStats, mealRoutines: effectiveMealRoutines } = useMemo(
    () =>
      IS_DEV_BUILD
        ? buildDevNutritionData(devDataset, selectedDate, stats, mealRoutines)
        : { stats, mealRoutines },
    [devDataset, selectedDate, stats, mealRoutines]
  );

  const refreshDateStats = useCallback(
    (dateToLoad: string) => {
      void fetchProfileBundle(dateToLoad, { skipCoreProfile: true });
    },
    [fetchProfileBundle]
  );

  useEffect(() => {
    refreshDateStats(selectedDate);
  }, [selectedDate, refreshDateStats]);

  useEffect(() => {
    void fetchMealRoutines();
  }, [fetchMealRoutines]);

  useEffect(() => {
    void fetchFastingOverview();
  }, [fetchFastingOverview]);

  useEffect(() => {
    if (autoCappedFasting) {
      toast('Tu ayuno anterior se cerró automáticamente al alcanzar el tope de 48 horas.');
      clearAutoCappedFasting();
    }
  }, [autoCappedFasting, clearAutoCappedFasting]);

  const consumed = Math.round(effectiveStats?.consumed ?? 0);
  const dailyGoal = Math.round(effectiveStats?.dailyGoal ?? 2000);
  const remaining = dailyGoal - consumed;
  const overGoal = dailyGoal > 0 && consumed > dailyGoal;
  const rawProgressPct =
    dailyGoal > 0 ? Math.round((consumed / dailyGoal) * 100) : 0;
  const progressPct = Math.min(100, Math.max(0, rawProgressPct));

  const macros = useMemo(
    () =>
      effectiveStats?.macros ?? {
        proteinG: 0,
        carbG: 0,
        fatG: 0,
        fiberG: 0,
        sugarG: 0,
        goals: { proteinG: 150, carbG: 200, fatG: 65 },
      },
    [effectiveStats?.macros]
  );

  const meals = useMemo(() => effectiveStats?.meals ?? [], [effectiveStats?.meals]);

  const burned = Math.round(effectiveStats?.burned ?? 0);
  const workoutsCount = effectiveStats?.workoutsCount ?? 0;
  const steps = effectiveStats?.steps ?? 0;
  const stepGoal = effectiveStats?.stepGoal ?? 8000;
  // Meta alcanzada por quema: se muestra cuando hay actividad física o meta de pasos alcanzada.
  const goalReached = workoutsCount > 0 || steps >= stepGoal ? burned : 0;

  const mealsForPhotos = useMemo(() => meals.slice(0, 5), [meals]);

  // Geometría del arco radial principal
  const arcRadius = 64;
  const arcCircumference = 2 * Math.PI * arcRadius;
  const arcDashOffset = arcCircumference * (1 - Math.min(100, Math.max(0, progressPct)) / 100);

  // Geometría de las 3 donas de macros
  const macroRadius = 23;
  const macroCircumference = 2 * Math.PI * macroRadius;

  const macroItems = useMemo(
    () => [
      {
        key: 'carb',
        label: 'Carbos',
        val: Math.round(macros.carbG * 10) / 10,
        goal: Math.round(macros.goals?.carbG ?? 200),
        color: 'var(--chart-carb)',
        Icon: Wheat,
      },
      {
        key: 'fat',
        label: 'Grasas',
        val: Math.round(macros.fatG * 10) / 10,
        goal: Math.round(macros.goals?.fatG ?? 65),
        color: 'var(--chart-fat)',
        Icon: Droplet,
      },
      {
        key: 'protein',
        label: 'Proteínas',
        val: Math.round(macros.proteinG * 10) / 10,
        goal: Math.round(macros.goals?.proteinG ?? 150),
        color: 'var(--chart-protein)',
        Icon: Dumbbell,
      },
    ],
    [macros]
  );

  const allMealsForPlan = useMemo(
    () =>
      meals.map((m) => ({
        id: m.id,
        name: m.name,
        calories: Math.round(m.calories),
        prepTimeMin: 5,
        mealType: m.mealType,
        photoUrl: m.photoUrl,
        createdAt: m.createdAt,
      })),
    [meals]
  );

  const activeRoutine = useMemo(
    () => effectiveMealRoutines.find((r) => r.isActive) ?? null,
    [effectiveMealRoutines]
  );

  const pendingPlannedItems = useMemo(() => {
    if (!activeRoutine) return [];
    const selectedDayIdx = (parseLocalDate(selectedDate).getDay() + 6) % 7;
    const loggedIds = new Set(
      meals.map((m) => m.routineItemId).filter((v): v is string => Boolean(v))
    );
    return activeRoutine.items.filter((item) => {
      const matchesDay =
        activeRoutine.mode === 'daily'
          ? item.dayOfWeek === null
          : item.dayOfWeek === selectedDayIdx;
      if (!matchesDay) return false;
      if (item.id && loggedIds.has(item.id)) return false;
      return true;
    });
  }, [activeRoutine, meals, selectedDate]);

  const handleLogPlannedItem = async (item: MealRoutineItem) => {
    try {
      await logMealOptimistic({
        date: selectedDate,
        mealType: item.mealType,
        name: item.name,
        calories: Math.max(1, Math.round(item.calories)),
        proteinG: item.proteinG,
        carbG: item.carbG,
        fatG: item.fatG,
        fiberG: item.fiberG ?? 0,
        sugarG: item.sugarG ?? 0,
        routineItemId: item.id ?? null,
        createdAt: buildMealTimestamp(
          selectedDate,
          defaultTimeForMealSlot(item.mealType, selectedDate, today)
        ),
      });
      toast.success(`"${item.name}" registrada`);
    } catch {
      toast.error('No se pudo registrar la comida');
    }
  };

  const handleApplyAllPlanned = async () => {
    if (!activeRoutine) return;
    try {
      const count = await applyMealRoutineToDate(activeRoutine.id, selectedDate);
      if (count > 0) {
        toast.success(`Se registraron ${count} comidas del plan`);
      }
    } catch {
      toast.error('No se pudo aplicar la rutina al día');
    }
  };

  const handleOpenGoalsEditor = () => {
    setGoalsDraft({
      dailyCalorieGoal: String(dailyGoal),
      proteinGoalG: String(Math.round(macros.goals?.proteinG ?? 150)),
      carbGoalG: String(Math.round(macros.goals?.carbG ?? 200)),
      fatGoalG: String(Math.round(macros.goals?.fatG ?? 65)),
    });
    setIsEditingGoals(true);
  };

  const handleSaveGoals = async (e: React.FormEvent) => {
    e.preventDefault();
    const kcal = Math.max(500, Math.min(25000, Math.round(Number(goalsDraft.dailyCalorieGoal) || 2000)));
    const p = Math.max(10, Math.min(2000, Math.round(Number(goalsDraft.proteinGoalG) || 150)));
    const c = Math.max(10, Math.min(2000, Math.round(Number(goalsDraft.carbGoalG) || 200)));
    const f = Math.max(10, Math.min(2000, Math.round(Number(goalsDraft.fatGoalG) || 65)));

    setSavingGoals(true);
    try {
      await healthService.updateGoals({
        dailyCalorieGoal: kcal,
        proteinGoalG: p,
        carbGoalG: c,
        fatGoalG: f,
      });
      setIsEditingGoals(false);
      refreshDateStats(selectedDate);
      toast.success('Metas nutricionales actualizadas');
    } catch {
      toast.error('No se pudieron actualizar las metas.');
    } finally {
      setSavingGoals(false);
    }
  };

  const openLogForSlot = (slot?: MealSlotId, tab: 'AI' | 'CUSTOM' = 'AI') => {
    setLogModalSlot(slot);
    setLogModalTab(tab);
    setIsLogModalOpen(true);
  };

  const isToday = selectedDate === today;
  const hasMicros = (macros.fiberG ?? 0) > 0 || (macros.sugarG ?? 0) > 0;

  const devToggle = IS_DEV_BUILD ? (
    <DevDatasetPicker
      selected={devDataset}
      onSelect={setDevDataset}
      positionClassName="bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-6"
    />
  ) : null;

  if (!isDevDataset && isLoadingStats && !stats) {
    return (
      <>
        <NutritionSkeleton />
        {devToggle}
      </>
    );
  }

  if (activeFasting && isToday) {
    return (
      <div className="mx-auto w-full max-w-3xl pb-6">
        {devToggle}
        <FastingActiveStage
          session={activeFasting}
          stats={fastingStats}
          todayDate={today}
          onEndFasting={async (opts) => {
            await endFasting(opts);
          }}
          onOpenAdjust={() => setIsStartFastingOpen(true)}
          onOpenStats={() => setIsFastingStatsOpen(true)}
          onOpenReadOnlyToday={() => setIsReadOnlyTodayOpen(true)}
        />

        <StartFastingSheet
          isOpen={isStartFastingOpen}
          todayDate={today}
          activeSession={activeFasting}
          onClose={() => setIsStartFastingOpen(false)}
          onStart={async (payload) => {
            await startFasting(payload);
          }}
          onUpdate={async (payload) => {
            await updateActiveFasting(payload);
          }}
        />

        <FastingStatsSheet
          isOpen={isFastingStatsOpen}
          stats={fastingStats}
          history={fastingHistory}
          onClose={() => setIsFastingStatsOpen(false)}
        />

        <TodayReadOnlySheet
          isOpen={isReadOnlyTodayOpen}
          stats={effectiveStats}
          onClose={() => setIsReadOnlyTodayOpen(false)}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full min-w-0 max-w-3xl space-y-4 overflow-x-clip pb-6">
      {devToggle}
      {activeFasting && !isToday ? (
        <button
          type="button"
          onClick={() => setSelectedDate(today)}
          className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-[#b8d420]/35 bg-[#b8d420]/12 px-4 py-2.5 text-left text-xs font-bold text-[#657900] dark:text-[#b8d420]"
        >
          <span className="inline-flex items-center gap-2">
            <Flame size={14} aria-hidden="true" />
            Tenés un ayuno activo hoy
          </span>
          <span>Volver a Hoy →</span>
        </button>
      ) : null}

      {/* Top Header + Date Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-[28px] font-bold leading-[1.12] tracking-[-0.025em] text-[var(--text-primary)]">
            Nutrición
          </h1>
          <AiQuotaPill />
          {!activeFasting ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (!hasFeature('intermittentFasting')) {
                    openUpgrade('El seguimiento de ayuno intermitente requiere el plan Pro.');
                    return;
                  }
                  setIsStartFastingOpen(true);
                }}
                className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 text-xs font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-inset)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                  !hasFeature('intermittentFasting') ? 'grayscale opacity-65' : ''
                }`}
              >
                <Flame size={13} className="text-[#b8d420]" aria-hidden="true" />
                <span>Ayuno</span>
              </button>
              {fastingStats && fastingStats.totalCompleted > 0 ? (
                <button
                  type="button"
                  onClick={() => setIsFastingStatsOpen(true)}
                  aria-label="Estadísticas de ayuno"
                  className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-inset)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                >
                  <BarChart3 size={14} aria-hidden="true" />
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">
          {!isToday ? (
            <button
              type="button"
              onClick={() => setSelectedDate(today)}
              className="min-h-11 sm:min-h-9 cursor-pointer rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 text-xs font-semibold text-[var(--accent-text)] transition-colors hover:bg-[var(--surface-inset)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              Ir a hoy
            </button>
          ) : null}

          <div className="flex min-w-0 max-w-full items-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] p-0.5">
            <button
              type="button"
              onClick={() => setSelectedDate((d) => shiftDateString(d, -1))}
              aria-label="Día anterior"
              className="flex h-11 w-11 sm:h-9 sm:w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-inset)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="min-w-0 px-2.5 text-center text-[13px] font-semibold capitalize text-[var(--text-primary)]">
              {formatDayLabel(selectedDate, today)}
            </span>
            <button
              type="button"
              disabled={isToday}
              onClick={() => setSelectedDate((d) => shiftDateString(d, 1))}
              aria-label="Día siguiente"
              className="flex h-11 w-11 sm:h-9 sm:w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-inset)] active:scale-95 disabled:cursor-not-allowed disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Unified BitePal Layout */}
      <div className="space-y-4">
        {/* Card 1: Arco Radial Unificado + 3 Anillos Dona de Macros */}
        <section
          aria-label="Resumen nutricional del día"
          aria-busy={isLoadingStats && !stats}
          className="relative overflow-hidden rounded-[28px] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 sm:p-6 space-y-5 shadow-[0_2px_14px_rgba(0,0,0,0.04)] dark:shadow-none"
        >
          {/* Sutil halo radial superior */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-1/2 h-48 w-72 -translate-x-1/2 rounded-full opacity-[0.09] blur-3xl dark:opacity-[0.14]"
            style={{ background: 'var(--accent-fill)' }}
          />

          {/* Fila superior: Meta | Arco Radial Central | Restantes */}
          <div
            className={`relative grid grid-cols-[minmax(0,1fr)_minmax(0,auto)_minmax(0,1fr)] items-center gap-1.5 sm:gap-4 tabular-nums transition-opacity ${isLoadingStats && !stats ? 'opacity-60' : ''}`}
          >
            {/* Izquierda: Meta diaria */}
            <button
              type="button"
              onClick={() =>
                isEditingGoals ? setIsEditingGoals(false) : handleOpenGoalsEditor()
              }
              title="Editar meta diaria"
              className="group flex min-w-0 cursor-pointer flex-col items-center justify-center rounded-2xl py-2 px-0.5 sm:px-1 text-center transition-colors hover:bg-[var(--surface-inset)]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <span
                className={`max-w-full truncate font-extrabold leading-tight tracking-[-0.03em] text-[var(--text-primary)] ${
                  dailyGoal >= 10000
                    ? 'text-[13px] sm:text-[18px]'
                    : 'text-[15px] sm:text-[21px]'
                }`}
              >
                {dailyGoal.toLocaleString('es-AR')}
              </span>
              <span className="mt-0.5 max-w-full truncate text-[11px] font-semibold text-[var(--text-muted)] group-hover:text-[var(--text-secondary)]">
                Meta kcal
              </span>
            </button>

            {/* Centro: Arco Radial interactivo (alterna Consumidas ↔ Restantes) */}
            <button
              type="button"
              onClick={() =>
                setCalorieViewMode((mode) => (mode === 'consumed' ? 'remaining' : 'consumed'))
              }
              title={
                calorieViewMode === 'consumed'
                  ? 'Cambiar a calorías restantes'
                  : 'Cambiar a calorías consumidas'
              }
              className="relative mx-auto flex h-[136px] w-[136px] sm:h-[168px] sm:w-[168px] shrink-0 cursor-pointer flex-col items-center justify-center rounded-full transition-transform duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <svg
                className="pointer-events-none absolute inset-0 h-full w-full -rotate-90"
                viewBox="0 0 150 150"
                aria-hidden="true"
              >
                <circle
                  cx="75"
                  cy="75"
                  r={arcRadius}
                  fill="none"
                  stroke="var(--progress-track)"
                  strokeWidth="9"
                />
                {progressPct > 0 ? (
                  <circle
                    cx="75"
                    cy="75"
                    r={arcRadius}
                    fill="none"
                    stroke={overGoal ? 'var(--status-warning)' : '#b8d420'}
                    strokeWidth="9"
                    strokeLinecap="round"
                    strokeDasharray={arcCircumference}
                    strokeDashoffset={arcDashOffset}
                    className="transition-[stroke-dashoffset] duration-500 ease-out"
                  />
                ) : null}
              </svg>

              <div className="relative z-10 flex max-w-[116px] sm:max-w-[144px] flex-col items-center px-1.5 text-center">
                <span className="inline-flex items-center gap-0.5 text-[9.5px] font-bold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                  <span>
                    {calorieViewMode === 'consumed'
                      ? 'Consumidas'
                      : overGoal
                        ? 'Excedidas'
                        : 'Restantes'}
                  </span>
                  <ChevronsUpDown className="h-2.5 w-2.5 shrink-0 opacity-75" aria-hidden="true" />
                </span>

                <span
                  dir="ltr"
                  className={`mt-1 max-w-full truncate font-black leading-none tracking-[-0.04em] text-[var(--text-primary)] ${
                    (calorieViewMode === 'consumed'
                      ? consumed
                      : overGoal
                        ? Math.abs(remaining)
                        : Math.max(0, remaining)) >= 10000
                      ? 'text-[22px] sm:text-[26px]'
                      : 'text-[27px] sm:text-[34px]'
                  }`}
                >
                  {calorieViewMode === 'consumed'
                    ? consumed.toLocaleString('es-AR')
                    : overGoal
                      ? `+${Math.abs(remaining).toLocaleString('es-AR')}`
                      : Math.max(0, remaining).toLocaleString('es-AR')}
                </span>

                <span
                  className={`mt-1.5 max-w-full truncate text-[10px] sm:text-[11px] font-bold ${
                    overGoal
                      ? 'text-[var(--status-warning)]'
                      : 'text-[var(--status-success)]'
                  }`}
                >
                  {overGoal
                    ? `${rawProgressPct.toLocaleString('es-AR')}% · excedido`
                    : `${rawProgressPct.toLocaleString('es-AR')}% del día`}
                </span>
              </div>
            </button>

            {/* Derecha: Restantes o Excedidas */}
            <div className="flex min-w-0 flex-col items-center justify-center py-2 px-0.5 sm:px-1 text-center">
              <span
                dir="ltr"
                className={`max-w-full truncate font-extrabold leading-tight tracking-[-0.03em] ${
                  (overGoal ? Math.abs(remaining) : Math.max(0, remaining)) >= 10000
                    ? 'text-[13px] sm:text-[18px]'
                    : 'text-[15px] sm:text-[21px]'
                } ${
                  overGoal
                    ? 'text-[var(--status-warning)]'
                    : 'text-[var(--status-success)]'
                }`}
              >
                {overGoal
                  ? `+${Math.abs(remaining).toLocaleString('es-AR')}`
                  : Math.max(0, remaining).toLocaleString('es-AR')}
              </span>
              <span className="mt-0.5 max-w-full truncate text-[11px] font-semibold text-[var(--text-muted)]">
                {overGoal ? 'Excedidas' : 'Restantes'}
              </span>
            </div>
          </div>

          {/* 3 Anillos Dona de Macros (Carbos / Grasas / Proteínas) */}
          <div className="grid grid-cols-3 gap-3 sm:gap-5 tabular-nums">
            {macroItems.map(({ key, label, val, goal, color, Icon }) => {
              const pct = goal > 0 ? Math.min(100, Math.round((val / goal) * 100)) : 0;
              const dashOffset = macroCircumference * (1 - pct / 100);
              return (
                <div key={key} className="flex min-w-0 flex-col items-center text-center">
                  <div className="relative flex h-[60px] w-[60px] sm:h-[66px] sm:w-[66px] items-center justify-center">
                    <svg
                      className="pointer-events-none absolute inset-0 h-full w-full -rotate-90"
                      viewBox="0 0 60 60"
                      aria-hidden="true"
                    >
                      <circle
                        cx="30"
                        cy="30"
                        r={macroRadius}
                        fill="none"
                        stroke="var(--progress-track)"
                        strokeWidth="6"
                      />
                      {pct > 0 ? (
                        <circle
                          cx="30"
                          cy="30"
                          r={macroRadius}
                          fill="none"
                          stroke={color}
                          strokeWidth="6"
                          strokeLinecap="round"
                          strokeDasharray={macroCircumference}
                          strokeDashoffset={dashOffset}
                          className="transition-[stroke-dashoffset] duration-300 ease-out"
                        />
                      ) : null}
                    </svg>
                    <Icon
                      className="relative z-10 h-4 w-4 sm:h-[18px] sm:w-[18px]"
                      style={{ color }}
                      aria-hidden="true"
                    />
                  </div>
                  <p className="mt-2 max-w-full truncate text-[13px] font-bold text-[var(--text-primary)]">
                    {label}
                  </p>
                  <p className="mt-0.5 max-w-full truncate text-[12px] leading-none">
                    <span className="font-bold text-[var(--text-primary)]">
                      {val.toLocaleString('es-AR', { maximumFractionDigits: 1 })}
                    </span>
                    <span className="font-medium text-[var(--text-muted)]">
                      /{goal.toLocaleString('es-AR')}g
                    </span>
                  </p>
                </div>
              );
            })}
          </div>

          {/* Tira de fotos superpuestas + Fibra / Azúcares */}
          {mealsForPhotos.length > 0 || hasMicros ? (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5">
              {mealsForPhotos.length > 0 ? (
                <FoodPhotoGrid
                  meals={mealsForPhotos}
                  totalCount={meals.length}
                  onMealPress={(meal) => setEditingMeal(meal)}
                />
              ) : (
                <div />
              )}

              {hasMicros ? (
                <FeatureGate feature="detailedMacros" mode="badge">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px] font-medium text-[var(--text-muted)] tabular-nums">
                    {(macros.fiberG ?? 0) > 0 ? (
                      <span>
                        Fibra{' '}
                        {(Math.round((macros.fiberG ?? 0) * 10) / 10).toLocaleString('es-AR', {
                          maximumFractionDigits: 1,
                        })}
                        g
                      </span>
                    ) : null}
                    {(macros.fiberG ?? 0) > 0 && (macros.sugarG ?? 0) > 0 ? (
                      <span aria-hidden="true">·</span>
                    ) : null}
                    {(macros.sugarG ?? 0) > 0 ? (
                      <span>
                        Azúcares{' '}
                        {(Math.round((macros.sugarG ?? 0) * 10) / 10).toLocaleString('es-AR', {
                          maximumFractionDigits: 1,
                        })}
                        g
                      </span>
                    ) : null}
                  </div>
                </FeatureGate>
              ) : null}
            </div>
          ) : null}

          {/* Pie unificado: Metas + accesos rápidos (Mías / Foto IA) */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--divider)] pt-3">
            <button
              type="button"
              onClick={() =>
                isEditingGoals ? setIsEditingGoals(false) : handleOpenGoalsEditor()
              }
              title="Editar metas nutricionales"
              aria-expanded={isEditingGoals}
              className="inline-flex min-h-11 sm:min-h-9 shrink-0 cursor-pointer items-center gap-1 rounded-full px-1.5 sm:px-2.5 text-[11.5px] sm:text-[12px] font-semibold text-[var(--text-secondary)] tabular-nums transition-colors hover:bg-[var(--surface-inset)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              {isEditingGoals ? (
                <>
                  <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Cerrar</span>
                </>
              ) : (
                <>
                  <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                  <span>Metas</span>
                </>
              )}
            </button>

            <div className="flex flex-wrap items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={() => openLogForSlot(undefined, 'CUSTOM')}
                title="Mis comidas guardadas"
                className="inline-flex min-h-11 sm:min-h-9 shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-2.5 sm:px-3 text-[11.5px] sm:text-[12px] font-semibold text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <Bookmark className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Mías</span>
              </button>
              <button
                type="button"
                onClick={() => openLogForSlot(undefined, 'AI')}
                className="inline-flex min-h-11 sm:min-h-9 shrink-0 cursor-pointer items-center gap-1 rounded-full bg-[var(--accent-fill)] px-3 sm:px-3.5 text-[11.5px] sm:text-[12px] font-bold text-[var(--on-accent)] transition-opacity hover:opacity-90 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <Camera className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Foto IA</span>
              </button>
            </div>
          </div>

          {/* Optional Inline Goals Editor */}
          {isEditingGoals ? (
            <form
              onSubmit={handleSaveGoals}
              className="space-y-2.5 border-t border-[var(--divider)] pt-3"
            >
              <p className="text-xs font-semibold text-[var(--text-secondary)]">
                Metas diarias personalizadas
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div>
                  <label htmlFor="goal-kcal" className="mb-1 block text-[11px] text-[var(--text-muted)]">
                    Kcal / día
                  </label>
                  <input
                    id="goal-kcal"
                    type="number"
                    inputMode="numeric"
                    min="500"
                    max="25000"
                    value={goalsDraft.dailyCalorieGoal}
                    onChange={(e) =>
                      setGoalsDraft((d) => ({ ...d, dailyCalorieGoal: e.target.value }))
                    }
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-2.5 py-1.5 text-base text-[var(--text-primary)] tabular-nums focus:border-[var(--focus-ring)] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="goal-protein" className="mb-1 block text-[11px] text-[var(--text-muted)]">
                    Proteínas (g)
                  </label>
                  <input
                    id="goal-protein"
                    type="number"
                    inputMode="numeric"
                    min="10"
                    max="2000"
                    value={goalsDraft.proteinGoalG}
                    onChange={(e) =>
                      setGoalsDraft((d) => ({ ...d, proteinGoalG: e.target.value }))
                    }
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-2.5 py-1.5 text-base text-[var(--text-primary)] tabular-nums focus:border-[var(--focus-ring)] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="goal-carb" className="mb-1 block text-[11px] text-[var(--text-muted)]">
                    Carbos (g)
                  </label>
                  <input
                    id="goal-carb"
                    type="number"
                    inputMode="numeric"
                    min="10"
                    max="2000"
                    value={goalsDraft.carbGoalG}
                    onChange={(e) =>
                      setGoalsDraft((d) => ({ ...d, carbGoalG: e.target.value }))
                    }
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-2.5 py-1.5 text-base text-[var(--text-primary)] tabular-nums focus:border-[var(--focus-ring)] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="goal-fat" className="mb-1 block text-[11px] text-[var(--text-muted)]">
                    Grasas (g)
                  </label>
                  <input
                    id="goal-fat"
                    type="number"
                    inputMode="numeric"
                    min="10"
                    max="2000"
                    value={goalsDraft.fatGoalG}
                    onChange={(e) =>
                      setGoalsDraft((d) => ({ ...d, fatGoalG: e.target.value }))
                    }
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-2.5 py-1.5 text-base text-[var(--text-primary)] tabular-nums focus:border-[var(--focus-ring)] focus:outline-none"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={savingGoals}
                className="flex min-h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-fill)] text-[14px] font-semibold text-[var(--on-accent)] transition-opacity hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                Guardar metas
              </button>
            </form>
          ) : null}
        </section>

        {/* Card 2: Actividad / Calorías quemadas (banda compacta estilo BitePal) */}
        <CaloriesBurnedCard
          caloriesBurned={burned}
          goalReached={goalReached}
          steps={steps}
          stepGoal={stepGoal}
          workoutsCount={workoutsCount}
          onPressAdd={() => openLogWorkoutModal()}
          onPressSteps={() => openLogStepsSheet(selectedDate)}
        />

        {/* Card 3: Hidratación detallada con horarios (Pro / Elite) */}
        <FeatureGate
          feature="detailedHydration"
          mode="lock"
          reason="La hidratación detallada con horarios y tipos de bebida está disponible en el plan Pro."
        >
          <HydrationCard
            selectedDate={selectedDate}
            isToday={isToday}
          />
        </FeatureGate>

        {/* Card 4: Plan de comidas con pills por turno */}
        <FeatureGate
          feature="mealRoutines"
          mode="lock"
          reason="Las rutinas de comidas y aplicación en 1 toque están disponibles en el plan Pro."
        >
          <MealsPlanCard
            meals={allMealsForPlan}
            activeRoutine={activeRoutine}
            pendingPlannedItems={pendingPlannedItems}
            onLogPlannedItem={(item) => void handleLogPlannedItem(item)}
            onApplyAllPlanned={() => void handleApplyAllPlanned()}
            onOpenRoutineBuilder={() => {
              setRoutineBuilderDraft(null);
              setIsRoutineBuilderOpen(true);
            }}
            onOpenAiRecommendations={() => setIsAiRecommendationsOpen(true)}
            onMealPress={(meal) => setEditingMeal(meals.find((m) => m.id === meal.id)!)}
          />
        </FeatureGate>
      </div>

      {isRoutineBuilderOpen ? (
        <MealRoutineBuilderSheet
          isOpen={isRoutineBuilderOpen}
          onClose={() => {
            setIsRoutineBuilderOpen(false);
            setRoutineBuilderDraft(null);
          }}
          onOpenAiPlanner={() => setIsAiRecommendationsOpen(true)}
          initialDraft={routineBuilderDraft}
          goals={{
            dailyCalorieGoal: dailyGoal,
            proteinGoalG: macros.goals?.proteinG ?? 150,
            carbGoalG: macros.goals?.carbG ?? 200,
            fatGoalG: macros.goals?.fatG ?? 65,
          }}
        />
      ) : null}

      {isAiRecommendationsOpen ? (
        <MealRecommendationsSheet
          isOpen={isAiRecommendationsOpen}
          onClose={() => setIsAiRecommendationsOpen(false)}
          selectedDate={selectedDate}
          consumedToday={{
            calories: consumed,
            proteinG: macros.proteinG,
            carbG: macros.carbG,
            fatG: macros.fatG,
          }}
          goals={{
            dailyCalorieGoal: dailyGoal,
            proteinGoalG: macros.goals?.proteinG ?? 150,
            carbGoalG: macros.goals?.carbG ?? 200,
            fatGoalG: macros.goals?.fatG ?? 65,
          }}
          onEditDraftInBuilder={(draft) => {
            setRoutineBuilderDraft(draft);
            setIsRoutineBuilderOpen(true);
          }}
        />
      ) : null}

      {isLogModalOpen ? (
        <LogMealModal
          isOpen={isLogModalOpen}
          date={selectedDate}
          initialTab={logModalTab}
          initialMealType={logModalSlot}
          onClose={() => setIsLogModalOpen(false)}
          onSaved={() => refreshDateStats(selectedDate)}
        />
      ) : null}

      {editingMeal ? (
        <EditMealModal
          isOpen={Boolean(editingMeal)}
          meal={editingMeal}
          date={selectedDate}
          onClose={() => setEditingMeal(null)}
          onSaved={() => refreshDateStats(selectedDate)}
        />
      ) : null}

      <StartFastingSheet
        isOpen={isStartFastingOpen}
        todayDate={today}
        activeSession={activeFasting}
        onClose={() => setIsStartFastingOpen(false)}
        onStart={async (payload) => {
          await startFasting(payload);
        }}
        onUpdate={async (payload) => {
          await updateActiveFasting(payload);
        }}
      />

      <FastingStatsSheet
        isOpen={isFastingStatsOpen}
        stats={fastingStats}
        history={fastingHistory}
        onClose={() => setIsFastingStatsOpen(false)}
      />
    </div>
  );
}

export default function NutritionPage() {
  return (
    <Suspense fallback={<div className="mx-auto w-full max-w-3xl py-8" role="status" aria-label="Cargando nutrición" aria-busy="true" />}>
      <NutritionPageInner />
    </Suspense>
  );
}
