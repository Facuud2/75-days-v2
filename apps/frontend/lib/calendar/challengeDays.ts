import { addDays, differenceInCalendarDays, endOfMonth, endOfWeek, format, isSameDay, startOfMonth, startOfWeek } from 'date-fns';
import { parseLocalDate } from '@/lib/utils/date';
import { es } from 'date-fns/locale';
import type { DailyLog } from '@/store/useChallengeStore';

export type ChallengeDayStatus = DailyLog['status'] | 'future' | 'inactive';

export interface ChallengeDay {
  dayNumber: number;
  date: string;
  dateValue: Date;
  status: ChallengeDayStatus;
  log?: DailyLog;
  isToday: boolean;
  completedGoals: number;
  totalGoals: number;
  weekNumber: number;
}

export function buildChallengeDays(
  startDate: string,
  logs: Record<string, DailyLog>,
  today = new Date(),
  length = 75,
): ChallengeDay[] {
  const start = parseLocalDate(startDate);
  const todayDate = new Date(today);
  todayDate.setHours(0, 0, 0, 0);

  return Array.from({ length }, (_, index) => {
    const dateValue = addDays(start, index);
    const date = format(dateValue, 'yyyy-MM-dd');
    const log = logs[date];
    const status: ChallengeDayStatus = log?.status
      ?? (differenceInCalendarDays(todayDate, dateValue) > 0 ? 'fail' : 'future');
    const goals = log?.goals ?? [];

    return {
      dayNumber: index + 1,
      date,
      dateValue,
      status,
      log,
      isToday: isSameDay(dateValue, todayDate),
      completedGoals: goals.filter((goal) => goal.completed).length,
      totalGoals: goals.length,
      weekNumber: Math.floor(index / 7) + 1,
    };
  });
}

export type ChallengeWeek = ChallengeDay[];

/** Agrupa los días en semanas de 7, conservando el número de semana del modelo. */
export function groupChallengeWeeks(days: ChallengeDay[], size = 7): ChallengeWeek[] {
  const weeks: ChallengeWeek[] = [];
  for (let index = 0; index < days.length; index += size) {
    const week = days.slice(index, index + size);
    if (week.length) weeks.push(week);
  }
  return weeks;
}

/**
 * Semana que conviene mostrar al abrir la agenda: la actual y, si el reto no
 * está en curso, la primera.
 */
export function getDefaultWeekIndex(weeks: ChallengeWeek[], currentDay?: number | null): number {
  const current = getCurrentWeekIndex(weeks, currentDay);
  return current >= 0 ? current : 0;
}

/**
 * Índice de la semana "actual": la que contiene el día en curso del reto. Manda
 * `currentDay` (el día que el reto considera hoy) y, si no llega, el día con
 * `isToday`. Devuelve -1 cuando el reto no está en curso o `currentDay` cae
 * fuera de los días disponibles.
 */
export function getCurrentWeekIndex(weeks: ChallengeWeek[], currentDay?: number | null): number {
  if (currentDay && currentDay >= 1) {
    const index = weeks.findIndex((week) => week.some((day) => day.dayNumber === currentDay));
    if (index >= 0) return index;
  }
  return weeks.findIndex((week) => week.some((day) => day.isToday));
}

export function getChallengeSummary(days: ChallengeDay[]) {
  return days.reduce(
    (summary, day) => {
      if (day.status === 'success') summary.completed += 1;
      if (day.status === 'fail') summary.failed += 1;
      if (day.status === 'rest') summary.rest += 1;
      if (day.status === 'pending') summary.pending += 1;
      if (day.status === 'success' || day.status === 'rest') summary.finished += 1;
      return summary;
    },
    { completed: 0, failed: 0, rest: 0, pending: 0, finished: 0 },
  );
}

export function getDayLabel(day: ChallengeDay): string {
  const status = {
    success: 'completado',
    fail: 'no cumplido',
    rest: 'descanso',
    pending: 'pendiente',
    future: 'futuro',
    inactive: 'fuera del reto',
  }[day.status];
  const goals = day.totalGoals ? `, ${day.completedGoals} de ${day.totalGoals} metas` : '';
  return `Día ${day.dayNumber}, ${format(day.dateValue, "d 'de' MMMM", { locale: es })}: ${status}${goals}`;
}

export interface CalendarMonth {
  year: number;
  month: number; // 0-indexed (0 = Jan, 11 = Dec)
  key: string; // yyyy-MM
  label: string;
}

export interface MonthGridCell {
  key: string;
  date: Date;
  dayOfMonth: number;
  isCurrentMonth: boolean;
  challengeDay?: ChallengeDay;
}

function capitalize(value: string): string {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

/** Devuelve los meses únicos cubiertos por los días del reto en orden cronológico. */
export function getChallengeMonths(days: ChallengeDay[]): CalendarMonth[] {
  const seen = new Set<string>();
  const months: CalendarMonth[] = [];

  for (const day of days) {
    const key = format(day.dateValue, 'yyyy-MM');
    if (seen.has(key)) continue;
    seen.add(key);
    months.push({
      year: day.dateValue.getFullYear(),
      month: day.dateValue.getMonth(),
      key,
      label: capitalize(format(day.dateValue, 'MMMM yyyy', { locale: es })),
    });
  }

  return months;
}

/** Construye una grilla mensual (lunes a domingo) vinculando los días del reto. */
export function buildMonthGrid(
  year: number,
  month: number,
  days: ChallengeDay[],
): MonthGridCell[] {
  const byDate = new Map<string, ChallengeDay>();
  for (const day of days) {
    byDate.set(day.date, day);
  }

  const monthStart = startOfMonth(new Date(year, month, 1));
  const monthEnd = endOfMonth(monthStart);
  const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
  const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });

  const cells: MonthGridCell[] = [];
  let cursor = gridStart;

  while (cursor <= gridEnd) {
    const key = format(cursor, 'yyyy-MM-dd');
    cells.push({
      key,
      date: cursor,
      dayOfMonth: cursor.getDate(),
      isCurrentMonth: cursor.getMonth() === month && cursor.getFullYear() === year,
      challengeDay: byDate.get(key),
    });
    cursor = addDays(cursor, 1);
  }

  return cells;
}

/** Día seleccionado por defecto al abrir el calendario: hoy, o currentDay acotado. */
export function getDefaultSelectedDayNumber(
  days: ChallengeDay[],
  currentDay?: number | null,
): number {
  if (!days.length) return 1;
  const today = days.find((d) => d.isToday);
  if (today) return today.dayNumber;
  if (currentDay && currentDay >= 1) {
    return Math.min(days.length, Math.max(1, currentDay));
  }
  return days[0].dayNumber;
}
