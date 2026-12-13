import { afterEach, describe, expect, it, vi } from 'vitest';
import * as dbMod from '../lib/server/db';
import {
  equipCosmetics,
  getUserCosmetics,
  purchaseCosmetic,
} from '../lib/server/controllers/core/cosmeticsController';

function createMockRes() {
  const res: any = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: null as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    setHeader(name: string, value: string) {
      this.headers[name] = value;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
    send(payload?: unknown) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

function makeReq(body: unknown = {}, userId = 'u-1'): any {
  return {
    user: { id: userId },
    body,
    query: {},
    params: {},
    headers: {},
    rawRequest: new Request('http://localhost/api/users/cosmetics'),
  };
}

describe('cosmeticsController', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('getUserCosmetics realiza backfill único cuando cosmeticPoints=0, totalXp>0 y sin compras', async () => {
    const userFindUnique = vi.fn().mockResolvedValue({
      id: 'u-1',
      totalXp: 450,
      cosmeticPoints: 0,
      level: 4,
      planTier: 'basico',
      equippedAvatarFrame: 'none',
      equippedCardFinish: 'matte',
      equippedBanner: 'none',
      equippedTheme: null,
      equippedTitle: null,
      pinnedAchievementCodes: [],
    });
    const userUpdate = vi.fn().mockResolvedValue({});
    const userCosmeticFindMany = vi.fn().mockResolvedValue([]);
    const achievementFindMany = vi.fn().mockResolvedValue([
      { code: 'first_day', title: 'Primer Paso', icon: 'footprints', tier: 'bronze', category: 'challenge' },
    ]);

    vi.spyOn(dbMod, 'getCorePrisma').mockReturnValue({
      user: { findUnique: userFindUnique, update: userUpdate },
      userCosmetic: { findMany: userCosmeticFindMany },
      achievement: { findMany: achievementFindMany },
    } as any);

    const res = createMockRes();
    await getUserCosmetics(makeReq(), res);

    expect(res.statusCode).toBe(200);
    expect(userUpdate).toHaveBeenCalledWith({
      where: { id: 'u-1' },
      data: { cosmeticPoints: 450 },
    });
    expect(res.body.cosmeticPoints).toBe(450);
    expect(res.body.level).toBe(4);
    expect(res.body.unlockedAchievements).toHaveLength(1);
  });

  it('getUserCosmetics NO hace backfill si ya tiene cosméticos comprados y retorna 404 si usuario no existe', async () => {
    const userFindUnique = vi
      .fn()
      .mockResolvedValueOnce({
        id: 'u-1',
        totalXp: 450,
        cosmeticPoints: 0,
        level: 4,
        planTier: 'basico',
        equippedAvatarFrame: 'none',
        equippedCardFinish: 'matte',
        equippedBanner: 'none',
        equippedTheme: null,
        equippedTitle: null,
        pinnedAchievementCodes: [],
      })
      .mockResolvedValueOnce(null);
    const userUpdate = vi.fn();

    vi.spyOn(dbMod, 'getCorePrisma').mockReturnValue({
      user: { findUnique: userFindUnique, update: userUpdate },
      userCosmetic: { findMany: vi.fn().mockResolvedValue([{ cosmeticId: 'ember-pulse' }]) },
      achievement: { findMany: vi.fn().mockResolvedValue([]) },
    } as any);

    const res1 = createMockRes();
    await getUserCosmetics(makeReq(), res1);
    expect(res1.statusCode).toBe(200);
    expect(userUpdate).not.toHaveBeenCalled();
    expect(res1.body.cosmeticPoints).toBe(0);
    expect(res1.body.ownedIds).toEqual(['ember-pulse']);

    const res2 = createMockRes();
    await getUserCosmetics(makeReq(), res2);
    expect(res2.statusCode).toBe(404);
  });

  it('purchaseCosmetic ejecuta débito atómico sin alterar totalXp ni level', async () => {
    let points = 300;
    const owned: Array<{ cosmeticId: string }> = [];

    const txClient = {
      user: {
        findUnique: vi.fn().mockImplementation(async () => ({
          id: 'u-1',
          totalXp: 600,
          cosmeticPoints: points,
          level: 5,
          planTier: 'basico',
          equippedAvatarFrame: 'none',
          equippedCardFinish: 'matte',
          equippedBanner: 'none',
          equippedTheme: null,
          equippedTitle: null,
          pinnedAchievementCodes: [],
        })),
        updateMany: vi.fn().mockImplementation(async ({ where, data }: any) => {
          if (points < where.cosmeticPoints.gte) return { count: 0 };
          points -= data.cosmeticPoints.decrement;
          return { count: 1 };
        }),
        update: vi.fn(),
      },
      userCosmetic: {
        findMany: vi.fn().mockImplementation(async () => [...owned]),
        create: vi.fn().mockImplementation(async ({ data }: any) => {
          owned.push({ cosmeticId: data.cosmeticId });
          return data;
        }),
      },
      achievement: { findMany: vi.fn().mockResolvedValue([]) },
    };

    const prismaMock = {
      ...txClient,
      $transaction: vi.fn().mockImplementation(async (fn: any) => fn(txClient)),
    };

    vi.spyOn(dbMod, 'getCorePrisma').mockReturnValue(prismaMock as any);

    const res = createMockRes();
    await purchaseCosmetic(makeReq({ cosmeticId: 'ember-pulse' }), res);

    expect(res.statusCode).toBe(200);
    expect(res.body.purchasedId).toBe('ember-pulse');
    expect(res.body.cosmeticPoints).toBe(180);
    expect(res.body.totalXp).toBe(600);
    expect(res.body.level).toBe(5);
    expect(res.body.ownedIds).toContain('ember-pulse');
    expect(txClient.user.updateMany).toHaveBeenCalledWith({
      where: { id: 'u-1', cosmeticPoints: { gte: 120 } },
      data: { cosmeticPoints: { decrement: 120 } },
    });
  });

  it('purchaseCosmetic rechaza IDs inválidos, ítems gratuitos, saldo insuficiente, nivel bajo, concurrencia (count=0) y P2002', async () => {
    const baseUser = {
      id: 'u-1',
      totalXp: 100,
      cosmeticPoints: 500,
      level: 1,
      planTier: 'basico',
      equippedAvatarFrame: 'none',
      equippedCardFinish: 'matte',
      equippedBanner: 'none',
      equippedTheme: null,
      equippedTitle: null,
      pinnedAchievementCodes: [],
    };

    let currentUser = { ...baseUser };
    let updateManyCount = 1;
    let createError: any = null;

    const client = {
      user: {
        findUnique: vi.fn().mockImplementation(async () => currentUser),
        updateMany: vi.fn().mockImplementation(async () => ({ count: updateManyCount })),
        update: vi.fn(),
      },
      userCosmetic: {
        findMany: vi.fn().mockResolvedValue([]),
        create: vi.fn().mockImplementation(async () => {
          if (createError) throw createError;
          return {};
        }),
      },
      achievement: { findMany: vi.fn().mockResolvedValue([]) },
      $transaction: vi.fn().mockImplementation(async (fn: any) => fn(client)),
    };
    vi.spyOn(dbMod, 'getCorePrisma').mockReturnValue(client as any);

    // Payload inválido Zod
    const resZod = createMockRes();
    await purchaseCosmetic(makeReq({ cosmeticId: '' }), resZod);
    expect(resZod.statusCode).toBe(400);

    // No existe
    const res404 = createMockRes();
    await purchaseCosmetic(makeReq({ cosmeticId: 'no-existe' }), res404);
    expect(res404.statusCode).toBe(404);

    // Price 0
    const resFree = createMockRes();
    await purchaseCosmetic(makeReq({ cosmeticId: 'pro-pulse' }), resFree);
    expect(resFree.statusCode).toBe(400);

    // Nivel insuficiente (ember-pulse requiere nivel 3)
    const resLevel = createMockRes();
    await purchaseCosmetic(makeReq({ cosmeticId: 'ember-pulse' }), resLevel);
    expect(resLevel.statusCode).toBe(400);

    // Saldo insuficiente
    currentUser = { ...baseUser, level: 4, cosmeticPoints: 50 };
    const resPoints = createMockRes();
    await purchaseCosmetic(makeReq({ cosmeticId: 'ember-pulse' }), resPoints);
    expect(resPoints.statusCode).toBe(400);

    // Race condition: updateMany.count === 0
    currentUser = { ...baseUser, level: 4, cosmeticPoints: 200 };
    updateManyCount = 0;
    const resRace = createMockRes();
    await purchaseCosmetic(makeReq({ cosmeticId: 'ember-pulse' }), resRace);
    expect(resRace.statusCode).toBe(400);

    // P2002 duplicado
    updateManyCount = 1;
    createError = { code: 'P2002' };
    const resDup = createMockRes();
    await purchaseCosmetic(makeReq({ cosmeticId: 'ember-pulse' }), resDup);
    expect(resDup.statusCode).toBe(400);
  });

  it('equipCosmetics equipa, desequipa, normaliza pines y rechaza ítems bloqueados con 403', async () => {
    const userState: any = {
      id: 'u-1',
      totalXp: 2000,
      cosmeticPoints: 500,
      level: 8,
      planTier: 'basico',
      equippedAvatarFrame: 'none',
      equippedCardFinish: 'matte',
      equippedBanner: 'none',
      equippedTheme: null,
      equippedTitle: null,
      pinnedAchievementCodes: [],
    };

    const prismaMock = {
      user: {
        findUnique: vi.fn().mockImplementation(async () => ({ ...userState })),
        update: vi.fn().mockImplementation(async ({ data }: any) => {
          Object.assign(userState, data);
          return userState;
        }),
      },
      userCosmetic: {
        findMany: vi.fn().mockResolvedValue([
          { cosmeticId: 'track-sunset' },
          { cosmeticId: 'topo-mesh' },
        ]),
      },
      achievement: {
        findMany: vi.fn().mockResolvedValue([
          { code: 'streak_7', title: 'Constancia', icon: 'flame', tier: 'silver', category: 'challenge' },
          { code: 'first_day', title: 'Primer Paso', icon: 'footprints', tier: 'bronze', category: 'challenge' },
        ]),
      },
    };
    vi.spyOn(dbMod, 'getCorePrisma').mockReturnValue(prismaMock as any);

    // Equipar válido + pines por título y código (deduplicando)
    const resOk = createMockRes();
    await equipCosmetics(
      makeReq({
        avatarFrame: 'gold-crest',
        cardFinish: 'obsidian-foil',
        banner: 'topo-mesh',
        globalTheme: 'track-sunset',
        title: 'title-constancia',
        pinnedAchievementCodes: ['Constancia', 'streak_7', 'first_day'],
      }),
      resOk
    );
    expect(resOk.statusCode).toBe(200);
    expect(resOk.body.equipped).toEqual({
      avatarFrame: 'gold-crest',
      cardFinish: 'obsidian-foil',
      banner: 'topo-mesh',
      globalTheme: 'track-sunset',
      title: 'title-constancia',
      pinnedAchievementCodes: ['streak_7', 'first_day'],
      profileTheme: 'none',
      profileThemeConfig: null,
      paletteMode: 'palette',
    });

    // Desequipar
    const resUnequip = createMockRes();
    await equipCosmetics(
      makeReq({ banner: null, globalTheme: null, title: null }),
      resUnequip
    );
    expect(resUnequip.statusCode).toBe(200);
    expect(resUnequip.body.equipped.banner).toBe('none');
    expect(resUnequip.body.equipped.globalTheme).toBeNull();
    expect(resUnequip.body.equipped.title).toBeNull();

    // La política de paleta se persiste y se devuelve en `equipped`
    const resStrict = createMockRes();
    await equipCosmetics(makeReq({ paletteMode: 'theme' }), resStrict);
    expect(resStrict.statusCode).toBe(200);
    expect(resStrict.body.equipped.paletteMode).toBe('theme');
    expect(userState.paletteMode).toBe('theme');

    const resInvalidMode = createMockRes();
    await equipCosmetics(makeReq({ paletteMode: 'mixed' }), resInvalidMode);
    expect(resInvalidMode.statusCode).toBe(400);

    // Rechazos 403 en cada categoría bloqueada
    for (const payload of [
      { avatarFrame: 'elite-crown' },
      { cardFinish: 'prismatic' },
      { banner: 'elite-obsidian' },
      { globalTheme: 'obsidian-gold' },
      { title: 'title-elite-vanguard' },
      { pinnedAchievementCodes: ['no-desbloqueado'] },
    ]) {
      const res403 = createMockRes();
      await equipCosmetics(makeReq(payload), res403);
      expect(res403.statusCode).toBe(403);
    }

    // Más de 3 pines rechazado por Zod (400)
    const res400 = createMockRes();
    await equipCosmetics(
      makeReq({ pinnedAchievementCodes: ['a', 'b', 'c', 'd'] }),
      res400
    );
    expect(res400.statusCode).toBe(400);
  });

  it('permite comprar, equipar y guardar profileThemeConfig con clamping en profileTheme', async () => {
    let points = 700;
    const owned: Array<{ cosmeticId: string }> = [];
    let equippedProfileTheme = 'none';
    let profileThemeConfig: any = null;

    const txClient = {
      user: {
        findUnique: vi.fn().mockImplementation(async () => ({
          id: 'u-1',
          totalXp: 1200,
          cosmeticPoints: points,
          level: 10,
          planTier: 'basico',
          equippedAvatarFrame: 'none',
          equippedCardFinish: 'matte',
          equippedBanner: 'none',
          equippedTheme: null,
          equippedTitle: null,
          equippedProfileTheme,
          profileThemeConfig,
          pinnedAchievementCodes: [],
        })),
        updateMany: vi.fn().mockImplementation(async ({ where, data }: any) => {
          if (points < where.cosmeticPoints.gte) return { count: 0 };
          points -= data.cosmeticPoints.decrement;
          return { count: 1 };
        }),
        update: vi.fn().mockImplementation(async ({ data }: any) => {
          if (data.equippedProfileTheme !== undefined) {
            equippedProfileTheme = data.equippedProfileTheme;
          }
          if (data.profileThemeConfig !== undefined) {
            profileThemeConfig = data.profileThemeConfig;
          }
          return {};
        }),
      },
      userCosmetic: {
        findMany: vi.fn().mockImplementation(async () => [...owned]),
        create: vi.fn().mockImplementation(async ({ data }: any) => {
          owned.push({ cosmeticId: data.cosmeticId });
          return data;
        }),
      },
      achievement: { findMany: vi.fn().mockResolvedValue([]) },
    };

    vi.spyOn(dbMod, 'getCorePrisma').mockReturnValue({
      ...txClient,
      $transaction: vi.fn().mockImplementation(async (fn: any) => fn(txClient)),
    } as any);

    // 1. Comprar synthwave-grid (550 pts, reqLevel 8)
    const resBuy = createMockRes();
    await purchaseCosmetic(makeReq({ cosmeticId: 'synthwave-grid' }), resBuy);
    expect(resBuy.statusCode).toBe(200);
    expect(resBuy.body.purchasedId).toBe('synthwave-grid');
    expect(resBuy.body.cosmeticPoints).toBe(150);

    // 2. Equipar + guardar config (clamping 0..100 via Zod)
    const resEquip = createMockRes();
    await equipCosmetics(
      makeReq({
        profileTheme: 'synthwave-grid',
        profileThemeConfig: {
          cardDepth: 125,
          atmosphere: -10,
          glow: 72.4,
          toneShift: 55,
          ornaments: false,
        },
      }),
      resEquip
    );
    expect(resEquip.statusCode).toBe(200);
    expect(resEquip.body.equipped.profileTheme).toBe('synthwave-grid');
    expect(resEquip.body.equipped.profileThemeConfig).toEqual({
      cardDepth: 100,
      atmosphere: 0,
      glow: 72,
      toneShift: 55,
      ornaments: false,
    });

    // 3. Rechazar tema no desbloqueado
    const res403 = createMockRes();
    await equipCosmetics(makeReq({ profileTheme: 'obsidian-tribal' }), res403);
    expect(res403.statusCode).toBe(403);
  });

  it('getUserCosmetics selecciona paletteMode en Prisma y preserva paletteMode="theme"', async () => {
    const userFindUnique = vi.fn().mockImplementation(async ({ select }: any) => ({
      id: 'u-1',
      totalXp: 100,
      cosmeticPoints: 100,
      level: 2,
      planTier: 'basico',
      equippedAvatarFrame: 'none',
      equippedCardFinish: 'matte',
      equippedBanner: 'none',
      equippedTheme: null,
      equippedTitle: null,
      equippedProfileTheme: 'none',
      profileThemeConfig: null,
      ...(select?.paletteMode ? { paletteMode: 'theme' } : {}),
      pinnedAchievementCodes: [],
    }));

    vi.spyOn(dbMod, 'getCorePrisma').mockReturnValue({
      user: { findUnique: userFindUnique, update: vi.fn() },
      userCosmetic: { findMany: vi.fn().mockResolvedValue([]) },
      achievement: { findMany: vi.fn().mockResolvedValue([]) },
    } as any);

    const res = createMockRes();
    await getUserCosmetics(makeReq(), res);

    expect(res.statusCode).toBe(200);
    expect(userFindUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.objectContaining({ paletteMode: true }),
      })
    );
    expect(res.body.equipped.paletteMode).toBe('theme');
  });

  it('purchaseCosmetic de un profileTheme incluye su paleta global y permite equiparla sin 403', async () => {
    let points = 1000;
    const owned: Array<{ cosmeticId: string }> = [];
    const userState: any = {
      id: 'u-1',
      totalXp: 2000,
      cosmeticPoints: points,
      level: 10,
      planTier: 'basico',
      equippedAvatarFrame: 'none',
      equippedCardFinish: 'matte',
      equippedBanner: 'none',
      equippedTheme: null,
      equippedTitle: null,
      equippedProfileTheme: 'none',
      profileThemeConfig: null,
      paletteMode: 'palette',
      pinnedAchievementCodes: [],
    };

    const txClient = {
      user: {
        findUnique: vi.fn().mockImplementation(async () => ({ ...userState, cosmeticPoints: points })),
        updateMany: vi.fn().mockImplementation(async ({ where, data }: any) => {
          if (points < where.cosmeticPoints.gte) return { count: 0 };
          points -= data.cosmeticPoints.decrement;
          userState.cosmeticPoints = points;
          return { count: 1 };
        }),
        update: vi.fn().mockImplementation(async ({ data }: any) => {
          Object.assign(userState, data);
          return userState;
        }),
      },
      userCosmetic: {
        findMany: vi.fn().mockImplementation(async () => [...owned]),
        create: vi.fn().mockImplementation(async ({ data }: any) => {
          if (owned.some((o) => o.cosmeticId === data.cosmeticId)) {
            throw { code: 'P2002' };
          }
          owned.push({ cosmeticId: data.cosmeticId });
          return data;
        }),
      },
      achievement: { findMany: vi.fn().mockResolvedValue([]) },
    };

    const prismaMock = {
      ...txClient,
      $transaction: vi.fn().mockImplementation(async (fn: any) => fn(txClient)),
    };
    vi.spyOn(dbMod, 'getCorePrisma').mockReturnValue(prismaMock as any);

    const purchaseRes = createMockRes();
    await purchaseCosmetic(makeReq({ cosmeticId: 'vice-sunset' }), purchaseRes);

    expect(purchaseRes.statusCode).toBe(200);
    expect(purchaseRes.body.ownedIds).toContain('vice-sunset');
    expect(purchaseRes.body.ownedIds).not.toContain('track-sunset');
    expect(purchaseRes.body.unlockedIds).toContain('vice-sunset');

    const equipRes = createMockRes();
    await equipCosmetics(
      makeReq({
        profileTheme: 'vice-sunset',
        globalTheme: 'vice-sunset',
        paletteMode: 'palette',
      }),
      equipRes
    );

    expect(equipRes.statusCode).toBe(200);
    expect(equipRes.body.equipped.profileTheme).toBe('vice-sunset');
    expect(equipRes.body.equipped.globalTheme).toBe('vice-sunset');
  });

  it('purchaseCosmetic de un profileTheme no altera otros temas globales que ya poseía el usuario', async () => {
    let points = 1000;
    const owned: Array<{ cosmeticId: string }> = [{ cosmeticId: 'track-sunset' }];

    const txClient = {
      user: {
        findUnique: vi.fn().mockImplementation(async () => ({
          id: 'u-1',
          totalXp: 2000,
          cosmeticPoints: points,
          level: 10,
          planTier: 'basico',
          equippedAvatarFrame: 'none',
          equippedCardFinish: 'matte',
          equippedBanner: 'none',
          equippedTheme: null,
          equippedTitle: null,
          equippedProfileTheme: 'none',
          profileThemeConfig: null,
          paletteMode: 'palette',
          pinnedAchievementCodes: [],
        })),
        updateMany: vi.fn().mockImplementation(async ({ data }: any) => {
          points -= data.cosmeticPoints.decrement;
          return { count: 1 };
        }),
        update: vi.fn(),
      },
      userCosmetic: {
        findMany: vi.fn().mockImplementation(async () => [...owned]),
        create: vi.fn().mockImplementation(async ({ data }: any) => {
          if (owned.some((o) => o.cosmeticId === data.cosmeticId)) {
            throw { code: 'P2002' };
          }
          owned.push({ cosmeticId: data.cosmeticId });
          return data;
        }),
      },
      achievement: { findMany: vi.fn().mockResolvedValue([]) },
    };

    const prismaMock = {
      ...txClient,
      $transaction: vi.fn().mockImplementation(async (fn: any) => fn(txClient)),
    };
    vi.spyOn(dbMod, 'getCorePrisma').mockReturnValue(prismaMock as any);

    const purchaseRes = createMockRes();
    await purchaseCosmetic(makeReq({ cosmeticId: 'vice-sunset' }), purchaseRes);

    expect(purchaseRes.statusCode).toBe(200);
    expect(purchaseRes.body.ownedIds).toEqual(['track-sunset', 'vice-sunset']);
  });
});
