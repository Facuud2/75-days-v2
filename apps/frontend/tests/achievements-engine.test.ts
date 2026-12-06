import { afterEach, describe, expect, it, vi } from 'vitest';
import * as dbMod from '../lib/server/db';
import * as xpEngineMod from '../lib/server/utils/xpEngine';
import {
  ACHIEVEMENT_BY_CODE,
  ACHIEVEMENT_CATALOG,
  computeUnlockedCosmetics,
} from '../lib/constants/achievementsCatalog';
import { getCosmeticById } from '../lib/utils/cosmeticsCatalog';
import { Award, getAchievementIcon } from '../components/profile/AchievementIcon';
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

  it('evalúa los 25 códigos en umbral exacto (total - 1 vs total), clamp > total, negativos y decimales', async () => {
    const signalForCode = (code: string, value: number): Partial<AchievementSignals> => {
      switch (code) {
        case 'first_day':
          return { totalDaysCompleted: value };
        case 'streak_7':
        case 'streak_14':
        case 'streak_30':
          return { maxStreak: value };
        case 'period_goals_4':
          return { periodGoalsCompletedCount: value };
        case 'challenge_75':
          return { totalChallengesCompleted: value };
        case 'challenge_75_hard':
          return { hardChallengesCompleted: value };
        case 'workout_1':
        case 'workout_10':
        case 'workout_50':
          return { workoutsCount: value };
        case 'workout_minutes_1000':
          return { workoutTotalMinutes: value };
        case 'workout_hybrid':
          if (value <= 0) return { hasIndoorWorkout: false, hasOutdoorWorkout: false };
          if (value === 1) return { hasIndoorWorkout: true, hasOutdoorWorkout: false };
          return { hasIndoorWorkout: true, hasOutdoorWorkout: true };
        case 'strava_connected':
          return { hasStravaConnected: value >= 1 };
        case 'weight_logs_10':
          return { weightLogsCount: value };
        case 'steps_goal_7':
          return { stepsGoalDaysCount: value };
        case 'steps_total_50k':
          return { totalSteps: value };
        case 'fasting_1':
        case 'fasting_10':
          return { fastingCompletedCount: value };
        case 'hydration_days_7':
          return { hydrationDaysCount: value };
        case 'meals_25':
          return { mealsCount: value };
        case 'side_quest_1':
        case 'side_quest_5':
          return { completedSideQuestsCount: value };
        case 'squad_member':
          return { squadMembershipsCount: value };
        case 'squad_win_1':
        case 'squad_win_10':
          return { squadWinsCount: value };
        default:
          throw new Error(`Código no mapeado en test: ${code}`);
      }
    };

    vi.spyOn(dbMod, 'getCorePrisma').mockReturnValue({} as any);
    vi.spyOn(xpEngineMod, 'safeAwardXpEvent').mockResolvedValue(null);

    for (const def of ACHIEVEMENT_CATALOG) {
      // Umbral total - 1 -> bloqueado
      const belowSignals = makeSignals(signalForCode(def.code, def.total - 1));
      const resBelow = await evaluateAndSyncUserAchievements({
        userId: 'u-matrix',
        coreSignals: belowSignals,
        healthSignals: belowSignals,
        existingAchievements: [],
      });
      const achBelow = resBelow.achievements.find((a) => a.code === def.code)!;
      expect(achBelow.unlocked).toBe(false);
      expect(achBelow.progress).toBe(def.total - 1);

      // Umbral exacto total -> desbloqueado
      const exactSignals = makeSignals(signalForCode(def.code, def.total));
      const resExact = await evaluateAndSyncUserAchievements({
        userId: 'u-matrix',
        coreSignals: exactSignals,
        healthSignals: exactSignals,
        existingAchievements: [],
      });
      const achExact = resExact.achievements.find((a) => a.code === def.code)!;
      expect(achExact.unlocked).toBe(true);
      expect(achExact.progress).toBe(def.total);

      // Por encima de total -> clamp al total
      const overSignals = makeSignals(signalForCode(def.code, def.total + 50));
      const resOver = await evaluateAndSyncUserAchievements({
        userId: 'u-matrix',
        coreSignals: overSignals,
        healthSignals: overSignals,
        existingAchievements: [],
      });
      const achOver = resOver.achievements.find((a) => a.code === def.code)!;
      expect(achOver.unlocked).toBe(true);
      expect(achOver.progress).toBe(def.total);
    }

    // Negativos y decimales se sanean con Math.max(0, Math.floor(rawProgress))
    const edgeSignals = makeSignals({
      totalDaysCompleted: -5,
      maxStreak: 6.9,
      workoutTotalMinutes: 999.8,
    });
    const resEdge = await evaluateAndSyncUserAchievements({
      userId: 'u-edge',
      coreSignals: edgeSignals,
      healthSignals: edgeSignals,
      existingAchievements: [],
    });
    expect(resEdge.achievements.find((a) => a.code === 'first_day')!.progress).toBe(0);
    expect(resEdge.achievements.find((a) => a.code === 'streak_7')!.progress).toBe(6);
    expect(resEdge.achievements.find((a) => a.code === 'streak_7')!.unlocked).toBe(false);
    expect(resEdge.achievements.find((a) => a.code === 'workout_minutes_1000')!.progress).toBe(999);
    expect(resEdge.achievements.find((a) => a.code === 'workout_minutes_1000')!.unlocked).toBe(false);
  });

  it('evalúa combinaciones de workout_hybrid y strava_connected', () => {
    const hybrid = ACHIEVEMENT_BY_CODE.get('workout_hybrid')!;
    const strava = ACHIEVEMENT_BY_CODE.get('strava_connected')!;

    expect(computeAchievementProgress(hybrid, makeSignals({ hasIndoorWorkout: true, hasOutdoorWorkout: false }))).toBe(1);
    expect(computeAchievementProgress(hybrid, makeSignals({ hasIndoorWorkout: false, hasOutdoorWorkout: true }))).toBe(1);
    expect(computeAchievementProgress(hybrid, makeSignals({ hasIndoorWorkout: true, hasOutdoorWorkout: true }))).toBe(2);

    expect(computeAchievementProgress(strava, makeSignals({ hasStravaConnected: false }))).toBe(0);
    expect(computeAchievementProgress(strava, makeSignals({ hasStravaConnected: true }))).toBe(1);
  });

  it('collectHealthAchievementSignals agrega métricas reales de Health DB, usa dailyStepGoal personalizado o fallback 8000', async () => {
    const dailyStepsCountMock = vi.fn(async () => 9);
    const fastingCountMock = vi.fn(async () => 4);

    vi.spyOn(dbMod, 'getHealthPrisma').mockReturnValue({
      workoutEntry: {
        aggregate: vi.fn(async () => ({ _count: { _all: 12 }, _sum: { durationMin: 640 } })),
        findMany: vi.fn(async () => [{ environment: 'GYM' }, { environment: 'Outdoor' }]),
        count: vi.fn(async () => 2),
      },
      userHealthProfile: {
        findUnique: vi.fn(async () => ({
          dailyStepGoal: 10000,
          stravaAccessToken: null,
          stravaAthleteId: null,
        })),
      },
      dailySteps: {
        aggregate: vi.fn(async () => ({ _sum: { steps: 75000 } })),
        count: dailyStepsCountMock,
      },
      fastingSession: { count: fastingCountMock },
      hydrationLog: {
        findMany: vi.fn(async () => [{ date: '2026-12-01' }, { date: '2026-12-02' }, { date: '2026-12-03' }]),
      },
      mealEntry: { count: vi.fn(async () => 18) },
    } as any);

    const signals = await collectHealthAchievementSignals('u1');
    expect(signals).toEqual({
      workoutsCount: 12,
      workoutTotalMinutes: 640,
      hasIndoorWorkout: true,
      hasOutdoorWorkout: true,
      hasStravaConnected: true,
      stepsGoalDaysCount: 9,
      totalSteps: 75000,
      fastingCompletedCount: 4,
      hydrationDaysCount: 3,
      mealsCount: 18,
    });
    expect(dailyStepsCountMock).toHaveBeenCalledWith({
      where: { userId: 'u1', steps: { gte: 10000 } },
    });
    expect(fastingCountMock).toHaveBeenCalledWith({
      where: { userId: 'u1', status: { in: ['completed', 'capped'] } },
    });

    // Fallback a 8000 si userHealthProfile es null o dailyStepGoal <= 0, y soporta stravaAccessToken
    const fallbackStepsCountMock = vi.fn(async () => 3);
    vi.spyOn(dbMod, 'getHealthPrisma').mockReturnValue({
      workoutEntry: {
        aggregate: vi.fn(async () => ({ _count: { _all: 1 }, _sum: { durationMin: 30 } })),
        findMany: vi.fn(async () => [{ environment: 'home' }]),
        count: vi.fn(async () => 0),
      },
      userHealthProfile: {
        findUnique: vi.fn(async () => ({
          dailyStepGoal: 0,
          stravaAccessToken: 'tok-123',
          stravaAthleteId: null,
        })),
      },
      dailySteps: {
        aggregate: vi.fn(async () => ({ _sum: { steps: 12000 } })),
        count: fallbackStepsCountMock,
      },
      fastingSession: { count: vi.fn(async () => 0) },
      hydrationLog: { findMany: vi.fn(async () => []) },
      mealEntry: { count: vi.fn(async () => 0) },
    } as any);

    const fallbackSignals = await collectHealthAchievementSignals('u2');
    expect(fallbackSignals.hasIndoorWorkout).toBe(true);
    expect(fallbackSignals.hasOutdoorWorkout).toBe(false);
    expect(fallbackSignals.hasStravaConnected).toBe(true);
    expect(fallbackStepsCountMock).toHaveBeenCalledWith({
      where: { userId: 'u2', steps: { gte: 8000 } },
    });

    // Degradación segura con cliente Health vacío o null
    vi.spyOn(dbMod, 'getHealthPrisma').mockReturnValue(null as any);
    expect(await collectHealthAchievementSignals('u3')).toEqual(EMPTY_HEALTH_SIGNALS);
    vi.spyOn(dbMod, 'getHealthPrisma').mockReturnValue({} as any);
    expect(await collectHealthAchievementSignals('u3')).toEqual(EMPTY_HEALTH_SIGNALS);
  });

  it('migra los 4 legacyTitle, evita updates redundantes y otorga XP por múltiples desbloqueos', async () => {
    const legacyDates = {
      'Primer Paso': new Date('2026-10-01T10:00:00Z'),
      Constancia: new Date('2026-10-08T10:00:00Z'),
      Disciplina: new Date('2026-11-15T10:00:00Z'),
      'Fuerza de Voluntad': new Date('2026-11-20T10:00:00Z'),
    };
    const updateMock = vi.fn(async ({ where, data }: any) => ({ id: where.id, ...data }));
    const createMock = vi.fn(async ({ data }: any) => ({ id: `created-${data.code}`, ...data }));

    vi.spyOn(dbMod, 'getCorePrisma').mockReturnValue({
      achievement: { update: updateMock, create: createMock },
    } as any);
    const awardSpy = vi.spyOn(xpEngineMod, 'safeAwardXpEvent').mockResolvedValue({
      awarded: true,
      source: 'achievement',
      amount: 50,
      isCrit: false,
    });

    const { achievements, newlyUnlocked } = await evaluateAndSyncUserAchievements({
      userId: 'u-legacy',
      coreSignals: {
        totalDaysCompleted: 1,
        maxStreak: 7,
        totalChallengesCompleted: 1,
        hardChallengesCompleted: 0,
        periodGoalsCompletedCount: 0,
        weightLogsCount: 10,
        completedSideQuestsCount: 1, // nuevo desbloqueo
        squadMembershipsCount: 1, // nuevo desbloqueo
        squadWinsCount: 0,
      },
      healthSignals: { ...EMPTY_HEALTH_SIGNALS, workoutsCount: 1 }, // nuevo desbloqueo
      existingAchievements: [
        { id: 'leg-1', code: null, title: 'Primer Paso', progress: 1, total: 1, unlocked: true, unlockedAt: legacyDates['Primer Paso'] },
        { id: 'leg-2', code: null, title: 'Constancia', progress: 7, total: 7, unlocked: true, unlockedAt: legacyDates.Constancia },
        { id: 'leg-3', code: null, title: 'Disciplina', progress: 1, total: 1, unlocked: true, unlockedAt: legacyDates.Disciplina },
        { id: 'leg-4', code: null, title: 'Fuerza de Voluntad', progress: 10, total: 10, unlocked: true, unlockedAt: legacyDates['Fuerza de Voluntad'] },
      ],
    });

    expect(achievements.find((a) => a.code === 'first_day')!.id).toBe('leg-1');
    expect(achievements.find((a) => a.code === 'streak_7')!.id).toBe('leg-2');
    expect(achievements.find((a) => a.code === 'challenge_75')!.id).toBe('leg-3');
    expect(achievements.find((a) => a.code === 'weight_logs_10')!.id).toBe('leg-4');

    expect(newlyUnlocked.map((a) => a.code).sort()).toEqual([
      'side_quest_1',
      'squad_member',
      'workout_1',
    ]);
    expect(awardSpy).toHaveBeenCalledTimes(3);
    for (const unlocked of newlyUnlocked) {
      expect(awardSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'u-legacy',
          source: 'achievement',
          sourceKey: `achievement:${unlocked.code}`,
          baseAmount: unlocked.xpReward,
          allowCrit: false,
        })
      );
    }

    // Si todas las filas ya están sincronizadas, no debe llamar update ni create
    const syncedUpdateMock = vi.fn();
    const syncedCreateMock = vi.fn();
    vi.spyOn(dbMod, 'getCorePrisma').mockReturnValue({
      achievement: { update: syncedUpdateMock, create: syncedCreateMock },
    } as any);
    awardSpy.mockClear();

    const secondPass = await evaluateAndSyncUserAchievements({
      userId: 'u-legacy',
      coreSignals: {
        totalDaysCompleted: 1,
        maxStreak: 7,
        totalChallengesCompleted: 1,
        hardChallengesCompleted: 0,
        periodGoalsCompletedCount: 0,
        weightLogsCount: 10,
        completedSideQuestsCount: 1,
        squadMembershipsCount: 1,
        squadWinsCount: 0,
      },
      healthSignals: { ...EMPTY_HEALTH_SIGNALS, workoutsCount: 1 },
      existingAchievements: achievements.map((a) => ({
        id: a.id,
        code: a.code,
        category: a.category,
        tier: a.tier,
        xpReward: a.xpReward,
        title: a.title,
        description: a.description,
        icon: a.icon,
        color: a.color,
        progress: a.progress,
        total: a.total,
        unlocked: a.unlocked,
        unlockedAt: a.unlockedAt,
      })),
    });

    expect(syncedUpdateMock).not.toHaveBeenCalled();
    expect(syncedCreateMock).not.toHaveBeenCalled();
    expect(secondPass.newlyUnlocked).toEqual([]);
    expect(awardSpy).not.toHaveBeenCalled();
  });

  it('mantiene consistencia cruzada entre ACHIEVEMENT_CATALOG, COSMETICS_CATALOG y AchievementIcon', () => {
    for (const def of ACHIEVEMENT_CATALOG) {
      if (def.rewardCosmetic) {
        const cosmetic = getCosmeticById(def.rewardCosmetic.id, def.rewardCosmetic.type);
        expect(cosmetic, `Cosmético faltante para ${def.code}`).toBeDefined();
        expect(cosmetic!.requiredAchievementCode).toBe(def.code);
      }

      const icon = getAchievementIcon(def.code, def.title);
      expect(icon).toBeDefined();
      // Solo squad_win_1 ("Primer Podio") usa Award intencionalmente; el resto tiene icono específico
      if (def.code !== 'squad_win_1') {
        expect(icon, `Ícono genérico inesperado para ${def.title}`).not.toBe(Award);
      }
    }
  });
});
