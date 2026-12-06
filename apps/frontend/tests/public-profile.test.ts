import { afterEach, describe, expect, it, vi } from 'vitest';
import * as dbMod from '../lib/server/db';
import {
  normalizePublicHandle,
  validatePublicHandle,
} from '../lib/utils/publicHandle';
import {
  buildPublicProfileByHandle,
  updatePublicProfileSettings,
} from '../lib/server/controllers/core/publicProfileController';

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

describe('publicHandle & publicProfileController', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('normaliza y valida handles respetando longitud, caracteres y palabras reservadas', () => {
    expect(normalizePublicHandle('  @Facu_Fit  ')).toBe('facu-fit');
    expect(validatePublicHandle('@Facu_Fit')).toEqual({ ok: true, handle: 'facu-fit' });

    expect(validatePublicHandle('ab').ok).toBe(false);
    expect(validatePublicHandle('admin').ok).toBe(false);
    expect(validatePublicHandle('profile').ok).toBe(false);
    expect(validatePublicHandle('facu!fit').ok).toBe(false);
  });

  it('buildPublicProfileByHandle retorna null si el perfil público está desactivado', async () => {
    vi.spyOn(dbMod, 'getCorePrisma').mockReturnValue({
      user: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'u1',
          name: 'Facu',
          publicHandle: 'facu',
          isPublicProfile: false,
        }),
      },
    } as any);

    const result = await buildPublicProfileByHandle('facu');
    expect(result).toBeNull();
  });

  it('buildPublicProfileByHandle devuelve solo datos públicos y nunca expone email o peso', async () => {
    vi.spyOn(dbMod, 'getCorePrisma').mockReturnValue({
      user: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'u1',
          name: 'Facu Fit',
          avatarUrl: null,
          bannerUrl: null,
          profileQuote: 'Un día a la vez',
          registeredAt: new Date('2026-11-01T00:00:00Z'),
          totalXp: 520,
          level: 5,
          planTier: 'basico',
          equippedAvatarFrame: 'neon-ring',
          equippedCardFinish: 'matte',
          equippedBanner: 'none',
          equippedTitle: 'title-constancia',
          pinnedAchievementCodes: ['streak_7', 'first_day'],
          publicHandle: 'facu-fit',
          isPublicProfile: true,
          publicShowChallenge: true,
          achievements: [
            {
              id: 'a1',
              code: 'streak_7',
              category: 'challenge',
              tier: 'silver',
              xpReward: 120,
              title: 'Constancia',
              description: '7 días',
              icon: 'flame',
              unlockedAt: new Date('2026-11-10T00:00:00Z'),
            },
            {
              id: 'a2',
              code: 'first_day',
              category: 'challenge',
              tier: 'bronze',
              xpReward: 50,
              title: 'Primer Paso',
              description: '1 día',
              icon: 'footprints',
              unlockedAt: new Date('2026-11-02T00:00:00Z'),
            },
          ],
          challenges: [
            {
              isActive: true,
              difficulty: 'Hard',
              currentDay: 18,
              streak: 18,
              challengesCompleted: 1,
              dailyLogs: [{ id: 'l1' }, { id: 'l2' }],
            },
          ],
          cosmetics: [],
        }),
      },
    } as any);

    const payload = await buildPublicProfileByHandle('@Facu_Fit');
    expect(payload).not.toBeNull();
    expect(payload!.handle).toBe('facu-fit');
    expect(payload!.cosmetics.titleLabel).toBe('Constancia Pura');
    expect(payload!.pinnedAchievements.map((p) => p.code)).toEqual([
      'streak_7',
      'first_day',
    ]);
    expect(payload!.stats.activeChallenge).toEqual({
      difficulty: 'Hard',
      currentDay: 18,
      streak: 18,
    });
    expect((payload as any).email).toBeUndefined();
    expect((payload as any).weight).toBeUndefined();
    expect((payload as any).passwordHash).toBeUndefined();
  });

  it('updatePublicProfileSettings rechaza activar sin handle (400), rechaza duplicado (409) y guarda OK (200)', async () => {
    const findUnique = vi.fn();
    const update = vi.fn();
    vi.spyOn(dbMod, 'getCorePrisma').mockReturnValue({
      user: { findUnique, update },
    } as any);

    // Caso 1: activar sin handle
    findUnique.mockResolvedValueOnce({
      id: 'u1',
      publicHandle: null,
      isPublicProfile: false,
      publicShowChallenge: true,
    });
    const res400 = createMockRes();
    await updatePublicProfileSettings(
      { user: { id: 'u1' }, body: { enabled: true }, query: {}, params: {}, headers: {}, rawRequest: new Request('http://localhost') },
      res400
    );
    expect(res400.statusCode).toBe(400);

    // Caso 2: handle tomado por otro usuario
    findUnique
      .mockResolvedValueOnce({
        id: 'u1',
        publicHandle: null,
        isPublicProfile: false,
        publicShowChallenge: true,
      })
      .mockResolvedValueOnce({ id: 'other-user' });
    const res409 = createMockRes();
    await updatePublicProfileSettings(
      { user: { id: 'u1' }, body: { enabled: true, handle: 'facu' }, query: {}, params: {}, headers: {}, rawRequest: new Request('http://localhost') },
      res409
    );
    expect(res409.statusCode).toBe(409);

    // Caso 3: guardado exitoso
    findUnique
      .mockResolvedValueOnce({
        id: 'u1',
        publicHandle: null,
        isPublicProfile: false,
        publicShowChallenge: true,
      })
      .mockResolvedValueOnce(null);
    update.mockResolvedValueOnce({
      isPublicProfile: true,
      publicHandle: 'facu-fit',
      publicShowChallenge: false,
    });
    const res200 = createMockRes();
    await updatePublicProfileSettings(
      { user: { id: 'u1' }, body: { enabled: true, handle: '@Facu_Fit', showChallenge: false }, query: {}, params: {}, headers: {}, rawRequest: new Request('http://localhost') },
      res200
    );
    expect(res200.statusCode).toBe(200);
    expect(res200.body).toEqual({
      publicProfile: {
        enabled: true,
        handle: 'facu-fit',
        showChallenge: false,
      },
    });
  });
});
