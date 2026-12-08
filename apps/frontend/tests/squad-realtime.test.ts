import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import jwt from 'jsonwebtoken';

const {
  mockRedisGet,
  mockRedisSet,
  mockCorePrisma,
} = vi.hoisted(() => ({
  mockRedisGet: vi.fn(),
  mockRedisSet: vi.fn(),
  mockCorePrisma: {
    user: {
      findUnique: vi.fn(),
    },
    squadMember: {
      findFirst: vi.fn(),
    },
    squad: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
  },
}));

vi.mock('@upstash/redis', () => ({
  Redis: vi.fn().mockImplementation(() => ({
    get: mockRedisGet,
    set: mockRedisSet,
  })),
}));

vi.mock('../lib/server/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/server/db')>();
  return {
    ...actual,
    getCorePrisma: () => mockCorePrisma,
  };
});

import {
  getSquadRealtimeBackend,
  getSquadRevision,
  notifySquadUpdate,
  resetSquadRealtimeForTest,
  subscribeSquadLocal,
  type SquadRevisionSnapshot,
} from '../lib/server/utils/squadRealtime';
import { GET as getRevisionRoute } from '../app/api/squad/revision/route';
import { GET as getStreamRoute } from '../app/api/squad/stream/route';
import { getServerConfig } from '../lib/server/config';

function makeAuthToken(userId: string): string {
  const { jwtSecret } = getServerConfig();
  return jwt.sign({ id: userId, tv: 0 }, jwtSecret, { algorithm: 'HS256' });
}

describe('squadRealtime', () => {
  const origUrl = process.env.UPSTASH_REDIS_REST_URL;
  const origToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  beforeEach(() => {
    vi.clearAllMocks();
    resetSquadRealtimeForTest();
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    mockCorePrisma.user.findUnique.mockResolvedValue({ tokenVersion: 0 });
    mockCorePrisma.squadMember.findFirst.mockResolvedValue(null);
    mockCorePrisma.squad.findUnique.mockResolvedValue(null);
    mockCorePrisma.squad.update.mockResolvedValue({});
  });

  afterEach(() => {
    if (origUrl !== undefined) process.env.UPSTASH_REDIS_REST_URL = origUrl;
    else delete process.env.UPSTASH_REDIS_REST_URL;
    if (origToken !== undefined) process.env.UPSTASH_REDIS_REST_TOKEN = origToken;
    else delete process.env.UPSTASH_REDIS_REST_TOKEN;
  });

  it('bumps revisions monotonically and notifies local subscribers immediately', async () => {
    const squadId = 'squad-mono-1';
    const received: SquadRevisionSnapshot[] = [];
    const unsubscribe = subscribeSquadLocal(squadId, (snapshot) => {
      received.push(snapshot);
    });

    await notifySquadUpdate('user-1', 'goal_updated', squadId);
    await notifySquadUpdate('user-2', 'workout_updated', squadId);

    unsubscribe();
    await notifySquadUpdate('user-3', 'steps_updated', squadId);

    expect(received).toHaveLength(2);
    expect(received[0].squadId).toBe(squadId);
    expect(received[0].actorUserId).toBe('user-1');
    expect(received[0].reason).toBe('goal_updated');
    expect(received[1].actorUserId).toBe('user-2');
    expect(received[1].reason).toBe('workout_updated');
    expect(received[1].rev).toBeGreaterThan(received[0].rev);

    const latest = await getSquadRevision(squadId);
    expect(latest.rev).toBeGreaterThanOrEqual(received[1].rev);
    expect(latest.reason).toBe('steps_updated');
  });

  it('writes to Upstash Redis when configured and skips Postgres fallback', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://example.upstash.io';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';
    mockRedisGet.mockResolvedValue(null);
    mockRedisSet.mockResolvedValue('OK');

    const squadId = 'squad-redis-ok';
    await notifySquadUpdate('user-10', 'quest_updated', squadId);

    expect(mockRedisSet).toHaveBeenCalledTimes(1);
    const [key, value, opts] = mockRedisSet.mock.calls[0];
    expect(key).toBe(`squad:rev:${squadId}`);
    expect(opts).toEqual({ ex: 86400 });
    const parsed = JSON.parse(value);
    expect(parsed.squadId).toBe(squadId);
    expect(parsed.reason).toBe('quest_updated');
    expect(mockCorePrisma.squad.update).not.toHaveBeenCalled();

    mockRedisGet.mockResolvedValueOnce(value);
    const rev = await getSquadRevision(squadId);
    expect(rev.rev).toBe(parsed.rev);
    expect(rev.reason).toBe('quest_updated');
  });

  it('falls back gracefully to Postgres Squad.updatedAt when Redis throws NOPERM', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://example.upstash.io';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'readonly-token';
    mockRedisGet.mockRejectedValue(new Error('NOPERM this user has no permissions'));
    mockRedisSet.mockRejectedValue(new Error('NOPERM this user has no permissions'));

    const squadId = 'squad-noperm-fallback';
    const received: SquadRevisionSnapshot[] = [];
    const unsubscribe = subscribeSquadLocal(squadId, (s) => received.push(s));

    await expect(
      notifySquadUpdate('user-11', 'nutrition_updated', squadId)
    ).resolves.toBeUndefined();

    unsubscribe();

    expect(mockCorePrisma.squad.update).toHaveBeenCalledTimes(1);
    expect(mockCorePrisma.squad.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: squadId },
        data: expect.objectContaining({ updatedAt: expect.any(Date) }),
      })
    );
    expect(received).toHaveLength(1);
    expect(received[0].reason).toBe('nutrition_updated');
  });

  it('falls back to Postgres Squad.updatedAt on getSquadRevision when uncached and Redis is off', async () => {
    const squadId = 'squad-db-cold';
    const dbDate = new Date('2026-12-07T12:00:00.000Z');
    mockCorePrisma.squad.findUnique.mockResolvedValueOnce({ updatedAt: dbDate });

    const rev = await getSquadRevision(squadId);
    expect(rev).toEqual({
      squadId,
      rev: dbDate.getTime(),
      updatedAt: dbDate.getTime(),
      actorUserId: null,
      reason: 'goal_updated',
    });
  });

  it('queries Postgres Squad.updatedAt even when latestCache is pre-populated and Redis is absent', async () => {
    const squadId = 'squad-stale-cache-no-redis';
    await notifySquadUpdate('user-a', 'steps_updated', squadId);
    const staleRev = (await getSquadRevision(squadId)).rev;

    const newerDate = new Date(staleRev + 5000);
    mockCorePrisma.squad.findUnique.mockResolvedValueOnce({ updatedAt: newerDate });

    const fresh = await getSquadRevision(squadId);
    expect(mockCorePrisma.squad.findUnique).toHaveBeenCalledWith({
      where: { id: squadId },
      select: { updatedAt: true },
    });
    expect(fresh.rev).toBe(newerDate.getTime());
  });

  it('disables Redis writes on NOPERM and still checks Postgres when latestCache is stale', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://example.upstash.io';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'readonly-token';
    mockRedisGet.mockResolvedValue(null);
    mockRedisSet.mockRejectedValue(new Error('NOPERM this user has no permissions'));

    const squadId = 'squad-noperm-stale-cache';
    expect(getSquadRealtimeBackend()).toBe('redis');

    await notifySquadUpdate('user-b', 'workout_updated', squadId);
    expect(getSquadRealtimeBackend()).toBe('db');

    const staleRev = (await getSquadRevision(squadId)).rev;
    const newerDate = new Date(staleRev + 10_000);
    mockCorePrisma.squad.findUnique.mockResolvedValueOnce({ updatedAt: newerDate });

    const fresh = await getSquadRevision(squadId);
    expect(mockCorePrisma.squad.findUnique).toHaveBeenCalledWith({
      where: { id: squadId },
      select: { updatedAt: true },
    });
    expect(fresh.rev).toBe(newerDate.getTime());
  });
});

describe('GET /api/squad/revision', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCorePrisma.user.findUnique.mockResolvedValue({ tokenVersion: 0 });
  });

  it('returns 401 when unauthenticated', async () => {
    const req = new Request('http://localhost:3000/api/squad/revision');
    const res = await getRevisionRoute(req, {});
    expect(res.status).toBe(401);
  });

  it('returns { revision: null } for non-member', async () => {
    const token = makeAuthToken('user-non-member');
    mockCorePrisma.squadMember.findFirst.mockResolvedValueOnce(null);

    const req = new Request('http://localhost:3000/api/squad/revision', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const res = await getRevisionRoute(req, {});
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ revision: null });
  });

  it('returns current revision for active squad member', async () => {
    const token = makeAuthToken('user-member');
    const squadId = 'squad-rev-endpoint';
    await notifySquadUpdate('user-member', 'hydration_updated', squadId);
    mockCorePrisma.squadMember.findFirst.mockResolvedValueOnce({ squadId });

    const req = new Request('http://localhost:3000/api/squad/revision', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const res = await getRevisionRoute(req, {});
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.revision).toBeTruthy();
    expect(body.revision.squadId).toBe(squadId);
    expect(body.revision.reason).toBe('hydration_updated');
  });
});

describe('GET /api/squad/stream', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCorePrisma.user.findUnique.mockResolvedValue({ tokenVersion: 0 });
  });

  it('returns 401 when unauthenticated', async () => {
    const req = new Request('http://localhost:3000/api/squad/stream');
    const res = await getStreamRoute(req);
    expect(res.status).toBe(401);
  });

  it('emits event: no-squad and closes when user has no active squad', async () => {
    const token = makeAuthToken('user-no-squad');
    mockCorePrisma.squadMember.findFirst.mockResolvedValueOnce(null);

    const req = new Request('http://localhost:3000/api/squad/stream', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const res = await getStreamRoute(req);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');

    const text = await res.text();
    expect(text).toContain('event: no-squad\ndata: {}\n\n');
  });

  it('emits ready, catch-up update when sinceRev is stale, and live local updates', async () => {
    const token = makeAuthToken('user-stream-member');
    const squadId = 'squad-stream-1';
    await notifySquadUpdate('user-other', 'steps_updated', squadId);

    mockCorePrisma.squadMember.findFirst.mockResolvedValueOnce({ squadId });

    const abortController = new AbortController();
    const req = new Request('http://localhost:3000/api/squad/stream?sinceRev=1', {
      headers: { Authorization: `Bearer ${token}` },
      signal: abortController.signal,
    });

    const res = await getStreamRoute(req);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    expect(res.headers.get('cache-control')).toBe('no-cache, no-transform');
    expect(res.headers.get('x-squad-realtime-backend')).toBe('db');

    const reader = res.body!.getReader();
    const decoder = new TextDecoder();

    const readNext = async () => {
      const { value } = await reader.read();
      return decoder.decode(value);
    };

    let initialText = '';
    for (let i = 0; i < 4 && !initialText.includes('event: update\n'); i++) {
      initialText += await readNext();
    }
    expect(initialText).toContain('retry: 1500\n\n');
    expect(initialText).toContain('event: ready\n');
    expect(initialText).toContain('event: update\n');
    expect(initialText).toContain('"reason":"steps_updated"');

    // Trigger a live update while stream is connected
    await notifySquadUpdate('user-other', 'fasting_updated', squadId);

    const liveText = await readNext();
    expect(liveText).toContain('event: update\n');
    expect(liveText).toContain('"reason":"fasting_updated"');

    abortController.abort();
    await reader.cancel();
  });

  it('emits explicit event: ping frames every 8000ms', async () => {
    vi.useFakeTimers();
    try {
      const token = makeAuthToken('user-stream-ping');
      const squadId = 'squad-stream-ping';
      mockCorePrisma.squadMember.findFirst.mockResolvedValueOnce({ squadId });

      const abortController = new AbortController();
      const req = new Request('http://localhost:3000/api/squad/stream', {
        headers: { Authorization: `Bearer ${token}` },
        signal: abortController.signal,
      });

      const res = await getStreamRoute(req);
      expect(res.status).toBe(200);
      expect(res.headers.get('x-squad-realtime-backend')).toBe('db');

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();

      // Drain retry + ready frames
      let initial = '';
      initial += decoder.decode((await reader.read()).value);
      if (!initial.includes('event: ready\n')) {
        initial += decoder.decode((await reader.read()).value);
      }
      expect(initial).toContain('retry: 1500\n\n');
      expect(initial).toContain('event: ready\n');

      await vi.advanceTimersByTimeAsync(8000);

      let pingText = '';
      for (let i = 0; i < 3 && !pingText.includes('event: ping\n'); i++) {
        pingText += decoder.decode((await reader.read()).value);
      }
      expect(pingText).toContain('event: ping\n');

      abortController.abort();
      await reader.cancel();
    } finally {
      vi.useRealTimers();
    }
  });
});
