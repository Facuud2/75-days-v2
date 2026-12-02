import jwt from 'jsonwebtoken';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { handleRoute } from '@/lib/server/http';
import { getServerConfig } from '@/lib/server/config';
import { signOAuthState } from '@/lib/server/utils/tokenCrypto';
import { safeImageUrlSchema } from '@/lib/server/utils/validation';
import {
  createCustomFood,
  deleteCustomFood,
  updateCustomFood,
} from '@/lib/server/controllers/health/customFoodController';
import {
  createTrainingPlan,
  deleteTrainingPlan,
  updateTrainingPlan,
} from '@/lib/server/controllers/health/trainingPlanController';

vi.mock('@/lib/server/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/server/db')>();
  return {
    ...actual,
    getHealthPrisma: vi.fn(),
    getCorePrisma: vi.fn(),
  };
});

import { getHealthPrisma } from '@/lib/server/db';

function makeMockRes() {
  let statusCode = 200;
  let body: unknown;
  const res = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: unknown) {
      body = payload;
      return res;
    },
    send(payload?: unknown) {
      body = payload;
      return res;
    },
    setHeader() {
      return res;
    },
    redirect() {
      return res;
    },
  };
  return {
    res: res as any,
    getResult: () => ({ statusCode, body }),
  };
}

function makeFakeReq(options: {
  userId?: string;
  params?: Record<string, string>;
  body?: unknown;
} = {}) {
  return {
    user: options.userId ? { id: options.userId } : undefined,
    params: options.params ?? {},
    query: {},
    headers: {},
    body: options.body ?? {},
    rawRequest: new Request('http://localhost:3000/api/test'),
  } as any;
}

describe('OWASP Top 10:2025 Security Regression Suite', () => {
  const origJwtSecret = process.env.JWT_SECRET;

  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    if (origJwtSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = origJwtSecret;
  });

  it('A07 Auth / JWT Hardening: rejects unauthenticated, alg:none, expired, wrong-secret, and OAuth state tokens with 401', async () => {
    vi.stubEnv('JWT_SECRET', 'test-regression-secret-min-32-chars!!');
    const { jwtSecret } = getServerConfig();

    const makeAuthReq = (authHeader?: string) =>
      new Request('http://localhost:3000/api/users/profile', {
        headers: authHeader ? { authorization: authHeader } : {},
      });

    // 1. Missing Authorization header
    const resMissing = await handleRoute(
      makeAuthReq(),
      undefined,
      (_req, res) => res.json({ leaked: true }),
      { auth: true }
    );
    expect(resMissing.status).toBe(401);

    // 2. alg:none unsigned JWT
    const b64Header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const b64Payload = Buffer.from(JSON.stringify({ id: 'victim-user', exp: 9999999999 })).toString('base64url');
    const algNoneToken = `${b64Header}.${b64Payload}.`;
    const resAlgNone = await handleRoute(
      makeAuthReq(`Bearer ${algNoneToken}`),
      undefined,
      (_req, res) => res.json({ leaked: true }),
      { auth: true }
    );
    expect(resAlgNone.status).toBe(401);

    // 3. Expired HS256 JWT
    const expiredToken = jwt.sign({ id: 'user-a' }, jwtSecret, {
      algorithm: 'HS256',
      expiresIn: -30,
    });
    const resExpired = await handleRoute(
      makeAuthReq(`Bearer ${expiredToken}`),
      undefined,
      (_req, res) => res.json({ leaked: true }),
      { auth: true }
    );
    expect(resExpired.status).toBe(401);

    // 4. Wrong secret HS256 JWT
    const wrongSecretToken = jwt.sign({ id: 'user-a' }, 'completely-wrong-secret-key', {
      algorithm: 'HS256',
      expiresIn: '1h',
    });
    const resWrong = await handleRoute(
      makeAuthReq(`Bearer ${wrongSecretToken}`),
      undefined,
      (_req, res) => res.json({ leaked: true }),
      { auth: true }
    );
    expect(resWrong.status).toBe(401);

    // 5. Purpose-bound OAuth state token passed as Bearer token
    const oauthStateToken = signOAuthState('user-a');
    const resPurposeConfusion = await handleRoute(
      makeAuthReq(`Bearer ${oauthStateToken}`),
      undefined,
      (_req, res) => res.json({ leaked: true }),
      { auth: true }
    );
    expect(resPurposeConfusion.status).toBe(401);
  });

  it('A01 BOLA / IDOR: blocks User B from updating or deleting User A customFoods and trainingPlans', async () => {
    const customFoodUpdate = vi.fn();
    const customFoodDelete = vi.fn();
    const planUpdate = vi.fn();
    const planDelete = vi.fn();
    const mockTx = {
      customFoodIngredient: { deleteMany: vi.fn() },
      customFood: { update: customFoodUpdate },
      trainingPlanSlot: { deleteMany: vi.fn() },
      trainingPlan: { updateMany: vi.fn(), update: planUpdate, delete: planDelete, findFirst: vi.fn() },
    };

    vi.mocked(getHealthPrisma).mockReturnValue({
      customFood: {
        findUnique: vi.fn().mockResolvedValue({ id: 'food-a', userId: 'user-a', name: 'Owner Meal' }),
        delete: customFoodDelete,
      },
      trainingPlan: {
        findUnique: vi.fn().mockResolvedValue({ id: 'plan-a', userId: 'user-a', isActive: false }),
        delete: planDelete,
      },
      $transaction: vi.fn(async (cb: (tx: typeof mockTx) => unknown) => cb(mockTx)),
    } as any);

    const validFoodBody = {
      name: 'Hacked Meal',
      ingredients: [{ ingredientId: '00000000-0000-4000-8000-000000000001', weightGrams: 100 }],
    };

    const resFoodPut = makeMockRes();
    await updateCustomFood(
      makeFakeReq({ userId: 'user-b', params: { id: 'food-a' }, body: validFoodBody }),
      resFoodPut.res
    );
    expect([403, 404]).toContain(resFoodPut.getResult().statusCode);
    expect(customFoodUpdate).not.toHaveBeenCalled();

    const resFoodDel = makeMockRes();
    await deleteCustomFood(
      makeFakeReq({ userId: 'user-b', params: { id: 'food-a' } }),
      resFoodDel.res
    );
    expect([403, 404]).toContain(resFoodDel.getResult().statusCode);
    expect(customFoodDelete).not.toHaveBeenCalled();

    const resPlanPut = makeMockRes();
    await updateTrainingPlan(
      makeFakeReq({ userId: 'user-b', params: { id: 'plan-a' }, body: { name: 'Hacked Plan' } }),
      resPlanPut.res
    );
    expect([403, 404]).toContain(resPlanPut.getResult().statusCode);
    expect(planUpdate).not.toHaveBeenCalled();

    const resPlanDel = makeMockRes();
    await deleteTrainingPlan(
      makeFakeReq({ userId: 'user-b', params: { id: 'plan-a' } }),
      resPlanDel.res
    );
    expect([403, 404]).toContain(resPlanDel.getResult().statusCode);
    expect(planDelete).not.toHaveBeenCalled();
  });

  it('A01 / API3 BOPLA (Mass Assignment): rejects unexpected privileged fields with 400', async () => {
    const foodCreate = vi.fn();
    const planCreate = vi.fn();
    vi.mocked(getHealthPrisma).mockReturnValue({
      customFood: { create: foodCreate },
      trainingPlan: { create: planCreate },
      $transaction: vi.fn(),
    } as any);

    const resFood = makeMockRes();
    await createCustomFood(
      makeFakeReq({
        userId: 'user-a',
        body: {
          name: 'Valid Dish',
          ingredients: [{ ingredientId: '00000000-0000-4000-8000-000000000001', weightGrams: 100 }],
          userId: 'victim',
          role: 'admin',
          isAdmin: true,
        },
      }),
      resFood.res
    );
    expect(resFood.getResult().statusCode).toBe(400);
    expect(foodCreate).not.toHaveBeenCalled();

    const resPlan = makeMockRes();
    await createTrainingPlan(
      makeFakeReq({
        userId: 'user-a',
        body: {
          name: 'Valid Plan',
          userId: 'victim',
          role: 'admin',
          isAdmin: true,
        },
      }),
      resPlan.res
    );
    expect(resPlan.getResult().statusCode).toBe(400);
    expect(planCreate).not.toHaveBeenCalled();
  });

  it('A01 / A05 SSRF & XSS URL Hygiene: rejects unsafe schemes and loopback/private/metadata targets', () => {
    const rejectedInputs = [
      'javascript:alert(1)',
      'file:///etc/passwd',
      'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+',
      'http://169.254.169.254/latest/meta-data/',
      'http://127.0.0.1:3000/admin',
      'http://localhost:5432/postgres',
      'http://10.0.0.5/internal',
      'http://192.168.1.1/router',
      'http://172.16.0.10/secret',
      'http://[::1]:3000/api',
      'http://user:pass@cdn.example.com/photo.jpg',
    ];

    for (const url of rejectedInputs) {
      expect(safeImageUrlSchema.safeParse(url).success, `Expected rejection for: ${url}`).toBe(false);
    }

    const acceptedInputs = [
      '',
      'https://cdn.example.com/meals/salad.jpg',
      'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
      'data:image/png;base64,iVBORw0KGgo=',
    ];

    for (const url of acceptedInputs) {
      expect(safeImageUrlSchema.safeParse(url).success, `Expected acceptance for: ${url}`).toBe(true);
    }
  });

  it('A10 Exceptional Conditions: fails closed on malformed JSON and hides stack traces on 500 errors', async () => {
    const malformedReq = new Request('http://localhost:3000/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{bad',
    });
    const malformedRes = await handleRoute(
      malformedReq,
      undefined,
      (_req, res) => res.json({ shouldNotRun: true })
    );
    expect([400, 422]).toContain(malformedRes.status);
    const malformedText = await malformedRes.text();
    expect(malformedText).not.toMatch(/stack|Prisma|node_modules/i);

    const throwReq = new Request('http://localhost:3000/api/users/profile', {
      method: 'GET',
    });
    const throwRes = await handleRoute(
      throwReq,
      undefined,
      () => {
        throw new Error('SECRET_DB_CONNECTION_STRING_LEAK prisma/node_modules');
      }
    );
    expect(throwRes.status).toBe(500);
    const throwText = await throwRes.text();
    expect(throwText).not.toMatch(/SECRET_DB_CONNECTION_STRING_LEAK|prisma|node_modules|stack/i);
  });
});
