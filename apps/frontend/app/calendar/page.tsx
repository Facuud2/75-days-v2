'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { format } from 'date-fns';
import { CalendarClock, CalendarDays, CalendarRange, Lock } from 'lucide-react';
import { useChallengeStore } from '@/store/useChallengeStore';
import type { DailyLog, PeriodGoalProgress } from '@/store/useChallengeStore';
import { useUIStore } from '@/store/useUIStore';
import { usePlan } from '@/hooks/usePlan';
import {
  getPlanLimit,
  isDateWithinHistoryWindow,
  PLAN_LABELS,
  requiredTierForHistoryDate,
} from '@/lib/plans/entitlements';
import {
  buildChallengeDays,
  getChallengeMonths,
  getChallengeSummary,
  getDayLabel,
  getDefaultSelectedDayNumber,
} from '@/lib/calendar/challengeDays';
import MonthCalendarCard, { type CalendarViewMode } from '@/components/calendar/MonthCalendarCard';
import SelectedDayPanel from '@/components/calendar/SelectedDayPanel';
import DayDetailsSheet from '@/components/calendar/DayDetailsSheet';
import { readDevDataset } from '@/components/dev/DevDatasetPicker';
import type { DevDataset } from '@/components/dev/DevDatasetPicker';

const DevDatasetPicker = dynamic(() => import('@/components/dev/DevDatasetPicker'), { ssr: false });

const IS_DEV_BUILD = process.env.NODE_ENV === 'development';
const DEMO_START_DATE = '2026-01-05';

function buildDevCalendar(
  dataset: DevDataset,
  startDate: string,
  logs: Record<string, DailyLog>,
): { startDate: string; logs: Record<string, DailyLog> } {
  if (dataset === 'demo' && startDate) return { startDate, logs };

  const effectiveStart = startDate || DEMO_START_DATE;
  if (dataset === 'demo') return { startDate: effectiveStart, logs };

  const realDays = buildChallengeDays(effectiveStart, logs);
  const logStatus = (day: (typeof realDays)[number]): DailyLog['status'] =>
    day.status === 'future' ? 'pending' : day.status === 'inactive' ? 'rest' : day.status;
  const goal = (title: string, completed = false, icon = 'droplet') => ({
    id: title,
    title,
    completed,
    icon,
  });

  const worstTitles = [
    'Beber 3,5 litros de agua antes de las 21:00 y registrar cada vaso en la aplicación',
    '<script>alert(1)</script>',
    '🦊 Meditar 10 minutos',
    'نور الهدى عبد الرحمن تسجيل البيانات',
  ];

  const nextLogs: Record<string, DailyLog> = {};
  realDays.forEach((day) => {
    if (dataset === 'empty') return;

    if (dataset === 'one') {
      nextLogs[day.date] = {
        date: day.date,
        goals: [goal('Lectura (10 págs)', true, 'book')],
        status: 'success',
      };
      return;
    }

    if (dataset === 'thousand') {
      nextLogs[day.date] = {
        date: day.date,
        status: logStatus(day),
        goals: Array.from({ length: 24 }, (_, index) =>
          goal(`Meta ${index + 1} del día ${day.dayNumber}`, index % 3 === 0),
        ),
        weight: day.dayNumber % 7 === 0 ? 1284.45 : undefined,
        notes: day.dayNumber % 5 === 0
          ? 'Nota con un texto bastante largo que debería truncarse sin empujar el resto de la fila de agenda'
          : undefined,
      };
      return;
    }

    nextLogs[day.date] = {
      date: day.date,
      status: logStatus(day),
      goals: worstTitles.map((title, index) => goal(title, index % 2 === 0)),
      weight: 1284.45,
      notes: "Seán O'Brien-Ó Súilleabháin · nota con diacríticos y longitud realista",
    };
  });

  return { startDate: effectiveStart, logs: nextLogs };
}

export default function CalendarView() {
  const {
    isActive,
    startDate,
    logs,
    periodGoals,
    currentDay,
    streak,
    fetchCurrentChallenge,
    checkDailyReset,
    isLoading,
  } = useChallengeStore();

  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');
  const [selectedDayOverride, setSelectedDayOverride] = useState<number | null>(null);
  const [activeMonthKeyOverride, setActiveMonthKeyOverride] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [devDataset, setDevDataset] = useState<DevDataset>(() => readDevDataset());
  const { tier: currentPlanTier, openUpgrade } = usePlan();
  const todayStr = format(new Date(), 'yyyy-MM-dd');

  useEffect(() => {
    void Promise.all([fetchCurrentChallenge(), checkDailyReset()]);
  }, [checkDailyReset, fetchCurrentChallenge]);

  const isDevDataset = IS_DEV_BUILD && devDataset !== 'demo';
  const { startDate: calendarStart, logs: calendarLogs } = useMemo(
    () => (IS_DEV_BUILD
      ? buildDevCalendar(devDataset, startDate ?? '', logs)
      : { startDate: startDate ?? '', logs }),
    [devDataset, startDate, logs],
  );

  const days = useMemo(
    () => (calendarStart ? buildChallengeDays(calendarStart, calendarLogs) : []),
    [calendarStart, calendarLogs],
  );
  const months = useMemo(() => getChallengeMonths(days), [days]);
  const summary = useMemo(() => getChallengeSummary(days), [days]);

  const defaultDayNumber = useMemo(
    () => getDefaultSelectedDayNumber(days, currentDay),
    [days, currentDay],
  );
  const selectedDayNumber = useMemo(() => {
    if (!days.length) return 1;
    const candidate = selectedDayOverride ?? defaultDayNumber;
    return Math.min(days.length, Math.max(1, candidate));
  }, [days.length, defaultDayNumber, selectedDayOverride]);

  const selectedDay = days[selectedDayNumber - 1];

  const activeMonth = useMemo(() => {
    if (!months.length) return null;
    if (activeMonthKeyOverride) {
      const found = months.find((m) => m.key === activeMonthKeyOverride);
      if (found) return found;
    }
    if (selectedDay) {
      const key = format(selectedDay.dateValue, 'yyyy-MM');
      const found = months.find((m) => m.key === key);
      if (found) return found;
    }
    return months[0];
  }, [activeMonthKeyOverride, months, selectedDay]);

  const activeDayNumber = currentDay || summary.finished || 1;
  const progress = Math.min(100, Math.round(((currentDay || summary.finished) / 75) * 100));
  const isSelectedDayHistoryLocked = Boolean(
    selectedDay && !isDateWithinHistoryWindow(selectedDay.date, currentPlanTier, todayStr)
  );
  const requiredHistoryTier = selectedDay
    ? requiredTierForHistoryDate(selectedDay.date, todayStr)
    : 'pro';
  const historyWindowLimit = getPlanLimit(currentPlanTier, 'historyWindowDays');
  const historyUpgradeReason = `Tu plan ${PLAN_LABELS[currentPlanTier]} muestra el detalle de los últimos ${historyWindowLimit} días. Cambiá a ${PLAN_LABELS[requiredHistoryTier]} para acceder a días anteriores.`;

  const selectDay = useCallback(
    (dayNumber: number) => {
      const bounded = Math.max(1, Math.min(days.length, dayNumber));
      setSelectedDayOverride(bounded);
      const target = days[bounded - 1];
      if (target) {
        setActiveMonthKeyOverride(format(target.dateValue, 'yyyy-MM'));
      }
    },
    [days],
  );

  const openSheetForDay = useCallback(
    (dayNumber: number) => {
      selectDay(dayNumber);
      setSheetOpen(true);
    },
    [selectDay],
  );

  const handleJumpToday = useCallback(() => {
    setViewMode('month');
    selectDay(defaultDayNumber);
    setSheetOpen(false);
  }, [defaultDayNumber, selectDay]);

  const handlePreviousDay = useCallback(() => {
    const prev = Math.max(1, selectedDayNumber - 1);
    openSheetForDay(prev);
  }, [openSheetForDay, selectedDayNumber]);

  const handleNextDay = useCallback(() => {
    const next = Math.min(days.length, selectedDayNumber + 1);
    openSheetForDay(next);
  }, [openSheetForDay, selectedDayNumber, days.length]);

  const devToggle = IS_DEV_BUILD ? (
    <DevDatasetPicker
      selected={devDataset}
      onSelect={setDevDataset}
      positionClassName="bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-6"
    />
  ) : null;

  if (isLoading && !days.length) return <><CalendarLoading />{devToggle}</>;
  if (!isDevDataset && (!isActive || !startDate)) return <><EmptyCalendar />{devToggle}</>;
  if (!calendarStart || !activeMonth || !selectedDay) return <><EmptyCalendar />{devToggle}</>;

  return (
    <div className="calendar-page mx-auto w-full max-w-5xl px-3 pb-[calc(4.75rem+env(safe-area-inset-bottom,0px))] pt-1.5 sm:px-4 sm:pt-6">
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {`Seleccionado: ${getDayLabel(selectedDay)}`}
      </div>

      <div className="space-y-2.5 lg:grid lg:grid-cols-[minmax(0,1.18fr)_minmax(340px,0.82fr)] lg:items-start lg:gap-6 lg:space-y-0">
        <MonthCalendarCard
          days={days}
          months={months}
          activeMonth={activeMonth}
          onChangeMonth={setActiveMonthKeyOverride}
          selectedDayNumber={selectedDayNumber}
          onSelectDay={openSheetForDay}
          viewMode={viewMode}
          onChangeViewMode={setViewMode}
          onJumpToday={handleJumpToday}
          streak={streak}
          currentDay={activeDayNumber}
          progress={progress}
          periodGoals={periodGoals}
        />

        {isSelectedDayHistoryLocked ? (
          <div className="relative overflow-hidden rounded-3xl" data-testid="calendar-history-locked">
            <div className="pointer-events-none select-none grayscale opacity-55" aria-hidden="true" inert>
              <SelectedDayPanel
                day={selectedDay}
                onPreviousDay={selectedDayNumber > 1 ? handlePreviousDay : undefined}
                onNextDay={selectedDayNumber < days.length ? handleNextDay : undefined}
              />
            </div>
            <div className="absolute inset-0 flex items-center justify-center bg-[var(--surface-card)]/40 p-4 backdrop-blur-[1px]">
              <button
                type="button"
                onClick={() => openUpgrade(historyUpgradeReason)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)]/95 px-4 py-2 text-xs font-semibold text-[var(--text-primary)] shadow-md transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <Lock size={14} className="shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
                <span>Disponible en {PLAN_LABELS[requiredHistoryTier]}</span>
              </button>
            </div>
          </div>
        ) : (
          <SelectedDayPanel
            day={selectedDay}
            onPreviousDay={selectedDayNumber > 1 ? handlePreviousDay : undefined}
            onNextDay={selectedDayNumber < days.length ? handleNextDay : undefined}
          />
        )}
      </div>

      {sheetOpen && selectedDay && (
        isSelectedDayHistoryLocked ? (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
            role="dialog"
            aria-modal="true"
            aria-label="Historial bloqueado por plan"
            onClick={() => setSheetOpen(false)}
          >
            <div
              className="w-full max-w-md rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xl"
              data-testid="calendar-sheet-history-locked"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-inset)] text-[var(--accent-text)]">
                  <Lock size={18} aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="text-base font-semibold text-[var(--text-primary)]">
                    {getDayLabel(selectedDay)}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                    {historyUpgradeReason}
                  </p>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSheetOpen(false)}
                  className="min-h-[44px] rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-semibold text-[var(--text-secondary)]"
                >
                  Cerrar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSheetOpen(false);
                    openUpgrade(historyUpgradeReason);
                  }}
                  className="min-h-[44px] rounded-xl bg-[var(--accent-fill)] px-4 py-2 text-xs font-semibold text-[var(--on-accent)]"
                >
                  Ver plan {PLAN_LABELS[requiredHistoryTier]}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <DayDetailsSheet
            day={selectedDay}
            onClose={() => setSheetOpen(false)}
            onPrevious={selectedDay.dayNumber > 1 ? () => openSheetForDay(selectedDay.dayNumber - 1) : undefined}
            onNext={selectedDay.dayNumber < days.length ? () => openSheetForDay(selectedDay.dayNumber + 1) : undefined}
          />
        )
      )}

      {periodGoals && periodGoals.length > 0 && (
        <div className="mt-5">
          <PeriodComplianceSummary
            periodGoals={periodGoals}
            currentDay={currentDay || 1}
          />
        </div>
      )}

      {devToggle}
    </div>
  );
}

function PeriodComplianceSummary({
  periodGoals,
  currentDay,
}: {
  periodGoals: PeriodGoalProgress[];
  currentDay: number;
}) {
  const currentWeek = Math.floor((Math.max(1, currentDay) - 1) / 7) + 1;
  const currentMonth = Math.floor((Math.max(1, currentDay) - 1) / 30) + 1;

  const weeklyByPeriod = useMemo(() => {
    const map = new Map<number, PeriodGoalProgress[]>();
    for (const pg of periodGoals) {
      if (pg.cadence !== 'weekly') continue;
      const list = map.get(pg.periodNumber) ?? [];
      list.push(pg);
      map.set(pg.periodNumber, list);
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [periodGoals]);

  const monthlyByPeriod = useMemo(() => {
    const map = new Map<number, PeriodGoalProgress[]>();
    for (const pg of periodGoals) {
      if (pg.cadence !== 'monthly') continue;
      const list = map.get(pg.periodNumber) ?? [];
      list.push(pg);
      map.set(pg.periodNumber, list);
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [periodGoals]);

  if (weeklyByPeriod.length === 0 && monthlyByPeriod.length === 0) return null;

  return (
    <section
      aria-label="Cumplimiento por semana y mes"
      className="space-y-4 rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 sm:p-5"
    >
      {weeklyByPeriod.length > 0 && (
        <div className="space-y-2.5">
          <h3 className="flex items-center gap-1.5 text-[13px] font-semibold tracking-[0.02em] text-[var(--text-muted)]">
            <CalendarRange size={14} aria-hidden="true" /> Cumplimiento por semana
          </h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-6">
            {weeklyByPeriod.map(([weekNum, goals]) => {
              const done = goals.filter((g) => g.status === 'success').length;
              const hasFail = goals.some((g) => g.status === 'fail');
              const allDone = goals.length > 0 && done === goals.length;
              const isCurrent = weekNum === currentWeek;
              const badgeStyle = allDone
                ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : hasFail
                  ? 'border-rose-500/35 bg-rose-500/15 text-rose-700 dark:text-rose-300'
                  : 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-200';
              return (
                <div
                  key={`week-${weekNum}`}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold tabular-nums ${badgeStyle} ${isCurrent ? 'ring-1 ring-[var(--border-subtle)]' : ''}`}
                >
                  <span>Sem {weekNum}</span>
                  <span>
                    {done}/{goals.length}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {monthlyByPeriod.length > 0 && (
        <div className="space-y-2.5">
          <h3 className="flex items-center gap-1.5 text-[13px] font-semibold tracking-[0.02em] text-[var(--text-muted)]">
            <CalendarClock size={14} aria-hidden="true" /> Cumplimiento por mes
          </h3>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {monthlyByPeriod.map(([monthNum, goals]) => {
              const done = goals.filter((g) => g.status === 'success').length;
              const hasFail = goals.some((g) => g.status === 'fail');
              const allDone = goals.length > 0 && done === goals.length;
              const isCurrent = monthNum === currentMonth;
              const dayRange =
                monthNum === 1
                  ? 'Días 1–30'
                  : monthNum === 2
                    ? 'Días 31–60'
                    : 'Días 61–75';
              const cardStyle = allDone
                ? 'border-emerald-500/35 bg-emerald-500/10'
                : hasFail
                  ? 'border-rose-500/35 bg-rose-500/10'
                  : 'border-teal-500/30 bg-teal-500/10';
              return (
                <div
                  key={`month-${monthNum}`}
                  className={`space-y-2 rounded-2xl border p-3 ${cardStyle} ${isCurrent ? 'ring-1 ring-[var(--border-subtle)]' : ''}`}
                >
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-[var(--text-primary)]">
                      Mes {monthNum}{' '}
                      <span className="font-normal text-[var(--text-muted)]">({dayRange})</span>
                    </span>
                    <span className="tabular-nums text-teal-700 dark:text-teal-200">
                      {done}/{goals.length}
                    </span>
                  </div>
                  <ul className="space-y-1">
                    {goals.map((g) => (
                      <li
                        key={g.id}
                        className="flex items-center justify-between gap-2 text-[11px] tabular-nums text-[var(--text-secondary)]"
                      >
                        <span className="truncate">{g.title}</span>
                        <span className="shrink-0 font-semibold">
                          {g.currentValue}/{g.targetValue}
                          {g.targetUnit ? ` ${g.targetUnit}` : ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}

function EmptyCalendar() {
  const openPlansModal = useUIStore((state) => state.openPlansModal);
  return (
    <div className="calendar-page calendar-empty">
      <CalendarDays size={32} aria-hidden="true" />
      <h1>Tu calendario empieza con un reto</h1>
      <p>Elige un plan para ver tus 75 días y empezar a construir tu racha.</p>
      <button type="button" onClick={openPlansModal}>
        Elegir un plan
      </button>
    </div>
  );
}

function CalendarLoading() {
  return (
    <div className="calendar-page mx-auto w-full max-w-5xl px-3 pt-4 sm:px-4 sm:pt-6" aria-busy="true">
      <div className="space-y-4 lg:grid lg:grid-cols-[minmax(0,1.18fr)_minmax(340px,0.82fr)] lg:gap-6 lg:space-y-0">
        <div className="calendar-skeleton" style={{ minHeight: '380px' }} />
        <div className="calendar-skeleton" style={{ minHeight: '320px' }} />
      </div>
      <span className="sr-only">Cargando calendario…</span>
    </div>
  );
}
