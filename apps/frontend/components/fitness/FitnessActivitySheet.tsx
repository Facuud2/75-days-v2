'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useDragControls, useReducedMotion } from 'motion/react';
import {
  Activity,
  Check,
  ChevronRight,
  Clock,
  Dumbbell,
  Flame,
  Play,
  Plus,
  X,
} from 'lucide-react';
import type { WorkoutEntryRecord } from '@/lib/api/health';
import { SPORT_LABELS_ES } from '@/lib/constants/fitness';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import {
  REDUCED_MOTION_TRANSITION,
  SHEET_ENTER_SPRING,
  SHEET_EXIT_TRANSITION,
  shouldDismissSheet,
} from '@/lib/motion/sheetPhysics';
import type { DailyActivityPoint } from './FitnessBalanceHero';

export type FitnessActivityFocus = 'today' | 'week';

export interface WorkoutTimeRange {
  startMin: number;
  endMin: number;
  label: string;
}

export interface HourlyActivityBucket {
  hour: number;
  label: string;
  rangeLabel: string;
  minutes: number;
  calories: number;
  workouts: WorkoutEntryRecord[];
}

interface FitnessActivitySheetProps {
  focus: FitnessActivityFocus | null;
  dailySeries: DailyActivityPoint[];
  workouts: WorkoutEntryRecord[];
  todayMinutes: number;
  requiredMin: number;
  todayCalories: number;
  weeklyMinutes: number;
  weeklyWorkouts: number;
  weeklyCalories: number;
  hasActiveWorkout: boolean;
  isTopmost?: boolean;
  onClose: () => void;
  onSelectWorkout: (workout: WorkoutEntryRecord) => void;
  onStartPrimary: () => void;
  onOpenLogModal: () => void;
}

export function formatClockMinutes(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(1440, Math.round(totalMinutes)));
  if (clamped >= 1440) return '24:00';
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function getWorkoutTimeRange(workout: WorkoutEntryRecord): WorkoutTimeRange | null {
  if (!workout.createdAt) return null;
  const endDate = new Date(workout.createdAt);
  if (Number.isNaN(endDate.getTime())) return null;

  const duration = Math.max(1, Math.round(workout.durationMin || 0));
  if (duration >= 1440) {
    return {
      startMin: 0,
      endMin: 1440,
      label: '00:00 – 24:00',
    };
  }

  const rawEndMin = endDate.getHours() * 60 + endDate.getMinutes();
  const endMin = rawEndMin === 0 ? Math.min(1440, duration) : rawEndMin;
  const startMin = rawEndMin === 0 ? 0 : Math.max(0, endMin - duration);

  return {
    startMin,
    endMin,
    label: `${formatClockMinutes(startMin)} – ${formatClockMinutes(endMin)}`,
  };
}

export function buildHourlyActivityBuckets(
  workouts: WorkoutEntryRecord[]
): HourlyActivityBucket[] {
  const buckets: HourlyActivityBucket[] = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    label: `${String(hour).padStart(2, '0')}:00`,
    rangeLabel: `${formatClockMinutes(hour * 60)} – ${formatClockMinutes((hour + 1) * 60)}`,
    minutes: 0,
    calories: 0,
    workouts: [],
  }));

  for (const workout of workouts) {
    const range = getWorkoutTimeRange(workout);
    if (!range) continue;

    const span = Math.max(1, range.endMin - range.startMin);
    const firstHour = Math.max(0, Math.floor(range.startMin / 60));
    const lastHour = Math.min(
      23,
      Math.floor(Math.max(range.startMin, range.endMin - 1) / 60)
    );

    for (let h = firstHour; h <= lastHour; h += 1) {
      const overlap = Math.max(
        0,
        Math.min(range.endMin, (h + 1) * 60) - Math.max(range.startMin, h * 60)
      );
      if (overlap <= 0) continue;

      const bucket = buckets[h];
      bucket.minutes = Math.min(60, bucket.minutes + overlap);
      bucket.calories += (workout.caloriesBurned || 0) * (overlap / span);
      if (!bucket.workouts.some((w) => w.id === workout.id)) {
        bucket.workouts.push(workout);
      }
    }
  }

  return buckets;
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

function getDayNumber(dateStr: string): string {
  const parts = dateStr.split('-');
  const dayNum = Number(parts[2]);
  return Number.isFinite(dayNum) && dayNum > 0 ? String(dayNum) : '';
}

function formatDecimal(value: number): string {
  return new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 }).format(value);
}

function WorkoutRow({
  workout,
  onSelect,
}: {
  workout: WorkoutEntryRecord;
  onSelect: (workout: WorkoutEntryRecord) => void;
}) {
  const timeRange = getWorkoutTimeRange(workout);

  return (
    <button
      type="button"
      onClick={() => onSelect(workout)}
      className="flex min-h-[54px] w-full cursor-pointer items-center justify-between gap-2.5 px-3 py-2.5 text-left transition-colors first:rounded-t-2xl last:rounded-b-2xl hover:bg-[var(--surface-inset)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <p
            dir="auto"
            className="min-w-0 truncate text-sm font-semibold text-[var(--text-primary)]"
          >
            {workout.title || SPORT_LABELS_ES[workout.sport] || workout.sport}
          </p>
          {workout.source === 'strava' ? (
            <span className="shrink-0 rounded-full bg-orange-500/15 px-2 py-0.5 text-[10px] font-bold text-orange-600 dark:text-orange-400">
              Strava
            </span>
          ) : null}
          {workout.source === 'tracker' ? (
            <span className="shrink-0 rounded-full bg-[var(--accent-fill)]/12 px-2 py-0.5 text-[10px] font-bold text-[var(--accent-text)]">
              En vivo
            </span>
          ) : null}
        </div>

        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--text-muted)] tabular-nums">
          {timeRange ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
              <Clock className="h-3 w-3" aria-hidden="true" />
              {timeRange.label}
            </span>
          ) : null}
          <span>{workout.durationMin.toLocaleString('es-AR')} min</span>
          <span className="inline-flex items-center gap-1">
            <Flame className="h-3 w-3 text-rose-500 dark:text-rose-400" aria-hidden="true" />
            {Math.round(workout.caloriesBurned).toLocaleString('es-AR')} kcal
          </span>
          {workout.loadVolumeKg ? (
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
              <Dumbbell className="h-3 w-3" aria-hidden="true" />
              {formatDecimal(workout.loadVolumeKg)} kg
            </span>
          ) : workout.distanceKm ? (
            <span>{formatDecimal(workout.distanceKm)} km</span>
          ) : null}
        </div>
      </div>

      <ChevronRight
        className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
        aria-hidden="true"
      />
    </button>
  );
}

/**
 * Interactive activity overlay triggered by "Tiempo hoy" (Apple Fitness–style 24h hourly timeline
 * with exact start–end session ranges) and "Últimos 7 días" (7-day interactive pill-bar breakdown).
 */
export default function FitnessActivitySheet({
  focus,
  dailySeries,
  workouts,
  todayMinutes,
  requiredMin,
  todayCalories,
  weeklyMinutes,
  weeklyWorkouts,
  weeklyCalories,
  hasActiveWorkout,
  isTopmost = true,
  onClose,
  onSelectWorkout,
  onStartPrimary,
  onOpenLogModal,
}: FitnessActivitySheetProps) {
  const titleId = useId();
  const dragControls = useDragControls();
  const isDesktop = useMediaQuery('(min-width: 640px)');
  const reduceMotion = useReducedMotion();
  const barRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const hourBarRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const todayIdx = useMemo(() => {
    const found = dailySeries.findIndex((p) => p.isToday);
    return found >= 0 ? found : Math.max(0, dailySeries.length - 1);
  }, [dailySeries]);

  const [customSelection, setCustomSelection] = useState<{
    forFocus: FitnessActivityFocus;
    idx: number;
  } | null>(null);

  const [selectedHourState, setSelectedHourState] = useState<{
    forFocus: FitnessActivityFocus;
    hour: number | null;
  } | null>(null);

  const selectedIdx =
    focus && customSelection?.forFocus === focus ? customSelection.idx : todayIdx;

  const selectedHour =
    focus === 'today' && selectedHourState?.forFocus === 'today'
      ? selectedHourState.hour
      : null;

  useEffect(() => {
    if (!focus) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && isTopmost) {
        event.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [focus, isTopmost, onClose]);

  const safeSelectedIdx =
    selectedIdx >= 0 && selectedIdx < dailySeries.length ? selectedIdx : todayIdx;
  const activePoint = dailySeries[safeSelectedIdx] ?? dailySeries[todayIdx];
  const todayPoint = dailySeries[todayIdx];

  const todayWorkouts = useMemo(() => {
    if (!todayPoint) return [];
    return workouts
      .filter((w) => w.date === todayPoint.date)
      .slice()
      .sort((a, b) => {
        const ra = getWorkoutTimeRange(a);
        const rb = getWorkoutTimeRange(b);
        return (ra?.startMin ?? 0) - (rb?.startMin ?? 0);
      });
  }, [workouts, todayPoint]);

  const hourlyBuckets = useMemo(
    () => buildHourlyActivityBuckets(todayWorkouts),
    [todayWorkouts]
  );

  const dayWorkouts = useMemo(() => {
    if (!activePoint) return [];
    return workouts
      .filter((w) => w.date === activePoint.date)
      .slice()
      .sort((a, b) => {
        const ra = getWorkoutTimeRange(a);
        const rb = getWorkoutTimeRange(b);
        return (ra?.startMin ?? 0) - (rb?.startMin ?? 0);
      });
  }, [workouts, activePoint]);

  if (typeof document === 'undefined') return null;

  const isTodayFocus = focus === 'today';
  const dailyDone = todayMinutes >= requiredMin;
  const remainingMin = Math.max(0, requiredMin - todayMinutes);
  const progressPct =
    requiredMin > 0 ? Math.min(100, Math.round((todayMinutes / requiredMin) * 100)) : 0;

  const goalMetDays = dailySeries.filter((p) => p.minutes >= requiredMin).length;
  const avgDailyMin =
    dailySeries.length > 0 ? Math.round(weeklyMinutes / dailySeries.length) : 0;

  const maxMin = Math.max(requiredMin, ...dailySeries.map((d) => d.minutes), 1);
  const goalLineBottomPct = Math.min(92, Math.max(0, Math.round((requiredMin / maxMin) * 100)));

  const maxBucketMin = Math.max(...hourlyBuckets.map((b) => b.minutes), 0);
  const maxHourScale = maxBucketMin > 30 ? 60 : 30;

  const timedRanges = todayWorkouts
    .map((w) => getWorkoutTimeRange(w))
    .filter((r): r is WorkoutTimeRange => r !== null);
  const earliestStart =
    timedRanges.length > 0 ? Math.min(...timedRanges.map((r) => r.startMin)) : null;
  const latestEnd =
    timedRanges.length > 0 ? Math.max(...timedRanges.map((r) => r.endMin)) : null;

  const currentHour = new Date().getHours();
  const currentHourLeftPct = ((currentHour + 0.5) / 24) * 100;

  const activeHourBucket =
    selectedHour !== null ? hourlyBuckets[selectedHour] ?? null : null;
  const displayedTodayWorkouts = activeHourBucket ? activeHourBucket.workouts : todayWorkouts;

  const activeMetGoal = activePoint ? activePoint.minutes >= requiredMin : false;
  const activeRemainingMin = activePoint ? Math.max(0, requiredMin - activePoint.minutes) : 0;
  const daySessionCount = activePoint
    ? Math.max(dayWorkouts.length, activePoint.workouts)
    : 0;

  const enterTransition = reduceMotion ? REDUCED_MOTION_TRANSITION : SHEET_ENTER_SPRING;
  const exitTransition = reduceMotion ? REDUCED_MOTION_TRANSITION : SHEET_EXIT_TRANSITION;

  const handleBarKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (!focus) return;
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      const next = Math.min(dailySeries.length - 1, idx + 1);
      setCustomSelection({ forFocus: focus, idx: next });
      barRefs.current[next]?.focus();
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      const prev = Math.max(0, idx - 1);
      setCustomSelection({ forFocus: focus, idx: prev });
      barRefs.current[prev]?.focus();
    }
  };

  const handleHourBarKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, hour: number) => {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      const next = Math.min(23, hour + 1);
      setSelectedHourState({ forFocus: 'today', hour: next });
      hourBarRefs.current[next]?.focus();
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      const prev = Math.max(0, hour - 1);
      setSelectedHourState({ forFocus: 'today', hour: prev });
      hourBarRefs.current[prev]?.focus();
    }
  };

  return createPortal(
    <AnimatePresence>
      {focus ? (
        <motion.div
          key="fitness-activity-overlay"
          className="fixed inset-0 z-[110] flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="presentation"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0.1 : 0.18 }}
          onClick={onClose}
        >
          <motion.div
            key="fitness-activity-dialog"
            className="flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[24px] border border-[var(--border-subtle)] bg-[var(--surface-card)] sm:rounded-[24px]"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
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
                  ? { opacity: 1, scale: 1, y: 0, transition: enterTransition }
                  : { y: 0, transition: enterTransition }
            }
            exit={
              reduceMotion
                ? { opacity: 0 }
                : isDesktop
                  ? { opacity: 0, scale: 0.96, y: 12, transition: exitTransition }
                  : { y: '100%', transition: exitTransition }
            }
            drag={!isDesktop && !reduceMotion ? 'y' : false}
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
            {/* Mobile drag handle */}
            <div
              className="mx-auto mt-3 mb-1 h-1.5 w-11 shrink-0 cursor-grab touch-none rounded-full bg-[var(--border-control)]/40 active:cursor-grabbing sm:hidden"
              aria-hidden="true"
              onPointerDown={(e) => dragControls.start(e)}
            />

            {/* Header */}
            <div className="flex items-start justify-between gap-3 px-4 pt-3.5 pb-3">
              <div className="min-w-0">
                <h2
                  id={titleId}
                  className="text-base font-bold tracking-[-0.015em] text-[var(--text-primary)]"
                >
                  {isTodayFocus ? 'Tiempo hoy' : 'Últimos 7 días'}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)] tabular-nums">
                  {isTodayFocus
                    ? `${todayMinutes.toLocaleString('es-AR')} / ${requiredMin.toLocaleString('es-AR')} min · ${
                        dailyDone
                          ? 'Objetivo diario cerrado'
                          : `Te faltan ${remainingMin.toLocaleString('es-AR')} min`
                      }`
                    : `${weeklyMinutes.toLocaleString('es-AR')} min · ${goalMetDays}/7 metas cumplidas · ~${avgDailyMin.toLocaleString('es-AR')} min/día`}
                </p>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar detalle de actividad"
                className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--surface-inset)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Contextual Summary Strip */}
            <div className="space-y-2.5 px-4 pb-3.5">
              {isTodayFocus ? (
                <div
                  role="progressbar"
                  aria-valuenow={progressPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Avance diario hacia la meta de entrenamiento"
                  className="h-2 w-full overflow-hidden rounded-full bg-[var(--progress-track)]"
                >
                  <div
                    className={`h-full rounded-full transition-[width] duration-500 ease-out motion-reduce:transition-none ${
                      dailyDone ? 'bg-emerald-500' : 'bg-[var(--accent-fill)]'
                    }`}
                    style={{ width: `${Math.max(progressPct, todayMinutes > 0 ? 6 : 0)}%` }}
                  />
                </div>
              ) : null}

              <div className="grid grid-cols-3 gap-2 rounded-2xl bg-[var(--surface-inset)] px-3 py-2.5">
                {isTodayFocus ? (
                  <>
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-medium text-[var(--text-muted)]">
                        Meta hoy
                      </p>
                      <p className="mt-0.5 truncate text-sm font-bold text-[var(--text-primary)] tabular-nums">
                        {progressPct}%
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-medium text-[var(--text-muted)]">
                        Energía hoy
                      </p>
                      <p className="mt-0.5 truncate text-sm font-bold text-[var(--text-primary)] tabular-nums">
                        {Math.round(todayCalories).toLocaleString('es-AR')} kcal
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-medium text-[var(--text-muted)]">
                        Metas 7d
                      </p>
                      <p className="mt-0.5 truncate text-sm font-bold text-[var(--text-primary)] tabular-nums">
                        {goalMetDays}/7 días
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-medium text-[var(--text-muted)]">
                        Sesiones 7d
                      </p>
                      <p className="mt-0.5 truncate text-sm font-bold text-[var(--text-primary)] tabular-nums">
                        {weeklyWorkouts.toLocaleString('es-AR')}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-medium text-[var(--text-muted)]">
                        Metas 7d
                      </p>
                      <p className="mt-0.5 truncate text-sm font-bold text-[var(--text-primary)] tabular-nums">
                        {goalMetDays}/7 días
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-medium text-[var(--text-muted)]">
                        Energía 7d
                      </p>
                      <p className="mt-0.5 truncate text-sm font-bold text-[var(--text-primary)] tabular-nums">
                        {Math.round(weeklyCalories).toLocaleString('es-AR')} kcal
                      </p>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto overscroll-contain border-t border-[var(--divider)]">
              {isTodayFocus ? (
                <>
                  {/* Apple Fitness–style 24-Hour Hourly Timeline */}
                  <div className="px-4 pt-3.5 pb-3.5">
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <p className="min-w-0 truncate text-xs font-semibold text-[var(--text-primary)] tabular-nums">
                        {activeHourBucket
                          ? `${activeHourBucket.rangeLabel} · ${Math.round(activeHourBucket.minutes)} min${
                              activeHourBucket.calories > 0
                                ? ` · ${Math.round(activeHourBucket.calories).toLocaleString('es-AR')} kcal`
                                : ''
                            }`
                          : earliestStart !== null && latestEnd !== null
                            ? `Actividad · ${formatClockMinutes(earliestStart)} – ${formatClockMinutes(latestEnd)}`
                            : 'Actividad por hora · Hoy'}
                      </p>

                      {selectedHour !== null ? (
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedHourState({ forFocus: 'today', hour: null })
                          }
                          className="shrink-0 cursor-pointer text-[11px] font-semibold text-[var(--accent-text)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                        >
                          Ver todo
                        </button>
                      ) : (
                        <span className="shrink-0 text-[11px] font-medium text-[var(--text-muted)] tabular-nums">
                          00–24h
                        </span>
                      )}
                    </div>

                    <div className="relative h-32 pt-2">
                      {/* Horizontal reference line */}
                      <div
                        className="pointer-events-none absolute inset-x-0 top-2 bottom-0"
                        aria-hidden="true"
                      >
                        <div className="absolute inset-x-0 top-0 flex items-center justify-end border-t border-dashed border-[var(--border-control)]/45">
                          <span className="-mt-4 rounded bg-[var(--surface-card)] px-1 text-[10px] font-semibold text-[var(--text-muted)] tabular-nums">
                            {maxHourScale}m
                          </span>
                        </div>
                      </div>

                      {/* 4 vertical quadrant gridlines (00, 06, 12, 18) */}
                      <div
                        className="pointer-events-none absolute inset-0 grid grid-cols-4"
                        aria-hidden="true"
                      >
                        <div className="border-l border-dashed border-[var(--border-subtle)]/75" />
                        <div className="border-l border-dashed border-[var(--border-subtle)]/75" />
                        <div className="border-l border-dashed border-[var(--border-subtle)]/75" />
                        <div className="border-l border-dashed border-[var(--border-subtle)]/75" />
                      </div>

                      {/* Subtle current-hour marker */}
                      <div
                        className="pointer-events-none absolute top-2 bottom-0 w-px bg-[var(--accent-fill)]/35"
                        style={{ left: `${currentHourLeftPct}%` }}
                        aria-hidden="true"
                      />

                      {/* 24 hourly interactive columns */}
                      <div
                        className="relative grid h-full grid-cols-[repeat(24,minmax(0,1fr))] items-end gap-[2px]"
                        role="group"
                        aria-label="Actividad por hora de hoy, de 00:00 a 24:00"
                      >
                        {hourlyBuckets.map((bucket) => {
                          const isSelected = selectedHour === bucket.hour;
                          const hasActivity = bucket.minutes > 0;
                          const heightPct = hasActivity
                            ? Math.max(
                                14,
                                Math.min(100, Math.round((bucket.minutes / maxHourScale) * 100))
                              )
                            : 0;

                          return (
                            <button
                              key={bucket.hour}
                              ref={(el) => {
                                hourBarRefs.current[bucket.hour] = el;
                              }}
                              type="button"
                              onClick={() =>
                                setSelectedHourState((prev) => ({
                                  forFocus: 'today',
                                  hour:
                                    prev?.forFocus === 'today' && prev.hour === bucket.hour
                                      ? null
                                      : bucket.hour,
                                }))
                              }
                              onKeyDown={(e) => handleHourBarKeyDown(e, bucket.hour)}
                              aria-pressed={isSelected}
                              aria-label={`${bucket.rangeLabel}: ${Math.round(bucket.minutes)} minutos`}
                              className={`group flex h-full cursor-pointer items-end justify-center rounded-md pb-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                                isSelected
                                  ? 'bg-[var(--surface-inset)]'
                                  : 'hover:bg-[var(--surface-inset)]/50'
                              }`}
                            >
                              {hasActivity ? (
                                <span
                                  className={`w-full max-w-[7px] rounded-full transition-[height,background-color] duration-200 ${
                                    isSelected
                                      ? 'bg-[var(--accent-fill)]'
                                      : 'bg-emerald-500 group-hover:bg-emerald-400'
                                  }`}
                                  style={{ height: `${heightPct}%` }}
                                />
                              ) : (
                                <span
                                  className={`h-[3px] w-[3px] rounded-full transition-colors ${
                                    isSelected
                                      ? 'bg-[var(--accent-fill)]'
                                      : 'bg-[var(--progress-track)] group-hover:bg-[var(--text-muted)]/60'
                                  }`}
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* X-axis 6-hour quadrant labels */}
                    <div className="mt-1.5 grid grid-cols-4 text-[10px] font-medium text-[var(--text-muted)] tabular-nums">
                      <span>00:00</span>
                      <span>06:00</span>
                      <span>12:00</span>
                      <span>18:00</span>
                    </div>
                  </div>

                  {/* Today's Sessions Breakdown (or filtered by selected hour) */}
                  <div className="border-t border-[var(--divider)] px-4 py-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="min-w-0 truncate text-sm font-bold text-[var(--text-primary)]">
                        {activeHourBucket
                          ? `Sesiones · ${activeHourBucket.rangeLabel}`
                          : 'Sesiones de hoy'}
                      </h3>

                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                          dailyDone
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : todayMinutes > 0
                              ? 'bg-[var(--surface-raised)] text-[var(--text-secondary)]'
                              : 'bg-[var(--surface-inset)] text-[var(--text-muted)]'
                        }`}
                      >
                        {dailyDone ? (
                          <>
                            <Check className="h-3 w-3" strokeWidth={2.5} aria-hidden="true" />
                            Cumplido
                          </>
                        ) : todayMinutes > 0 ? (
                          `Faltan ${remainingMin.toLocaleString('es-AR')}m`
                        ) : (
                          'Sin actividad'
                        )}
                      </span>
                    </div>

                    <div className="mt-3">
                      {displayedTodayWorkouts.length > 0 ? (
                        <div className="divide-y divide-[var(--divider)] rounded-2xl bg-[var(--surface-inset)]/65">
                          {displayedTodayWorkouts.map((workout) => (
                            <WorkoutRow
                              key={workout.id}
                              workout={workout}
                              onSelect={onSelectWorkout}
                            />
                          ))}
                        </div>
                      ) : activeHourBucket ? (
                        <p className="rounded-2xl bg-[var(--surface-inset)]/65 px-3.5 py-3 text-xs text-[var(--text-muted)]">
                          Sin entrenamientos entre {activeHourBucket.rangeLabel}.
                        </p>
                      ) : todayMinutes > 0 ? (
                        <p className="rounded-2xl bg-[var(--surface-inset)]/65 px-3.5 py-3 text-xs text-[var(--text-muted)]">
                          {todayMinutes.toLocaleString('es-AR')} min registrados hoy sin horario
                          detallado.
                        </p>
                      ) : (
                        <p className="rounded-2xl bg-[var(--surface-inset)]/65 px-3.5 py-3 text-xs text-[var(--text-muted)]">
                          Todavía no registraste sesiones hoy. Sumá{' '}
                          {requiredMin.toLocaleString('es-AR')} min para cerrar el día.
                        </p>
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  {/* 7-Day Interactive Pill Bar Chart */}
                  <div className="px-4 pt-4 pb-3.5">
                    <div className="relative pt-2">
                      <div
                        className="pointer-events-none absolute inset-x-0 top-1 bottom-9"
                        aria-hidden="true"
                      >
                        <div
                          className="absolute right-0 left-0 flex items-center justify-end border-t border-dashed border-[var(--border-control)]/45"
                          style={{ bottom: `${goalLineBottomPct}%` }}
                        >
                          <span className="-mt-4 rounded bg-[var(--surface-card)] px-1 text-[10px] font-semibold text-[var(--text-muted)] tabular-nums">
                            {requiredMin.toLocaleString('es-AR')}m
                          </span>
                        </div>
                      </div>

                      <div
                        className="grid h-36 grid-cols-7 items-end gap-1.5"
                        role="group"
                        aria-label="Seleccioná un día de los últimos 7 días"
                      >
                        {dailySeries.map((point, idx) => {
                          const isSelected = idx === safeSelectedIdx;
                          const heightPct =
                            point.minutes > 0
                              ? Math.max(14, Math.round((point.minutes / maxMin) * 100))
                              : 8;
                          const metGoal = point.minutes >= requiredMin;
                          const dayNum = getDayNumber(point.date);

                          return (
                            <button
                              key={point.date}
                              ref={(el) => {
                                barRefs.current[idx] = el;
                              }}
                              type="button"
                              onClick={() => {
                                if (focus) setCustomSelection({ forFocus: focus, idx });
                              }}
                              onKeyDown={(e) => handleBarKeyDown(e, idx)}
                              aria-pressed={isSelected}
                              aria-label={`${point.fullLabel} ${formatShortDate(point.date)}: ${point.minutes.toLocaleString('es-AR')} minutos${
                                metGoal ? ', objetivo cumplido' : ''
                              }`}
                              className={`group flex h-full cursor-pointer flex-col items-center justify-end gap-1.5 rounded-xl py-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                                isSelected
                                  ? 'bg-[var(--surface-inset)]'
                                  : 'hover:bg-[var(--surface-inset)]/50'
                              }`}
                            >
                              <div className="flex w-full flex-1 items-end justify-center">
                                <span
                                  className={`w-3 rounded-full transition-[height,background-color] duration-200 sm:w-3.5 ${
                                    isSelected
                                      ? 'bg-[var(--accent-fill)]'
                                      : metGoal
                                        ? 'bg-emerald-500/75 group-hover:bg-emerald-500'
                                        : point.minutes > 0
                                          ? 'bg-[var(--text-muted)]/40 group-hover:bg-[var(--text-muted)]/65'
                                          : 'bg-[var(--progress-track)]'
                                  }`}
                                  style={{ height: `${heightPct}%` }}
                                />
                              </div>

                              <div className="flex flex-col items-center leading-none">
                                <span
                                  className={`text-[11px] font-bold ${
                                    isSelected
                                      ? 'text-[var(--accent-text)]'
                                      : point.isToday
                                        ? 'text-[var(--text-primary)]'
                                        : 'text-[var(--text-muted)]'
                                  }`}
                                >
                                  {point.shortLabel}
                                </span>
                                <span className="mt-0.5 flex items-center gap-0.5 text-[9px] font-medium text-[var(--text-muted)] tabular-nums">
                                  {dayNum}
                                  {metGoal ? (
                                    <span
                                      className="h-1 w-1 rounded-full bg-emerald-500"
                                      aria-hidden="true"
                                    />
                                  ) : null}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Selected Day Breakdown */}
                  {activePoint ? (
                    <div className="border-t border-[var(--divider)] px-4 py-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="min-w-0 truncate text-sm font-bold text-[var(--text-primary)]">
                          {activePoint.fullLabel}, {formatShortDate(activePoint.date)}
                          {activePoint.isToday ? ' · Hoy' : ''}
                        </h3>

                        <span
                          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                            activeMetGoal
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : activePoint.minutes > 0
                                ? 'bg-[var(--surface-raised)] text-[var(--text-secondary)]'
                                : 'bg-[var(--surface-inset)] text-[var(--text-muted)]'
                          }`}
                        >
                          {activeMetGoal ? (
                            <>
                              <Check className="h-3 w-3" strokeWidth={2.5} aria-hidden="true" />
                              Cumplido
                            </>
                          ) : activePoint.minutes > 0 ? (
                            activePoint.isToday ? (
                              `Faltan ${activeRemainingMin.toLocaleString('es-AR')}m`
                            ) : (
                              `Faltaron ${activeRemainingMin.toLocaleString('es-AR')}m`
                            )
                          ) : (
                            'Sin actividad'
                          )}
                        </span>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-secondary)] tabular-nums">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                          <Clock className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                          {activePoint.minutes.toLocaleString('es-AR')} /{' '}
                          {requiredMin.toLocaleString('es-AR')} min
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Flame className="h-3.5 w-3.5 text-rose-500" aria-hidden="true" />
                          {Math.round(activePoint.calories).toLocaleString('es-AR')} kcal
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Activity className="h-3.5 w-3.5 text-sky-500" aria-hidden="true" />
                          {daySessionCount.toLocaleString('es-AR')}{' '}
                          {daySessionCount === 1 ? 'sesión' : 'sesiones'}
                        </span>
                      </div>

                      {/* Day Sessions List */}
                      <div className="mt-3">
                        {dayWorkouts.length > 0 ? (
                          <div className="divide-y divide-[var(--divider)] rounded-2xl bg-[var(--surface-inset)]/65">
                            {dayWorkouts.map((workout) => (
                              <WorkoutRow
                                key={workout.id}
                                workout={workout}
                                onSelect={onSelectWorkout}
                              />
                            ))}
                          </div>
                        ) : activePoint.minutes > 0 ? (
                          <p className="rounded-2xl bg-[var(--surface-inset)]/65 px-3.5 py-3 text-xs text-[var(--text-muted)]">
                            {activePoint.minutes.toLocaleString('es-AR')} min registrados este día
                            sin sesiones detalladas en el historial.
                          </p>
                        ) : (
                          <p className="rounded-2xl bg-[var(--surface-inset)]/65 px-3.5 py-3 text-xs text-[var(--text-muted)]">
                            {activePoint.isToday
                              ? `Todavía no registraste sesiones hoy. Sumá ${requiredMin.toLocaleString('es-AR')} min para cerrar el día.`
                              : 'No registraste entrenamientos este día.'}
                          </p>
                        )}
                      </div>
                    </div>
                  ) : null}
                </>
              )}
            </div>

            {/* Footer Action Row */}
            <div className="flex items-center gap-2.5 border-t border-[var(--divider)] px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:pb-3">
              <button
                type="button"
                onClick={onStartPrimary}
                className="inline-flex h-11 min-w-0 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-[var(--accent-fill)] px-4 text-sm font-bold text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-fill-hover)] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <Play className="h-4 w-4 shrink-0 fill-current" aria-hidden="true" />
                <span className="truncate">
                  {hasActiveWorkout ? 'Seguir sesión' : 'Entrenar ahora'}
                </span>
              </button>

              <button
                type="button"
                onClick={onOpenLogModal}
                className="inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-4 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-raised)] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <Plus className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                <span>Registrar</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body
  );
}
