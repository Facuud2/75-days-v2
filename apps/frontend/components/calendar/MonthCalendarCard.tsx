'use client';

import { useMemo, useRef, useState } from 'react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { CalendarRange, ChevronLeft, ChevronRight, Flame } from 'lucide-react';
import type { CalendarMonth, ChallengeDay } from '@/lib/calendar/challengeDays';
import {
  buildMonthGrid,
  getCurrentWeekIndex,
  getDayLabel,
  getDefaultWeekIndex,
  groupChallengeWeeks,
} from '@/lib/calendar/challengeDays';
import type { PeriodGoalProgress } from '@/store/useChallengeStore';
import ChallengeOverviewGrid from '@/components/calendar/ChallengeOverviewGrid';

export type CalendarViewMode = 'month' | 'week' | 'overview';

const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'] as const;

const DOT_COLOR_BY_STATUS: Record<ChallengeDay['status'], string | null> = {
  success: 'bg-[var(--status-success)]',
  fail: 'bg-[var(--status-danger)]',
  rest: 'bg-[var(--status-info)]',
  pending: 'bg-[var(--status-warning)]',
  future: null,
  inactive: null,
};

export default function MonthCalendarCard({
  days,
  months,
  activeMonth,
  onChangeMonth,
  selectedDayNumber,
  onSelectDay,
  viewMode,
  onChangeViewMode,
  onJumpToday,
  streak,
  currentDay,
  progress,
  periodGoals,
}: {
  days: ChallengeDay[];
  months: CalendarMonth[];
  activeMonth: CalendarMonth;
  onChangeMonth: (monthKey: string) => void;
  selectedDayNumber: number;
  onSelectDay: (dayNumber: number) => void;
  viewMode: CalendarViewMode;
  onChangeViewMode: (mode: CalendarViewMode) => void;
  onJumpToday: () => void;
  streak: number;
  currentDay: number;
  progress: number;
  periodGoals?: PeriodGoalProgress[];
}) {
  const dayRefs = useRef<Record<number, HTMLButtonElement | null>>({});

  const monthIndex = months.findIndex((m) => m.key === activeMonth.key);
  const canPrevMonth = monthIndex > 0;
  const canNextMonth = monthIndex >= 0 && monthIndex < months.length - 1;

  const monthCells = useMemo(
    () => buildMonthGrid(activeMonth.year, activeMonth.month, days),
    [activeMonth.year, activeMonth.month, days],
  );

  const weeks = useMemo(() => groupChallengeWeeks(days), [days]);
  const currentWeekIndex = useMemo(() => getCurrentWeekIndex(weeks, currentDay), [weeks, currentDay]);
  const [weekIndex, setWeekIndex] = useState(() => getDefaultWeekIndex(weeks, currentDay));
  const activeWeekIndex = Math.min(weekIndex, Math.max(0, weeks.length - 1));
  const activeWeek = weeks[activeWeekIndex] ?? [];
  const activeWeekNumber = activeWeek[0]?.weekNumber ?? activeWeekIndex + 1;
  const weekGoals = useMemo(
    () => (periodGoals || []).filter((pg) => pg.cadence === 'weekly' && pg.periodNumber === activeWeekNumber),
    [periodGoals, activeWeekNumber],
  );

  const moveFocus = (targetDay: number) => {
    const bounded = Math.max(1, Math.min(days.length, targetDay));
    onSelectDay(bounded);
    requestAnimationFrame(() => dayRefs.current[bounded]?.focus());
  };

  return (
    <section
      aria-label="Calendario mensual del reto"
      className="rounded-[22px] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3.5 sm:p-5"
    >
      {/* Cabecera compacta sin truncados */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="whitespace-nowrap text-[19px] font-bold tracking-[-0.02em] text-[var(--text-primary)] sm:text-xl">
            {viewMode === 'overview' ? 'Mapa de 75 días' : activeMonth.label}
          </h1>
          <p className="mt-0.5 text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
            Día {currentDay} de 75 · {progress}%
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <div
            className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-fill)]/15 px-2.5 py-1 text-[11px] font-bold tabular-nums text-[var(--accent-text)]"
            aria-label={`Racha actual: ${streak} días`}
          >
            <Flame size={12} aria-hidden="true" />
            <span>{streak}</span>
          </div>

          {viewMode === 'month' && months.length > 1 && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={!canPrevMonth}
                onClick={() => canPrevMonth && onChangeMonth(months[monthIndex - 1].key)}
                aria-label="Mes anterior"
                className="grid h-7 w-7 cursor-pointer place-items-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-inset)] text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-raised)] disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
              >
                <ChevronLeft size={14} aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={!canNextMonth}
                onClick={() => canNextMonth && onChangeMonth(months[monthIndex + 1].key)}
                aria-label="Mes siguiente"
                className="grid h-7 w-7 cursor-pointer place-items-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-inset)] text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-raised)] disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
              >
                <ChevronRight size={14} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Saltos rápidos compactos */}
      <div className="mt-2.5 mb-2.5 flex flex-wrap items-center gap-1.5" role="group" aria-label="Modos de calendario">
        <button
          type="button"
          onClick={onJumpToday}
          aria-pressed={viewMode === 'month'}
          className={`cursor-pointer rounded-full px-3 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] ${
            viewMode === 'month'
              ? 'bg-[var(--text-primary)] text-[var(--surface-page)]'
              : 'border border-[var(--border-subtle)] bg-[var(--surface-inset)] text-[var(--text-secondary)] hover:bg-[var(--surface-raised)]'
          }`}
        >
          Hoy
        </button>
        <button
          type="button"
          onClick={() => onChangeViewMode(viewMode === 'week' ? 'month' : 'week')}
          aria-pressed={viewMode === 'week'}
          className={`cursor-pointer rounded-full px-3 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] ${
            viewMode === 'week'
              ? 'bg-[var(--text-primary)] text-[var(--surface-page)]'
              : 'border border-[var(--border-subtle)] bg-[var(--surface-inset)] text-[var(--text-secondary)] hover:bg-[var(--surface-raised)]'
          }`}
        >
          Semana
        </button>
        <button
          type="button"
          onClick={() => onChangeViewMode(viewMode === 'overview' ? 'month' : 'overview')}
          aria-pressed={viewMode === 'overview'}
          className={`cursor-pointer rounded-full px-3 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] ${
            viewMode === 'overview'
              ? 'bg-[var(--text-primary)] text-[var(--surface-page)]'
              : 'border border-[var(--border-subtle)] bg-[var(--surface-inset)] text-[var(--text-secondary)] hover:bg-[var(--surface-raised)]'
          }`}
        >
          75 días
        </button>
      </div>

      {/* Grilla compacta */}
      {viewMode === 'month' && (
        <div>
          <div className="mb-1 grid grid-cols-7 text-center text-[10px] font-semibold text-[var(--text-muted)]" aria-hidden="true">
            {WEEKDAYS.map((wd, idx) => (
              <span key={`${wd}-${idx}`}>{wd}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-y-0.5">
            {monthCells.map((cell) => {
              const day = cell.challengeDay;
              if (!day) {
                return (
                  <div
                    key={cell.key}
                    aria-hidden="true"
                    className="flex h-9 flex-col items-center justify-center text-xs font-medium tabular-nums text-[var(--text-muted)] opacity-30"
                  >
                    <span>{cell.dayOfMonth}</span>
                  </div>
                );
              }

              const isSelected = day.dayNumber === selectedDayNumber;
              const dotClass = DOT_COLOR_BY_STATUS[day.status];

              return (
                <button
                  key={cell.key}
                  type="button"
                  ref={(el) => {
                    dayRefs.current[day.dayNumber] = el;
                  }}
                  data-testid={`challenge-day-${day.dayNumber}`}
                  aria-label={getDayLabel(day)}
                  aria-pressed={isSelected}
                  aria-current={day.isToday ? 'date' : undefined}
                  onClick={() => onSelectDay(day.dayNumber)}
                  onKeyDown={(event) => {
                    if (event.key === 'ArrowRight') {
                      event.preventDefault();
                      moveFocus(day.dayNumber + 1);
                    } else if (event.key === 'ArrowLeft') {
                      event.preventDefault();
                      moveFocus(day.dayNumber - 1);
                    } else if (event.key === 'ArrowDown') {
                      event.preventDefault();
                      moveFocus(day.dayNumber + 7);
                    } else if (event.key === 'ArrowUp') {
                      event.preventDefault();
                      moveFocus(day.dayNumber - 7);
                    } else if (event.key === 'Home') {
                      event.preventDefault();
                      moveFocus(1);
                    } else if (event.key === 'End') {
                      event.preventDefault();
                      moveFocus(days.length);
                    }
                  }}
                  className={`calendar-day group flex h-9 w-full cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] ${
                    cell.isCurrentMonth ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)] opacity-60'
                  }`}
                >
                  <span
                    className={`flex h-7 w-7 items-center justify-center rounded-full text-[13px] font-medium tabular-nums transition-colors ${
                      isSelected
                        ? 'bg-[var(--accent-fill)] font-bold text-[var(--on-accent)] shadow-sm'
                        : day.isToday
                          ? 'font-bold text-[var(--accent-text)] ring-1.5 ring-[var(--accent-text)]'
                          : 'group-hover:bg-[var(--surface-inset)]'
                    }`}
                  >
                    {cell.dayOfMonth}
                  </span>
                  <span className="flex h-1 items-center justify-center" aria-hidden="true">
                    {dotClass ? <span className={`h-1 w-1 rounded-full ${dotClass}`} /> : null}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {viewMode === 'week' && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-2.5 py-1.5">
            <button
              type="button"
              disabled={activeWeekIndex <= 0}
              onClick={() => setWeekIndex(Math.max(0, activeWeekIndex - 1))}
              aria-label="Semana anterior"
              className="grid h-7 w-7 cursor-pointer place-items-center rounded-full text-[var(--text-primary)] hover:bg-[var(--surface-raised)] disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ChevronLeft size={15} aria-hidden="true" />
            </button>
            <div className="text-center">
              <p className="text-xs font-bold text-[var(--text-primary)]">
                Semana {activeWeekNumber} de {weeks.length}
                {activeWeekIndex === currentWeekIndex ? ' · Actual' : ''}
              </p>
              {activeWeek.length > 0 && (
                <p className="text-[11px] capitalize text-[var(--text-muted)]">
                  {format(activeWeek[0].dateValue, 'd MMM', { locale: es })} –{' '}
                  {format(activeWeek[activeWeek.length - 1].dateValue, 'd MMM', { locale: es })}
                </p>
              )}
            </div>
            <button
              type="button"
              disabled={activeWeekIndex >= weeks.length - 1}
              onClick={() => setWeekIndex(Math.min(weeks.length - 1, activeWeekIndex + 1))}
              aria-label="Semana siguiente"
              className="grid h-7 w-7 cursor-pointer place-items-center rounded-full text-[var(--text-primary)] hover:bg-[var(--surface-raised)] disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ChevronRight size={15} aria-hidden="true" />
            </button>
          </div>

          {weekGoals.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {weekGoals.map((wg) => (
                <span
                  key={wg.id}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-2.5 py-1 text-[11px] font-semibold tabular-nums text-[var(--text-secondary)]"
                >
                  <CalendarRange size={11} aria-hidden="true" />
                  {wg.title}: {wg.currentValue}/{wg.targetValue}
                  {wg.targetUnit ? ` ${wg.targetUnit}` : ''}
                </span>
              ))}
            </div>
          )}

          <div className="grid grid-cols-7 gap-1.5">
            {activeWeek.map((day) => {
              const isSelected = day.dayNumber === selectedDayNumber;
              const dotClass = DOT_COLOR_BY_STATUS[day.status];
              return (
                <button
                  key={day.dayNumber}
                  type="button"
                  data-testid={`challenge-day-${day.dayNumber}`}
                  aria-label={getDayLabel(day)}
                  aria-pressed={isSelected}
                  aria-current={day.isToday ? 'date' : undefined}
                  onClick={() => onSelectDay(day.dayNumber)}
                  className="calendar-day flex cursor-pointer flex-col items-center gap-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] py-2 transition-colors hover:bg-[var(--surface-raised)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                >
                  <span className="text-[10px] font-semibold uppercase text-[var(--text-muted)]">
                    {format(day.dateValue, 'EEEEE', { locale: es })}
                  </span>
                  <span
                    className={`flex h-7 w-7 items-center justify-center rounded-full text-[13px] font-bold tabular-nums ${
                      isSelected
                        ? 'bg-[var(--accent-fill)] text-[var(--on-accent)]'
                        : day.isToday
                          ? 'text-[var(--accent-text)] ring-1.5 ring-[var(--accent-text)]'
                          : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {day.dateValue.getDate()}
                  </span>
                  <span className="flex h-1 items-center justify-center" aria-hidden="true">
                    {dotClass ? <span className={`h-1 w-1 rounded-full ${dotClass}`} /> : null}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {viewMode === 'overview' && (
        <ChallengeOverviewGrid
          days={days}
          selectedDayNumber={selectedDayNumber}
          onSelectDay={onSelectDay}
        />
      )}
    </section>
  );
}
