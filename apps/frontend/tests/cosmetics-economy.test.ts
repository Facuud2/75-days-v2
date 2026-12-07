import { afterEach, describe, expect, it, vi } from 'vitest';
import * as dbMod from '../lib/server/db';
import { awardXpEvent, revokeXpEvent } from '../lib/server/utils/xpEngine';
import { buildPublicProfileByHandle } from '../lib/server/controllers/core/publicProfileController';

describe('cosmetics economy & plan downgrade', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('awardXpEvent y revokeXpEvent sincronizan totalXp y cosmeticPoints sin bajar de 0', async () => {
    let totalXp = 100;
    let cosmeticPoints = 40; // Ya gastó 60 puntos previamente
    let level = 2;
    let storedEvent: { id: string; amount: number } | null = null;

    const dbClient: any = {
      xpEvent: {
        findUnique: vi.fn().mockImplementation(async () => storedEvent),
        create: vi.fn().mockImplementation(async ({ data }: any) => {
          storedEvent = { id: 'ev-1', amount: data.amount };
          return storedEvent;
        }),
        delete: vi.fn().mockImplementation(async () => {
          storedEvent = null;
        }),
      },
      user: {
        findUnique: vi.fn().mockImplementation(async () => ({
          totalXp,
          cosmeticPoints,
          level,
        })),
        update: vi.fn().mockImplementation(async ({ data }: any) => {
          totalXp = data.totalXp;
          cosmeticPoints = data.cosmeticPoints;
          level = data.level;
          return { totalXp, cosmeticPoints, level };
        }),
      },
    };
    dbClient.$transaction = vi.fn().mockImplementation(async (fn: any) => fn(dbClient));
    vi.spyOn(dbMod, 'getCorePrisma').mockReturnValue(dbClient);

    const award = await awardXpEvent({
      userId: 'u-1',
      source: 'daily_success',
      sourceKey: 'daily_success:2026-12-06',
      baseAmount: 80,
      allowCrit: false,
    });

    expect(award.awarded).toBe(true);
    expect(award.newTotalXp).toBe(180);
    expect(award.newCosmeticPoints).toBe(120);

    // Simular gasto de 100 puntos (quedan 20)
    cosmeticPoints = 20;

    const revoked = await revokeXpEvent({
      userId: 'u-1',
      sourceKey: 'daily_success:2026-12-06',
    });

    expect(revoked).toEqual({ revoked: true, amount: 80 });
    expect(totalXp).toBe(100);
    expect(cosmeticPoints).toBe(0); // Clamped a 0, nunca negativo
  });

  it('buildPublicProfileByHandle degrada cosméticos Elite si el usuario bajó a plan basico', async () => {
    vi.spyOn(dbMod, 'getCorePrisma').mockReturnValue({
      user: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'u-1',
          name: 'Ex Elite',
          avatarUrl: null,
          bannerUrl: null,
          profileQuote: null,
          registeredAt: new Date('2026-11-01T00:00:00Z'),
          totalXp: 400,
          level: 3,
          planTier: 'basico',
          equippedAvatarFrame: 'elite-crown',
          equippedCardFinish: 'prismatic',
          equippedBanner: 'elite-obsidian',
          equippedTitle: 'title-elite-vanguard',
          pinnedAchievementCodes: [],
          publicHandle: 'ex-elite',
          isPublicProfile: true,
          publicShowChallenge: false,
          achievements: [],
          challenges: [],
          cosmetics: [],
        }),
      },
    } as any);

    const payload = await buildPublicProfileByHandle('ex-elite');
    expect(payload).not.toBeNull();
    expect(payload!.cosmetics).toEqual({
      avatarFrame: 'none',
      cardFinish: 'matte',
      banner: 'none',
      title: null,
      titleLabel: null,
      pinnedAchievementCodes: [],
      profileTheme: 'none',
      profileThemeConfig: null,
    });
  });
});
