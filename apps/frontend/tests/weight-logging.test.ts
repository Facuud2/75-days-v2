import { afterEach, describe, expect, it, vi } from 'vitest';
import { addDays } from 'date-fns';
import * as dbMod from '../lib/server/db';
import { localChallengeDate } from '../lib/server/utils/challengeDate';
import { updateGoalStatus, updateMetrics } from '../lib/server/controllers/core/logController';
import { buildUserProfilePayload } from '../lib/server/controllers/core/userController';

function createMockRes() {
  const res: any = {
    statusCode: 200,
    body: null,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(data: unknown) {
      this.body = data;
      return this;
    },
  };
  return res;
}

describe('weight logging & future-date guards', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('updateMetrics rechaza fechas futuras con 400', async () => {
    const tomorrowStr = localChallengeDate(0, addDays(new Date(), 1));
    const res = createMockRes();

    await updateMetrics(
      {
        user: { id: 'u1' },
        params: { date: tomorrowStr },
        body: { weight: 89 },
        headers: { 'x-timezone-offset': '0' },
        query: {},
      } as any,
      res
    );

    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({ error: 'Cannot log metrics for future dates' });
  });

  it('updateGoalStatus rechaza fechas futuras con 400', async () => {
    const tomorrowStr = localChallengeDate(0, addDays(new Date(), 1));
    const res = createMockRes();

    await updateGoalStatus(
      {
        user: { id: 'u1' },
        params: { date: tomorrowStr, goalId: 'g1' },
        body: { completed: true },
        headers: { 'x-timezone-offset': '0' },
        query: {},
      } as any,
      res
    );

    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({ error: 'Cannot modify goals for future dates' });
  });

  it('buildUserProfilePayload usa el peso cronológicamente más reciente como currentWeight aunque sea mayor al inicial', async () => {
    const mockPrisma: any = {
      user: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'u1',
          name: 'Facu Fit',
          avatarUrl: null,
          bannerUrl: null,
          profileQuote: null,
          email: 'facu@test.local',
          registeredAt: new Date('2026-11-01T00:00:00Z'),
          googleId: null,
          passwordHash: 'hash',
          weight: 70,
          targetWeight: 65,
          height: 175,
          challenges: [
            {
              challengesCompleted: 0,
              streak: 3,
              dailyLogs: [
                { date: '2026-12-02', status: 'pending', weight: 89 },
                { date: '2026-11-30', status: 'success', weight: 78 },
                { date: '2026-12-01', status: 'success', weight: 82.5 },
              ],
            },
          ],
          sideQuests: [],
          achievements: [
            { id: 'a1', title: 'Primer Paso', progress: 1, total: 1, unlocked: true, unlockedAt: new Date() },
            { id: 'a2', title: 'Constancia', progress: 3, total: 7, unlocked: false, unlockedAt: null },
            { id: 'a3', title: 'Disciplina', progress: 0, total: 1, unlocked: false, unlockedAt: null },
            { id: 'a4', title: 'Fuerza de Voluntad', progress: 3, total: 10, unlocked: false, unlockedAt: null },
            { id: 'a5', title: 'Aventurero', progress: 0, total: 1, unlocked: false, unlockedAt: null },
            { id: 'a6', title: 'Transformación', progress: 0, total: 5, unlocked: false, unlockedAt: null },
          ],
        }),
      },
    };

    vi.spyOn(dbMod, 'getCorePrisma').mockReturnValue(mockPrisma);

    const payload = await buildUserProfilePayload('u1');
    expect(payload).not.toBeNull();
    expect(payload!.user.initialWeight).toBe(70);
    expect(payload!.user.currentWeight).toBe(89);
    expect(payload!.stats.totalWeightLost).toBe(-19);
    expect(payload!.user.weightHistory).toEqual([
      { date: 'Inicio', weight: 70 },
      { date: '11/30', weight: 78 },
      { date: '12/01', weight: 82.5 },
      { date: '12/02', weight: 89 },
    ]);
  });
});
