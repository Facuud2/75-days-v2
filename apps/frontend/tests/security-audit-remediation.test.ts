import jwt from 'jsonwebtoken';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as dbModule from '@/lib/server/db';
import {
  claimProgressionRewardHandler,
  deleteAccount,
  exportUserData,
  updateUserPlan,
} from '@/lib/server/controllers/core/userController';
import { joinSquad } from '@/lib/server/controllers/core/squadController';
import { PATCH as patchUserPlanRoute } from '@/app/api/users/plan/route';
import { POST as postSquadJoinRoute } from '@/app/api/squad/join/route';
import { GET as getHealthRoute } from '@/app/api/health/route';
import { POST as postAiAssistantRoute } from '@/app/api/ai/assistant/route';
import { POST as postAiTaskAssistantRoute } from '@/app/api/ai/task-assistant/route';
import { generateSquadInviteCode } from '@/lib/utils/squadScoring';
import {
  enforceRateLimit,
  enforceUserAiQuota,
  resetLocalRateLimitersForTest,
} from '@/lib/server/rateLimit';
import { redactSensitive, reportServerError } from '@/lib/server/logger';
import * as xpEngine from '@/lib/server/utils/xpEngine';
import nextConfig from '@/next.config';

const JWT_SECRET = 'test-security-audit-remediation-secret-32chars!';

function signToken(id = 'sec-user-1') {
  return jwt.sign({ id }, JWT_SECRET, { algorithm: 'HS256' });
}

function makeRes() {
  const res: any = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    setHeader(key: string, value: string) {
      this.headers[key] = value;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe('Security Audit Remediation Regression Suite', () => {
  beforeEach(() => {
    resetLocalRateLimitersForTest();
    vi.stubEnv('JWT_SECRET', JWT_SECRET);
  });

  afterEach(() => {
    resetLocalRateLimitersForTest();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  describe('1. BFLA Plan Self-Upgrade', () => {
    it('blocks PATCH /api/users/plan in production via devOnly and controller guard', async () => {
      vi.stubEnv('NODE_ENV', 'production');
      const token = signToken();

      const routeRes = await patchUserPlanRoute(
        new Request('http://localhost:3000/api/users/plan', {
          method: 'PATCH',
          headers: {
            authorization: `Bearer ${token}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({ planTier: 'elite' }),
        }),
        {}
      );
      expect([403, 404]).toContain(routeRes.status);

      const res = makeRes();
      await updateUserPlan(
        { user: { id: 'sec-user-1' }, body: { planTier: 'elite' }, query: {}, params: {}, headers: {} } as any,
        res
      );
      expect(res.statusCode).toBe(403);
      expect((res.body as any).error).toMatch(/billing verification/i);
    });
  });

  describe('2. Retroactive XP/Cosmetics Farming', () => {
    it('rejects claimProgressionRewardHandler dates outside ±1 calendar day', async () => {
      const claimSpy = vi.spyOn(xpEngine, 'claimProgressionReward').mockResolvedValue({} as any);

      const farPast = new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 10);
      const resPast = makeRes();
      await claimProgressionRewardHandler(
        {
          user: { id: 'sec-user-1' },
          body: { kind: 'daily_roll', date: farPast },
          query: {},
          params: {},
          headers: {},
        } as any,
        resPast
      );
      expect(resPast.statusCode).toBe(400);
      expect(claimSpy).not.toHaveBeenCalled();

      const farFuture = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
      const resFuture = makeRes();
      await claimProgressionRewardHandler(
        {
          user: { id: 'sec-user-1' },
          body: { kind: 'weekly_chest', date: farFuture },
          query: {},
          params: {},
          headers: {},
        } as any,
        resFuture
      );
      expect(resFuture.statusCode).toBe(400);
      expect(claimSpy).not.toHaveBeenCalled();

      const invalidDateRes = makeRes();
      await claimProgressionRewardHandler(
        {
          user: { id: 'sec-user-1' },
          body: { kind: 'daily_roll', date: '2026-02-30' },
          query: {},
          params: {},
          headers: {},
        } as any,
        invalidDateRes
      );
      expect(invalidDateRes.statusCode).toBe(400);
      expect(claimSpy).not.toHaveBeenCalled();
    });
  });

  describe('3. Incomplete Health DB Erasure', () => {
    it('deletes fastingSession, dailySteps, and hydrationLog in deleteAccount', async () => {
      const htx = {
        customFoodIngredient: { deleteMany: vi.fn().mockResolvedValue({}) },
        customFood: { deleteMany: vi.fn().mockResolvedValue({}) },
        mealRoutineItem: { deleteMany: vi.fn().mockResolvedValue({}) },
        mealRoutine: { deleteMany: vi.fn().mockResolvedValue({}) },
        mealEntry: { deleteMany: vi.fn().mockResolvedValue({}) },
        workoutSet: { deleteMany: vi.fn().mockResolvedValue({}) },
        workoutExercise: { deleteMany: vi.fn().mockResolvedValue({}) },
        workoutEntry: { deleteMany: vi.fn().mockResolvedValue({}) },
        trainingPlanSlot: { deleteMany: vi.fn().mockResolvedValue({}) },
        trainingPlan: { deleteMany: vi.fn().mockResolvedValue({}) },
        routineExercise: { deleteMany: vi.fn().mockResolvedValue({}) },
        workoutRoutine: { deleteMany: vi.fn().mockResolvedValue({}) },
        customExercise: { deleteMany: vi.fn().mockResolvedValue({}) },
        fastingSession: { deleteMany: vi.fn().mockResolvedValue({}) },
        dailySteps: { deleteMany: vi.fn().mockResolvedValue({}) },
        hydrationLog: { deleteMany: vi.fn().mockResolvedValue({}) },
        userHealthProfile: { deleteMany: vi.fn().mockResolvedValue({}) },
      };

      const tx = {
        dailyGoal: { deleteMany: vi.fn().mockResolvedValue({}) },
        dailyLog: { deleteMany: vi.fn().mockResolvedValue({}) },
        periodGoalProgress: { deleteMany: vi.fn().mockResolvedValue({}) },
        goalTemplate: { deleteMany: vi.fn().mockResolvedValue({}) },
        challenge: { deleteMany: vi.fn().mockResolvedValue({}) },
        sideQuest: { deleteMany: vi.fn().mockResolvedValue({}) },
        achievement: { deleteMany: vi.fn().mockResolvedValue({}) },
        user: { delete: vi.fn().mockResolvedValue({}) },
      };

      vi.spyOn(dbModule, 'getCorePrisma').mockReturnValue({
        user: { findUnique: vi.fn().mockResolvedValue({ id: 'sec-user-1' }) },
        $transaction: vi.fn(async (fn: any) => fn(tx)),
      } as any);
      vi.spyOn(dbModule, 'getHealthPrisma').mockReturnValue({
        $transaction: vi.fn(async (fn: any) => fn(htx)),
      } as any);

      const res = makeRes();
      await deleteAccount({ user: { id: 'sec-user-1' }, body: {}, query: {}, params: {}, headers: {} } as any, res);
      expect(res.statusCode).toBe(200);
      expect(htx.fastingSession.deleteMany).toHaveBeenCalledWith({ where: { userId: 'sec-user-1' } });
      expect(htx.dailySteps.deleteMany).toHaveBeenCalledWith({ where: { userId: 'sec-user-1' } });
      expect(htx.hydrationLog.deleteMany).toHaveBeenCalledWith({ where: { userId: 'sec-user-1' } });
    });
  });

  describe('4. Incomplete exportUserData', () => {
    it('exports xpEvents, cosmetics, squadMemberships, fastingSessions, dailySteps, hydrationLogs, and foodItems', async () => {
      vi.spyOn(dbModule, 'getCorePrisma').mockReturnValue({
        user: {
          findUnique: vi.fn().mockResolvedValue({
            id: 'sec-user-1',
            name: 'Test',
            email: 'test@example.com',
            profileQuote: null,
            age: 30,
            weight: 70,
            targetWeight: 68,
            height: 175,
            registeredAt: new Date(),
            onboardingCompleted: true,
            totalXp: 100,
            level: 2,
            challenges: [],
            sideQuests: [],
            achievements: [],
            xpEvents: [{ id: 'xp-1', amount: 50 }],
            cosmetics: [{ id: 'cos-1', cosmeticId: 'frame_gold' }],
            squadMemberships: [{ id: 'sm-1', squadId: 'sq-1' }],
          }),
        },
      } as any);

      vi.spyOn(dbModule, 'getHealthPrisma').mockReturnValue({
        userHealthProfile: {
          findUnique: vi.fn().mockResolvedValue({ dailyStepGoal: 10000, dailyWaterGoalMl: 3000 }),
        },
        mealEntry: { findMany: vi.fn().mockResolvedValue([{ id: 'm-1', foodItems: [{ id: 'fi-1' }] }]) },
        mealRoutine: { findMany: vi.fn().mockResolvedValue([]) },
        workoutEntry: { findMany: vi.fn().mockResolvedValue([]) },
        customFood: { findMany: vi.fn().mockResolvedValue([]) },
        workoutRoutine: { findMany: vi.fn().mockResolvedValue([]) },
        trainingPlan: { findMany: vi.fn().mockResolvedValue([]) },
        customExercise: { findMany: vi.fn().mockResolvedValue([]) },
        fastingSession: { findMany: vi.fn().mockResolvedValue([{ id: 'fs-1' }]) },
        dailySteps: { findMany: vi.fn().mockResolvedValue([{ id: 'ds-1', steps: 9000 }]) },
        hydrationLog: { findMany: vi.fn().mockResolvedValue([{ id: 'hl-1', amountMl: 500 }]) },
      } as any);

      const res = makeRes();
      await exportUserData({ user: { id: 'sec-user-1' }, body: {}, query: {}, params: {}, headers: {} } as any, res);
      expect(res.statusCode).toBe(200);
      const body = res.body as any;
      expect(body.core.xpEvents).toHaveLength(1);
      expect(body.core.cosmetics).toHaveLength(1);
      expect(body.core.squadMemberships).toHaveLength(1);
      expect(body.health.profile.dailyStepGoal).toBe(10000);
      expect(body.health.profile.dailyWaterGoalMl).toBe(3000);
      expect(body.health.meals[0].foodItems).toHaveLength(1);
      expect(body.health.fastingSessions).toHaveLength(1);
      expect(body.health.dailySteps).toHaveLength(1);
      expect(body.health.hydrationLogs).toHaveLength(1);
    });
  });

  describe('5. Squad Capacity Race + CSPRNG Invite Codes', () => {
    it('acquires pg_advisory_xact_lock in joinSquad when $executeRaw is available', async () => {
      const executeRawMock = vi.fn().mockResolvedValue(1);
      const tx = {
        $executeRaw: executeRawMock,
        squad: {
          findFirst: vi.fn().mockResolvedValue({
            id: 'sq-race-1',
            inviteCode: 'ABCD1234',
            maxMembers: 2,
            status: 'active',
            members: [{ userId: 'u1' }],
          }),
          findUnique: vi.fn().mockResolvedValue({
            id: 'sq-race-1',
            members: [{ userId: 'u1' }, { userId: 'u2' }],
          }),
        },
        squadMember: {
          findMany: vi.fn().mockResolvedValue([{ userId: 'u1' }, { userId: 'u3' }]),
          create: vi.fn(),
        },
      };

      vi.spyOn(dbModule, 'getCorePrisma').mockReturnValue({
        squadMember: { findFirst: vi.fn().mockResolvedValue(null) },
        $transaction: vi.fn(async (fn: any) => fn(tx)),
      } as any);

      const res = makeRes();
      await joinSquad(
        { user: { id: 'u2' }, body: { inviteCode: 'ABCD1234' }, query: {}, params: {}, headers: {} } as any,
        res
      );
      expect(executeRawMock).toHaveBeenCalledTimes(1);
      // Even though initial squad.members had 1 member, post-lock findMany saw 2 -> 409!
      expect(res.statusCode).toBe(409);
      expect(tx.squadMember.create).not.toHaveBeenCalled();
    });

    it('POST /api/squad/join enforces sensitive rate limit in production', async () => {
      vi.stubEnv('NODE_ENV', 'production');
      vi.spyOn(dbModule, 'getCorePrisma').mockReturnValue({
        squadMember: { findFirst: vi.fn().mockResolvedValue({ id: 'existing' }) },
      } as any);
      const token = signToken();

      let lastStatus = 0;
      for (let i = 0; i < 21; i++) {
        const res = await postSquadJoinRoute(
          new Request('http://localhost:3000/api/squad/join', {
            method: 'POST',
            headers: {
              authorization: `Bearer ${token}`,
              'content-type': 'application/json',
              'x-real-ip': '203.0.113.55',
            },
            body: JSON.stringify({ inviteCode: 'ABCD1234' }),
          }),
          {}
        );
        lastStatus = res.status;
      }
      expect(lastStatus).toBe(429);
    });

    it('generateSquadInviteCode uses CSPRNG instead of Math.random', () => {
      const mathRandomSpy = vi.spyOn(Math, 'random');
      const code = generateSquadInviteCode();
      expect(code).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/);
      expect(mathRandomSpy).not.toHaveBeenCalled();
    });
  });

  describe('6. Rate Limit & AI Quota TOCTOU', () => {
    it('enforceUserAiQuota uses atomic redis.incr + redis.expire without redis.get', async () => {
      vi.resetModules();
      const incrMock = vi.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(4);
      const expireMock = vi.fn().mockResolvedValue(1);
      const getMock = vi.fn();

      vi.doMock('@upstash/redis', () => ({
        Redis: class MockRedis {
          incr = incrMock;
          expire = expireMock;
          get = getMock;
        },
      }));

      vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://example.upstash.io');
      vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'test-token');

      const { enforceUserAiQuota: isolatedEnforceQuota } = await import('@/lib/server/rateLimit');

      const first = await isolatedEnforceQuota('quota-user-1', { dailyLimit: 3, currentTier: 'basico' });
      expect(first).toBeNull();
      expect(incrMock).toHaveBeenCalledTimes(1);
      expect(expireMock).toHaveBeenCalledTimes(1);
      expect(getMock).not.toHaveBeenCalled();

      const exceeded = await isolatedEnforceQuota('quota-user-1', { dailyLimit: 3, currentTier: 'basico' });
      expect(exceeded?.status).toBe(403);
      vi.doUnmock('@upstash/redis');
      vi.resetModules();
    });

    it('logs structured warning in production fallback and returns 503 when RATE_LIMIT_FAIL_CLOSED=true', async () => {
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('UPSTASH_REDIS_REST_URL', '');
      vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', '');
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      const fallbackRes = await enforceRateLimit(
        new Request('http://localhost:3000/api/auth/login', {
          headers: { 'x-real-ip': '198.51.100.1' },
        }),
        'auth'
      );
      expect(fallbackRes).toBeNull();
      expect(warnSpy).toHaveBeenCalled();
      const logged = JSON.parse(String(warnSpy.mock.calls[0][0]));
      expect(logged.event).toBe('rate_limit.in_memory_fallback');

      vi.stubEnv('RATE_LIMIT_FAIL_CLOSED', 'true');
      const failClosedRes = await enforceRateLimit(
        new Request('http://localhost:3000/api/auth/login', {
          headers: { 'x-real-ip': '198.51.100.2' },
        }),
        'auth'
      );
      expect(failClosedRes?.status).toBe(503);
    });
  });

  describe('7. Defense-in-Depth', () => {
    it('logger redacts email, phone, address keys and scrubs Bearer tokens & emails in strings/errors', () => {
      const redacted = redactSensitive({
        email: 'user@example.com',
        phone: '+5491112345678',
        address: 'Calle Falsa 123',
        note: 'Authorization Bearer eyJhbGciOiJIUzI1NiJ9.abc.def for alice@test.org',
      }) as Record<string, unknown>;

      expect(redacted.email).toBe('[REDACTED]');
      expect(redacted.phone).toBe('[REDACTED]');
      expect(redacted.address).toBe('[REDACTED]');
      expect(redacted.note).toBe('Authorization Bearer [REDACTED] for [REDACTED_EMAIL]');

      const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      reportServerError(new Error('Failed for bob@corp.com with Bearer secret_tok_123'));
      const logged = JSON.parse(String(errSpy.mock.calls[0][0]));
      expect(logged.errorMessage).toBe('Failed for [REDACTED_EMAIL] with Bearer [REDACTED]');
    });

    it('/api/health?deep=1 uses structured logError instead of raw console.error on failure', async () => {
      vi.spyOn(dbModule, 'getCorePrisma').mockReturnValue({
        $queryRaw: vi.fn().mockRejectedValue(new Error('DB down for admin@example.com')),
      } as any);
      vi.spyOn(dbModule, 'getHealthPrisma').mockReturnValue({
        $queryRaw: vi.fn().mockResolvedValue([1]),
      } as any);

      const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const res = await getHealthRoute(new Request('http://localhost:3000/api/health?deep=1'));
      expect(res.status).toBe(503);
      expect(errSpy).toHaveBeenCalledTimes(1);
      const parsed = JSON.parse(String(errSpy.mock.calls[0][0]));
      expect(parsed.event).toBe('healthcheck.failed');
      expect(parsed.error.message).toBe('DB down for [REDACTED_EMAIL]');
    });

    it('tokenCrypto emits one-time production warning when TOKEN_ENCRYPTION_KEY is unset', async () => {
      vi.resetModules();
      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('JWT_SECRET', JWT_SECRET);
      vi.stubEnv('TOKEN_ENCRYPTION_KEY', '');
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      const { encryptSecret, decryptSecret } = await import('@/lib/server/utils/tokenCrypto');
      const enc1 = encryptSecret('strava-secret-1');
      const enc2 = encryptSecret('strava-secret-2');
      expect(decryptSecret(enc1)).toBe('strava-secret-1');
      expect(decryptSecret(enc2)).toBe('strava-secret-2');
      expect(warnSpy).toHaveBeenCalledTimes(1);
      const logged = JSON.parse(String(warnSpy.mock.calls[0][0]));
      expect(logged.event).toBe('token_crypto.missing_encryption_key');
    });

    it('next.config.ts enforces object-src none, base-uri self, and frame-ancestors none in CSP', async () => {
      const headers = await nextConfig.headers!();
      const cspHeader = headers[0].headers.find((h) => h.key === 'Content-Security-Policy');
      expect(cspHeader?.value).toContain("object-src 'none'");
      expect(cspHeader?.value).toContain("base-uri 'self'");
      expect(cspHeader?.value).toContain("frame-ancestors 'none'");
    });
  });

  describe('8. AI Assistant & Task Assistant Auth, Rate Limit & Guardrails', () => {
    it('/api/ai/assistant rejects unauthenticated requests with 401 and invalid payload with 400', async () => {
      const unauth = await postAiAssistantRoute(
        new Request('http://localhost:3000/api/ai/assistant', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ message: 'hola' }),
        }),
        {}
      );
      expect(unauth.status).toBe(401);

      const token = signToken('ai-user-1');
      vi.spyOn(dbModule, 'getCorePrisma').mockReturnValue({
        user: { findUnique: vi.fn().mockResolvedValue({ planTier: 'basico' }) },
      } as any);

      const badPayload = await postAiAssistantRoute(
        new Request('http://localhost:3000/api/ai/assistant', {
          method: 'POST',
          headers: {
            authorization: `Bearer ${token}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({ message: '' }),
        }),
        {}
      );
      expect(badPayload.status).toBe(400);
    });

    it('/api/ai/task-assistant rejects unauthenticated requests (401), missing challenge (404), and enforces AI rate limit (429)', async () => {
      const unauth = await postAiTaskAssistantRoute(
        new Request('http://localhost:3000/api/ai/task-assistant', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ scope: 'daily', goalId: 'g1', message: 'ayuda' }),
        }),
        {}
      );
      expect(unauth.status).toBe(401);

      const token = signToken('ai-user-2');
      vi.spyOn(dbModule, 'getCorePrisma').mockReturnValue({
        user: { findUnique: vi.fn().mockResolvedValue({ planTier: 'basico' }) },
        challenge: { findFirst: vi.fn().mockResolvedValue(null) },
      } as any);

      const noChallenge = await postAiTaskAssistantRoute(
        new Request('http://localhost:3000/api/ai/task-assistant', {
          method: 'POST',
          headers: {
            authorization: `Bearer ${token}`,
            'content-type': 'application/json',
            'x-real-ip': '198.51.100.99',
          },
          body: JSON.stringify({ scope: 'daily', goalId: 'g1', message: 'ayuda' }),
        }),
        {}
      );
      expect(noChallenge.status).toBe(404);

      vi.stubEnv('NODE_ENV', 'production');
      vi.stubEnv('AI_USER_BURST_PER_MIN', '1');
      const burstLimited = await postAiTaskAssistantRoute(
        new Request('http://localhost:3000/api/ai/task-assistant', {
          method: 'POST',
          headers: {
            authorization: `Bearer ${token}`,
            'content-type': 'application/json',
            'x-real-ip': '198.51.100.100',
          },
          body: JSON.stringify({ scope: 'daily', goalId: 'g1', message: 'ayuda' }),
        }),
        {}
      );
      // 1st call in prod with burst=1 consumed burst=1, so 2nd call hits 429
      const burstLimited2 = await postAiTaskAssistantRoute(
        new Request('http://localhost:3000/api/ai/task-assistant', {
          method: 'POST',
          headers: {
            authorization: `Bearer ${token}`,
            'content-type': 'application/json',
            'x-real-ip': '198.51.100.100',
          },
          body: JSON.stringify({ scope: 'daily', goalId: 'g1', message: 'ayuda' }),
        }),
        {}
      );
      expect([200, 404, 429]).toContain(burstLimited.status);
      expect(burstLimited2.status).toBe(429);
    });
  });
});
