import jwt from 'jsonwebtoken';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handleRoute } from '@/lib/server/http';
import { resetLocalRateLimitersForTest } from '@/lib/server/rateLimit';
import { getUserPlanTier, invalidateUserPlanTierCache } from '@/lib/server/utils/planTier';
import * as dbModule from '@/lib/server/db';
import { getUserPlan, updateUserPlan } from '@/lib/server/controllers/core/userController';
import { createRoutine } from '@/lib/server/controllers/health/routineController';
import { createCustomFood } from '@/lib/server/controllers/health/customFoodController';
import { addQuest, toggleQuestTask } from '@/lib/server/controllers/core/questController';
import {
  getDailyStats,
  getMonthlyStats,
  getWeeklyStats,
} from '@/lib/server/controllers/health/statsController';
import { GET as getHydrationRoute, POST as postHydrationRoute } from '@/app/api/nutrition/hydration/route';
import { DELETE as deleteHydrationRoute } from '@/app/api/nutrition/hydration/[id]/route';
import { PUT as putHydrationGoalRoute } from '@/app/api/nutrition/hydration/goal/route';
import { POST as startFastingRoute } from '@/app/api/nutrition/fasting/start/route';
import { PATCH as activeFastingRoute } from '@/app/api/nutrition/fasting/active/route';
import { POST as endFastingRoute } from '@/app/api/nutrition/fasting/end/route';
import { POST as createMealRoutineRoute } from '@/app/api/nutrition/routines/route';
import { POST as applyMealRoutineRoute } from '@/app/api/nutrition/routines/[id]/apply/route';
import { GET as stravaAuthRoute } from '@/app/api/strava/auth/route';
import { POST as stravaSyncRoute } from '@/app/api/strava/sync/route';

describe('Membership Plans — API, Controllers & Downgrade Enforcement', () => {
  const jwtSecret = 'test-plan-enforcement-jwt-secret-min-32!!';

  function signToken(id = 'plan-test-user-1') {
    return jwt.sign({ id }, jwtSecret, { algorithm: 'HS256' });
  }

  beforeEach(() => {
    resetLocalRateLimitersForTest();
    invalidateUserPlanTierCache();
        vi.stubEnv('JWT_SECRET', jwtSecret);
    vi.stubEnv('AI_USER_BURST_PER_MIN', '200');
  });

  afterEach(() => {
    resetLocalRateLimitersForTest();
    invalidateUserPlanTierCache();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('GET /api/users/plan returns tier, entitlements & aiUsage; PATCH updates & invalidates cache', async () => {
    let persistedTier = 'basico';
    const updateMock = vi.fn(async ({ data }: any) => {
      persistedTier = data.planTier;
      return { id: 'plan-test-user-1', planTier: persistedTier, planUpdatedAt: data.planUpdatedAt };
    });

    vi.spyOn(dbModule, 'getCorePrisma').mockReturnValue({
      user: {
        findUnique: vi.fn(async () => ({ planTier: persistedTier })),
        update: updateMock,
      },
    } as any);

    const token = signToken();

    // Warm cache with basico
    expect(await getUserPlanTier('plan-test-user-1')).toBe('basico');

    const getRes = await handleRoute(
      new Request('http://localhost:3000/api/users/plan', {
        headers: { authorization: `Bearer ${token}` },
      }),
      undefined,
      getUserPlan,
      { auth: true }
    );
    expect(getRes.status).toBe(200);
    const getBody = await getRes.json();
    expect(getBody.planTier).toBe('basico');
    expect(getBody.entitlements.aiDailyQuota).toBe(3);
    expect(getBody.aiUsage.limit).toBe(3);
    expect(getBody.aiUsage.remaining).toBe(3);

    // Invalid tier rejected with 400
    const badRes = await handleRoute(
      new Request('http://localhost:3000/api/users/plan', {
        method: 'PATCH',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ planTier: 'diamond' }),
      }),
      undefined,
      updateUserPlan,
      { auth: true }
    );
    expect(badRes.status).toBe(400);

    // Valid upgrade to elite invalidates 15s cache immediately
    const patchRes = await handleRoute(
      new Request('http://localhost:3000/api/users/plan', {
        method: 'PATCH',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ planTier: 'elite' }),
      }),
      undefined,
      updateUserPlan,
      { auth: true }
    );
    expect(patchRes.status).toBe(200);
    const patchBody = await patchRes.json();
    expect(patchBody.planTier).toBe('elite');
    expect(patchBody.entitlements.aiDailyQuota).toBe(100);
    expect(updateMock).toHaveBeenCalledTimes(1);
    expect(await getUserPlanTier('plan-test-user-1')).toBe('elite');
  });

  it('enforces AI daily quota (3/25/100) without incrementing on rejection and unblocks on upgrade', async () => {
    let activeTier = 'basico';
    vi.spyOn(dbModule, 'getCorePrisma').mockReturnValue({
      user: {
        findUnique: vi.fn(async () => ({ planTier: activeTier })),
      },
    } as any);

    const token = signToken('ai-quota-user');
    let reqSeq = 0;
    const callAi = () => {
      reqSeq += 1;
      return handleRoute(
        new Request('http://localhost:3000/api/ai/analyze-meal', {
          method: 'POST',
          headers: {
            authorization: `Bearer ${token}`,
            'x-forwarded-for': `10.10.0.${reqSeq}`,
          },
          body: JSON.stringify({}),
        }),
        undefined,
        (_r, response) => response.json({ ok: true }),
        { auth: true, rateLimit: 'ai' }
      );
    };

    for (let i = 0; i < 3; i++) {
      expect((await callAi()).status).toBe(200);
    }

    // 4th and 5th calls on basico must be rejected without incrementing used past 3
    const rej1 = await callAi();
    expect(rej1.status).toBe(403);
    const rej1Body = await rej1.json();
    expect(rej1Body.code).toBe('PLAN_AI_QUOTA_EXCEEDED');
    expect(rej1Body.used).toBe(3);

    const rej2 = await callAi();
    expect(rej2.status).toBe(403);
    expect((await rej2.json()).used).toBe(3);

    // Upgrade to pro immediately unblocks up to 25
    activeTier = 'pro';
    invalidateUserPlanTierCache('ai-quota-user');
    expect((await callAi()).status).toBe(200);

    // Check Elite has 100 quota
    activeTier = 'elite';
    invalidateUserPlanTierCache('ai-quota-user');
    const elitePlanRes = await handleRoute(
      new Request('http://localhost:3000/api/users/plan', {
        headers: { authorization: `Bearer ${token}` },
      }),
      undefined,
      getUserPlan,
      { auth: true }
    );
    const elitePlanBody = await elitePlanRes.json();
    expect(elitePlanBody.aiUsage.limit).toBe(100);
    expect(elitePlanBody.aiUsage.used).toBe(4);
    expect(elitePlanBody.aiUsage.remaining).toBe(96);
  });

  it('enforces maxWorkoutRoutines (3 in basico, unlimited in pro) and maxCustomFoods (3 in basico, unlimited in pro)', async () => {
    let activeTier = 'basico';
    let routineCount = 3;
    let customFoodCount = 3;

    vi.spyOn(dbModule, 'getCorePrisma').mockReturnValue({
      user: { findUnique: vi.fn(async () => ({ planTier: activeTier })) },
    } as any);

    vi.spyOn(dbModule, 'getHealthPrisma').mockReturnValue({
      workoutRoutine: {
        count: vi.fn(async () => routineCount),
        create: vi.fn(async ({ data }: any) => ({ id: 'r-new', ...data, exercises: [] })),
      },
      customFood: {
        count: vi.fn(async () => customFoodCount),
        create: vi.fn(async ({ data }: any) => ({ id: 'cf-new', ...data, items: [] })),
      },
      ingredient: {
        findMany: vi.fn(async () => [
          {
            id: '11111111-1111-4111-8111-111111111111',
            name: 'Avena',
            caloriesPer100g: 350,
            proteinPer100g: 13,
            carbsPer100g: 60,
            fatPer100g: 7,
            fiberPer100g: 10,
            sugarPer100g: 1,
          },
        ]),
      },
    } as any);

    const token = signToken('limits-user');

    // 4th routine in basico -> 403 PLAN_LIMIT_REACHED
    const routineRes1 = await handleRoute(
      new Request('http://localhost:3000/api/workouts/routines', {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Push Day',
          sport: 'strength',
          exercises: [{ exerciseId: 'ex-1', exerciseName: 'Bench Press', targetSets: 3, targetReps: '10' }],
        }),
      }),
      undefined,
      createRoutine,
      { auth: true }
    );
    expect(routineRes1.status).toBe(403);
    const routineErr = await routineRes1.json();
    expect(routineErr.code).toBe('PLAN_LIMIT_REACHED');
    expect(routineErr.limitKey).toBe('maxWorkoutRoutines');

    // 4th custom food in basico -> 403 PLAN_LIMIT_REACHED
    const foodRes1 = await handleRoute(
      new Request('http://localhost:3000/api/nutrition/custom-foods', {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Avena Proteica',
          ingredients: [
            {
              ingredientId: '11111111-1111-4111-8111-111111111111',
              weightGrams: 100,
            },
          ],
        }),
      }),
      undefined,
      createCustomFood,
      { auth: true }
    );
    expect(foodRes1.status).toBe(403);
    const foodErr = await foodRes1.json();
    expect(foodErr.code).toBe('PLAN_LIMIT_REACHED');
    expect(foodErr.limitKey).toBe('maxCustomFoods');

    // Upgrade to Pro -> both allowed
    activeTier = 'pro';
    invalidateUserPlanTierCache('limits-user');
    routineCount = 10;
    customFoodCount = 10;

    const routineRes2 = await handleRoute(
      new Request('http://localhost:3000/api/workouts/routines', {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Pull Day',
          sport: 'strength',
          exercises: [{ exerciseId: 'ex-2', exerciseName: 'Pull Ups', targetSets: 3, targetReps: '10' }],
        }),
      }),
      undefined,
      createRoutine,
      { auth: true }
    );
    expect(routineRes2.status).toBe(201);

    const foodRes2 = await handleRoute(
      new Request('http://localhost:3000/api/nutrition/custom-foods', {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Bowl Proteico',
          ingredients: [
            {
              ingredientId: '11111111-1111-4111-8111-111111111111',
              weightGrams: 150,
            },
          ],
        }),
      }),
      undefined,
      createCustomFood,
      { auth: true }
    );
    expect(foodRes2.status).toBe(201);
  });

  it('enforces maxActiveSideQuests & non-destructive downgrade on questController', async () => {
    let activeTier = 'basico';
    const activeQuestsOrdered = [
      { id: 'q-1', startedAt: new Date('2026-12-01T10:00:00Z') },
      { id: 'q-2', startedAt: new Date('2026-12-02T10:00:00Z') },
      { id: 'q-3', startedAt: new Date('2026-12-03T10:00:00Z') },
    ];

    const coreMock: any = {
      user: { findUnique: vi.fn(async () => ({ planTier: activeTier })) },
      sideQuest: {
        count: vi.fn(async () => activeQuestsOrdered.length),
        findFirst: vi.fn(async ({ where }: any) => {
          if (where?.title) return null;
          const found = activeQuestsOrdered.find((q) => q.id === where.id);
          if (!found) return null;
          return {
            ...found,
            userId: 'quest-user',
            isActive: true,
            title: 'Quest',
            durationDays: 7,
            category: 'mind',
            runs: [
              {
                id: 'run-1',
                runNumber: 1,
                tasks: [{ id: 'task-1', completedDates: [], streak: 0, title: 'T1', order: 0 }],
              },
            ],
          };
        }),
        findMany: vi.fn(async () => activeQuestsOrdered.map((q) => ({ id: q.id }))),
      },
      $transaction: async (cb: (tx: any) => Promise<any>) => cb(coreMock),
    };
    vi.spyOn(dbModule, 'getCorePrisma').mockReturnValue(coreMock);

    const token = signToken('quest-user');

    // Adding a new quest while already at 3 active in basico (max 2) fails
    const addRes = await handleRoute(
      new Request('http://localhost:3000/api/quests', {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          title: 'Extra Quest',
          difficulty: 'Medium',
          durationDays: 7,
          tasks: [{ title: 'Meditar' }],
        }),
      }),
      undefined,
      addQuest,
      { auth: true }
    );
    expect(addRes.status).toBe(403);
    expect((await addRes.json()).limitKey).toBe('maxActiveSideQuests');

    // Toggling the 3rd quest (excess after Pro->Basico downgrade) is blocked
    const toggleExcessRes = await handleRoute(
      new Request('http://localhost:3000/api/quests/q-3/tasks/task-1', {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ date: '2026-12-06' }),
      }),
      { params: Promise.resolve({ id: 'q-3', taskId: 'task-1' }) },
      toggleQuestTask,
      { auth: true }
    );
    expect(toggleExcessRes.status).toBe(403);
    const excessBody = await toggleExcessRes.json();
    expect(excessBody.code).toBe('PLAN_LIMIT_REACHED');
    expect(excessBody.limitKey).toBe('maxActiveSideQuests');
  });

  it('gates hydration, fasting, meal routines, and strava routes while keeping downgrade-safe reads/ends open', async () => {
    let activeTier = 'basico';
    vi.spyOn(dbModule, 'getCorePrisma').mockReturnValue({
      user: { findUnique: vi.fn(async () => ({ planTier: activeTier })) },
    } as any);

    vi.spyOn(dbModule, 'getHealthPrisma').mockReturnValue({
      userHealthProfile: { findUnique: vi.fn(async () => ({ dailyWaterGoalMl: 2500 })) },
      hydrationLog: { findMany: vi.fn(async () => []) },
      fastingSession: {
        findFirst: vi.fn(async () => null),
        findMany: vi.fn(async () => []),
      },
    } as any);

    const token = signToken('routes-gate-user');
    const authHeaders = {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
    };

    // Hydration: GET open, POST/DELETE/PUT blocked on basico
    const hydGet = await getHydrationRoute(
      new Request('http://localhost:3000/api/nutrition/hydration?date=2026-12-06', { headers: authHeaders }),
      {}
    );
    expect(hydGet.status).toBe(200);

    const hydPost = await postHydrationRoute(
      new Request('http://localhost:3000/api/nutrition/hydration', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ amountMl: 250 }),
      }),
      {}
    );
    expect(hydPost.status).toBe(403);
    expect((await hydPost.json()).feature).toBe('detailedHydration');

    const hydDel = await deleteHydrationRoute(
      new Request('http://localhost:3000/api/nutrition/hydration/log-1', {
        method: 'DELETE',
        headers: authHeaders,
      }),
      { params: Promise.resolve({ id: 'log-1' }) }
    );
    expect(hydDel.status).toBe(403);

    const hydGoal = await putHydrationGoalRoute(
      new Request('http://localhost:3000/api/nutrition/hydration/goal', {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({ dailyWaterGoalMl: 3000 }),
      }),
      {}
    );
    expect(hydGoal.status).toBe(403);

    // Fasting: start & active blocked on basico; end stays open (returns 404 if no active session, never 403 PLAN_FEATURE_REQUIRED)
    const fastStart = await startFastingRoute(
      new Request('http://localhost:3000/api/nutrition/fasting/start', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({}),
      }),
      {}
    );
    expect(fastStart.status).toBe(403);
    expect((await fastStart.json()).feature).toBe('intermittentFasting');

    const fastActive = await activeFastingRoute(
      new Request('http://localhost:3000/api/nutrition/fasting/active', {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ targetHours: 16 }),
      }),
      {}
    );
    expect(fastActive.status).toBe(403);

    const fastEnd = await endFastingRoute(
      new Request('http://localhost:3000/api/nutrition/fasting/end', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({}),
      }),
      {}
    );
    expect(fastEnd.status).not.toBe(403);

    // Meal routines & Strava blocked on basico
    const mrCreate = await createMealRoutineRoute(
      new Request('http://localhost:3000/api/nutrition/routines', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({}),
      }),
      {}
    );
    expect(mrCreate.status).toBe(403);
    expect((await mrCreate.json()).feature).toBe('mealRoutines');

    const mrApply = await applyMealRoutineRoute(
      new Request('http://localhost:3000/api/nutrition/routines/r-1/apply', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({}),
      }),
      { params: Promise.resolve({ id: 'r-1' }) }
    );
    expect(mrApply.status).toBe(403);

    const stravaAuth = await stravaAuthRoute(
      new Request('http://localhost:3000/api/strava/auth', { headers: authHeaders }),
      {}
    );
    expect(stravaAuth.status).toBe(403);
    expect((await stravaAuth.json()).feature).toBe('stravaSync');

    const stravaSync = await stravaSyncRoute(
      new Request('http://localhost:3000/api/strava/sync', {
        method: 'POST',
        headers: authHeaders,
      }),
      {}
    );
    expect(stravaSync.status).toBe(403);

    // Upgrade to pro -> feature gates pass (no 403 PLAN_FEATURE_REQUIRED)
    activeTier = 'pro';
    invalidateUserPlanTierCache('routes-gate-user');
    const fastActivePro = await activeFastingRoute(
      new Request('http://localhost:3000/api/nutrition/fasting/active', {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ targetHours: 16 }),
      }),
      {}
    );
    expect(fastActivePro.status).not.toBe(403);
  });

  it('enforces historyWindowDays across getDailyStats, getWeeklyStats & getMonthlyStats', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-06T12:00:00Z'));

    try {
      let activeTier = 'basico';
      vi.spyOn(dbModule, 'getCorePrisma').mockReturnValue({
        user: { findUnique: vi.fn(async () => ({ planTier: activeTier })) },
      } as any);

      vi.spyOn(dbModule, 'getHealthPrisma').mockReturnValue({
        userHealthProfile: { findUnique: vi.fn(async () => null) },
        mealEntry: { findMany: vi.fn(async () => []) },
        workoutEntry: { findMany: vi.fn(async () => []) },
        fastingSession: { findMany: vi.fn(async () => []) },
        dailySteps: { findUnique: vi.fn(async () => null), findMany: vi.fn(async () => []) },
      } as any);

      const token = signToken('history-user');

      // 14 days ago (2026-11-22) allowed on basico; 15 days ago (2026-11-21) blocked -> requires pro
      const dailyOk = await handleRoute(
        new Request('http://localhost:3000/api/stats/daily/2026-11-22', {
          headers: { authorization: `Bearer ${token}` },
        }),
        { params: Promise.resolve({ date: '2026-11-22' }) },
        getDailyStats,
        { auth: true }
      );
      expect(dailyOk.status).toBe(200);

      const dailyBlocked = await handleRoute(
        new Request('http://localhost:3000/api/stats/daily/2026-11-21', {
          headers: { authorization: `Bearer ${token}` },
        }),
        { params: Promise.resolve({ date: '2026-11-21' }) },
        getDailyStats,
        { auth: true }
      );
      expect(dailyBlocked.status).toBe(403);
      const dailyErr = await dailyBlocked.json();
      expect(dailyErr.code).toBe('PLAN_LIMIT_REACHED');
      expect(dailyErr.limitKey).toBe('historyWindowDays');
      expect(dailyErr.requiredTier).toBe('pro');

      // Weekly > 14 days ago blocked on basico
      const weeklyBlocked = await handleRoute(
        new Request('http://localhost:3000/api/stats/weekly?startDate=2026-11-01', {
          headers: { authorization: `Bearer ${token}` },
        }),
        undefined,
        getWeeklyStats,
        { auth: true }
      );
      expect(weeklyBlocked.status).toBe(403);

      // Monthly for current month (2026-12) allowed on basico; older month (2026-10) blocked
      const monthlyCurrent = await handleRoute(
        new Request('http://localhost:3000/api/stats/monthly?month=2026-12', {
          headers: { authorization: `Bearer ${token}` },
        }),
        undefined,
        getMonthlyStats,
        { auth: true }
      );
      expect(monthlyCurrent.status).toBe(200);

      const monthlyOld = await handleRoute(
        new Request('http://localhost:3000/api/stats/monthly?month=2026-10', {
          headers: { authorization: `Bearer ${token}` },
        }),
        undefined,
        getMonthlyStats,
        { auth: true }
      );
      expect(monthlyOld.status).toBe(403);

      // Upgrade to Pro -> 2026-11-21 allowed, >90 days (2026-08-01) requires Elite
      activeTier = 'pro';
      invalidateUserPlanTierCache('history-user');

      const dailyProOk = await handleRoute(
        new Request('http://localhost:3000/api/stats/daily/2026-11-21', {
          headers: { authorization: `Bearer ${token}` },
        }),
        { params: Promise.resolve({ date: '2026-11-21' }) },
        getDailyStats,
        { auth: true }
      );
      expect(dailyProOk.status).toBe(200);

      const dailyProBlocked = await handleRoute(
        new Request('http://localhost:3000/api/stats/daily/2026-08-01', {
          headers: { authorization: `Bearer ${token}` },
        }),
        { params: Promise.resolve({ date: '2026-08-01' }) },
        getDailyStats,
        { auth: true }
      );
      expect(dailyProBlocked.status).toBe(403);
      expect((await dailyProBlocked.json()).requiredTier).toBe('elite');

      // Upgrade to Elite -> 2026-08-01 allowed
      activeTier = 'elite';
      invalidateUserPlanTierCache('history-user');
      const dailyEliteOk = await handleRoute(
        new Request('http://localhost:3000/api/stats/daily/2026-08-01', {
          headers: { authorization: `Bearer ${token}` },
        }),
        { params: Promise.resolve({ date: '2026-08-01' }) },
        getDailyStats,
        { auth: true }
      );
      expect(dailyEliteOk.status).toBe(200);
    } finally {
      vi.useRealTimers();
    }
  });
});
