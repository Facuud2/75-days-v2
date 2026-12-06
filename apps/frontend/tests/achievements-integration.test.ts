import { afterEach, describe, expect, it, vi } from 'vitest';
import * as dbMod from '../lib/server/db';
import * as xpEngineMod from '../lib/server/utils/xpEngine';
import { buildUserProfilePayload } from '../lib/server/controllers/core/userController';
import { equipCosmetics } from '../lib/server/controllers/core/cosmeticsController';
import { getPublicProfileHandler } from '../lib/server/controllers/core/publicProfileController';
import { EMPTY_HEALTH_SIGNALS } from '../lib/server/utils/achievementEngine';

function createMockRes() {
  const headers: Record<string, string> = {};
  const res: any = {
    statusCode: 200,
    body: null,
    headers,
    setHeader(name: string, value: string) {
      headers[name] = value;
      return this;
    },
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(data: any) {
      this.body = data;
      return this;
    },
  };
  return res;
}

describe('Achievements Backend Integration', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('buildUserProfilePayload recolecta señales reales Core + Health, desbloquea logros, otorga XP y habilita cosméticos (idempotente en 2da lectura)', async () => {
    const persistedRows: any[] = [];
    const userRecord = {
      id: 'u-int-1',
      name: 'Facu Integration',
      email: 'facu@test.com',
      avatarUrl: null,
      bannerUrl: null,
      profileQuote: null,
      registeredAt: new Date('2026-10-01T00:00:00Z'),
      planTier: 'basico',
      cosmeticPoints: 0,
      level: 1,
      googleId: null,
      passwordHash: 'hash',
      weight: 80,
      targetWeight: 75,
      height: 178,
      equippedAvatarFrame: 'none',
      equippedCardFinish: 'matte',
      equippedBanner: 'none',
      equippedTheme: null,
      equippedTitle: null,
      pinnedAchievementCodes: [],
      isPublicProfile: true,
      publicHandle: 'facu_int',
      publicShowChallenge: true,
      challenges: [
        {
          difficulty: 'Hard',
          challengesCompleted: 1,
          streak: 14,
          dailyLogs: [
            { date: '2026-11-01', status: 'success', weight: 79.5 },
            { date: '2026-11-02', status: 'success', weight: 79.2 },
            { date: '2026-11-03', status: 'fail', weight: 0 },
          ],
          periodGoals: [{ id: 'pg-1' }, { id: 'pg-2' }, { id: 'pg-3' }, { id: 'pg-4' }],
        },
      ],
      sideQuests: [
        { id: 'sq-1', title: 'Leer', completionCount: 1, completed: true },
        { id: 'sq-2', title: 'Meditar', completionCount: 0, completed: true },
      ],
      achievements: persistedRows,
    };

    const corePrismaMock = {
      user: {
        findUnique: vi.fn(async () => ({
          ...userRecord,
          achievements: [...persistedRows],
        })),
      },
      squadMember: { count: vi.fn(async () => 1) },
      squadDailySnapshot: { count: vi.fn(async () => 2) },
      userCosmetic: { findMany: vi.fn(async () => []) },
      achievement: {
        create: vi.fn(async ({ data }: any) => {
          const created = { id: `ach-${data.code}`, ...data };
          persistedRows.push(created);
          return created;
        }),
        update: vi.fn(async ({ where, data }: any) => {
          const idx = persistedRows.findIndex((r) => r.id === where.id);
          const updated = { id: where.id, ...data };
          if (idx >= 0) persistedRows[idx] = updated;
          return updated;
        }),
      },
    };

    vi.spyOn(dbMod, 'getCorePrisma').mockReturnValue(corePrismaMock as any);
    vi.spyOn(dbMod, 'getHealthPrisma').mockReturnValue({
      workoutEntry: {
        aggregate: vi.fn(async () => ({ _count: { _all: 1 }, _sum: { durationMin: 45 } })),
        findMany: vi.fn(async () => [{ environment: 'home' }]),
        count: vi.fn(async () => 0),
      },
      userHealthProfile: {
        findUnique: vi.fn(async () => ({
          dailyStepGoal: 8000,
          stravaAccessToken: null,
          stravaAthleteId: null,
        })),
      },
      dailySteps: {
        aggregate: vi.fn(async () => ({ _sum: { steps: 10000 } })),
        count: vi.fn(async () => 1),
      },
      fastingSession: { count: vi.fn(async () => 1) },
      hydrationLog: { findMany: vi.fn(async () => [{ date: '2026-11-01' }]) },
      mealEntry: { count: vi.fn(async () => 3) },
    } as any);

    const awardSpy = vi.spyOn(xpEngineMod, 'safeAwardXpEvent').mockResolvedValue({
      awarded: true,
      source: 'achievement',
      amount: 50,
      isCrit: false,
    });
    vi.spyOn(xpEngineMod, 'buildUserProgression').mockResolvedValue({
      level: 1,
      totalXp: 0,
      cosmeticPoints: 0,
    } as any);

    // 1ra lectura: debe desbloquear logros correspondientes y otorgar XP + cosméticos
    const firstPayload = await buildUserProfilePayload('u-int-1', '2026-12-06');
    expect(firstPayload).not.toBeNull();
    expect(firstPayload!.achievements).toHaveLength(25);

    const unlockedCodes = firstPayload!.achievements
      .filter((a: any) => a.unlocked)
      .map((a: any) => a.code);
    expect(unlockedCodes).toEqual(
      expect.arrayContaining([
        'first_day',
        'streak_7',
        'streak_14',
        'period_goals_4',
        'challenge_75',
        'challenge_75_hard',
        'workout_1',
        'fasting_1',
        'side_quest_1',
        'squad_member',
        'squad_win_1',
      ])
    );

    expect(firstPayload!.newlyUnlockedAchievements?.length).toBe(unlockedCodes.length);
    expect(awardSpy).toHaveBeenCalledTimes(unlockedCodes.length);

    // Aunque el usuario sea Nivel 1, los cosméticos vinculados a logros desbloqueados deben estar disponibles
    expect(firstPayload!.cosmetics.unlocked.avatarFrames).toEqual(
      expect.arrayContaining(['gold-crest', 'conic-aura'])
    );
    expect(firstPayload!.cosmetics.unlocked.cardFinishes).toContain('prismatic');
    expect(firstPayload!.cosmetics.unlocked.titles).toContainEqual({
      id: 'title-constancia',
      label: 'Constante',
    });

    // 2da lectura: idempotente -> no vuelve a emitir newlyUnlockedAchievements ni XP
    awardSpy.mockClear();
    const secondPayload = await buildUserProfilePayload('u-int-1', '2026-12-06');
    expect(secondPayload!.newlyUnlockedAchievements).toBeUndefined();
    expect(awardSpy).not.toHaveBeenCalled();
  });

  it('equipCosmetics valida fijado de logros (403 si bloqueado, normaliza legacy, máx 3) y cosméticos por logro', async () => {
    let savedUserState = {
      id: 'u-cos-1',
      totalXp: 0,
      cosmeticPoints: 0,
      level: 1,
      planTier: 'basico',
      equippedAvatarFrame: 'none',
      equippedCardFinish: 'matte',
      equippedBanner: 'none',
      equippedTheme: null as string | null,
      equippedTitle: null as string | null,
      pinnedAchievementCodes: [] as string[],
    };

    const unlockedAchievements = [
      { code: 'first_day', title: 'Primer Paso', icon: 'footprints', tier: 'bronze', category: 'challenge' },
      { code: 'streak_7', title: 'Constancia', icon: 'flame', tier: 'silver', category: 'challenge' },
      { code: 'streak_14', title: 'Pulso Firme', icon: 'flame', tier: 'silver', category: 'challenge' },
      { code: 'workout_1', title: 'Primera Sesión', icon: 'dumbbell', tier: 'bronze', category: 'fitness' },
    ];

    const prismaMock = {
      user: {
        findUnique: vi.fn(async () => ({ ...savedUserState })),
        update: vi.fn(async ({ data }: any) => {
          savedUserState = { ...savedUserState, ...data };
          return savedUserState;
        }),
      },
      userCosmetic: { findMany: vi.fn(async () => []) },
      achievement: { findMany: vi.fn(async () => unlockedAchievements) },
    };

    vi.spyOn(dbMod, 'getCorePrisma').mockReturnValue(prismaMock as any);

    // 1) Intentar fijar un logro bloqueado -> 403
    const lockedPinRes = createMockRes();
    await equipCosmetics(
      { user: { id: 'u-cos-1' }, body: { pinnedAchievementCodes: ['streak_30'] } } as any,
      lockedPinRes
    );
    expect(lockedPinRes.statusCode).toBe(403);

    // 2) Fijar 3 logros desbloqueados mezclando legacyTitle + code + duplicado -> 200 y normalizado
    const validPinRes = createMockRes();
    await equipCosmetics(
      {
        user: { id: 'u-cos-1' },
        body: { pinnedAchievementCodes: ['Primer Paso', 'streak_7', 'streak_14'] },
      } as any,
      validPinRes
    );
    expect(validPinRes.statusCode).toBe(200);
    expect(validPinRes.body.equipped.pinnedAchievementCodes).toEqual([
      'first_day',
      'streak_7',
      'streak_14',
    ]);

    // 3) Equipar título y marco desbloqueados por logro en Nivel 1 -> 200
    const equipByAchRes = createMockRes();
    await equipCosmetics(
      {
        user: { id: 'u-cos-1' },
        body: { title: 'title-constancia', avatarFrame: 'gold-crest' },
      } as any,
      equipByAchRes
    );
    expect(equipByAchRes.statusCode).toBe(200);
    expect(equipByAchRes.body.equipped.title).toBe('title-constancia');
    expect(equipByAchRes.body.equipped.avatarFrame).toBe('gold-crest');

    // 4) Intentar equipar acabado de logro bloqueado (obsidian-foil requiere workout_minutes_1000 o Nivel 8 / Pro) -> 403
    const lockedCosmeticRes = createMockRes();
    await equipCosmetics(
      {
        user: { id: 'u-cos-1' },
        body: { cardFinish: 'obsidian-foil' },
      } as any,
      lockedCosmeticRes
    );
    expect(lockedCosmeticRes.statusCode).toBe(403);
  });

  it('getPublicProfileHandler proyecta los logros fijados en pinnedAchievements', async () => {
    const unlockedAt = new Date('2026-12-01T12:00:00Z');
    vi.spyOn(dbMod, 'getCorePrisma').mockReturnValue({
      user: {
        findUnique: vi.fn(async () => ({
          id: 'u-pub-1',
          name: 'Facu Public',
          avatarUrl: null,
          bannerUrl: null,
          profileQuote: 'Sin excusas',
          registeredAt: new Date('2026-10-01T00:00:00Z'),
          totalXp: 300,
          level: 2,
          planTier: 'basico',
          equippedAvatarFrame: 'none',
          equippedCardFinish: 'matte',
          equippedBanner: 'none',
          equippedTitle: 'title-constancia',
          pinnedAchievementCodes: ['first_day', 'streak_7'],
          publicHandle: 'facu_pub',
          isPublicProfile: true,
          publicShowChallenge: true,
          achievements: [
            {
              id: 'a-1',
              code: 'first_day',
              category: 'challenge',
              tier: 'bronze',
              xpReward: 50,
              title: 'Primer Paso',
              description: 'Completar tu primer día.',
              icon: 'footprints',
              unlockedAt,
            },
            {
              id: 'a-2',
              code: 'streak_7',
              category: 'challenge',
              tier: 'silver',
              xpReward: 120,
              title: 'Constancia',
              description: 'Alcanzar 7 días.',
              icon: 'flame',
              unlockedAt,
            },
          ],
          challenges: [],
          cosmetics: [],
        })),
      },
    } as any);

    const res = createMockRes();
    await getPublicProfileHandler({ params: { handle: 'facu_pub' } } as any, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.pinnedAchievements).toEqual([
      { code: 'first_day', title: 'Primer Paso', icon: 'footprints', tier: 'bronze' },
      { code: 'streak_7', title: 'Constancia', icon: 'flame', tier: 'silver' },
    ]);
    expect(res.body.achievements.unlockedCount).toBe(2);
    expect(res.body.achievements.totalCount).toBe(25);
  });
});
