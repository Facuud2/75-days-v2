import { addDays, format } from 'date-fns';
import { es } from 'date-fns/locale';
import type { DailyLog, Goal, PeriodGoalProgress } from '@/store/useChallengeStore';
import type { DailyStats, FastingSession } from '@/lib/api/health';
import { difficultyLabel, getInitial, getNameHandle } from '@/lib/utils/display';
import { parseLocalDate } from '@/lib/utils/date';

export type ShareCardKind = 'daily' | 'weekly' | 'challenge' | 'profile';
export type ShareCardFormat = 'story' | 'post';
export type ShareCardTheme = 'dark' | 'light';

export interface ShareWorkoutInput {
  date?: string;
  sport?: string;
  durationMin?: number;
  caloriesBurned?: number;
  distanceKm?: number | null;
}

export interface DailyWorkoutSummary {
  totalMinutes: number;
  sessionsCount: number;
  caloriesBurned: number;
  primarySportLabel: string | null;
  distanceKm: number | null;
}

export interface DailyNutritionSummary {
  caloriesConsumed: number;
  calorieGoal: number;
  proteinG: number;
  mealsCount: number;
}

export interface DailyFastingSummary {
  durationHours: number;
  targetHours: number | null;
  completed: boolean;
}

export interface DailyStepsSummary {
  steps: number;
  stepGoal: number;
  completed: boolean;
}

export interface ShareGamificationMeta {
  level: number;
  totalXp: number;
  xpProgressPercent: number;
  rankTitle: string | null;
  avatarFrame: ProfileAvatarFrame;
  cardFinish: ProfileCardFinish;
  levelTitle: string | null;
  featuredPins: ProfileAchievementPin[];
  unlockedAchievements?: number;
  totalAchievements?: number;
}

export interface DailyShareGoalItem {
  id: string;
  title: string;
  completed: boolean;
  progressText: string | null;
  progressRatio: number | null;
}

export interface DailyRecentDay {
  dayNumber: number;
  weekdayLabel: string;
  status: ChallengeGridStatus;
  isTargetDay: boolean;
}

export interface DailySharePayload {
  date: string;
  formattedDate: string;
  dayNumber: number;
  totalDays: number;
  challengeProgressPercent: number;
  difficultyLabel: string;
  streak: number;
  completedCount: number;
  totalCount: number;
  remainingCount: number;
  progressPercent: number;
  isComplete: boolean;
  statusLabel: string;
  items: DailyShareGoalItem[];
  recentDays: DailyRecentDay[];
  recentDaysLabel: string;
  recentCompletedCount: number;
  handle: string | null;
  workoutSummary: DailyWorkoutSummary | null;
  nutritionSummary: DailyNutritionSummary | null;
  fastingSummary: DailyFastingSummary | null;
  stepsSummary: DailyStepsSummary | null;
  weightKg: number | null;
  activeModulesCount: number;
  gamification?: ShareGamificationMeta | null;
}

export type ChallengeGridStatus = 'success' | 'fail' | 'rest' | 'pending' | 'current' | 'future';

export interface WeeklyShareDayItem {
  dayNumber: number;
  date: string | null;
  weekdayLabel: string;
  status: ChallengeGridStatus;
  workoutMinutes: number;
  caloriesBurned: number;
  goalsCompleted: number;
  goalsTotal: number;
  isTargetDay: boolean;
}

export interface WeeklySharePayload {
  weekNumber: number;
  maxWeekNumber: number;
  isCurrentWeek: boolean;
  weekDateKeys: string[];
  dateRangeLabel: string;
  elapsedDaysCount: number;
  completedDaysCount: number;
  consistencyPercent: number;
  statusLabel: string;
  difficultyLabel: string;
  streak: number;
  days: WeeklyShareDayItem[];
  workoutSummary: {
    totalMinutes: number;
    sessionsCount: number;
    caloriesBurned: number;
  } | null;
  weeklyGoals: {
    completed: number;
    total: number;
    items: Array<{ title: string; completed: boolean }>;
  } | null;
  nutritionSummary: {
    avgCalories: number;
    avgProteinG: number;
    loggedDays: number;
  } | null;
  fastingSummary: {
    avgHours: number;
    completedCount: number;
  } | null;
  stepsSummary: {
    totalSteps: number;
    avgSteps: number;
    loggedDays: number;
  } | null;
  handle: string | null;
  gamification?: ShareGamificationMeta | null;
}

export interface ChallengeSharePayload {
  currentDay: number;
  totalDays: number;
  progressPercent: number;
  consistencyPercent: number;
  difficultyLabel: string;
  outcome: 'active' | 'completed' | 'failed';
  statusBadgeLabel: string;
  challengeLabel?: string | null;
  streak: number;
  completedDaysCount: number;
  points: number;
  totalWorkoutMinutes: number;
  totalWorkoutsCount: number;
  totalSteps: number;
  weightDeltaKg: number | null;
  unlockedAchievementsCount: number | null;
  weeklySummary: { completed: number; total: number } | null;
  monthlySummary: { completed: number; total: number } | null;
  dayGrid: ChallengeGridStatus[];
  handle: string | null;
  gamification?: ShareGamificationMeta | null;
}

import type { ProfileAvatarFrame, ProfileCardFinish } from './cosmeticsCatalog';
export type { ProfileAvatarFrame, ProfileCardFinish };

export interface ProfileAchievementPin {
  label: string;
  tone: 'emerald' | 'amber' | 'rose';
}

export interface ProfileCosmeticsConfig {
  avatarFrame: ProfileAvatarFrame;
  cardFinish: ProfileCardFinish;
  levelTitle: string | null;
  featuredPins: ProfileAchievementPin[];
}

export interface ProfileSharePayload {
  name: string;
  handle: string | null;
  initial: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
  quote: string | null;
  level: number;
  totalXp: number;
  xpProgressPercent: number;
  rankTitle: string | null;
  memberSince: string | null;
  streak: number;
  challengesCompleted: number;
  points: number;
  currentDay: number;
  totalDays: number;
  isChallengeActive: boolean;
  difficultyLabel: string;
  unlockedAchievements: number;
  totalAchievements: number;
  dayGrid: ChallengeGridStatus[];
  cosmetics: ProfileCosmeticsConfig;
}

function formatGoalProgressText(goal: Goal): string | null {
  if (goal.measurementType !== 'count' && goal.measurementType !== 'numeric') {
    return null;
  }
  const target = typeof goal.targetValue === 'number' && goal.targetValue > 0 ? goal.targetValue : null;
  if (target === null) return null;
  const current = typeof goal.currentValue === 'number' && goal.currentValue >= 0 ? goal.currentValue : 0;
  const unit = goal.targetUnit ? ` ${goal.targetUnit}` : '';
  return `${current}/${target}${unit}`;
}

function safeFormatDate(dateStr: string): string {
  try {
    const parsed = parseLocalDate(dateStr);
    if (Number.isNaN(parsed.getTime())) return dateStr;
    return format(parsed, "d 'de' MMM, yyyy", { locale: es });
  } catch {
    return dateStr;
  }
}

function formatGoalProgressRatio(goal: Goal): number | null {
  if (goal.measurementType !== 'count' && goal.measurementType !== 'numeric') {
    return null;
  }
  const target = typeof goal.targetValue === 'number' && goal.targetValue > 0 ? goal.targetValue : null;
  if (target === null) return null;
  const current = typeof goal.currentValue === 'number' && goal.currentValue >= 0 ? goal.currentValue : 0;
  return Math.max(0, Math.min(1, current / target));
}

function safeFormatWeekday(date: Date): string {
  try {
    const raw = format(date, 'eee', { locale: es }).replace(/\.$/, '');
    return raw.charAt(0).toUpperCase() + raw.slice(1, 3);
  } catch {
    return 'Día';
  }
}

function buildRecentDaysWindow(params: {
  date: string;
  dayNumber: number;
  totalDays: number;
  isComplete: boolean;
  logs?: Record<string, DailyLog>;
}): {
  recentDays: DailyRecentDay[];
  recentDaysLabel: string;
  recentCompletedCount: number;
} {
  const { date, dayNumber, totalDays, isComplete, logs = {} } = params;
  const clampedDay = Math.max(1, Math.min(totalDays, dayNumber));
  const windowStart = clampedDay <= 7 ? 1 : clampedDay - 6;
  const windowEnd = Math.min(totalDays, windowStart + 6);
  const parsedTargetDate = parseLocalDate(date);
  const hasValidDate = !Number.isNaN(parsedTargetDate.getTime());

  const recentDays: DailyRecentDay[] = [];
  for (let d = windowStart; d <= windowEnd; d++) {
    const dayDate = hasValidDate ? addDays(parsedTargetDate, d - clampedDay) : null;
    const dateKey = dayDate ? format(dayDate, 'yyyy-MM-dd') : null;
    const weekdayLabel = dayDate ? safeFormatWeekday(dayDate) : `D${d}`;
    const isTargetDay = d === clampedDay;

    let status: ChallengeGridStatus;
    if (isTargetDay) {
      status = isComplete ? 'success' : 'current';
    } else if (d > clampedDay) {
      status = 'future';
    } else {
      const log = dateKey ? logs[dateKey] : undefined;
      if (log?.status === 'success') {
        status = 'success';
      } else if (log?.status === 'fail') {
        status = 'fail';
      } else if (log?.status === 'rest') {
        status = 'rest';
      } else {
        status = 'pending';
      }
    }

    recentDays.push({
      dayNumber: d,
      weekdayLabel,
      status,
      isTargetDay,
    });
  }

  const recentCompletedCount = recentDays.filter((d) => d.status === 'success').length;
  const recentDaysLabel = clampedDay <= 7 ? 'SEMANA 1' : 'ÚLTIMOS 7 DÍAS';

  return { recentDays, recentDaysLabel, recentCompletedCount };
}

const SPORT_LABELS: Record<string, string> = {
  strength: 'Fuerza',
  running: 'Running',
  cycling: 'Ciclismo',
  walking: 'Caminata',
  yoga: 'Yoga',
  swimming: 'Natación',
};

function mapSportLabel(sport?: string | null): string {
  if (!sport) return 'Entreno';
  return SPORT_LABELS[sport.toLowerCase()] ?? 'Entreno';
}

function normalizeDateKey(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (trimmed.length >= 10) return trimmed.slice(0, 10);
  return trimmed || null;
}

function normalizeFeaturedPins(rawPins?: ProfileAchievementPin[] | null): ProfileAchievementPin[] {
  if (!Array.isArray(rawPins)) return [];
  return rawPins
    .filter((p) => p && typeof p.label === 'string' && p.label.trim().length > 0)
    .slice(0, 3)
    .map((p) => ({ label: p.label.trim(), tone: p.tone }));
}

function normalizeGamificationMeta(
  raw?: Partial<ShareGamificationMeta> | null
): ShareGamificationMeta | null {
  if (!raw) return null;
  const level = Math.max(1, Math.floor(raw.level ?? 1));
  const totalXp = Math.max(0, Math.floor(raw.totalXp ?? 0));
  const xpProgressPercent = Math.min(100, Math.max(0, Math.round(raw.xpProgressPercent ?? 0)));
  return {
    level,
    totalXp,
    xpProgressPercent,
    rankTitle: raw.rankTitle?.trim() || null,
    avatarFrame: raw.avatarFrame ?? 'neon-ring',
    cardFinish: raw.cardFinish ?? 'matte',
    levelTitle: raw.levelTitle?.trim() || null,
    featuredPins: normalizeFeaturedPins(raw.featuredPins),
    unlockedAchievements:
      typeof raw.unlockedAchievements === 'number'
        ? Math.max(0, raw.unlockedAchievements)
        : undefined,
    totalAchievements:
      typeof raw.totalAchievements === 'number'
        ? Math.max(0, raw.totalAchievements)
        : undefined,
  };
}

export function buildDailySharePayload(params: {
  date: string;
  dayNumber: number;
  totalDays?: number;
  difficulty: string | null | undefined;
  goals: Goal[];
  streak: number;
  logs?: Record<string, DailyLog>;
  userName?: string | null;
  dailyStats?: DailyStats | null;
  workouts?: ShareWorkoutInput[];
  fastingSessions?: FastingSession[];
  steps?: number | null;
  stepGoal?: number | null;
  weightKg?: number | null;
  gamification?: Partial<ShareGamificationMeta> | null;
}): DailySharePayload {
  const totalDays = params.totalDays ?? 75;
  const goals = params.goals || [];
  const totalCount = goals.length;
  const completedCount = goals.filter((g) => Boolean(g.completed)).length;
  const remainingCount = Math.max(0, totalCount - completedCount);
  const progressPercent = totalCount === 0 ? 0 : Math.round((completedCount / totalCount) * 100);
  const isComplete = totalCount > 0 && completedCount === totalCount;
  const safeDayNumber = Math.max(1, params.dayNumber);
  const challengeProgressPercent = Math.min(100, Math.max(0, Math.round((safeDayNumber / totalDays) * 100)));

  let statusLabel = 'EN PROGRESO';
  if (totalCount === 0) {
    statusLabel = 'SIN TAREAS DIARIAS';
  } else if (isComplete) {
    statusLabel = 'DÍA COMPLETADO';
  } else if (completedCount === 0) {
    statusLabel = 'POR EMPEZAR';
  }

  const { recentDays, recentDaysLabel, recentCompletedCount } = buildRecentDaysWindow({
    date: params.date,
    dayNumber: safeDayNumber,
    totalDays,
    isComplete,
    logs: params.logs,
  });

  const rawHandle = getNameHandle(params.userName);

  const dayWorkouts = (params.workouts || []).filter((w) => {
    const key = normalizeDateKey(w.date);
    return !key || key === params.date;
  });
  const statsWorkoutMin = Math.max(0, Math.round(params.dailyStats?.totalWorkoutMin ?? 0));
  const statsWorkoutsCount = Math.max(0, params.dailyStats?.workoutsCount ?? 0);
  const statsBurned = Math.max(0, Math.round(params.dailyStats?.burned ?? 0));
  const listMinutes = dayWorkouts.reduce((acc, w) => acc + Math.max(0, Math.round(w.durationMin ?? 0)), 0);
  const listBurned = dayWorkouts.reduce((acc, w) => acc + Math.max(0, Math.round(w.caloriesBurned ?? 0)), 0);
  const totalMinutes = Math.max(statsWorkoutMin, listMinutes);
  const sessionsCount = Math.max(statsWorkoutsCount, dayWorkouts.length);
  const caloriesBurned = Math.max(statsBurned, listBurned);
  const totalDistance = dayWorkouts.reduce((acc, w) => acc + Math.max(0, w.distanceKm ?? 0), 0);

  const workoutSummary: DailyWorkoutSummary | null =
    totalMinutes > 0 || sessionsCount > 0 || caloriesBurned > 0
      ? {
          totalMinutes,
          sessionsCount: Math.max(1, sessionsCount),
          caloriesBurned,
          primarySportLabel: dayWorkouts[0]?.sport ? mapSportLabel(dayWorkouts[0].sport) : null,
          distanceKm: totalDistance > 0 ? Math.round(totalDistance * 10) / 10 : null,
        }
      : null;

  const consumed = Math.round(params.dailyStats?.consumed ?? 0);
  const mealsCount = params.dailyStats?.meals?.length ?? 0;
  const nutritionSummary: DailyNutritionSummary | null =
    consumed > 0 || mealsCount > 0
      ? {
          caloriesConsumed: Math.max(0, consumed),
          calorieGoal: Math.max(0, Math.round(params.dailyStats?.dailyGoal ?? 0)),
          proteinG: Math.max(0, Math.round(params.dailyStats?.macros?.proteinG ?? 0)),
          mealsCount,
        }
      : null;

  const allFasting = [
    ...(params.dailyStats?.fastingSessions || []),
    ...(params.fastingSessions || []),
  ].filter((f) => normalizeDateKey(f.date) === params.date && (f.durationMin ?? 0) > 0);
  const bestFasting = allFasting.reduce<FastingSession | null>(
    (best, cur) => (!best || (cur.durationMin ?? 0) > (best.durationMin ?? 0) ? cur : best),
    null
  );
  const fastingSummary: DailyFastingSummary | null =
    bestFasting && (bestFasting.durationMin ?? 0) > 0
      ? {
          durationHours: Math.round(((bestFasting.durationMin ?? 0) / 60) * 10) / 10,
          targetHours: bestFasting.targetHours ?? null,
          completed: bestFasting.status === 'completed',
        }
      : null;

  const rawSteps = Math.max(0, Math.round(params.steps ?? params.dailyStats?.steps ?? 0));
  const resolvedStepGoal = Math.max(0, Math.round(params.stepGoal ?? params.dailyStats?.stepGoal ?? 10000));
  const stepsSummary: DailyStepsSummary | null =
    rawSteps > 0
      ? {
          steps: rawSteps,
          stepGoal: resolvedStepGoal > 0 ? resolvedStepGoal : 10000,
          completed: resolvedStepGoal > 0 ? rawSteps >= resolvedStepGoal : false,
        }
      : null;

  const logWeight = params.logs?.[params.date]?.weight;
  const rawWeight = params.weightKg ?? logWeight ?? null;
  const weightKg = typeof rawWeight === 'number' && rawWeight > 0 ? Math.round(rawWeight * 10) / 10 : null;

  const activeModulesCount =
    (workoutSummary ? 1 : 0) +
    (nutritionSummary ? 1 : 0) +
    (fastingSummary ? 1 : 0) +
    (stepsSummary ? 1 : 0) +
    (weightKg !== null ? 1 : 0);

  return {
    date: params.date,
    formattedDate: safeFormatDate(params.date),
    dayNumber: safeDayNumber,
    totalDays,
    challengeProgressPercent,
    difficultyLabel: difficultyLabel(params.difficulty),
    streak: Math.max(0, params.streak || 0),
    completedCount,
    totalCount,
    remainingCount,
    progressPercent,
    isComplete,
    statusLabel,
    items: goals.map((goal) => ({
      id: goal.id,
      title: goal.title,
      completed: Boolean(goal.completed),
      progressText: formatGoalProgressText(goal),
      progressRatio: formatGoalProgressRatio(goal),
    })),
    recentDays,
    recentDaysLabel,
    recentCompletedCount,
    handle: rawHandle ? `@${rawHandle}` : null,
    workoutSummary,
    nutritionSummary,
    fastingSummary,
    stepsSummary,
    weightKg,
    activeModulesCount,
    gamification: normalizeGamificationMeta(params.gamification),
  };
}

export function buildWeeklySharePayload(params: {
  referenceDate: string;
  currentDay: number;
  totalDays?: number;
  selectedWeekNumber?: number;
  startDate: string | null;
  difficulty: string | null | undefined;
  streak: number;
  logs: Record<string, DailyLog>;
  periodGoals?: PeriodGoalProgress[];
  dailyStatsByDate?: Record<string, DailyStats>;
  recentWorkouts?: ShareWorkoutInput[];
  fastingHistory?: FastingSession[];
  userName?: string | null;
  gamification?: Partial<ShareGamificationMeta> | null;
}): WeeklySharePayload {
  const totalDays = params.totalDays ?? 75;
  const clampedDay = Math.max(1, Math.min(totalDays, params.currentDay || 1));
  const currentWeekNumber = Math.floor((clampedDay - 1) / 7) + 1;
  const maxWeekNumber = currentWeekNumber;
  const weekNumber = Math.max(
    1,
    Math.min(currentWeekNumber, params.selectedWeekNumber ?? currentWeekNumber)
  );
  const isCurrentWeek = weekNumber === currentWeekNumber;
  const weekStartDay = (weekNumber - 1) * 7 + 1;
  const weekEndDay = weekStartDay + 6;
  const logs = params.logs || {};
  const statsByDate = params.dailyStatsByDate || {};
  const workouts = params.recentWorkouts || [];
  const fasting = params.fastingHistory || [];

  const parsedStart = params.startDate ? parseLocalDate(params.startDate) : null;
  const hasValidStart = parsedStart !== null && !Number.isNaN(parsedStart.getTime());
  const parsedRef = parseLocalDate(params.referenceDate);
  const hasValidRef = !Number.isNaN(parsedRef.getTime());

  const days: WeeklyShareDayItem[] = [];
  const dateKeysInWeek: string[] = [];

  for (let offset = 0; offset < 7; offset++) {
    const dayNumber = weekStartDay + offset;
    const dayDate = hasValidStart && parsedStart
      ? addDays(parsedStart, dayNumber - 1)
      : hasValidRef
        ? addDays(parsedRef, dayNumber - clampedDay)
        : null;
    const dateKey = dayDate ? format(dayDate, 'yyyy-MM-dd') : null;
    if (dateKey) dateKeysInWeek.push(dateKey);

    const weekdayLabel = dayDate ? safeFormatWeekday(dayDate) : `D${dayNumber}`;
    const isTargetDay = dayNumber === clampedDay;
    const log = dateKey ? logs[dateKey] : undefined;

    let status: ChallengeGridStatus;
    if (isCurrentWeek && (dayNumber > clampedDay || dayNumber > totalDays)) {
      status = 'future';
    } else if (!isCurrentWeek && dayNumber > totalDays) {
      status = 'future';
    } else if (log?.status === 'success') {
      status = 'success';
    } else if (log?.status === 'fail') {
      status = 'fail';
    } else if (log?.status === 'rest') {
      status = 'rest';
    } else if (isCurrentWeek && isTargetDay) {
      status = 'current';
    } else {
      status = 'pending';
    }

    const dayStats = dateKey ? statsByDate[dateKey] : undefined;
    const dayWorkouts = dateKey
      ? workouts.filter((w) => normalizeDateKey(w.date) === dateKey)
      : [];
    const workoutMinFromList = dayWorkouts.reduce(
      (acc, w) => acc + Math.max(0, Math.round(w.durationMin ?? 0)),
      0
    );
    const caloriesFromList = dayWorkouts.reduce(
      (acc, w) => acc + Math.max(0, Math.round(w.caloriesBurned ?? 0)),
      0
    );
    const workoutMinutes = Math.max(
      Math.round(dayStats?.totalWorkoutMin ?? 0),
      workoutMinFromList
    );
    const caloriesBurned = Math.max(
      Math.round(dayStats?.burned ?? 0),
      caloriesFromList
    );

    const goalsList = log?.goals || [];
    const goalsTotal = goalsList.length;
    const goalsCompleted = goalsList.filter((g) => Boolean(g.completed)).length;

    days.push({
      dayNumber,
      date: dateKey,
      weekdayLabel,
      status,
      workoutMinutes,
      caloriesBurned,
      goalsCompleted,
      goalsTotal,
      isTargetDay,
    });
  }

  const elapsedDaysCount = isCurrentWeek
    ? Math.max(1, Math.min(7, clampedDay - weekStartDay + 1))
    : 7;
  const completedDaysCount = days.filter((d) => d.status === 'success').length;
  const consistencyPercent = Math.round((completedDaysCount / elapsedDaysCount) * 100);

  let statusLabel = 'EN CURSO';
  if (completedDaysCount === 7) {
    statusLabel = 'SEMANA PERFECTA';
  } else if (consistencyPercent >= 80 && elapsedDaysCount >= 3) {
    statusLabel = 'SEMANA SÓLIDA';
  } else if (elapsedDaysCount === 1 && completedDaysCount === 0) {
    statusLabel = 'INICIO DE SEMANA';
  }

  let dateRangeLabel = `Días ${weekStartDay}–${Math.min(totalDays, weekEndDay)}`;
  if (days[0]?.date && days[6]?.date) {
    try {
      const startObj = parseLocalDate(days[0].date);
      const endObj = parseLocalDate(days[6].date);
      if (!Number.isNaN(startObj.getTime()) && !Number.isNaN(endObj.getTime())) {
        dateRangeLabel = `${format(startObj, 'd MMM', { locale: es })} – ${format(endObj, 'd MMM', { locale: es })}`;
      }
    } catch {
      // keep fallback
    }
  }

  const totalWorkoutMinutes = days.reduce((acc, d) => acc + d.workoutMinutes, 0);
  const totalCaloriesBurned = days.reduce((acc, d) => acc + d.caloriesBurned, 0);
  const weekDateSet = new Set(dateKeysInWeek);
  const weekWorkouts = workouts.filter((w) => {
    const k = normalizeDateKey(w.date);
    return Boolean(k && weekDateSet.has(k));
  });
  const sessionsFromStats = dateKeysInWeek.reduce(
    (acc, k) => acc + Math.max(0, statsByDate[k]?.workoutsCount ?? 0),
    0
  );
  const sessionsCount = Math.max(weekWorkouts.length, sessionsFromStats);

  const workoutSummary =
    totalWorkoutMinutes > 0 || sessionsCount > 0 || totalCaloriesBurned > 0
      ? {
          totalMinutes: totalWorkoutMinutes,
          sessionsCount: Math.max(1, sessionsCount),
          caloriesBurned: totalCaloriesBurned,
        }
      : null;

  const periodGoals = (params.periodGoals || []).filter(
    (pg) => pg.cadence === 'weekly' && pg.periodNumber === weekNumber
  );
  const weeklyGoals =
    periodGoals.length > 0
      ? {
          completed: periodGoals.filter((g) => g.status === 'success').length,
          total: periodGoals.length,
          items: periodGoals.slice(0, 3).map((g) => ({
            title: g.title,
            completed: g.status === 'success',
          })),
        }
      : null;

  const nutritionDays = dateKeysInWeek
    .map((k) => statsByDate[k])
    .filter((s): s is DailyStats => Boolean(s && s.consumed > 0));
  const nutritionSummary =
    nutritionDays.length > 0
      ? {
          avgCalories: Math.round(
            nutritionDays.reduce((acc, s) => acc + s.consumed, 0) / nutritionDays.length
          ),
          avgProteinG: Math.round(
            nutritionDays.reduce((acc, s) => acc + (s.macros?.proteinG ?? 0), 0) /
              nutritionDays.length
          ),
          loggedDays: nutritionDays.length,
        }
      : null;

  const weekFasting = fasting.filter((f) => {
    const k = normalizeDateKey(f.date);
    return Boolean(k && weekDateSet.has(k) && (f.durationMin ?? 0) > 0);
  });
  const fastingSummary =
    weekFasting.length > 0
      ? {
          avgHours:
            Math.round(
              (weekFasting.reduce((acc, f) => acc + (f.durationMin ?? 0) / 60, 0) /
                weekFasting.length) *
                10
            ) / 10,
          completedCount: weekFasting.filter((f) => f.status === 'completed').length,
        }
      : null;

  const stepsDays = dateKeysInWeek
    .map((k) => statsByDate[k])
    .filter((s): s is DailyStats => Boolean(s && (s.steps ?? 0) > 0));
  const totalWeekSteps = stepsDays.reduce((acc, s) => acc + Math.max(0, Math.round(s.steps ?? 0)), 0);
  const stepsSummary =
    stepsDays.length > 0 && totalWeekSteps > 0
      ? {
          totalSteps: totalWeekSteps,
          avgSteps: Math.round(totalWeekSteps / stepsDays.length),
          loggedDays: stepsDays.length,
        }
      : null;

  const rawHandle = getNameHandle(params.userName);

  return {
    weekNumber,
    maxWeekNumber,
    isCurrentWeek,
    weekDateKeys: dateKeysInWeek,
    dateRangeLabel,
    elapsedDaysCount,
    completedDaysCount,
    consistencyPercent,
    statusLabel,
    difficultyLabel: difficultyLabel(params.difficulty),
    streak: Math.max(0, params.streak || 0),
    days,
    workoutSummary,
    weeklyGoals,
    nutritionSummary,
    fastingSummary,
    stepsSummary,
    handle: rawHandle ? `@${rawHandle}` : null,
    gamification: normalizeGamificationMeta(params.gamification),
  };
}

export function buildChallengeSharePayload(params: {
  currentDay: number;
  totalDays?: number;
  difficulty: string | null | undefined;
  challengeOutcome?: 'active' | 'completed' | 'failed';
  challengeLabel?: string;
  streak: number;
  startDate: string | null;
  logs: Record<string, DailyLog>;
  points?: number;
  periodGoals?: PeriodGoalProgress[];
  userName?: string | null;
  dailyStatsByDate?: Record<string, DailyStats>;
  recentWorkouts?: ShareWorkoutInput[];
  achievementsCount?: number;
  gamification?: Partial<ShareGamificationMeta> | null;
}): ChallengeSharePayload {
  const totalDays = params.totalDays ?? 75;
  const clampedDay = Math.max(0, Math.min(totalDays, params.currentDay || 0));
  const progressPercent = Math.round((clampedDay / totalDays) * 100);
  const outcome: 'active' | 'completed' | 'failed' = params.challengeOutcome ?? 'active';
  const statusBadgeLabel =
    outcome === 'completed'
      ? 'RETO COMPLETADO'
      : outcome === 'failed'
        ? 'RETO NO COMPLETADO'
        : 'EN CURSO';
  const logs = params.logs || {};

  const dayGrid: ChallengeGridStatus[] = [];
  const parsedStart = params.startDate ? parseLocalDate(params.startDate) : null;
  const hasValidStart = parsedStart !== null && !Number.isNaN(parsedStart.getTime());

  for (let i = 0; i < totalDays; i++) {
    const dayNum = i + 1;
    if (dayNum > clampedDay) {
      dayGrid.push('future');
      continue;
    }

    if (hasValidStart && parsedStart) {
      const dateStr = format(addDays(parsedStart, i), 'yyyy-MM-dd');
      const log = logs[dateStr];
      if (log?.status === 'success') {
        dayGrid.push('success');
      } else if (log?.status === 'fail') {
        dayGrid.push('fail');
      } else if (log?.status === 'rest') {
        dayGrid.push('rest');
      } else if (dayNum === clampedDay) {
        dayGrid.push('current');
      } else {
        dayGrid.push('pending');
      }
    } else {
      dayGrid.push(dayNum === clampedDay ? 'current' : 'pending');
    }
  }

  const completedDaysFromLogs = Object.values(logs).filter((l) => l?.status === 'success').length;
  const completedDaysCount = Math.max(
    completedDaysFromLogs,
    dayGrid.filter((status) => status === 'success').length
  );
  const consistencyPercent =
    clampedDay > 0 ? Math.min(100, Math.round((completedDaysCount / clampedDay) * 100)) : 0;

  const statsEntries = Object.values(params.dailyStatsByDate || {});
  const statsMinutes = statsEntries.reduce(
    (acc, s) => acc + Math.max(0, Math.round(s?.totalWorkoutMin ?? 0)),
    0
  );
  const statsWorkouts = statsEntries.reduce(
    (acc, s) => acc + Math.max(0, s?.workoutsCount ?? 0),
    0
  );
  const totalSteps = statsEntries.reduce(
    (acc, s) => acc + Math.max(0, Math.round(s?.steps ?? 0)),
    0
  );
  const listMinutes = (params.recentWorkouts || []).reduce(
    (acc, w) => acc + Math.max(0, Math.round(w?.durationMin ?? 0)),
    0
  );
  const totalWorkoutMinutes = Math.max(statsMinutes, listMinutes);
  const totalWorkoutsCount = Math.max(statsWorkouts, (params.recentWorkouts || []).length);

  const weightEntries = Object.entries(logs)
    .filter(([, l]) => typeof l?.weight === 'number' && (l.weight ?? 0) > 0)
    .sort(([a], [b]) => a.localeCompare(b));
  const weightDeltaKg =
    weightEntries.length >= 2
      ? Math.round(
          ((weightEntries[weightEntries.length - 1][1].weight ?? 0) -
            (weightEntries[0][1].weight ?? 0)) *
            10
        ) / 10
      : null;

  const unlockedAchievementsCount =
    typeof params.achievementsCount === 'number' && params.achievementsCount > 0
      ? params.achievementsCount
      : null;

  const currentWeekNumber = Math.floor((Math.max(1, clampedDay) - 1) / 7) + 1;
  const currentMonthNumber = Math.floor((Math.max(1, clampedDay) - 1) / 30) + 1;
  const periodGoals = params.periodGoals || [];

  const weeklyGoals = periodGoals.filter(
    (pg) => pg.cadence === 'weekly' && pg.periodNumber === currentWeekNumber
  );
  const monthlyGoals = periodGoals.filter(
    (pg) => pg.cadence === 'monthly' && pg.periodNumber === currentMonthNumber
  );

  const rawHandle = getNameHandle(params.userName);

  return {
    currentDay: clampedDay,
    totalDays,
    progressPercent,
    consistencyPercent,
    difficultyLabel: difficultyLabel(params.difficulty),
    outcome,
    statusBadgeLabel,
    challengeLabel: params.challengeLabel?.trim() || null,
    streak: Math.max(0, params.streak || 0),
    completedDaysCount,
    points: Math.max(0, params.points || 0),
    totalWorkoutMinutes,
    totalWorkoutsCount,
    totalSteps,
    weightDeltaKg,
    unlockedAchievementsCount,
    weeklySummary:
      weeklyGoals.length > 0
        ? {
            completed: weeklyGoals.filter((g) => g.status === 'success').length,
            total: weeklyGoals.length,
          }
        : null,
    monthlySummary:
      monthlyGoals.length > 0
        ? {
            completed: monthlyGoals.filter((g) => g.status === 'success').length,
            total: monthlyGoals.length,
          }
        : null,
    dayGrid,
    handle: rawHandle ? `@${rawHandle}` : null,
    gamification: normalizeGamificationMeta(params.gamification),
  };
}

export function buildProfileSharePayload(params: {
  name?: string | null;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  quote?: string | null;
  level?: number;
  totalXp?: number;
  xpProgressPercent?: number;
  rankTitle?: string | null;
  memberSince?: string | null;
  streak?: number;
  challengesCompleted?: number;
  points?: number;
  currentDay?: number;
  totalDays?: number;
  isChallengeActive?: boolean;
  difficulty?: string | null;
  unlockedAchievements?: number;
  totalAchievements?: number;
  dayGrid?: ChallengeGridStatus[];
  cosmetics?: Partial<ProfileCosmeticsConfig>;
}): ProfileSharePayload {
  const cleanName = params.name?.trim() || 'Usuario';
  const rawHandle = getNameHandle(cleanName);
  const totalDays = params.totalDays ?? 75;
  const clampedDay = Math.max(0, Math.min(totalDays, params.currentDay ?? 0));
  const rawPins = normalizeFeaturedPins(params.cosmetics?.featuredPins);

  return {
    name: cleanName,
    handle: rawHandle ? `@${rawHandle}` : null,
    initial: getInitial(cleanName),
    avatarUrl: params.avatarUrl?.trim() || null,
    bannerUrl: params.bannerUrl?.trim() || null,
    quote: params.quote?.trim() || null,
    level: Math.max(1, Math.floor(params.level ?? 1)),
    totalXp: Math.max(0, Math.floor(params.totalXp ?? 0)),
    xpProgressPercent: Math.min(100, Math.max(0, Math.round(params.xpProgressPercent ?? 0))),
    rankTitle: params.rankTitle?.trim() || null,
    memberSince: params.memberSince?.trim() || null,
    streak: Math.max(0, params.streak ?? 0),
    challengesCompleted: Math.max(0, params.challengesCompleted ?? 0),
    points: Math.max(0, params.points ?? 0),
    currentDay: clampedDay,
    totalDays,
    isChallengeActive: Boolean(params.isChallengeActive),
    difficultyLabel: difficultyLabel(params.difficulty),
    unlockedAchievements: Math.max(0, params.unlockedAchievements ?? 0),
    totalAchievements: Math.max(0, params.totalAchievements ?? 0),
    dayGrid: Array.isArray(params.dayGrid) ? params.dayGrid.slice(0, totalDays) : [],
    cosmetics: {
      avatarFrame: params.cosmetics?.avatarFrame ?? 'neon-ring',
      cardFinish: params.cosmetics?.cardFinish ?? 'matte',
      levelTitle: params.cosmetics?.levelTitle?.trim() || null,
      featuredPins: rawPins,
    },
  };
}
