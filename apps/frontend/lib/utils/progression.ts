import { addDays, format, getISOWeek, getISOWeekYear, parseISO, startOfISOWeek } from 'date-fns';
import type { ProfileAvatarFrame, ProfileCardFinish } from './shareCardData';

export type XpSource =
  | 'daily_goal'
  | 'daily_success'
  | 'period_goal'
  | 'side_quest_day'
  | 'side_quest_run'
  | 'challenge_complete'
  | 'health_workout'
  | 'health_nutrition'
  | 'health_fasting'
  | 'health_steps'
  | 'health_weight'
  | 'achievement'
  | 'daily_roll'
  | 'weekly_chest'
  | 'squad_daily_win';

export type RewardRarity = 'common' | 'rare' | 'epic' | 'legendary';
export type GamblingKind = 'daily_roll' | 'weekly_chest';

export interface UnlockedCosmetics {
  avatarFrames: ProfileAvatarFrame[];
  cardFinishes: ProfileCardFinish[];
}

export interface LevelProgress {
  totalXp: number;
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  xpRemaining: number;
  progressPercent: number;
  rankTitle: string;
  nextRankTitle: string | null;
  nextRankLevel: number | null;
  unlockedCosmetics: UnlockedCosmetics;
}

export interface GamblingRewardOutcome {
  kind: GamblingKind;
  rarity: RewardRarity;
  xp: number;
  label: string;
}

export interface XpEventSummary {
  id: string;
  source: XpSource | string;
  amount: number;
  isCrit: boolean;
  rarity: RewardRarity | string | null;
  meta: Record<string, unknown> | null;
  createdAt: string;
}

export interface DailyRollState {
  date: string;
  available: boolean;
  claimed: boolean;
  outcome: {
    rarity: RewardRarity | string | null;
    amount: number;
    label: string | null;
  } | null;
}

export interface WeeklyChestState {
  weekKey: string;
  daysCompletedThisWeek: number;
  targetDays: number;
  maxStreak: number;
  available: boolean;
  claimed: boolean;
  outcome: {
    rarity: RewardRarity | string | null;
    amount: number;
    label: string | null;
  } | null;
}

export interface UserProgression {
  totalXp: number;
  cosmeticPoints?: number;
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  xpRemaining: number;
  progressPercent: number;
  rankTitle: string;
  nextRankTitle: string | null;
  nextRankLevel: number | null;
  unlockedCosmetics: UnlockedCosmetics;
  xpThisWeek: number;
  dailyRoll: DailyRollState;
  weeklyChest: WeeklyChestState;
  recentEvents: XpEventSummary[];
}

export interface XpAwardFeedback {
  awarded: boolean;
  source?: XpSource;
  amount: number;
  isCrit: boolean;
  rarity?: RewardRarity | null;
  newTotalXp?: number;
  newCosmeticPoints?: number;
  newLevel?: number;
  previousLevel?: number;
  leveledUp?: boolean;
}

export const DAILY_GOAL_XP = 10;
export const SIDE_QUEST_DAY_XP = 15;
export const CHALLENGE_COMPLETE_XP = 500;
export const HEALTH_WORKOUT_XP = 20;
export const HEALTH_NUTRITION_XP = 15;
export const HEALTH_FASTING_XP = 15;
export const HEALTH_STEPS_XP = 15;
export const HEALTH_WEIGHT_XP = 10;
export const SQUAD_DAILY_WIN_XP = 25;

export const ACHIEVEMENT_TIER_XP = {
  bronze: 50,
  silver: 120,
  gold: 250,
  platinum: 500,
} as const;

export const WEEKLY_CHEST_TARGET_DAYS = 5;
export const WEEKLY_CHEST_STREAK_UNLOCK = 7;

interface RankTier {
  minLevel: number;
  title: string;
}

const RANK_TIERS: RankTier[] = [
  { minLevel: 1, title: 'Iniciado' },
  { minLevel: 5, title: 'Constante' },
  { minLevel: 10, title: 'Disciplinado' },
  { minLevel: 15, title: 'Imparable' },
  { minLevel: 20, title: 'Veterano 75' },
  { minLevel: 30, title: 'Leyenda 75' },
];

export function xpForNextLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  const delta = safeLevel - 1;
  return 100 + 35 * delta + 5 * delta * delta;
}

export function getRankTitle(level: number): string {
  const safeLevel = Math.max(1, Math.floor(level));
  let title = RANK_TIERS[0].title;
  for (const tier of RANK_TIERS) {
    if (safeLevel >= tier.minLevel) {
      title = tier.title;
    }
  }
  return title;
}

export function getNextRankTier(level: number): { title: string; level: number } | null {
  const safeLevel = Math.max(1, Math.floor(level));
  for (const tier of RANK_TIERS) {
    if (tier.minLevel > safeLevel) {
      return { title: tier.title, level: tier.minLevel };
    }
  }
  return null;
}

export function getUnlockedCosmetics(level: number): UnlockedCosmetics {
  const safeLevel = Math.max(1, Math.floor(level));
  const avatarFrames: ProfileAvatarFrame[] = ['none', 'neon-ring'];
  if (safeLevel >= 5) avatarFrames.push('gold-crest');
  if (safeLevel >= 12) avatarFrames.push('conic-aura');

  const cardFinishes: ProfileCardFinish[] = ['matte'];
  if (safeLevel >= 8) cardFinishes.push('obsidian-foil');
  if (safeLevel >= 15) cardFinishes.push('prismatic');

  return { avatarFrames, cardFinishes };
}

export function computeLevelProgress(rawTotalXp: number): LevelProgress {
  const totalXp = Number.isFinite(rawTotalXp) ? Math.max(0, Math.floor(rawTotalXp)) : 0;
  let level = 1;
  let remaining = totalXp;
  let needed = xpForNextLevel(level);

  while (remaining >= needed) {
    remaining -= needed;
    level += 1;
    needed = xpForNextLevel(level);
  }

  const xpRemaining = Math.max(0, needed - remaining);
  const progressPercent = needed > 0 ? Math.min(100, Math.round((remaining / needed) * 100)) : 0;
  const rankTitle = getRankTitle(level);
  const nextRank = getNextRankTier(level);

  return {
    totalXp,
    level,
    currentLevelXp: remaining,
    nextLevelXp: needed,
    xpRemaining,
    progressPercent,
    rankTitle,
    nextRankTitle: nextRank?.title ?? null,
    nextRankLevel: nextRank?.level ?? null,
    unlockedCosmetics: getUnlockedCosmetics(level),
  };
}

export function calculateDailySuccessXp(difficulty: string, streak: number): number {
  const normalized = (difficulty || '').trim().toLowerCase();
  let multiplier = 1.0;
  if (normalized === 'medium') multiplier = 1.15;
  else if (normalized === 'hard') multiplier = 1.35;
  else if (normalized === 'custom') multiplier = 1.15;

  const base = Math.round(50 * multiplier);
  const streakBonus = Math.min(30, Math.max(0, Math.floor(streak)) * 2);
  return base + streakBonus;
}

export function calculatePeriodGoalXp(cadence: 'weekly' | 'monthly'): number {
  return cadence === 'monthly' ? 150 : 60;
}

export function calculateSideQuestRunXp(difficulty: string): number {
  const normalized = (difficulty || '').trim().toLowerCase();
  if (normalized === 'easy' || normalized === 'soft') return 50;
  if (normalized === 'medium') return 85;
  if (normalized === 'hard') return 130;
  return 75;
}

export function rollCriticalHit(
  baseAmount: number,
  streak: number,
  rng: () => number = Math.random
): { amount: number; isCrit: boolean } {
  const safeBase = Math.max(0, Math.round(baseAmount));
  if (safeBase === 0) return { amount: 0, isCrit: false };

  const safeStreak = Math.max(0, Number.isFinite(streak) ? streak : 0);
  const critChance = Math.min(0.2, 0.1 + safeStreak * 0.005);
  const roll = rng();

  if (roll < critChance) {
    return { amount: safeBase * 2, isCrit: true };
  }
  return { amount: safeBase, isCrit: false };
}

export function rollDailyReward(rng: () => number = Math.random): GamblingRewardOutcome {
  const roll = rng();
  if (roll < 0.65) {
    return { kind: 'daily_roll', rarity: 'common', xp: 10, label: 'Impulso diario' };
  }
  if (roll < 0.9) {
    return { kind: 'daily_roll', rarity: 'rare', xp: 25, label: 'Racha encendida' };
  }
  if (roll < 0.98) {
    return { kind: 'daily_roll', rarity: 'epic', xp: 50, label: 'Golpe de disciplina' };
  }
  return { kind: 'daily_roll', rarity: 'legendary', xp: 120, label: 'Jackpot 75' };
}

export function rollWeeklyChest(rng: () => number = Math.random): GamblingRewardOutcome {
  const roll = rng();
  if (roll < 0.55) {
    return { kind: 'weekly_chest', rarity: 'rare', xp: 75, label: 'Cofre de constancia' };
  }
  if (roll < 0.87) {
    return { kind: 'weekly_chest', rarity: 'epic', xp: 140, label: 'Cofre de acero' };
  }
  return { kind: 'weekly_chest', rarity: 'legendary', xp: 260, label: 'Cofre mítico' };
}

export function getIsoWeekKey(dateStr: string): string {
  const date = parseISO(dateStr);
  const year = getISOWeekYear(date);
  const week = getISOWeek(date);
  return `${year}-W${String(week).padStart(2, '0')}`;
}

export function getIsoWeekBounds(dateStr: string): { startDate: string; endDate: string } {
  const date = parseISO(dateStr);
  const start = startOfISOWeek(date);
  const end = addDays(start, 6);
  return {
    startDate: format(start, 'yyyy-MM-dd'),
    endDate: format(end, 'yyyy-MM-dd'),
  };
}
