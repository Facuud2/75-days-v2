import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { createRequestId, redactSensitive } from '@/lib/server/logger';
import { handleRoute } from '@/lib/server/http';

describe('Observability & Hardening (OWASP A09 + Load Smoke)', () => {
  const originalConsoleError = console.error;

  beforeEach(() => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-for-vitest-only-32chars';
  });

  afterEach(() => {
    console.error = originalConsoleError;
    vi.restoreAllMocks();
  });

  it('redactSensitive masks nested secrets while preserving safe telemetry fields', () => {
    const redacted = redactSensitive({
      requestId: 'req-123',
      path: '/api/auth/login',
      statusCode: 401,
      durationMs: 42,
      headers: {
        authorization: 'Bearer super-secret-jwt',
        cookie: 'session=abc',
        'x-api-key': 'live-key-999',
      },
      body: {
        email: 'user@example.com',
        password: 'my-plain-password',
        nested: {
          refreshToken: 'rt_12345',
          jwtSecret: 'raw-secret',
          SENTRY_DSN: 'https://key@sentry.io/1',
        },
      },
    }) as Record<string, any>;

    expect(redacted.requestId).toBe('req-123');
    expect(redacted.path).toBe('/api/auth/login');
    expect(redacted.statusCode).toBe(401);
    expect(redacted.durationMs).toBe(42);
    expect(redacted.headers.authorization).toBe('[REDACTED]');
    expect(redacted.headers.cookie).toBe('[REDACTED]');
    expect(redacted.headers['x-api-key']).toBe('[REDACTED]');
    expect(redacted.body.email).toBe('user@example.com');
    expect(redacted.body.password).toBe('[REDACTED]');
    expect(redacted.body.nested.refreshToken).toBe('[REDACTED]');
    expect(redacted.body.nested.jwtSecret).toBe('[REDACTED]');
    expect(redacted.body.nested.SENTRY_DSN).toBe('[REDACTED]');
  });

  it('createRequestId preserves valid incoming IDs and generates UUIDs for invalid or missing inputs', () => {
    expect(createRequestId('trace-abc_123.xyz')).toBe('trace-abc_123.xyz');

    const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    expect(createRequestId(undefined)).toMatch(uuidRe);
    expect(createRequestId('')).toMatch(uuidRe);
    expect(createRequestId('invalid spaces / chars!')).toMatch(uuidRe);
    expect(createRequestId('a'.repeat(129))).toMatch(uuidRe);
  });

  it('handleRoute attaches X-Request-Id on 200, 401, and 500 and emits structured JSON without leaking stack traces', async () => {
    const req200 = new Request('http://localhost:3000/api/health', {
      headers: { 'x-request-id': 'req-ok-1' },
    });
    const res200 = await handleRoute(req200, undefined, (_req, res) => {
      res.status(200).json({ ok: true });
    });
    expect(res200.status).toBe(200);
    expect(res200.headers.get('x-request-id')).toBe('req-ok-1');

    const req401 = new Request('http://localhost:3000/api/auth/me', {
      headers: { 'x-request-id': 'req-unauth-2' },
    });
    const res401 = await handleRoute(req401, undefined, (_req, res) => {
      res.status(200).json({ ok: true });
    }, { auth: true });
    expect(res401.status).toBe(401);
    expect(res401.headers.get('x-request-id')).toBe('req-unauth-2');

    const capturedLogs: string[] = [];
    console.error = vi.fn((msg: unknown) => {
      capturedLogs.push(String(msg));
    });

    const req500 = new Request('http://localhost:3000/api/boom', {
      headers: { 'x-request-id': 'req-boom-3' },
    });
    const res500 = await handleRoute(req500, undefined, () => {
      throw new Error('sensitive internal db failure details');
    });
    expect(res500.status).toBe(500);
    expect(res500.headers.get('x-request-id')).toBe('req-boom-3');

    const body500 = await res500.json();
    expect(body500).toEqual({
      error: 'Internal server error',
      requestId: 'req-boom-3',
    });
    expect(JSON.stringify(body500)).not.toContain('sensitive internal db failure details');

    expect(capturedLogs.length).toBeGreaterThan(0);
    const parsedLog = JSON.parse(capturedLogs[0]);
    expect(parsedLog.level).toBe('error');
    expect(parsedLog.event).toBe('server.unhandled_error');
    expect(parsedLog.requestId).toBe('req-boom-3');
    expect(parsedLog.path).toBe('/api/boom');
  });

  it('scripts/load-test.mjs --help exits 0 and prints usage', () => {
    const scriptPath = path.resolve(process.cwd(), 'scripts/load-test.mjs');
    const output = execFileSync('node', [scriptPath, '--help'], { encoding: 'utf8' });
    expect(output).toContain('Usage: node scripts/load-test.mjs');
    expect(output).toContain('--vus');
  });
});
