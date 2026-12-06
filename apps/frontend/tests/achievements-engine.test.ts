import { afterEach, describe, expect, it, vi } from 'vitest';
import * as dbMod from '../lib/server/db';
import * as xpEngineMod from '../lib/server/utils/xpEngine';
import {
  ACHIEVEMENT_BY_CODE,
  ACHIEVEMENT_CATALOG,
  computeUnlockedCosmetics,
} from '../lib/constants/achievementsCatalog';
import {
  collectHealthAchievementSignals,
  computeAchievementProgress,
  EMPTY_HEALTH_SIGNALS,
  evaluateAndSyncUserAchievements,
  type AchievementSignals,
} from '../lib/server/utils/achievementEngine';

function makeSignals(overrides: Partial<AchievementSignals> = {}): AchievementSignals {
  return {
    totalDaysCompleted: 0,
    maxStreak: 0,
    totalChallengesCompleted: 0,
    hardChallengesCompleted: 0,
    periodGoalsCompletedCount: 0,
    weightLogsCount: 0,
    completedSideQuestsCount: 0,
    squadMembershipsCount: 0,
    squadWinsCount: 0,
    ...EMPTY_HEALTH_SIGNALS,
    ...overrides,
  };
}

describe('achievementsCatalog & achievementEngine', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('catálogo tiene códigos únicos y progresos puros para todas las categorías', () => {
    const codes = new Set(ACHIEVEMENT_CATALOG.map((d) => d.code));
    expect(codes.size).toBe(ACHIEVEMENT_CATALOG.length);
    expect(ACHIEVEMENT_CATALOG.length).toBe(25);

    const signals = makeSignals({
      totalDaysCompleted: 12,
      maxStreak: 14,
      totalChallengesCompleted: 1,
      hardChallengesCompleted: 1,
      periodGoalsCompletedCount: 4,
      weightLogsCount: 10,
      completedSideQuestsCount: 5,
      squadMembershipsCount: 1,
      squadWinsCount: 3,
      workoutsCount: 15,
      workoutTotalMinutes: 1050,
      hasIndoorWorkout: true,
      hasOutdoorWorkout: true,
      hasStravaConnected: true,
      stepsGoalDaysCount: 7,
      totalSteps: 52000,
      fastingCompletedCount: 10,
      hydrationDaysCount: 7,
      mealsCount: 25,
    });

    expect(computeAchievementProgress(ACHIEVEMENT_BY_CODE.get('challenge_75_hard')!, signals)).toBe(1);
    expect(computeAchievementProgress(ACHIEVEMENT_BY_CODE.get('workout_hybrid')!, signals)).toBe(2);
    expect(computeAchievementProgress(ACHIEVEMENT_BY_CODE.get('workout_minutes_1000')!, signals)).toBe(1050);
    expect(computeAchievementProgress(ACHIEVEMENT_BY_CODE.get('steps_total_50k')!, signals)).toBe(52000);
    expect(computeAchievementProgress(ACHIEVEMENT_BY_CODE.get('fasting_10')!, signals)).toBe(10);
    expect(computeAchievementProgress(ACHIEVEMENT_BY_CODE.get('hydration_days_7')!, signals)).toBe(7);
    expect(computeAchievementProgress(ACHIEVEMENT_BY_CODE.get('meals_25')!, signals)).toBe(25);
    expect(computeAchievementProgress(ACHIEVEMENT_BY_CODE.get('side_quest_5')!, signals)).toBe(5);
    expect(computeAchievementProgress(ACHIEVEMENT_BY_CODE.get('squad_win_1')!, signals)).toBe(3);
  });

  it('regla de justicia: nunca revoca un logro ya desbloqueado si baja la racha', async () => {
    const unlockedDate = new Date('2026-11-15T12:00:00Z');
    const updateMock = vi.fn(async ({ data }: any) => ({ id: 'ach-streak-7', ...data }));
    const createMock = vi.fn(async ({ data }: any) => ({ id: `new-${data.code}`, ...data }));

    vi.spyOn(dbMod, 'getCorePrisma').mockReturnValue({
      achievement: { update: updateMock, create: createMock },
    } as any);
    const awardSpy = vi.spyOn(xpEngineMod, 'safeAwardXpEvent').mockResolvedValue(null);

    const { achievements, newlyUnlocked } = await evaluateAndSyncUserAchievements({
      userId: 'u1',
      coreSignals: {
        totalDaysCompleted: 0,
        maxStreak: 0, // racha actual volvió a 0
        totalChallengesCompleted: 0,
        hardChallengesCompleted: 0,
        periodGoalsCompletedCount: 0,
        weightLogsCount: 0,
        completedSideQuestsCount: 0,
        squadMembershipsCount: 0,
        squadWinsCount: 0,
      },
      healthSignals: EMPTY_HEALTH_SIGNALS,
      existingAchievements: [
        {
          id: 'ach-streak-7',
          code: 'streak_7',
          category: 'challenge',
          tier: 'silver',
          xpReward: 120,
          title: 'Constancia',
          description: 'Alcanzar una racha de 7 días consecutivos.',
          icon: 'flame',
          color: 'bg-sky-500/15 text-sky-400',
          progress: 7,
          total: 7,
          unlocked: true,
          unlockedAt: unlockedDate,
        },
      ],
    });

    const streak7 = achievements.find((a) => a.code === 'streak_7')!;
    expect(streak7.unlocked).toBe(true);
    expect(streak7.progress).toBe(7);
    expect(streak7.unlockedAt).toEqual(unlockedDate);
    expect(newlyUnlocked.find((a) => a.code === 'streak_7')).toBeUndefined();
    expect(awardSpy).not.toHaveBeenCalled();
  });

  it('migra fila legacy sin code matcheando por legacyTitle y otorga XP una sola vez al desbloquear', async () => {
    const legacyUnlockedAt = new Date('2026-11-01T10:00:00Z');
    const updateMock = vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data }));
    const createMock = vi.fn(async ({ data }: any) => ({ id: `created-${data.code}`, ...data }));

    vi.spyOn(dbMod, 'getCorePrisma').mockReturnValue({
      achievement: { update: updateMock, create: createMock },
    } as any);
    const awardSpy = vi.spyOn(xpEngineMod, 'safeAwardXpEvent').mockResolvedValue({
      awarded: true,
      source: 'achievement',
      amount: 120,
      isCrit: false,
    });

    const { achievements, newlyUnlocked } = await evaluateAndSyncUserAchievements({
      userId: 'u1',
      coreSignals: {
        totalDaysCompleted: 1,
        maxStreak: 7, // recién desbloquea streak_7
        totalChallengesCompleted: 0,
        hardChallengesCompleted: 0,
        periodGoalsCompletedCount: 0,
        weightLogsCount: 0,
        completedSideQuestsCount: 0,
        squadMembershipsCount: 0,
        squadWinsCount: 0,
      },
      healthSignals: EMPTY_HEALTH_SIGNALS,
      existingAchievements: [
        {
          id: 'legacy-1',
          code: null,
          title: 'Primer Paso', // ya desbloqueado en esquema legacy
          progress: 1,
          total: 1,
          unlocked: true,
          unlockedAt: legacyUnlockedAt,
        },
      ],
    });

    const firstDay = achievements.find((a) => a.code === 'first_day')!;
    expect(firstDay.id).toBe('legacy-1');
    expect(firstDay.unlocked).toBe(true);
    expect(firstDay.unlockedAt).toEqual(legacyUnlockedAt);

    expect(newlyUnlocked.map((a) => a.code)).toEqual(['streak_7']);
    expect(awardSpy).toHaveBeenCalledTimes(1);
    expect(awardSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'u1',
        source: 'achievement',
        sourceKey: 'achievement:streak_7',
        baseAmount: 120,
        rarity: 'rare',
      })
    );
  });

  it('collectHealthAchievementSignals tolera fallos de Health DB devolviendo señales vacías', async () => {
    vi.spyOn(dbMod, 'getHealthPrisma').mockImplementation(() => {
      throw new Error('Health DB down');
    });
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const signals = await collectHealthAchievementSignals('u1');
    expect(signals).toEqual(EMPTY_HEALTH_SIGNALS);
    expect(warnSpy).toHaveBeenCalled();
  });

  it('computeUnlockedCosmetics combina cosméticos por nivel y por logros desbloqueados', () => {
    const lowLevel = computeUnlockedCosmetics(1, []);
    expect(lowLevel.avatarFrames).toEqual(['none', 'neon-ring']);
    expect(lowLevel.cardFinishes).toEqual(['matte']);
    expect(lowLevel.titles).toEqual([]);

    const withAchievements = computeUnlockedCosmetics(3, [
      'streak_7',
      'streak_14',
      'workout_minutes_1000',
      'challenge_75',
      'challenge_75_hard',
    ]);
    expect(withAchievements.avatarFrames).toContain('gold-crest');
    expect(withAchievements.avatarFrames).toContain('conic-aura');
    expect(withAchievements.cardFinishes).toContain('obsidian-foil');
    expect(withAchievements.cardFinishes).toContain('prismatic');
    expect(withAchievements.titles).toEqual([{ id: 'title-constancia', label: 'Constante' }]);
  });
});
