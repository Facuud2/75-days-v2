import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import * as dbModule from '../lib/server/db';
import { handleRoute } from '../lib/server/http';
import {
  register,
  login,
  googleAuth,
  logout,
} from '../lib/server/controllers/core/authController';
import { updatePassword } from '../lib/server/controllers/core/userController';
import { POST as logoutRoute } from '../app/api/auth/logout/route';
import { baseRequest } from '../lib/api/base';

const TEST_JWT_SECRET = 'auth-session-security-test-secret-123456';

describe('Auth Session Security, Token Revocation & Password Policy', () => {
  beforeEach(() => {
    vi.stubEnv('JWT_SECRET', TEST_JWT_SECRET);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('accepts auth_token HttpOnly cookie and enforces tokenVersion against DB', async () => {
    let currentTokenVersion = 0;
    const findUniqueMock = vi.fn(async () => ({ tokenVersion: currentTokenVersion }));
    vi.spyOn(dbModule, 'getCorePrisma').mockReturnValue({
      user: { findUnique: findUniqueMock },
    } as any);

    const tokenV0 = jwt.sign({ id: 'user-1', tv: 0 }, TEST_JWT_SECRET, {
      algorithm: 'HS256',
    });

    // Valid cookie with matching tv=0 succeeds
    const reqOk = new Request('http://localhost:3000/api/auth/me', {
      headers: { Cookie: `other=abc; auth_token=${encodeURIComponent(tokenV0)}` },
    });
    const resOk = await handleRoute(
      reqOk,
      undefined,
      (req, res) => res.json({ userId: req.user?.id }),
      { auth: true }
    );
    expect(resOk.status).toBe(200);
    expect(await resOk.json()).toEqual({ userId: 'user-1' });

    // Simulate logout or password change incrementing tokenVersion to 1
    currentTokenVersion = 1;

    // Stale tv=0 cookie is rejected with 401
    const resStaleCookie = await handleRoute(
      new Request('http://localhost:3000/api/auth/me', {
        headers: { Cookie: `auth_token=${encodeURIComponent(tokenV0)}` },
      }),
      undefined,
      (_req, res) => res.json({ ok: true }),
      { auth: true }
    );
    expect(resStaleCookie.status).toBe(401);

    // Stale tv=0 Bearer token is also rejected with 401
    const resStaleBearer = await handleRoute(
      new Request('http://localhost:3000/api/auth/me', {
        headers: { Authorization: `Bearer ${tokenV0}` },
      }),
      undefined,
      (_req, res) => res.json({ ok: true }),
      { auth: true }
    );
    expect(resStaleBearer.status).toBe(401);

    // Legacy token without tv claim is rejected when tokenVersion > 0
    const legacyToken = jwt.sign({ id: 'user-1' }, TEST_JWT_SECRET, {
      algorithm: 'HS256',
    });
    const resLegacy = await handleRoute(
      new Request('http://localhost:3000/api/auth/me', {
        headers: { Authorization: `Bearer ${legacyToken}` },
      }),
      undefined,
      (_req, res) => res.json({ ok: true }),
      { auth: true }
    );
    expect(resLegacy.status).toBe(401);

    // Token with updated tv=1 succeeds
    const tokenV1 = jwt.sign({ id: 'user-1', tv: 1 }, TEST_JWT_SECRET, {
      algorithm: 'HS256',
    });
    const resV1 = await handleRoute(
      new Request('http://localhost:3000/api/auth/me', {
        headers: { Cookie: `auth_token=${encodeURIComponent(tokenV1)}` },
      }),
      undefined,
      (req, res) => res.json({ userId: req.user?.id }),
      { auth: true }
    );
    expect(resV1.status).toBe(200);
  });

  it('POST /api/auth/logout increments tokenVersion and clears auth_token cookie', async () => {
    const updateMock = vi.fn(async () => ({ id: 'user-1', tokenVersion: 1 }));
    vi.spyOn(dbModule, 'getCorePrisma').mockReturnValue({
      user: {
        findUnique: vi.fn(async () => ({ tokenVersion: 0 })),
        update: updateMock,
      },
    } as any);

    const token = jwt.sign({ id: 'user-1', tv: 0 }, TEST_JWT_SECRET, {
      algorithm: 'HS256',
    });
    const req = new Request('http://localhost:3000/api/auth/logout', {
      method: 'POST',
      headers: { Cookie: `auth_token=${encodeURIComponent(token)}` },
    });

    const res = await logoutRoute(req, undefined);
    expect(res.status).toBe(200);
    expect(updateMock).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { tokenVersion: { increment: 1 } },
    });

    const setCookie = res.headers.get('set-cookie') || '';
    expect(setCookie).toContain('auth_token=');
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Lax');
    expect(setCookie).toContain('Path=/');
    expect(setCookie).toContain('Max-Age=0');
  });

  it('login embeds tv claim, sets HttpOnly cookie (with Secure in prod), and prevents Google account enumeration', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const passwordHash = await bcrypt.hash('ValidPass123', 4);
    vi.spyOn(dbModule, 'getCorePrisma').mockReturnValue({
      user: {
        findUnique: vi.fn(async ({ where }: any) => {
          if (where.email === 'google@example.com') {
            return {
              id: 'google-user',
              email: 'google@example.com',
              passwordHash: null,
              googleId: 'g-123',
              tokenVersion: 0,
            };
          }
          if (where.email === 'user@example.com') {
            return {
              id: 'user-1',
              name: 'Test User',
              email: 'user@example.com',
              passwordHash,
              tokenVersion: 3,
              registeredAt: new Date('2026-01-01T00:00:00Z'),
              onboardingCompleted: true,
            };
          }
          return null;
        }),
      },
    } as any);

    // Google-only user login returns generic Invalid credentials (no GOOGLE_ACCOUNT_EXISTS leak)
    const googleLoginRes = await handleRoute(
      new Request('http://localhost:3000/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: 'google@example.com', password: 'SomePassword1' }),
      }),
      undefined,
      login
    );
    expect(googleLoginRes.status).toBe(401);
    const googleBody = await googleLoginRes.json();
    expect(googleBody).toEqual({ error: 'Invalid credentials' });
    expect(JSON.stringify(googleBody)).not.toContain('GOOGLE_ACCOUNT_EXISTS');

    // Valid password login embeds tv=3 and sets Secure HttpOnly cookie
    const okRes = await handleRoute(
      new Request('http://localhost:3000/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: 'user@example.com', password: 'ValidPass123' }),
      }),
      undefined,
      login
    );
    expect(okRes.status).toBe(200);
    const okBody = (await okRes.json()) as { token: string };
    const decoded = jwt.verify(okBody.token, TEST_JWT_SECRET) as { id: string; tv: number };
    expect(decoded.id).toBe('user-1');
    expect(decoded.tv).toBe(3);

    const setCookie = okRes.headers.get('set-cookie') || '';
    expect(setCookie).toContain(`auth_token=${encodeURIComponent(okBody.token)}`);
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('Secure');
    expect(setCookie).toContain('SameSite=Lax');
    expect(setCookie).toContain('Path=/');
    expect(setCookie).toContain('Max-Age=604800');
  });

  it('googleAuth sets HttpOnly cookie and embeds tv claim', async () => {
    vi.stubEnv('ENABLE_MOCK_GOOGLE', 'true');
    vi.spyOn(dbModule, 'getCorePrisma').mockReturnValue({
      user: {
        findUnique: vi.fn(async ({ where }: any) => {
          if (where.googleId === 'g-999') {
            return {
              id: 'user-g',
              name: 'Google User',
              email: 'g@example.com',
              googleId: 'g-999',
              tokenVersion: 2,
              registeredAt: new Date('2026-01-01T00:00:00Z'),
              onboardingCompleted: true,
              age: 28,
            };
          }
          return null;
        }),
      },
    } as any);

    const mockToken = `mock-google:${JSON.stringify({
      googleId: 'g-999',
      email: 'g@example.com',
      emailVerified: true,
      name: 'Google User',
    })}`;
    const res = await handleRoute(
      new Request('http://localhost:3000/api/auth/google', {
        method: 'POST',
        body: JSON.stringify({ accessToken: mockToken }),
      }),
      undefined,
      googleAuth
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { token: string };
    const decoded = jwt.verify(body.token, TEST_JWT_SECRET) as { id: string; tv: number };
    expect(decoded.id).toBe('user-g');
    expect(decoded.tv).toBe(2);
    const setCookie = res.headers.get('set-cookie') || '';
    expect(setCookie).toContain('auth_token=');
    expect(setCookie).toContain('HttpOnly');
  });

  it('register password policy rejects <6 and >128 chars with a natural Spanish message', async () => {
    vi.spyOn(dbModule, 'getCorePrisma').mockReturnValue({
      user: { findUnique: vi.fn(async () => null) },
    } as any);

    const shortRes = await handleRoute(
      new Request('http://localhost:3000/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: 'Test User',
          email: 'short@example.com',
          password: '12345',
        }),
      }),
      undefined,
      register
    );
    expect(shortRes.status).toBe(400);
    const shortBody = await shortRes.json();
    expect(shortBody.error).toBe('La contraseña debe tener al menos 6 caracteres.');
    expect(shortBody.details).toBeUndefined();

    const longRes = await handleRoute(
      new Request('http://localhost:3000/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: 'Test User',
          email: 'long@example.com',
          password: 'a'.repeat(129),
        }),
      }),
      undefined,
      register
    );
    expect(longRes.status).toBe(400);
  });

  it('updatePassword rejects <6 and >128 chars and increments tokenVersion on success', async () => {
    const currentHash = await bcrypt.hash('OldPassword123', 4);
    const updateMock = vi.fn(async () => ({ id: 'user-1' }));
    vi.spyOn(dbModule, 'getCorePrisma').mockReturnValue({
      user: {
        findUnique: vi.fn(async () => ({
          id: 'user-1',
          passwordHash: currentHash,
          googleId: null,
          tokenVersion: 0,
        })),
        update: updateMock,
      },
    } as any);

    const token = jwt.sign({ id: 'user-1', tv: 0 }, TEST_JWT_SECRET, {
      algorithm: 'HS256',
    });

    const shortRes = await handleRoute(
      new Request('http://localhost:3000/api/users/password', {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          currentPassword: 'OldPassword123',
          newPassword: 'short',
        }),
      }),
      undefined,
      updatePassword,
      { auth: true }
    );
    expect(shortRes.status).toBe(400);
    const shortBody = await shortRes.json();
    expect(shortBody.error).toBe('La nueva contraseña debe tener al menos 6 caracteres.');
    expect(shortBody.details).toBeUndefined();

    const longRes = await handleRoute(
      new Request('http://localhost:3000/api/users/password', {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          currentPassword: 'OldPassword123',
          newPassword: 'x'.repeat(129),
        }),
      }),
      undefined,
      updatePassword,
      { auth: true }
    );
    expect(longRes.status).toBe(400);

    const validRes = await handleRoute(
      new Request('http://localhost:3000/api/users/password', {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          currentPassword: 'OldPassword123',
          newPassword: 'NewValidPassword123',
        }),
      }),
      undefined,
      updatePassword,
      { auth: true }
    );
    expect(validRes.status).toBe(200);
    expect(updateMock).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: {
        passwordHash: expect.any(String),
        tokenVersion: { increment: 1 },
      },
    });
  });

  it('baseRequest includes credentials: include on API requests', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    await baseRequest('/auth/me');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.credentials).toBe('include');
  });
});
