import { getCorePrisma, getHealthPrisma } from '../db';
import {
  ACHIEVEMENT_CATALOG,
  tierColorClass,
  tierToRarity,
  type AchievementCategory,
  type AchievementCosmeticReward,
  type AchievementDefinition,
  type AchievementTier,
} from '../../constants/achievementsCatalog';
import { safeAwardXpEvent } from './xpEngine';

export interface CoreAchievementSignals {
  totalDaysCompleted: number;
  maxStreak: number;
  totalChallengesCompleted: number;
  hardChallengesCompleted: number;
  periodGoalsCompletedCount: number;
  weightLogsCount: number;
  completedSideQuestsCount: number;
  squadMembershipsCount: number;
  squadWinsCount: number;
}

export interface HealthAchievementSignals {
  workoutsCount: number;
  workoutTotalMinutes: number;
  hasIndoorWorkout: boolean;
  hasOutdoorWorkout: boolean;
  hasStravaConnected: boolean;
  stepsGoalDaysCount: number;
  totalSteps: number;
  fastingCompletedCount: number;
  hydrationDaysCount: number;
  mealsCount: number;
}

export type AchievementSignals = CoreAchievementSignals & HealthAchievementSignals;

export interface ExistingAchievementRow {
  id: string;
  code?: string | null;
  category?: string | null;
  tier?: string | null;
  xpReward?: number | null;
  title: string;
  description?: string | null;
  icon?: string | null;
  color?: string | null;
  unlocked: boolean;
  unlockedAt: Date | string | null;
  progress: number;
  total: number;
}

export interface EvaluatedAchievement {
  id: string;
  code: string;
  category: AchievementCategory;
  tier: AchievementTier;
  xpReward: number;
  title: string;
  description: string;
  icon: string;
  color: string;
  unit: string;
  unlocked: boolean;
  unlockedAt: Date | string | null;
  progress: number;
  total: number;
  rewardCosmetic?: AchievementCosmeticReward;
}

export const EMPTY_HEALTH_SIGNALS: HealthAchievementSignals = {
  workoutsCount: 0,
  workoutTotalMinutes: 0,
  hasIndoorWorkout: false,
  hasOutdoorWorkout: false,
  hasStravaConnected: false,
  stepsGoalDaysCount: 0,
  totalSteps: 0,
  fastingCompletedCount: 0,
  hydrationDaysCount: 0,
  mealsCount: 0,
};

export function computeAchievementProgress(
  def: AchievementDefinition,
  signals: AchievementSignals
): number {
  switch (def.code) {
    case 'first_day':
      return signals.totalDaysCompleted;
    case 'streak_7':
    case 'streak_14':
    case 'streak_30':
      return signals.maxStreak;
    case 'period_goals_4':
      return signals.periodGoalsCompletedCount;
    case 'challenge_75':
      return signals.totalChallengesCompleted;
    case 'challenge_75_hard':
      return signals.hardChallengesCompleted;
    case 'workout_1':
    case 'workout_10':
    case 'workout_50':
      return signals.workoutsCount;
    case 'workout_minutes_1000':
      return signals.workoutTotalMinutes;
    case 'workout_hybrid':
      return (signals.hasIndoorWorkout ? 1 : 0) + (signals.hasOutdoorWorkout ? 1 : 0);
    case 'strava_connected':
      return signals.hasStravaConnected ? 1 : 0;
    case 'weight_logs_10':
      return signals.weightLogsCount;
    case 'steps_goal_7':
      return signals.stepsGoalDaysCount;
    case 'steps_total_50k':
      return signals.totalSteps;
    case 'fasting_1':
    case 'fasting_10':
      return signals.fastingCompletedCount;
    case 'hydration_days_7':
      return signals.hydrationDaysCount;
    case 'meals_25':
      return signals.mealsCount;
    case 'side_quest_1':
    case 'side_quest_5':
      return signals.completedSideQuestsCount;
    case 'squad_member':
      return signals.squadMembershipsCount;
    case 'squad_win_1':
    case 'squad_win_10':
      return signals.squadWinsCount;
    default:
      return 0;
  }
}

export async function collectHealthAchievementSignals(
  userId: string
): Promise<HealthAchievementSignals> {
  try {
    const health: any = getHealthPrisma();
    if (!health) return { ...EMPTY_HEALTH_SIGNALS };

    const [
      workoutAgg,
      workoutEnvironments,
      stravaWorkoutsCount,
      healthProfile,
      stepsAgg,
      fastingCompletedCount,
      hydrationDates,
      mealsCount,
    ] = await Promise.all([
      typeof health.workoutEntry?.aggregate === 'function'
        ? health.workoutEntry.aggregate({
            where: { userId },
            _count: { _all: true },
            _sum: { durationMin: true },
          })
        : Promise.resolve({ _count: { _all: 0 }, _sum: { durationMin: 0 } }),
      typeof health.workoutEntry?.findMany === 'function'
        ? health.workoutEntry.findMany({
            where: { userId, environment: { not: null } },
            select: { environment: true },
            distinct: ['environment'],
          })
        : Promise.resolve([]),
      typeof health.workoutEntry?.count === 'function'
        ? health.workoutEntry.count({ where: { userId, source: 'strava' } })
        : Promise.resolve(0),
      typeof health.userHealthProfile?.findUnique === 'function'
        ? health.userHealthProfile.findUnique({
            where: { userId },
            select: {
              dailyStepGoal: true,
              stravaAccessToken: true,
              stravaAthleteId: true,
            },
          })
        : Promise.resolve(null),
      typeof health.dailySteps?.aggregate === 'function'
        ? health.dailySteps.aggregate({
            where: { userId },
            _sum: { steps: true },
          })
        : Promise.resolve({ _sum: { steps: 0 } }),
      typeof health.fastingSession?.count === 'function'
        ? health.fastingSession.count({
            where: { userId, status: { in: ['completed', 'capped'] } },
          })
        : Promise.resolve(0),
      typeof health.hydrationLog?.findMany === 'function'
        ? health.hydrationLog.findMany({
            where: { userId },
            select: { date: true },
            distinct: ['date'],
          })
        : Promise.resolve([]),
      typeof health.mealEntry?.count === 'function'
        ? health.mealEntry.count({ where: { userId } })
        : Promise.resolve(0),
    ]);

    const stepGoal =
      typeof healthProfile?.dailyStepGoal === 'number' && healthProfile.dailyStepGoal > 0
        ? healthProfile.dailyStepGoal
        : 8000;

    const stepsGoalDaysCount =
      typeof health.dailySteps?.count === 'function'
        ? await health.dailySteps.count({
            where: { userId, steps: { gte: stepGoal } },
          })
        : 0;

    const envSet = new Set(
      (workoutEnvironments || [])
        .map((row: any) => String(row?.environment || '').toLowerCase())
        .filter(Boolean)
    );

    const hasIndoorWorkout = envSet.has('home') || envSet.has('gym');
    const hasOutdoorWorkout = envSet.has('outdoor');
    const hasStravaConnected =
      Boolean(healthProfile?.stravaAccessToken) ||
      Boolean(healthProfile?.stravaAthleteId) ||
      (stravaWorkoutsCount ?? 0) > 0;

    return {
      workoutsCount: Number(workoutAgg?._count?._all ?? 0) || 0,
      workoutTotalMinutes: Number(workoutAgg?._sum?.durationMin ?? 0) || 0,
      hasIndoorWorkout,
      hasOutdoorWorkout,
      hasStravaConnected,
      stepsGoalDaysCount: Number(stepsGoalDaysCount ?? 0) || 0,
      totalSteps: Number(stepsAgg?._sum?.steps ?? 0) || 0,
      fastingCompletedCount: Number(fastingCompletedCount ?? 0) || 0,
      hydrationDaysCount: Array.isArray(hydrationDates) ? hydrationDates.length : 0,
      mealsCount: Number(mealsCount ?? 0) || 0,
    };
  } catch (error) {
    console.warn('[achievementEngine.collectHealthAchievementSignals] fallback to empty:', error);
    return { ...EMPTY_HEALTH_SIGNALS };
  }
}

function findMatchingExisting(
  def: AchievementDefinition,
  existingList: ExistingAchievementRow[]
): ExistingAchievementRow | undefined {
  const byCode = existingList.find((a) => a.code === def.code);
  if (byCode) return byCode;
  if (def.legacyTitle) {
    return existingList.find((a) => !a.code && a.title === def.legacyTitle);
  }
  return undefined;
}

export async function evaluateAndSyncUserAchievements(params: {
  userId: string;
  coreSignals: CoreAchievementSignals;
  existingAchievements: ExistingAchievementRow[];
  healthSignals?: HealthAchievementSignals;
}): Promise<{
  achievements: EvaluatedAchievement[];
  newlyUnlocked: EvaluatedAchievement[];
}> {
  const { userId, coreSignals, existingAchievements } = params;
  const healthSignals = params.healthSignals ?? (await collectHealthAchievementSignals(userId));
  const signals: AchievementSignals = { ...coreSignals, ...healthSignals };

  const corePrisma: any = getCorePrisma();
  const hasAchievementModel = Boolean(
    corePrisma?.achievement &&
      typeof corePrisma.achievement.update === 'function' &&
      typeof corePrisma.achievement.create === 'function'
  );

  const newlyUnlocked: EvaluatedAchievement[] = [];
  const xpPromises: Array<Promise<unknown>> = [];

  const persistedRows = await Promise.all(
    ACHIEVEMENT_CATALOG.map(async (def) => {
      const existing = findMatchingExisting(def, existingAchievements);
      const color = tierColorClass(def.tier);
      const rawProgress = computeAchievementProgress(def, signals);

      // Justicia: un logro ya desbloqueado nunca se revoca aunque baje la racha actual.
      const wasUnlocked = Boolean(existing?.unlocked);
      const progress = wasUnlocked
        ? def.total
        : Math.min(Math.max(0, Math.floor(rawProgress)), def.total);
      const unlocked = wasUnlocked || progress >= def.total;
      const justUnlocked = unlocked && !wasUnlocked;

      let record: ExistingAchievementRow;

      if (existing) {
        const needsUpdate =
          existing.progress !== progress ||
          existing.unlocked !== unlocked ||
          existing.code !== def.code ||
          existing.category !== def.category ||
          existing.tier !== def.tier ||
          existing.xpReward !== def.xpReward ||
          existing.title !== def.title ||
          existing.description !== def.description ||
          existing.icon !== def.icon ||
          existing.color !== color ||
          existing.total !== def.total;

        const nextUnlockedAt =
          unlocked && !existing.unlocked
            ? new Date()
            : existing.unlockedAt;

        if (needsUpdate && hasAchievementModel) {
          record = await corePrisma.achievement.update({
            where: { id: existing.id },
            data: {
              code: def.code,
              category: def.category,
              tier: def.tier,
              xpReward: def.xpReward,
              title: def.title,
              description: def.description,
              icon: def.icon,
              color,
              progress,
              total: def.total,
              unlocked,
              unlockedAt: nextUnlockedAt,
            },
          });
        } else {
          record = {
            ...existing,
            code: def.code,
            category: def.category,
            tier: def.tier,
            xpReward: def.xpReward,
            title: def.title,
            description: def.description,
            icon: def.icon,
            color,
            progress,
            total: def.total,
            unlocked,
            unlockedAt: nextUnlockedAt,
          };
        }
      } else {
        const nextUnlockedAt = unlocked ? new Date() : null;
        if (hasAchievementModel) {
          record = await corePrisma.achievement.create({
            data: {
              userId,
              code: def.code,
              category: def.category,
              tier: def.tier,
              xpReward: def.xpReward,
              title: def.title,
              description: def.description,
              icon: def.icon,
              color,
              progress,
              total: def.total,
              unlocked,
              unlockedAt: nextUnlockedAt,
            },
          });
        } else {
          record = {
            id: `virtual-${def.code}`,
            code: def.code,
            category: def.category,
            tier: def.tier,
            xpReward: def.xpReward,
            title: def.title,
            description: def.description,
            icon: def.icon,
            color,
            progress,
            total: def.total,
            unlocked,
            unlockedAt: nextUnlockedAt,
          };
        }
      }

      const evaluated: EvaluatedAchievement = {
        id: record.id,
        code: def.code,
        category: def.category,
        tier: def.tier,
        xpReward: def.xpReward,
        title: def.title,
        description: def.description,
        icon: def.icon,
        color,
        unit: def.unit,
        unlocked,
        unlockedAt: record.unlockedAt ?? null,
        progress,
        total: def.total,
        ...(def.rewardCosmetic ? { rewardCosmetic: def.rewardCosmetic } : {}),
      };

      if (justUnlocked) {
        newlyUnlocked.push(evaluated);
        xpPromises.push(
          safeAwardXpEvent({
            userId,
            source: 'achievement',
            sourceKey: `achievement:${def.code}`,
            baseAmount: def.xpReward,
            allowCrit: false,
            rarity: tierToRarity(def.tier),
            meta: {
              code: def.code,
              title: def.title,
              tier: def.tier,
              category: def.category,
            },
          })
        );
      }

      return evaluated;
    })
  );

  if (xpPromises.length > 0) {
    await Promise.all(xpPromises);
  }

  return {
    achievements: persistedRows,
    newlyUnlocked,
  };
}
