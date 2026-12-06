import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  calculateDailySuccessXp,
  DAILY_GOAL_XP,
  calculatePeriodGoalXp,
  calculateSideQuestRunXp,
  computeLevelProgress,
  getIsoWeekBounds,
  getIsoWeekKey,
  getRankTitle,
  rollCriticalHit,
  rollDailyReward,
  rollWeeklyChest,
  xpForNextLevel,
} from '../lib/utils/progression';

const mockCoreDb: any = {
  current: null,
};

vi.mock('../lib/server/db', () => ({
  getCorePrisma: () => mockCoreDb.current,
}));

import { awardXpEvent, revokeXpEvent } from '../lib/server/utils/xpEngine';

describe('progression pure rules', () => {
  it('computes progressive XP curve and level thresholds accurately', () => {
    expect(xpForNextLevel(1)).toBe(100);
    expect(xpForNextLevel(2)).toBe(140);
    expect(xpForNextLevel(3)).toBe(190);

    const lv1 = computeLevelProgress(0);
    expect(lv1.level).toBe(1);
    expect(lv1.currentLevelXp).toBe(0);
    expect(lv1.nextLevelXp).toBe(100);
    expect(lv1.rankTitle).toBe('Iniciado');
    expect(lv1.unlockedCosmetics.avatarFrames).toEqual(['none', 'neon-ring']);

    const lv2 = computeLevelProgress(100);
    expect(lv2.level).toBe(2);
    expect(lv2.currentLevelXp).toBe(0);
    expect(lv2.nextLevelXp).toBe(140);

    const lv5 = computeLevelProgress(100 + 140 + 190 + 250);
    expect(lv5.level).toBe(5);
    expect(lv5.rankTitle).toBe('Constante');
    expect(lv5.unlockedCosmetics.avatarFrames).toContain('gold-crest');

    const lv15 = computeLevelProgress(10000);
    expect(lv15.level).toBeGreaterThanOrEqual(15);
    expect(lv15.unlockedCosmetics.cardFinishes).toContain('prismatic');
  });

  it('calculates rank titles and XP rewards by difficulty and streak', () => {
    expect(getRankTitle(1)).toBe('Iniciado');
    expect(getRankTitle(5)).toBe('Constante');
    expect(getRankTitle(10)).toBe('Disciplinado');
    expect(getRankTitle(15)).toBe('Imparable');
    expect(getRankTitle(20)).toBe('Veterano 75');
    expect(getRankTitle(30)).toBe('Leyenda 75');

    expect(DAILY_GOAL_XP).toBe(10);
    expect(calculateDailySuccessXp('Soft', 0)).toBe(50);
    expect(calculateDailySuccessXp('Medium', 5)).toBe(57 + 10);
    expect(calculateDailySuccessXp('Hard', 20)).toBe(68 + 30);

    expect(calculatePeriodGoalXp('weekly')).toBe(60);
    expect(calculatePeriodGoalXp('monthly')).toBe(150);

    expect(calculateSideQuestRunXp('Soft')).toBe(50);
    expect(calculateSideQuestRunXp('Medium')).toBe(85);
    expect(calculateSideQuestRunXp('Hard')).toBe(130);
  });

  it('rolls critical hits, daily rewards and weekly chests deterministically', () => {
    expect(rollCriticalHit(40, 0, () => 0.05)).toEqual({ amount: 80, isCrit: true });
    expect(rollCriticalHit(40, 0, () => 0.15)).toEqual({ amount: 40, isCrit: false });
    // Max crit chance caps at 20%
    expect(rollCriticalHit(40, 100, () => 0.19)).toEqual({ amount: 80, isCrit: true });
    expect(rollCriticalHit(40, 100, () => 0.21)).toEqual({ amount: 40, isCrit: false });

    expect(rollDailyReward(() => 0.1).rarity).toBe('common');
    expect(rollDailyReward(() => 0.7).rarity).toBe('rare');
    expect(rollDailyReward(() => 0.92).rarity).toBe('epic');
    expect(rollDailyReward(() => 0.99).rarity).toBe('legendary');

    expect(rollWeeklyChest(() => 0.2).rarity).toBe('rare');
    expect(rollWeeklyChest(() => 0.6).rarity).toBe('epic');
    expect(rollWeeklyChest(() => 0.9).rarity).toBe('legendary');
  });

  it('computes ISO week keys and Monday-Sunday bounds', () => {
    expect(getIsoWeekKey('2026-12-03')).toBe('2026-W49');
    expect(getIsoWeekBounds('2026-12-03')).toEqual({
      startDate: '2026-11-30',
      endDate: '2026-12-06',
    });
  });
});

describe('xpEngine server ledger', () => {
  beforeEach(() => {
    mockCoreDb.current = null;
  });

  it('no-ops safely when Prisma mock lacks xpEvent model', async () => {
    mockCoreDb.current = {};
    const res = await awardXpEvent({
      userId: 'u1',
      source: 'daily_success',
      sourceKey: 'daily_success:2026-12-03',
      baseAmount: 40,
    });
    expect(res).toEqual({ awarded: false, amount: 0, isCrit: false });
  });

  it('awards XP idempotently, detects level-ups, and revokes cleanly', async () => {
    const events = new Map<string, any>();
    const userState = { totalXp: 90, level: 1 };

    const db: any = {
      xpEvent: {
        findUnique: async ({ where }: any) => {
          const key = `${where.userId_sourceKey.userId}:${where.userId_sourceKey.sourceKey}`;
          return events.get(key) ?? null;
        },
        create: async ({ data }: any) => {
          const key = `${data.userId}:${data.sourceKey}`;
          if (events.has(key)) {
            const err: any = new Error('Unique constraint');
            err.code = 'P2002';
            throw err;
          }
          const row = { id: `ev-${events.size + 1}`, ...data };
          events.set(key, row);
          return row;
        },
        delete: async ({ where }: any) => {
          for (const [k, v] of events.entries()) {
            if (v.id === where.id) {
              events.delete(k);
              return v;
            }
          }
          return null;
        },
      },
      user: {
        findUnique: async () => ({ ...userState }),
        update: async ({ data }: any) => {
          userState.totalXp = data.totalXp;
          userState.level = data.level;
          return { ...userState };
        },
      },
      $transaction: async (fn: any) => fn(db),
    };

    mockCoreDb.current = db;

    const first = await awardXpEvent({
      userId: 'u1',
      source: 'daily_success',
      sourceKey: 'daily_success:2026-12-03',
      baseAmount: 40,
      allowCrit: false,
    });

    expect(first.awarded).toBe(true);
    expect(first.amount).toBe(40);
    expect(first.newTotalXp).toBe(130);
    expect(first.previousLevel).toBe(1);
    expect(first.newLevel).toBe(2);
    expect(first.leveledUp).toBe(true);

    // Duplicate sourceKey is ignored (anti-exploit)
    const dup = await awardXpEvent({
      userId: 'u1',
      source: 'daily_success',
      sourceKey: 'daily_success:2026-12-03',
      baseAmount: 40,
    });
    expect(dup.awarded).toBe(false);
    expect(userState.totalXp).toBe(130);

    // Revoke restores previous XP & level
    const rev = await revokeXpEvent({
      userId: 'u1',
      sourceKey: 'daily_success:2026-12-03',
    });
    expect(rev).toEqual({ revoked: true, amount: 40 });
    expect(userState.totalXp).toBe(90);
    expect(userState.level).toBe(1);

    // Gambling rewards are never revoked
    const roll = await awardXpEvent({
      userId: 'u1',
      source: 'daily_roll',
      sourceKey: 'daily_roll:2026-12-03',
      baseAmount: 25,
      rarity: 'rare',
    });
    expect(roll.awarded).toBe(true);
    const revRoll = await revokeXpEvent({
      userId: 'u1',
      sourceKey: 'daily_roll:2026-12-03',
    });
    expect(revRoll).toEqual({ revoked: false, amount: 0 });
  });
});
