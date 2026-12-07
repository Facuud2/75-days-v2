import { beforeEach, describe, expect, it, vi } from 'vitest';
import { subDays, addDays } from 'date-fns';
import { localChallengeDate } from '../lib/server/utils/challengeDate';

// In-memory stateful Core DB + XP tracking
type Row = Record<string, any>;

const db = {
  users: new Map<string, Row>(),
  challenges: new Map<string, Row>(),
  templates: new Map<string, Row>(),
  dailyLogs: new Map<string, Row>(),
  dailyGoals: new Map<string, Row>(),
  periodGoals: new Map<string, Row>(),
  xpEvents: [] as Array<{ userId: string; source: string; sourceKey: string; baseAmount: number }>,
  simulateDailyLogCreateRace: false,
  seq: 0,
};

const nextId = (prefix: string) => `${prefix}-${++db.seq}`;

// Per-key async mutex to simulate pg_advisory_xact_lock serialization
const lockQueues = new Map<string, Promise<void>>();
async function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = lockQueues.get(key) ?? Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  lockQueues.set(key, prev.then(() => gate));
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

function resetDb() {
  db.users.clear();
  db.challenges.clear();
  db.templates.clear();
  db.dailyLogs.clear();
  db.dailyGoals.clear();
  db.periodGoals.clear();
  db.xpEvents = [];
  db.simulateDailyLogCreateRace = false;
  db.seq = 0;
  lockQueues.clear();

  db.users.set('user-a', { id: 'user-a', email: 'a@test.com', name: 'User A' });
  db.users.set('user-b', { id: 'user-b', email: 'b@test.com', name: 'User B' });
}

function hydrateChallenge(ch: Row, include?: any): Row {
  const res: Row = { ...ch };
  if (include?.customGoalsTemplate) {
    const onlyActive = include.customGoalsTemplate?.where?.isActive === true;
    res.customGoalsTemplate = [...db.templates.values()]
      .filter((t) => t.challengeId === ch.id && (!onlyActive || t.isActive))
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }
  if (include?.dailyLogs) {
    const dateFilter = include.dailyLogs?.where?.date;
    res.dailyLogs = [...db.dailyLogs.values()]
      .filter((l) => l.challengeId === ch.id && (!dateFilter || l.date === dateFilter))
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((l) => ({
        ...l,
        goals: [...db.dailyGoals.values()].filter((g) => g.dailyLogId === l.id),
      }));
  }
  if (include?.periodGoals) {
    res.periodGoals = [...db.periodGoals.values()]
      .filter((p) => p.challengeId === ch.id)
      .sort((a, b) => (a.periodNumber ?? 0) - (b.periodNumber ?? 0));
  }
  return res;
}

function createMockPrisma() {
  const txClient: any = {
    $queryRaw: async (_strings: TemplateStringsArray, ...values: any[]) => {
      // Simulate advisory lock key from tagged template parameter
      const lockKey = String(values[0] ?? 'global');
      await new Promise((r) => setTimeout(r, 1));
      return [{ locked: 1, lockKey }];
    },
    user: {
      findUnique: async ({ where }: any) => db.users.get(where.id) ?? null,
    },
    challenge: {
      findFirst: async ({ where, include }: any) => {
        for (const ch of db.challenges.values()) {
          if (where.userId && ch.userId !== where.userId) continue;
          if (where.isActive !== undefined && ch.isActive !== where.isActive) continue;
          return hydrateChallenge(ch, include);
        }
        return null;
      },
      findUnique: async ({ where, include }: any) => {
        const ch = db.challenges.get(where.id);
        return ch ? hydrateChallenge(ch, include) : null;
      },
      create: async ({ data, include }: any) => {
        const id = nextId('ch');
        const ch: Row = {
          id,
          userId: data.userId,
          difficulty: data.difficulty,
          isActive: data.isActive ?? true,
          startDate: data.startDate ?? new Date(),
          currentDay: 1,
          streak: 0,
          points: 0,
          bestWeight: null,
          challengesCompleted: 0,
          breakStreakOnPeriodFail: Boolean(data.breakStreakOnPeriodFail),
        };
        db.challenges.set(id, ch);
        if (data.customGoalsTemplate?.create) {
          for (const t of data.customGoalsTemplate.create) {
            const tid = nextId('tpl');
            db.templates.set(tid, { id: tid, challengeId: id, ...t });
          }
        }
        return hydrateChallenge(ch, include);
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const ch of db.challenges.values()) {
          if (where.userId && ch.userId !== where.userId) continue;
          if (where.isActive !== undefined && ch.isActive !== where.isActive) continue;
          Object.assign(ch, data);
          count++;
        }
        return { count };
      },
      update: async ({ where, data }: any) => {
        const ch = db.challenges.get(where.id);
        if (!ch) throw new Error('Challenge not found');
        Object.assign(ch, data);
        return { ...ch };
      },
      delete: async ({ where }: any) => {
        db.challenges.delete(where.id);
        return { id: where.id };
      },
    },
    goalTemplate: {
      findMany: async ({ where }: any) =>
        [...db.templates.values()]
          .filter(
            (t) =>
              t.challengeId === where.challengeId &&
              (where.isActive === undefined || t.isActive === where.isActive)
          )
          .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
      create: async ({ data }: any) => {
        const id = nextId('tpl');
        const row = { id, ...data };
        db.templates.set(id, row);
        return { ...row };
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const t of db.templates.values()) {
          if (where.id && t.id !== where.id) continue;
          if (where.challengeId && t.challengeId !== where.challengeId) continue;
          if (where.isActive !== undefined && t.isActive !== where.isActive) continue;
          Object.assign(t, data);
          count++;
        }
        return { count };
      },
    },
    dailyLog: {
      findUnique: async ({ where, include }: any) => {
        let found: Row | null = null;
        if (where.id) {
          found = db.dailyLogs.get(where.id) ?? null;
        } else if (where.challengeId_date) {
          const { challengeId, date } = where.challengeId_date;
          for (const l of db.dailyLogs.values()) {
            if (l.challengeId === challengeId && l.date === date) {
              found = l;
              break;
            }
          }
        }
        if (!found) return null;
        const res: Row = { ...found };
        if (include?.goals) {
          res.goals = [...db.dailyGoals.values()].filter((g) => g.dailyLogId === found!.id);
        }
        if (include?.challenge) {
          const ch = db.challenges.get(found.challengeId);
          res.challenge = ch ? hydrateChallenge(ch, { customGoalsTemplate: include.challenge.select?.customGoalsTemplate }) : null;
        }
        return res;
      },
      findMany: async ({ where }: any) =>
        [...db.dailyLogs.values()].filter((l) => {
          if (where.challengeId && l.challengeId !== where.challengeId) return false;
          if (where.weight?.not === null && l.weight == null) return false;
          return true;
        }),
      create: async ({ data, include }: any) => {
        // Check unique (challengeId, date)
        for (const existing of db.dailyLogs.values()) {
          if (existing.challengeId === data.challengeId && existing.date === data.date) {
            const err: any = new Error('Unique constraint failed');
            err.code = 'P2002';
            throw err;
          }
        }
        if (db.simulateDailyLogCreateRace) {
          // First caller creates it, second caller (or simulated race) hits P2002
          db.simulateDailyLogCreateRace = false;
          const raceId = nextId('log');
          db.dailyLogs.set(raceId, {
            id: raceId,
            challengeId: data.challengeId,
            date: data.date,
            status: data.status ?? 'pending',
            weight: null,
            photoUrl: null,
            notes: null,
          });
          if (data.goals?.create) {
            for (const g of data.goals.create) {
              const gid = nextId('dg');
              db.dailyGoals.set(gid, { id: gid, dailyLogId: raceId, ...g });
            }
          }
          const err: any = new Error('Unique constraint failed (raced)');
          err.code = 'P2002';
          throw err;
        }
        const id = nextId('log');
        const log: Row = {
          id,
          challengeId: data.challengeId,
          date: data.date,
          status: data.status ?? 'pending',
          weight: null,
          photoUrl: null,
          notes: null,
        };
        db.dailyLogs.set(id, log);
        if (data.goals?.create) {
          for (const g of data.goals.create) {
            const gid = nextId('dg');
            db.dailyGoals.set(gid, { id: gid, dailyLogId: id, ...g });
          }
        }
        return txClient.dailyLog.findUnique({ where: { id }, include });
      },
      update: async ({ where, data, include }: any) => {
        const log = db.dailyLogs.get(where.id);
        if (!log) throw new Error('Log not found');
        Object.assign(log, data);
        return txClient.dailyLog.findUnique({ where: { id: log.id }, include });
      },
    },
    dailyGoal: {
      findFirst: async ({ where }: any) => {
        for (const g of db.dailyGoals.values()) {
          if (where.id && g.id !== where.id) continue;
          const log = db.dailyLogs.get(g.dailyLogId);
          if (!log) continue;
          if (where.dailyLog?.date && log.date !== where.dailyLog.date) continue;
          const ch = db.challenges.get(log.challengeId);
          if (!ch) continue;
          if (where.dailyLog?.challenge?.userId && ch.userId !== where.dailyLog.challenge.userId) continue;
          if (
            where.dailyLog?.challenge?.isActive !== undefined &&
            ch.isActive !== where.dailyLog.challenge.isActive
          )
            continue;
          return { ...g, dailyLog: { ...log } };
        }
        return null;
      },
      findUnique: async ({ where, include }: any) => {
        const g = db.dailyGoals.get(where.id);
        if (!g) return null;
        const res: Row = { ...g };
        if (include?.dailyLog) {
          const log = db.dailyLogs.get(g.dailyLogId);
          res.dailyLog = log
            ? {
                ...log,
                ...(include.dailyLog.include?.challenge
                  ? { challenge: db.challenges.get(log.challengeId) ?? null }
                  : {}),
              }
            : null;
        }
        return res;
      },
      update: async ({ where, data }: any) => {
        const g = db.dailyGoals.get(where.id);
        if (!g) throw new Error('Goal not found');
        Object.assign(g, data);
        return { ...g };
      },
      deleteMany: async ({ where }: any) => {
        let count = 0;
        for (const [id, g] of db.dailyGoals.entries()) {
          if (where.dailyLogId && g.dailyLogId !== where.dailyLogId) continue;
          db.dailyGoals.delete(id);
          count++;
        }
        return { count };
      },
      createMany: async ({ data }: any) => {
        for (const item of data) {
          const id = nextId('dg');
          db.dailyGoals.set(id, { id, ...item });
        }
        return { count: data.length };
      },
    },
    periodGoalProgress: {
      findFirst: async ({ where }: any) => {
        for (const pg of db.periodGoals.values()) {
          if (where.id && pg.id !== where.id) continue;
          const ch = db.challenges.get(pg.challengeId);
          if (!ch) continue;
          if (where.challenge?.userId && ch.userId !== where.challenge.userId) continue;
          if (where.challenge?.isActive !== undefined && ch.isActive !== where.challenge.isActive)
            continue;
          return { ...pg };
        }
        return null;
      },
      findUnique: async ({ where, include }: any) => {
        const pg = db.periodGoals.get(where.id);
        if (!pg) return null;
        return {
          ...pg,
          ...(include?.challenge ? { challenge: db.challenges.get(pg.challengeId) ?? null } : {}),
        };
      },
      findMany: async ({ where }: any) =>
        [...db.periodGoals.values()].filter((pg) => {
          if (where.challengeId && pg.challengeId !== where.challengeId) return false;
          if (where.periodKey?.in && !where.periodKey.in.includes(pg.periodKey)) return false;
          return true;
        }),
      createMany: async ({ data }: any) => {
        for (const item of data) {
          const id = nextId('pg');
          db.periodGoals.set(id, { id, ...item });
        }
        return { count: data.length };
      },
      update: async ({ where, data }: any) => {
        const pg = db.periodGoals.get(where.id);
        if (!pg) throw new Error('Period goal not found');
        Object.assign(pg, data);
        return { ...pg };
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0;
        for (const pg of db.periodGoals.values()) {
          if (where.id?.in && !where.id.in.includes(pg.id)) continue;
          Object.assign(pg, data);
          count++;
        }
        return { count };
      },
      deleteMany: async ({ where }: any) => {
        let count = 0;
        for (const [id, pg] of db.periodGoals.entries()) {
          if (where.challengeId && pg.challengeId !== where.challengeId) continue;
          if (where.periodKey?.in && !where.periodKey.in.includes(pg.periodKey)) continue;
          db.periodGoals.delete(id);
          count++;
        }
        return { count };
      },
    },
    $transaction: async (fn: any) => {
      return withLock('tx', () => fn(txClient));
    },
  };
  return txClient;
}

vi.mock('../lib/server/db', () => ({
  getCorePrisma: () => createMockPrisma(),
  getHealthPrisma: () => ({}),
}));

vi.mock('../lib/server/utils/xpEngine', () => ({
  safeAwardXpEvent: async (opts: any) => {
    if (!db.xpEvents.some((e) => e.userId === opts.userId && e.sourceKey === opts.sourceKey)) {
      db.xpEvents.push({
        userId: opts.userId,
        source: opts.source,
        sourceKey: opts.sourceKey,
        baseAmount: opts.baseAmount,
      });
    }
    return { awarded: true, amount: opts.baseAmount };
  },
  safeRevokeXpEvent: async (opts: any) => {
    db.xpEvents = db.xpEvents.filter(
      (e) => !(e.userId === opts.userId && e.sourceKey === opts.sourceKey)
    );
  },
}));

import {
  abandonChallenge,
  startChallenge,
  updateCustomGoals,
} from '../lib/server/controllers/core/challengeController';
import {
  updateGoalPrivacy,
  updateGoalStatus,
  updateMetrics,
  updatePeriodGoalProgress,
} from '../lib/server/controllers/core/logController';
import { reconcileAndGetActiveChallenge } from '../lib/server/utils/dailyReset';
import { createMetricBinding } from '../lib/utils/goalBinding';

function makeRes() {
  const res: any = { statusCode: 200, body: null };
  res.status = (code: number) => {
    res.statusCode = code;
    return res;
  };
  res.json = (data: any) => {
    res.body = data;
    return res;
  };
  return res;
}

describe('Task System Integration Chaos — Lifecycle, Concurrency, Time & Security', () => {
  beforeEach(() => {
    resetDb();
  });

  it('enforces startChallenge validation (400 on empty/16/invalid binding), idempotency, lte period status, and isPrivate', async () => {
    // Empty Custom -> 400
    const rEmpty = makeRes();
    await startChallenge(
      { user: { id: 'user-a' }, body: { difficulty: 'Custom', customGoalsTemplate: [] } } as any,
      rEmpty
    );
    expect(rEmpty.statusCode).toBe(400);

    // 16 goals -> 400
    const r16 = makeRes();
    await startChallenge(
      {
        user: { id: 'user-a' },
        body: {
          difficulty: 'Custom',
          customGoalsTemplate: Array.from({ length: 16 }, (_, i) => ({ title: `G${i}` })),
        },
      } as any,
      r16
    );
    expect(r16.statusCode).toBe(400);

    // Invalid GoalBinding (foodCategories on nutrition_calories) -> 400 (not 500!)
    const rBadBinding = makeRes();
    await startChallenge(
      {
        user: { id: 'user-a' },
        body: {
          difficulty: 'Custom',
          customGoalsTemplate: [
            {
              title: 'Invalid',
              measurementType: 'numeric',
              targetValue: 500,
              binding: {
                version: 1,
                kind: 'metric',
                source: 'nutrition_calories',
                aggregation: 'sum',
                comparison: 'lte',
                filters: { foodCategories: ['meat'] },
              },
            },
          ],
        },
      } as any,
      rBadBinding
    );
    expect(rBadBinding.statusCode).toBe(400);

    // Valid Custom with weekly lte + isPrivate
    const validBody = {
      difficulty: 'Custom',
      customGoalsTemplate: [
        {
          title: 'Máximo 2 comidas rápidas',
          cadence: 'weekly',
          measurementType: 'count',
          targetValue: 2,
          completionOperator: 'lte',
          isPrivate: true,
          binding: createMetricBinding('nutrition_meals', { comparison: 'lte' }),
        },
        {
          title: 'Lectura diaria',
          cadence: 'daily',
          measurementType: 'boolean',
        },
      ],
    };
    const rOk = makeRes();
    await startChallenge({ user: { id: 'user-a' }, body: validBody } as any, rOk);
    expect(rOk.statusCode).toBe(201);
    expect(rOk.body.periodGoals[0].status).toBe('success');
    expect(rOk.body.periodGoals[0].isPrivate).toBe(true);

    // Idempotent restart returns 200 unchanged
    const rIdem = makeRes();
    await startChallenge({ user: { id: 'user-a' }, body: validBody } as any, rIdem);
    expect(rIdem.statusCode).toBe(200);
    expect(rIdem.body.unchanged).toBe(true);
  });

  it('abandons challenge: deletes if < 24h, preserves inactive if >= 24h', async () => {
    const rStart = makeRes();
    await startChallenge({ user: { id: 'user-a' }, body: { difficulty: 'Soft' } } as any, rStart);
    expect(rStart.statusCode).toBe(201);

    const rAbandonFast = makeRes();
    await abandonChallenge({ user: { id: 'user-a' } } as any, rAbandonFast);
    expect(rAbandonFast.statusCode).toBe(200);
    expect(db.challenges.size).toBe(0);

    // Older than 24h
    const rStart2 = makeRes();
    await startChallenge({ user: { id: 'user-a' }, body: { difficulty: 'Soft' } } as any, rStart2);
    const ch = db.challenges.get(rStart2.body.id)!;
    ch.startDate = subDays(new Date(), 3);

    const rAbandonOld = makeRes();
    await abandonChallenge({ user: { id: 'user-a' } } as any, rAbandonOld);
    expect(rAbandonOld.statusCode).toBe(200);
    expect(db.challenges.get(ch.id)?.isActive).toBe(false);
  });

  it('creates missing past DailyLog preserving binding/operator/isPrivate and blocks future dates/periods', async () => {
    const rStart = makeRes();
    await startChallenge(
      {
        user: { id: 'user-a' },
        body: {
          difficulty: 'Custom',
          customGoalsTemplate: [
            {
              title: 'Límite azúcar',
              cadence: 'daily',
              measurementType: 'numeric',
              targetValue: 20,
              completionOperator: 'lte',
              isPrivate: true,
              binding: createMetricBinding('nutrition_sugar_g', { comparison: 'lte' }),
            },
          ],
        },
      } as any,
      rStart
    );
    const tplId = rStart.body.customGoalsTemplate[0].id;
    const yesterday = localChallengeDate(0, subDays(new Date(), 1));
    const tomorrow = localChallengeDate(0, addDays(new Date(), 1));

    // Past day without DailyLog -> creates log preserving operator & isPrivate, and uncheck works!
    const rPast = makeRes();
    await updateGoalStatus(
      {
        user: { id: 'user-a' },
        params: { date: yesterday, goalId: `template-${tplId}` },
        body: { completed: false },
      } as any,
      rPast
    );
    expect(rPast.statusCode).toBe(200);
    expect(rPast.body.goals[0].completed).toBe(false);
    expect(rPast.body.goals[0].currentValue).toBe(21);
    expect(rPast.body.goals[0].completionOperator).toBe('lte');
    expect(rPast.body.goals[0].isPrivate).toBe(true);

    // Re-checking past day sets status success and awards points
    const rPastFix = makeRes();
    await updateGoalStatus(
      {
        user: { id: 'user-a' },
        params: { date: yesterday, goalId: rPast.body.goals[0].id },
        body: { completed: true },
      } as any,
      rPastFix
    );
    expect(rPastFix.statusCode).toBe(200);
    expect(rPastFix.body.status).toBe('success');
    expect(rPastFix.body.challengePoints).toBe(10);

    // Future day blocked
    const rFuture = makeRes();
    await updateGoalStatus(
      {
        user: { id: 'user-a' },
        params: { date: tomorrow, goalId: `template-${tplId}` },
        body: { completed: true },
      } as any,
      rFuture
    );
    expect(rFuture.statusCode).toBe(400);

    // Future period blocked
    const futurePgId = 'pg-future';
    db.periodGoals.set(futurePgId, {
      id: futurePgId,
      challengeId: rStart.body.id,
      cadence: 'weekly',
      measurementType: 'count',
      targetValue: 3,
      currentValue: 0,
      completionOperator: 'gte',
      startDate: tomorrow,
      endDate: localChallengeDate(0, addDays(new Date(), 8)),
      status: 'pending',
    });
    const rFuturePg = makeRes();
    await updatePeriodGoalProgress(
      {
        user: { id: 'user-a' },
        params: { periodGoalId: futurePgId },
        body: { completed: true },
      } as any,
      rFuturePg
    );
    expect(rFuturePg.statusCode).toBe(400);
  });

  it('reconciles points, streak, and XP in updateCustomGoals so adding a task prevents double +10 points', async () => {
    const today = localChallengeDate(0);
    const rStart = makeRes();
    await startChallenge(
      {
        user: { id: 'user-a' },
        body: {
          difficulty: 'Custom',
          customGoalsTemplate: [{ title: 'Meta 1', measurementType: 'boolean' }],
        },
      } as any,
      rStart
    );
    const goalId = rStart.body.dailyLogs[0].goals[0].id;

    // Complete today -> +10 points, streak 1, daily_success XP
    const rComplete = makeRes();
    await updateGoalStatus(
      { user: { id: 'user-a' }, params: { date: today, goalId }, body: { completed: true } } as any,
      rComplete
    );
    expect(rComplete.body.challengePoints).toBe(10);
    expect(rComplete.body.challengeStreak).toBe(1);
    expect(db.xpEvents.some((e) => e.sourceKey === `daily_success:${today}`)).toBe(true);

    // Add a second task -> today reverts to pending, points revert to 0, XP revoked
    const rUpdatePlan = makeRes();
    await updateCustomGoals(
      {
        user: { id: 'user-a' },
        body: {
          customGoalsTemplate: [
            { title: 'Meta 1', measurementType: 'boolean' },
            { title: 'Meta 2', measurementType: 'boolean' },
          ],
        },
      } as any,
      rUpdatePlan
    );
    expect(rUpdatePlan.statusCode).toBe(200);
    expect(rUpdatePlan.body.points).toBe(0);
    expect(rUpdatePlan.body.streak).toBe(0);
    expect(db.xpEvents.some((e) => e.sourceKey === `daily_success:${today}`)).toBe(false);

    // Complete Meta 2 -> +10 points (no double +20!)
    const meta2 = rUpdatePlan.body.dailyLogs[0].goals.find((g: any) => g.title === 'Meta 2');
    const rComplete2 = makeRes();
    await updateGoalStatus(
      {
        user: { id: 'user-a' },
        params: { date: today, goalId: meta2.id },
        body: { completed: true },
      } as any,
      rComplete2
    );
    expect(rComplete2.body.challengePoints).toBe(10);
    expect(rComplete2.body.challengeStreak).toBe(1);
  });

  it('prevents double points under 10 concurrent updateGoalStatus calls and handles P2002 race in dailyReset', async () => {
    const today = localChallengeDate(0);
    const rStart = makeRes();
    await startChallenge(
      {
        user: { id: 'user-a' },
        body: {
          difficulty: 'Custom',
          customGoalsTemplate: [{ title: 'Única meta', measurementType: 'boolean' }],
        },
      } as any,
      rStart
    );
    const goalId = rStart.body.dailyLogs[0].goals[0].id;

    // 10 concurrent completions
    const responses = await Promise.all(
      Array.from({ length: 10 }, () => {
        const r = makeRes();
        return updateGoalStatus(
          { user: { id: 'user-a' }, params: { date: today, goalId }, body: { completed: true } } as any,
          r
        ).then(() => r);
      })
    );
    expect(responses.every((r) => r.statusCode === 200)).toBe(true);
    const ch = db.challenges.get(rStart.body.id)!;
    expect(ch.points).toBe(10);
    expect(db.xpEvents.filter((e) => e.sourceKey === `daily_success:${today}`).length).toBe(1);

    // Simulate P2002 race in reconcileAndGetActiveChallenge when todayLog is missing
    for (const [id, l] of db.dailyLogs.entries()) {
      if (l.challengeId === ch.id && l.date === today) db.dailyLogs.delete(id);
    }
    db.simulateDailyLogCreateRace = true;
    const reconciled = await reconcileAndGetActiveChallenge('user-a');
    expect(reconciled).not.toBeNull();
    expect(reconciled!.dailyLogs.filter((l: any) => l.date === today).length).toBe(1);
  });

  it('blocks IDOR cross-user access and rejects extreme/malicious payloads with 400/404', async () => {
    const today = localChallengeDate(0);
    const rStart = makeRes();
    await startChallenge(
      {
        user: { id: 'user-a' },
        body: {
          difficulty: 'Custom',
          customGoalsTemplate: [
            { title: 'Diaria', cadence: 'daily', measurementType: 'numeric', targetValue: 10 },
            { title: 'Semanal', cadence: 'weekly', measurementType: 'count', targetValue: 3 },
          ],
        },
      } as any,
      rStart
    );
    const goalId = rStart.body.dailyLogs[0].goals[0].id;
    const periodGoalId = rStart.body.periodGoals[0].id;

    // IDOR by user-b -> 404
    const rIdorGoal = makeRes();
    await updateGoalStatus(
      { user: { id: 'user-b' }, params: { date: today, goalId }, body: { completed: true } } as any,
      rIdorGoal
    );
    expect(rIdorGoal.statusCode).toBe(404);

    const rIdorPeriod = makeRes();
    await updatePeriodGoalProgress(
      { user: { id: 'user-b' }, params: { periodGoalId }, body: { completed: true } } as any,
      rIdorPeriod
    );
    expect(rIdorPeriod.statusCode).toBe(404);

    const rIdorPrivacy = makeRes();
    await updateGoalPrivacy(
      { user: { id: 'user-b' }, params: { goalId }, body: { isPrivate: true } } as any,
      rIdorPrivacy
    );
    expect(rIdorPrivacy.statusCode).toBe(404);

    // Extreme payloads -> 400
    const rOverflow = makeRes();
    await updateGoalStatus(
      {
        user: { id: 'user-a' },
        params: { date: today, goalId },
        body: { currentValue: 1e308 },
      } as any,
      rOverflow
    );
    expect(rOverflow.statusCode).toBe(400);

    const rNegative = makeRes();
    await updateGoalStatus(
      {
        user: { id: 'user-a' },
        params: { date: today, goalId },
        body: { currentValue: -5 },
      } as any,
      rNegative
    );
    expect(rNegative.statusCode).toBe(400);

    const rXssPhoto = makeRes();
    await updateMetrics(
      {
        user: { id: 'user-a' },
        params: { date: today },
        body: { photoUrl: 'javascript:alert(1)' },
      } as any,
      rXssPhoto
    );
    expect(rXssPhoto.statusCode).toBe(400);

    const rBadDate = makeRes();
    await updateGoalStatus(
      {
        user: { id: 'user-a' },
        params: { date: '../etc/passwd', goalId },
        body: { completed: true },
      } as any,
      rBadDate
    );
    expect(rBadDate.statusCode).toBe(400);
  });
});
