import { Redis } from '@upstash/redis';
import { getCorePrisma } from '../db';
import { logWarn } from '../logger';

export type SquadRealtimeReason =
  | 'goal_updated'
  | 'quest_updated'
  | 'workout_updated'
  | 'steps_updated'
  | 'nutrition_updated'
  | 'hydration_updated'
  | 'fasting_updated'
  | 'challenge_updated'
  | 'member_joined'
  | 'member_left'
  | 'privacy_updated'
  | 'invite_updated'
  | 'profile_updated'
  | 'dev_updated';

export interface SquadRevisionSnapshot {
  squadId: string;
  rev: number;
  updatedAt: number;
  actorUserId: string | null;
  reason: SquadRealtimeReason | 'init';
}

const REDIS_KEY_PREFIX = 'squad:rev:';
const REDIS_TTL_SECONDS = 86400;
const MAX_LOCAL_CACHE_ENTRIES = 1000;
const USER_SQUAD_CACHE_TTL_MS = 30_000;

const localSubscribers = new Map<string, Set<(snapshot: SquadRevisionSnapshot) => void>>();
const latestCache = new Map<string, SquadRevisionSnapshot>();
const userSquadCache = new Map<string, { squadId: string | null; expiresAt: number }>();

let cachedRedisClient: Redis | null = null;
let cachedRedisConfigKey = '';
let redisWriteDisabled = false;

export function resetSquadRealtimeForTest(): void {
  if (process.env.NODE_ENV !== 'test') return;
  localSubscribers.clear();
  latestCache.clear();
  userSquadCache.clear();
  cachedRedisClient = null;
  cachedRedisConfigKey = '';
  redisWriteDisabled = false;
}

function getRedisClient(): Redis | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/^["']+|["']+$/g, '');
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim().replace(/^["']+|["']+$/g, '');
  if (!url || !token) {
    cachedRedisClient = null;
    cachedRedisConfigKey = '';
    redisWriteDisabled = false;
    return null;
  }

  const configKey = `${url}\0${token}`;
  if (cachedRedisClient && cachedRedisConfigKey === configKey) {
    return cachedRedisClient;
  }

  cachedRedisClient = new Redis({ url, token });
  cachedRedisConfigKey = configKey;
  redisWriteDisabled = false;
  return cachedRedisClient;
}

export function getSquadRealtimeBackend(): 'redis' | 'db' {
  return getRedisClient() && !redisWriteDisabled ? 'redis' : 'db';
}

function setLatestCache(squadId: string, snapshot: SquadRevisionSnapshot): void {
  if (latestCache.has(squadId)) {
    latestCache.delete(squadId);
  } else if (latestCache.size >= MAX_LOCAL_CACHE_ENTRIES) {
    const oldestKey = latestCache.keys().next().value;
    if (oldestKey !== undefined) {
      latestCache.delete(oldestKey);
    }
  }
  latestCache.set(squadId, snapshot);
}

function parseSnapshot(raw: unknown, fallbackSquadId: string): SquadRevisionSnapshot | null {
  if (!raw) return null;
  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const obj = parsed as Record<string, unknown>;
  if (typeof obj.rev !== 'number' || !Number.isFinite(obj.rev)) return null;
  const updatedAt =
    typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt)
      ? obj.updatedAt
      : obj.rev;
  const squadId = typeof obj.squadId === 'string' && obj.squadId ? obj.squadId : fallbackSquadId;
  const actorUserId = typeof obj.actorUserId === 'string' ? obj.actorUserId : null;
  const reason =
    typeof obj.reason === 'string' && obj.reason
      ? (obj.reason as SquadRevisionSnapshot['reason'])
      : 'init';
  return { squadId, rev: obj.rev, updatedAt, actorUserId, reason };
}

async function readRedisRevision(redis: Redis, squadId: string): Promise<SquadRevisionSnapshot | null> {
  try {
    const raw = await redis.get(`${REDIS_KEY_PREFIX}${squadId}`);
    return parseSnapshot(raw, squadId);
  } catch (err) {
    logWarn('squad_realtime.redis_get_failed', {
      squadId,
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

function emitLocal(squadId: string, snapshot: SquadRevisionSnapshot): void {
  const listeners = localSubscribers.get(squadId);
  if (!listeners || listeners.size === 0) return;
  for (const listener of Array.from(listeners)) {
    try {
      listener(snapshot);
    } catch {
      // Isolate listener errors
    }
  }
}

export function subscribeSquadLocal(
  squadId: string,
  listener: (snapshot: SquadRevisionSnapshot) => void
): () => void {
  let listeners = localSubscribers.get(squadId);
  if (!listeners) {
    listeners = new Set();
    localSubscribers.set(squadId, listeners);
  }
  listeners.add(listener);

  return () => {
    const current = localSubscribers.get(squadId);
    if (!current) return;
    current.delete(listener);
    if (current.size === 0) {
      localSubscribers.delete(squadId);
    }
  };
}

function setUserSquadCache(userId: string, squadId: string | null): void {
  if (userSquadCache.has(userId)) {
    userSquadCache.delete(userId);
  } else if (userSquadCache.size >= MAX_LOCAL_CACHE_ENTRIES) {
    const oldestKey = userSquadCache.keys().next().value;
    if (oldestKey !== undefined) {
      userSquadCache.delete(oldestKey);
    }
  }
  userSquadCache.set(userId, {
    squadId,
    expiresAt: Date.now() + USER_SQUAD_CACHE_TTL_MS,
  });
}

export async function notifySquadUpdate(
  userId: string,
  reason: SquadRealtimeReason,
  explicitSquadId?: string
): Promise<void> {
  try {
    const prisma = getCorePrisma();
    let squadId = explicitSquadId;

    if (reason === 'member_joined' && explicitSquadId) {
      setUserSquadCache(userId, explicitSquadId);
    } else if (reason === 'member_left') {
      setUserSquadCache(userId, null);
    }

    if (!squadId) {
      const cachedMembership = userSquadCache.get(userId);
      if (cachedMembership && cachedMembership.expiresAt > Date.now()) {
        squadId = cachedMembership.squadId ?? undefined;
      } else {
        const membership = await prisma.squadMember.findFirst({
          where: {
            userId,
            squad: { status: 'active' },
          },
          select: { squadId: true },
        });
        squadId = membership?.squadId;
        setUserSquadCache(userId, squadId ?? null);
      }
    }

    if (!squadId) return;

    const redis = getRedisClient();
    let prevRev = latestCache.get(squadId)?.rev;
    if (prevRev === undefined && redis && !redisWriteDisabled) {
      const existing = await readRedisRevision(redis, squadId);
      if (existing) {
        prevRev = existing.rev;
      }
    }

    const now = Date.now();
    const rev = Math.max(now, (prevRev ?? 0) + 1);
    const snapshot: SquadRevisionSnapshot = {
      squadId,
      rev,
      updatedAt: now,
      actorUserId: userId || null,
      reason,
    };

    let redisWritten = false;
    if (redis && !redisWriteDisabled) {
      try {
        await redis.set(`${REDIS_KEY_PREFIX}${squadId}`, JSON.stringify(snapshot), {
          ex: REDIS_TTL_SECONDS,
        });
        redisWritten = true;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        if (message.toLowerCase().includes('noperm')) {
          redisWriteDisabled = true;
        }
        logWarn('squad_realtime.redis_set_failed', {
          squadId,
          redisWriteDisabled,
          error: message,
        });
      }
    }

    if (!redisWritten) {
      try {
        await prisma.squad.update({
          where: { id: squadId },
          data: { updatedAt: new Date(snapshot.updatedAt) },
        });
      } catch (err) {
        logWarn('squad_realtime.db_fallback_update_failed', {
          squadId,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    setLatestCache(squadId, snapshot);
    emitLocal(squadId, snapshot);
  } catch (err) {
    logWarn('squad_realtime.notify_failed', {
      userId,
      reason,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

export async function getSquadRevision(squadId: string): Promise<SquadRevisionSnapshot> {
  const cached = latestCache.get(squadId);
  const redis = getRedisClient();

  if (redis && !redisWriteDisabled) {
    const fromRedis = await readRedisRevision(redis, squadId);
    if (fromRedis) {
      if (cached && cached.rev > fromRedis.rev) {
        return cached;
      }
      setLatestCache(squadId, fromRedis);
      return fromRedis;
    }
  }

  try {
    const prisma = getCorePrisma();
    const squad = await prisma.squad.findUnique({
      where: { id: squadId },
      select: { updatedAt: true },
    });
    if (squad?.updatedAt) {
      const dbRev =
        squad.updatedAt instanceof Date
          ? squad.updatedAt.getTime()
          : new Date(squad.updatedAt).getTime();
      if (Number.isFinite(dbRev)) {
        if (cached && cached.rev >= dbRev) {
          return cached;
        }
        const dbSnapshot: SquadRevisionSnapshot = {
          squadId,
          rev: dbRev,
          updatedAt: dbRev,
          actorUserId: null,
          reason: 'goal_updated',
        };
        setLatestCache(squadId, dbSnapshot);
        return dbSnapshot;
      }
    }
  } catch (err) {
    logWarn('squad_realtime.db_get_failed', {
      squadId,
      error: err instanceof Error ? err.message : String(err),
    });
  }

  if (cached) {
    return cached;
  }

  return {
    squadId,
    rev: 0,
    updatedAt: 0,
    actorUserId: null,
    reason: 'init',
  };
}
