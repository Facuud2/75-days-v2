export type FastingMode = 'countdown' | 'countup';
export type FastingStatus = 'active' | 'completed' | 'capped' | 'cancelled';

export const MAX_FASTING_HOURS = 48;
export const MAX_FASTING_MINUTES = 48 * 60; // 2880
export const MAX_FASTING_MS = MAX_FASTING_HOURS * 60 * 60 * 1000;
export const MIN_RECORDABLE_MINUTES = 15;
export const FASTING_PRESETS = [12, 14, 16, 18, 20, 24] as const;

export interface FastingSessionLike {
  id: string;
  date: string;
  mode: FastingMode | string;
  targetHours: number | null;
  startedAt: string | Date;
  endedAt: string | Date | null;
  durationMin: number | null;
  status: FastingStatus | string;
  linkedGoalId?: string | null;
}

export interface FastingPhaseInfo {
  index: 1 | 2 | 3 | 4 | 5;
  total: 5;
  label: string;
  detail: string;
  nextMilestoneHours: number | null;
}

export interface FastingClockState {
  elapsedMs: number;
  elapsedMinutes: number;
  remainingMs: number;
  overtimeMs: number;
  progressPct: number;
  isGoalMet: boolean;
  isCappedAt48h: boolean;
  formattedElapsed: string;
  formattedRemaining: string;
  formattedOvertime: string;
}

export interface Fasting7DayPoint {
  date: string;
  dayShort: string;
  hours: number;
  isToday: boolean;
}

export interface FastingWeekdayPoint {
  dayIndex: number; // 0 = Mon .. 6 = Sun
  label: string;
  count: number;
  avgHours: number;
}

export interface FastingStats {
  totalCompleted: number;
  totalHours: number;
  avgDurationHours: number;
  longestDurationHours: number;
  currentStreakDays: number;
  typicalStartTime: string | null;
  typicalEndTime: string | null;
  last7Days: Fasting7DayPoint[];
  weekdayBreakdown: FastingWeekdayPoint[];
}

const WEEKDAY_SHORT_MON_FIRST = ['L', 'M', 'X', 'J', 'V', 'S', 'D'] as const;
const WEEKDAY_SHORT_BY_JS_DAY = ['D', 'L', 'M', 'X', 'J', 'V', 'S'] as const;

export function formatClockHHMMSS(ms: number): string {
  const safeMs = Math.max(0, Math.floor(ms));
  const totalSeconds = Math.floor(safeMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
}

export function formatDurationShort(minutes: number): string {
  const safeMin = Math.max(0, Math.round(minutes));
  const h = Math.floor(safeMin / 60);
  const m = safeMin % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function getFastingPhase(elapsedMinutes: number): FastingPhaseInfo {
  const hours = Math.max(0, elapsedMinutes) / 60;
  if (hours < 4) {
    return {
      index: 1,
      total: 5,
      label: 'Digestión',
      detail: 'Tu cuerpo procesa la última comida.',
      nextMilestoneHours: 4,
    };
  }
  if (hours < 12) {
    return {
      index: 2,
      total: 5,
      label: 'Post-absorción',
      detail: 'Baja la insulina y se estabiliza la glucosa.',
      nextMilestoneHours: 12,
    };
  }
  if (hours < 16) {
    return {
      index: 3,
      total: 5,
      label: 'Quema de grasa',
      detail: 'Tu cuerpo empieza a usar reservas de grasa.',
      nextMilestoneHours: 16,
    };
  }
  if (hours < 24) {
    return {
      index: 4,
      total: 5,
      label: 'Cetosis ligera',
      detail: 'Mayor claridad mental y oxidación lipídica.',
      nextMilestoneHours: 24,
    };
  }
  return {
    index: 5,
    total: 5,
    label: 'Autofagia profunda',
    detail: 'Renovación celular activa (tope máximo 48h).',
    nextMilestoneHours: hours >= 48 ? null : 48,
  };
}

export function computeFastingClock(
  session: Pick<FastingSessionLike, 'startedAt' | 'mode' | 'targetHours'>,
  nowMs: number = Date.now()
): FastingClockState {
  const startMs = new Date(session.startedAt).getTime();
  const rawElapsed = Number.isFinite(startMs) ? Math.max(0, nowMs - startMs) : 0;
  const elapsedMs = Math.min(MAX_FASTING_MS, rawElapsed);
  const isCappedAt48h = rawElapsed >= MAX_FASTING_MS;
  const elapsedMinutes = Math.floor(elapsedMs / 60000);

  const isCountdown = session.mode === 'countdown' && typeof session.targetHours === 'number' && session.targetHours > 0;
  const targetMs = isCountdown
    ? Math.min(MAX_FASTING_HOURS, Math.max(1, session.targetHours!)) * 3600 * 1000
    : MAX_FASTING_MS;

  const remainingMs = isCountdown ? Math.max(0, targetMs - elapsedMs) : Math.max(0, MAX_FASTING_MS - elapsedMs);
  const overtimeMs = isCountdown ? Math.max(0, elapsedMs - targetMs) : 0;
  const isGoalMet = isCountdown ? elapsedMs >= targetMs : false;

  const progressPct = targetMs > 0
    ? Math.min(100, Math.max(0, Math.round((elapsedMs / targetMs) * 1000) / 10))
    : 0;

  return {
    elapsedMs,
    elapsedMinutes,
    remainingMs,
    overtimeMs,
    progressPct,
    isGoalMet,
    isCappedAt48h,
    formattedElapsed: formatClockHHMMSS(elapsedMs),
    formattedRemaining: formatClockHHMMSS(remainingMs),
    formattedOvertime: formatClockHHMMSS(overtimeMs),
  };
}

function parseYmd(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y || 2026, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

function formatYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function shiftYmd(dateStr: string, deltaDays: number): string {
  const dt = parseYmd(dateStr);
  dt.setDate(dt.getDate() + deltaDays);
  return formatYmd(dt);
}

/**
 * Circular mean of minutes-since-midnight (0..1439) so times around
 * midnight (e.g. 22:00 and 01:00) average cleanly instead of 11:30.
 */
function circularMeanTime(dates: Date[]): string | null {
  if (dates.length === 0) return null;
  let sinSum = 0;
  let cosSum = 0;
  for (const dt of dates) {
    const mins = dt.getHours() * 60 + dt.getMinutes();
    const angle = (mins / 1440) * 2 * Math.PI;
    sinSum += Math.sin(angle);
    cosSum += Math.cos(angle);
  }
  let meanAngle = Math.atan2(sinSum / dates.length, cosSum / dates.length);
  if (meanAngle < 0) meanAngle += 2 * Math.PI;
  const meanMinutes = Math.round((meanAngle / (2 * Math.PI)) * 1440) % 1440;
  const h = Math.floor(meanMinutes / 60);
  const m = meanMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function computeFastingStats(
  sessions: FastingSessionLike[],
  todayDate: string
): FastingStats {
  const finished = sessions.filter(
    (s) => (s.status === 'completed' || s.status === 'capped') && (s.durationMin ?? 0) > 0
  );

  const totalCompleted = finished.length;
  const totalMinutes = finished.reduce((acc, s) => acc + Math.min(MAX_FASTING_MINUTES, s.durationMin ?? 0), 0);
  const totalHours = Math.round((totalMinutes / 60) * 10) / 10;
  const avgDurationHours = totalCompleted > 0 ? Math.round((totalMinutes / totalCompleted / 60) * 10) / 10 : 0;
  const longestMinutes = finished.reduce((max, s) => Math.max(max, Math.min(MAX_FASTING_MINUTES, s.durationMin ?? 0)), 0);
  const longestDurationHours = Math.round((longestMinutes / 60) * 10) / 10;

  // Streak: consecutive days ending today or yesterday with at least 1 finished fast
  const datesWithFast = new Set(finished.map((s) => s.date));
  let currentStreakDays = 0;
  let cursor = datesWithFast.has(todayDate) ? todayDate : shiftYmd(todayDate, -1);
  while (datesWithFast.has(cursor)) {
    currentStreakDays += 1;
    cursor = shiftYmd(cursor, -1);
  }

  const startDates = finished
    .map((s) => new Date(s.startedAt))
    .filter((d) => !Number.isNaN(d.getTime()));
  const endDates = finished
    .map((s) => (s.endedAt ? new Date(s.endedAt) : null))
    .filter((d): d is Date => Boolean(d) && !Number.isNaN(d!.getTime()));

  const typicalStartTime = circularMeanTime(startDates);
  const typicalEndTime = circularMeanTime(endDates);

  // Hours by date for 7-day chart
  const hoursByDate = new Map<string, number>();
  for (const s of finished) {
    const prev = hoursByDate.get(s.date) ?? 0;
    hoursByDate.set(s.date, prev + Math.min(MAX_FASTING_MINUTES, s.durationMin ?? 0) / 60);
  }

  const last7Days: Fasting7DayPoint[] = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const dStr = shiftYmd(todayDate, -offset);
    const dt = parseYmd(dStr);
    last7Days.push({
      date: dStr,
      dayShort: WEEKDAY_SHORT_BY_JS_DAY[dt.getDay()],
      hours: Math.round((hoursByDate.get(dStr) ?? 0) * 10) / 10,
      isToday: dStr === todayDate,
    });
  }

  // Weekday breakdown (0 = Mon .. 6 = Sun)
  const weekdayBuckets = Array.from({ length: 7 }, () => ({ count: 0, minutes: 0 }));
  for (const s of finished) {
    const dt = parseYmd(s.date);
    const monFirstIdx = (dt.getDay() + 6) % 7;
    weekdayBuckets[monFirstIdx].count += 1;
    weekdayBuckets[monFirstIdx].minutes += Math.min(MAX_FASTING_MINUTES, s.durationMin ?? 0);
  }

  const weekdayBreakdown: FastingWeekdayPoint[] = weekdayBuckets.map((b, idx) => ({
    dayIndex: idx,
    label: WEEKDAY_SHORT_MON_FIRST[idx],
    count: b.count,
    avgHours: b.count > 0 ? Math.round((b.minutes / b.count / 60) * 10) / 10 : 0,
  }));

  return {
    totalCompleted,
    totalHours,
    avgDurationHours,
    longestDurationHours,
    currentStreakDays,
    typicalStartTime,
    typicalEndTime,
    last7Days,
    weekdayBreakdown,
  };
}
