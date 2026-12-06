import jwt from 'jsonwebtoken';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getEntitlements,
  getPlanLimit,
  hasFeature,
  isDateWithinHistoryWindow,
  isTierAtLeast,
  normalizePlanTier,
  PLAN_ENTITLEMENTS,
  requiredTierForFeature,
  requiredTierForHistoryDate,
} from '@/lib/plans/entitlements';
import { handleRoute } from '@/lib/server/http';
import { resetLocalRateLimitersForTest } from '@/lib/server/rateLimit';
import { invalidateUserPlanTierCache } from '@/lib/server/utils/planTier';
import * as dbModule from '@/lib/server/db';

describe('Plan Entitlements & Downgrade Security', () => {
  const jwtSecret = 'test-plan-entitlements-jwt-secret-min-32!!';

  beforeEach(() => {
    resetLocalRateLimitersForTest();
    invalidateUserPlanTierCache();
    vi.stubEnv('JWT_SECRET', jwtSecret);
    vi.stubEnv('AI_USER_BURST_PER_MIN', '100');
  });

  afterEach(() => {
    resetLocalRateLimitersForTest();
    invalidateUserPlanTierCache();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('normalizes legacy "free" tier to "basico" and resolves valid tiers', () => {
    expect(normalizePlanTier(undefined)).toBe('basico');
    expect(normalizePlanTier(null)).toBe('basico');
    expect(normalizePlanTier('free')).toBe('basico');
    expect(normalizePlanTier('basico')).toBe('basico');
    expect(normalizePlanTier('pro')).toBe('pro');
    expect(normalizePlanTier('plus')).toBe('pro');
    expect(normalizePlanTier('  ELITE  ')).toBe('elite');
    expect(normalizePlanTier('PRO')).toBe('pro');
    expect(normalizePlanTier('unknown-tier')).toBe('basico');
    expect(normalizePlanTier('elite')).toBe('elite');
  });

  it('evaluates isTierAtLeast and historyWindowDays boundaries accurately', () => {
    expect(isTierAtLeast('basico', 'basico')).toBe(true);
    expect(isTierAtLeast('basico', 'pro')).toBe(false);
    expect(isTierAtLeast('pro', 'pro')).toBe(true);
    expect(isTierAtLeast('pro', 'elite')).toBe(false);
    expect(isTierAtLeast('elite', 'basico')).toBe(true);
    expect(isTierAtLeast('elite', 'elite')).toBe(true);

    const today = '2026-12-06';
    // Future & today
    expect(isDateWithinHistoryWindow('2026-12-07', 'basico', today)).toBe(true);
    expect(isDateWithinHistoryWindow(today, 'basico', today)).toBe(true);

    // 14 days ago -> inclusive for basico; 15 days ago -> requires pro
    expect(isDateWithinHistoryWindow('2026-11-22', 'basico', today)).toBe(true);
    expect(isDateWithinHistoryWindow('2026-11-21', 'basico', today)).toBe(false);
    expect(requiredTierForHistoryDate('2026-11-22', today)).toBe('basico');
    expect(requiredTierForHistoryDate('2026-11-21', today)).toBe('pro');

    // 90 days ago -> inclusive for pro; 91 days ago -> requires elite
    expect(isDateWithinHistoryWindow('2026-09-07', 'pro', today)).toBe(true);
    expect(isDateWithinHistoryWindow('2026-09-06', 'pro', today)).toBe(false);
    expect(requiredTierForHistoryDate('2026-09-07', today)).toBe('pro');
    expect(requiredTierForHistoryDate('2026-09-06', today)).toBe('elite');

    // Elite is unlimited
    expect(isDateWithinHistoryWindow('2020-01-01', 'elite', today)).toBe(true);
    expect(isDateWithinHistoryWindow('invalid-date', 'basico', today)).toBe(false);
  });

  it('enforces expected limits and feature flags across basico, pro, and elite', () => {
    expect(PLAN_ENTITLEMENTS.basico.aiDailyQuota).toBe(3);
    expect(PLAN_ENTITLEMENTS.pro.aiDailyQuota).toBe(25);
    expect(PLAN_ENTITLEMENTS.elite.aiDailyQuota).toBe(100);

    expect(getPlanLimit('basico', 'maxWorkoutRoutines')).toBe(3);
    expect(getPlanLimit('basico', 'maxCustomFoods')).toBe(3);
    expect(getPlanLimit('basico', 'maxActiveSideQuests')).toBe(2);
    expect(getPlanLimit('pro', 'maxActiveSideQuests')).toBe(5);
    expect(getPlanLimit('elite', 'maxActiveSideQuests')).toBe(Infinity);

    expect(hasFeature('basico', 'detailedHydration')).toBe(false);
    expect(hasFeature('pro', 'detailedHydration')).toBe(true);
    expect(hasFeature('elite', 'detailedHydration')).toBe(true);

    expect(hasFeature('pro', 'advancedTelemetry')).toBe(false);
    expect(hasFeature('elite', 'advancedTelemetry')).toBe(true);

    expect(requiredTierForFeature('detailedHydration')).toBe('pro');
    expect(requiredTierForFeature('eliteBadge')).toBe('elite');
    expect(getEntitlements('free').tier).toBe('basico');
  });

  it('blocks AI calls immediately when a user downgrades from pro to basico after >= 3 calls', async () => {
    let activeTier = 'pro';
    vi.spyOn(dbModule, 'getCorePrisma').mockReturnValue({
      user: {
        findUnique: vi.fn(async () => ({ planTier: activeTier })),
      },
    } as any);

    const token = jwt.sign({ id: 'downgrade-user-1' }, jwtSecret, {
      algorithm: 'HS256',
    });

    // User in Pro makes 4 AI calls (allowed since Pro limit is 25)
    for (let i = 0; i < 4; i++) {
      const req = new Request('http://localhost:3000/api/ai/analyze-meal', {
        method: 'POST',
        headers: { authorization: `Bearer ${token}` },
        body: JSON.stringify({}),
      });
      const res = await handleRoute(
        req,
        undefined,
        (_r, response) => response.json({ ok: true }),
        { auth: true, rateLimit: 'ai' }
      );
      expect(res.status).toBe(200);
    }

    // User downgrades to Básico (limit 3)
    activeTier = 'basico';
    invalidateUserPlanTierCache('downgrade-user-1');

    const fifthReq = new Request('http://localhost:3000/api/ai/analyze-meal', {
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
      body: JSON.stringify({}),
    });
    const fifthRes = await handleRoute(
      fifthReq,
      undefined,
      (_r, response) => response.json({ ok: true }),
      { auth: true, rateLimit: 'ai' }
    );

    expect(fifthRes.status).toBe(403);
    const body = await fifthRes.json();
    expect(body.code).toBe('PLAN_AI_QUOTA_EXCEEDED');
    expect(body.currentTier).toBe('basico');
    expect(body.requiredTier).toBe('pro');
    expect(body.used).toBe(4);
    expect(body.limit).toBe(3);
  });

  it('denies requiredFeature routes on basico with 403 PLAN_FEATURE_REQUIRED and allows on pro', async () => {
    let activeTier = 'basico';
    vi.spyOn(dbModule, 'getCorePrisma').mockReturnValue({
      user: {
        findUnique: vi.fn(async () => ({ planTier: activeTier })),
      },
    } as any);

    const token = jwt.sign({ id: 'feature-user-1' }, jwtSecret, {
      algorithm: 'HS256',
    });

    const req1 = new Request('http://localhost:3000/api/nutrition/hydration', {
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
      body: JSON.stringify({}),
    });
    const res1 = await handleRoute(
      req1,
      undefined,
      (_r, response) => response.json({ ok: true }),
      { auth: true, requiredFeature: 'detailedHydration' }
    );
    expect(res1.status).toBe(403);
    const body1 = await res1.json();
    expect(body1.code).toBe('PLAN_FEATURE_REQUIRED');
    expect(body1.feature).toBe('detailedHydration');
    expect(body1.requiredTier).toBe('pro');

    // Upgrade to Pro
    activeTier = 'pro';
    invalidateUserPlanTierCache('feature-user-1');

    const req2 = new Request('http://localhost:3000/api/nutrition/hydration', {
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
      body: JSON.stringify({}),
    });
    const res2 = await handleRoute(
      req2,
      undefined,
      (_r, response) => response.json({ ok: true }),
      { auth: true, requiredFeature: 'detailedHydration' }
    );
    expect(res2.status).toBe(200);
  });
});
