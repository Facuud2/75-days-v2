import { Redis } from '@upstash/redis';
import { Ratelimit } from '@upstash/ratelimit';
import {
  getEntitlements,
  PLAN_LABELS,
  type PlanTier,
} from '../plans/entitlements';
import { logWarn } from './logger';

export type RateLimitKind = 'auth' | 'ai' | 'sensitive' | 'external';

let redisClient: Redis | null = null;
const limiters: Partial<Record<RateLimitKind, Ratelimit>> = {};
let aiDailyQuotaLimiter: Ratelimit | null = null;
let aiBurstLimiter: Ratelimit | null = null;
let upstashDisabledReason: string | null = null;
let warnedLocalFallback = false;

// Bounded fallback window tracker when Upstash is not configured or token lacks EVALSHA permission
const MAX_LOCAL_WINDOW_ENTRIES = 10_000;
const localWindows = new Map<string, { count: number; resetAt: number }>();
const aiInFlightByUser = new Map<string, number>();

export function resetLocalRateLimitersForTest(): void {
  if (process.env.NODE_ENV !== 'test') return;
  localWindows.clear();
  aiInFlightByUser.clear();
  warnedLocalFallback = false;
}

function handleRateLimitUnavailable(reason: string): Response | null {
  if (process.env.RATE_LIMIT_FAIL_CLOSED === 'true') {
    return Response.json(
      { error: 'Rate limiting service unavailable' },
      { status: 503 }
    );
  }
  if (process.env.NODE_ENV === 'production' && !warnedLocalFallback) {
    warnedLocalFallback = true;
    logWarn('rate_limit.in_memory_fallback', {
      reason,
      rateLimitFailClosed: process.env.RATE_LIMIT_FAIL_CLOSED === 'true',
      message:
        'RATE_LIMIT_FAIL_CLOSED is not enabled; falling back to in-memory rate-limit windows in production.',
    });
  }
  return null;
}

function pruneLocalWindows(now: number): void {
  if (localWindows.size < 1_000) return;
  for (const [key, entry] of localWindows) {
    if (entry.resetAt <= now) {
      localWindows.delete(key);
    }
  }
  // Hard cap: evict oldest inserted keys if still above ceiling
  if (localWindows.size >= MAX_LOCAL_WINDOW_ENTRIES) {
    const excess = localWindows.size - MAX_LOCAL_WINDOW_ENTRIES + 1;
    let removed = 0;
    for (const key of localWindows.keys()) {
      localWindows.delete(key);
      removed += 1;
      if (removed >= excess) break;
    }
  }
}

function getWindowLimit(kind: RateLimitKind): number {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) return 500;
  if (kind === 'auth') return 15;
  if (kind === 'sensitive') return 20;
  if (kind === 'external') return 60;
  return 40;
}

function getDailyAiUserQuota(): number {
  const isProd = process.env.NODE_ENV === 'production';
  const configured = Number(process.env.AI_DAILY_USER_QUOTA);
  if (Number.isInteger(configured) && configured > 0) return configured;
  return isProd ? 60 : 500;
}

function getUserAiBurstLimit(): number {
  const isProd = process.env.NODE_ENV === 'production';
  const configured = Number(process.env.AI_USER_BURST_PER_MIN);
  if (Number.isInteger(configured) && configured > 0) return configured;
  return isProd ? 8 : 100;
}

function getMaxConcurrentAiPerUser(): number {
  const configured = Number(process.env.AI_MAX_CONCURRENT_PER_USER);
  if (Number.isInteger(configured) && configured > 0) return configured;
  return 2;
}

const WINDOW_MS = 15 * 60 * 1000;
const AI_BURST_WINDOW_MS = 60 * 1000;
const DAILY_WINDOW_MS = 24 * 60 * 60 * 1000;

function checkLocalWindow(
  identifier: string,
  limit: number,
  windowMs: number
): { success: boolean; limit: number; remaining: number; reset: number } {
  const now = Date.now();
  pruneLocalWindows(now);
  const existing = localWindows.get(identifier);

  if (!existing || existing.resetAt <= now) {
    const resetAt = now + windowMs;
    localWindows.set(identifier, { count: 1, resetAt });
    return { success: true, limit, remaining: limit - 1, reset: resetAt };
  }

  existing.count += 1;
  const remaining = Math.max(0, limit - existing.count);
  return {
    success: existing.count <= limit,
    limit,
    remaining,
    reset: existing.resetAt,
  };
}

function checkLocalFallbackLimit(
  identifier: string,
  kind: RateLimitKind
): { success: boolean; limit: number; remaining: number; reset: number } {
  return checkLocalWindow(identifier, getWindowLimit(kind), WINDOW_MS);
}

function getRedisClient(): Redis | null {
  if (upstashDisabledReason) return null;
  if (redisClient) return redisClient;
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/^["']+|["']+$/g, '');
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim().replace(/^["']+|["']+$/g, '');
  if (!url || !token) return null;

  redisClient = new Redis({ url, token });
  return redisClient;
}

function getLimiter(kind: RateLimitKind): Ratelimit | null {
  const redis = getRedisClient();
  if (!redis) return null;

  if (!limiters[kind]) {
    limiters[kind] = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(getWindowLimit(kind), '15 m'),
      prefix: `rl:75days:${kind}`,
    });
  }
  return limiters[kind]!;
}

function getAiDailyQuotaLimiter(): Ratelimit | null {
  const redis = getRedisClient();
  if (!redis) return null;

  if (!aiDailyQuotaLimiter) {
    aiDailyQuotaLimiter = new Ratelimit({
      redis,
      limiter: Ratelimit.fixedWindow(getDailyAiUserQuota(), '24 h'),
      prefix: 'rl:75days:ai-daily-user',
    });
  }
  return aiDailyQuotaLimiter;
}

function getAiBurstLimiter(): Ratelimit | null {
  const redis = getRedisClient();
  if (!redis) return null;

  if (!aiBurstLimiter) {
    aiBurstLimiter = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(getUserAiBurstLimit(), '1 m'),
      prefix: 'rl:75days:ai-burst-user',
    });
  }
  return aiBurstLimiter;
}

export function extractClientIdentifier(req: Request): string {
  // Prefer platform-set trusted headers before falling back to x-forwarded-for
  const vercelForwarded = req.headers.get('x-vercel-forwarded-for');
  if (vercelForwarded) {
    return vercelForwarded.split(',')[0].trim();
  }
  const realIp = req.headers.get('x-real-ip');
  if (realIp) {
    return realIp.trim();
  }
  const forwardedFor = req.headers.get('x-forwarded-for');
  if (forwardedFor) {
    return forwardedFor.split(',')[0].trim();
  }
  return 'anonymous-local';
}

export function acquireUserAiConcurrencySlot(
  userId: string
): { allowed: true; release: () => void } | { allowed: false; response: Response } {
  const maxConcurrent = getMaxConcurrentAiPerUser();
  const current = aiInFlightByUser.get(userId) ?? 0;
  if (current >= maxConcurrent) {
    return {
      allowed: false,
      response: Response.json(
        { error: 'Ya tenés solicitudes de IA en curso. Esperá a que terminen.' },
        { status: 429, headers: { 'Retry-After': '5' } }
      ),
    };
  }

  if (aiInFlightByUser.size >= MAX_LOCAL_WINDOW_ENTRIES) {
    const oldest = aiInFlightByUser.keys().next().value;
    if (oldest) aiInFlightByUser.delete(oldest);
  }

  aiInFlightByUser.set(userId, current + 1);
  let released = false;
  return {
    allowed: true,
    release: () => {
      if (released) return;
      released = true;
      const latest = aiInFlightByUser.get(userId) ?? 0;
      if (latest <= 1) {
        aiInFlightByUser.delete(userId);
      } else {
        aiInFlightByUser.set(userId, latest - 1);
      }
    },
  };
}

export async function enforceUserAiBurst(userId: string): Promise<Response | null> {
  const identifier = `ai-burst:${userId}`;
  const burstLimit = getUserAiBurstLimit();

  let result: {
    success: boolean;
    limit: number;
    remaining: number;
    reset: number;
  };

  try {
    const limiter = getAiBurstLimiter();
    if (limiter) {
      result = await limiter.limit(identifier);
    } else {
      const failClosed = handleRateLimitUnavailable('upstash_unconfigured');
      if (failClosed) return failClosed;
      result = checkLocalWindow(identifier, burstLimit, AI_BURST_WINDOW_MS);
    }
  } catch (error: any) {
    const msg = String(error?.message || error);
    if (msg.includes('NOPERM') && !upstashDisabledReason) {
      upstashDisabledReason = msg;
      console.warn(
        '[rateLimit] Upstash token lacks EVALSHA write permissions (Read-Only token?). Falling back to in-memory limiter.'
      );
    }
    const failClosed = handleRateLimitUnavailable('upstash_error');
    if (failClosed) return failClosed;
    result = checkLocalWindow(identifier, burstLimit, AI_BURST_WINDOW_MS);
  }

  if (!result.success) {
    const retryAfterSec = String(
      Math.max(1, Math.ceil((result.reset - Date.now()) / 1000))
    );
    return Response.json(
      {
        error:
          'Demasiadas solicitudes a la IA en poco tiempo. Esperá un momento antes de reintentar.',
      },
      {
        status: 429,
        headers: {
          'X-RateLimit-Limit': String(result.limit),
          'X-RateLimit-Remaining': String(result.remaining),
          'X-RateLimit-Reset': String(result.reset),
          'Retry-After': retryAfterSec,
        },
      }
    );
  }

  return null;
}

function getUtcDayKey(now = Date.now()): { dayKey: string; resetAt: number } {
  const d = new Date(now);
  const dayKey = d.toISOString().slice(0, 10);
  const nextMidnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0, 0);
  return { dayKey, resetAt: nextMidnight };
}

function getLocalDailyCounter(identifier: string, resetAt: number): number {
  const existing = localWindows.get(identifier);
  if (!existing || existing.resetAt <= Date.now()) {
    return 0;
  }
  return existing.count;
}

function incrementLocalDailyCounter(identifier: string, resetAt: number): number {
  const now = Date.now();
  pruneLocalWindows(now);
  const existing = localWindows.get(identifier);
  if (!existing || existing.resetAt <= now) {
    localWindows.set(identifier, { count: 1, resetAt });
    return 1;
  }
  existing.count += 1;
  return existing.count;
}

export async function getUserAiDailyUsage(
  userId: string,
  planTier: PlanTier = 'basico'
): Promise<{ used: number; limit: number; remaining: number; resetAt: number }> {
  const { dayKey, resetAt } = getUtcDayKey();
  const identifier = `ai-daily:${userId}:${dayKey}`;
  const limit = getEntitlements(planTier).aiDailyQuota;

  let used = 0;
  try {
    const redis = getRedisClient();
    if (redis) {
      const val = await redis.get<number>(`rl:75days:${identifier}`);
      used = typeof val === 'number' && Number.isFinite(val) ? val : Number(val || 0) || 0;
    } else {
      used = getLocalDailyCounter(identifier, resetAt);
    }
  } catch (error: any) {
    const msg = String(error?.message || error);
    if (msg.includes('NOPERM') && !upstashDisabledReason) {
      upstashDisabledReason = msg;
    }
    used = getLocalDailyCounter(identifier, resetAt);
  }

  return {
    used,
    limit,
    remaining: Math.max(0, limit - used),
    resetAt,
  };
}

export async function enforceUserAiQuota(
  userId: string,
  options?: { dailyLimit?: number; currentTier?: PlanTier }
): Promise<Response | null> {
  const { dayKey, resetAt } = getUtcDayKey();
  const identifier = `ai-daily:${userId}:${dayKey}`;
  const envQuotaOverride =
    process.env.NODE_ENV === 'test' && process.env.AI_DAILY_USER_QUOTA
      ? Number(process.env.AI_DAILY_USER_QUOTA)
      : NaN;

  const dailyLimit =
    Number.isInteger(envQuotaOverride) && envQuotaOverride > 0
      ? envQuotaOverride
      : options?.dailyLimit ?? getDailyAiUserQuota();
  const currentTier: PlanTier = options?.currentTier ?? 'basico';

  let currentUsed = 0;
  let newUsed = 0;
  let exceededBeforeIncrement = false;

  try {
    const redis = getRedisClient();
    if (redis) {
      const redisKey = `rl:75days:${identifier}`;
      newUsed = await redis.incr(redisKey);
      if (newUsed === 1) {
        const ttlSec = Math.max(60, Math.ceil((resetAt - Date.now()) / 1000));
        await redis.expire(redisKey, ttlSec);
      }
      if (newUsed > dailyLimit) {
        exceededBeforeIncrement = true;
      }
    } else {
      const failClosed = handleRateLimitUnavailable('upstash_unconfigured');
      if (failClosed) return failClosed;
      currentUsed = getLocalDailyCounter(identifier, resetAt);
      if (currentUsed >= dailyLimit) {
        exceededBeforeIncrement = true;
      } else {
        newUsed = incrementLocalDailyCounter(identifier, resetAt);
      }
    }
  } catch (error: any) {
    const msg = String(error?.message || error);
    if (msg.includes('NOPERM') && !upstashDisabledReason) {
      upstashDisabledReason = msg;
      console.warn(
        '[rateLimit] Upstash token lacks EVALSHA write permissions (Read-Only token?). Falling back to in-memory limiter.'
      );
    }
    const failClosed = handleRateLimitUnavailable('upstash_error');
    if (failClosed) return failClosed;
    currentUsed = getLocalDailyCounter(identifier, resetAt);
    if (currentUsed >= dailyLimit) {
      exceededBeforeIncrement = true;
    } else {
      newUsed = incrementLocalDailyCounter(identifier, resetAt);
    }
  }

  if (exceededBeforeIncrement) {
    const usedCount = Math.max(currentUsed, newUsed);
    const retryAfterSec = String(Math.max(1, Math.ceil((resetAt - Date.now()) / 1000)));
    const nextTier: PlanTier = currentTier === 'basico' ? 'pro' : 'elite';
    const isPlanGated = Boolean(options?.currentTier) && currentTier !== 'elite';

    return Response.json(
      {
        error: isPlanGated
          ? `Alcanzaste el límite de ${dailyLimit} usos diarios de IA del plan ${PLAN_LABELS[currentTier]} (${usedCount}/${dailyLimit}). Cambiá a ${PLAN_LABELS[nextTier]} para seguir hoy.`
          : 'Alcanzaste el límite diario de solicitudes a la IA. Volvé a intentarlo mañana.',
        code: 'PLAN_AI_QUOTA_EXCEEDED',
        currentTier,
        requiredTier: nextTier,
        used: usedCount,
        limit: dailyLimit,
      },
      {
        status: isPlanGated ? 403 : 429,
        headers: {
          'X-RateLimit-Limit': String(dailyLimit),
          'X-RateLimit-Remaining': '0',
          'X-RateLimit-Reset': String(resetAt),
          'Retry-After': retryAfterSec,
        },
      }
    );
  }

  return null;
}

export async function enforceRateLimit(
  req: Request,
  kind: RateLimitKind
): Promise<Response | null> {
  const identifier = `${kind}:${extractClientIdentifier(req)}`;

  let result: {
    success: boolean;
    limit: number;
    remaining: number;
    reset: number;
  };

  try {
    const limiter = getLimiter(kind);
    if (limiter) {
      result = await limiter.limit(identifier);
    } else {
      const failClosed = handleRateLimitUnavailable('upstash_unconfigured');
      if (failClosed) return failClosed;
      result = checkLocalFallbackLimit(identifier, kind);
    }
  } catch (error: any) {
    const msg = String(error?.message || error);
    if (msg.includes('NOPERM') && !upstashDisabledReason) {
      upstashDisabledReason = msg;
      console.warn(
        '[rateLimit] Upstash token lacks EVALSHA write permissions (Read-Only token?). Falling back to in-memory limiter.'
      );
    } else if (!upstashDisabledReason) {
      console.error(`[rateLimit] Upstash error (${kind}):`, error);
    }
    const failClosed = handleRateLimitUnavailable('upstash_error');
    if (failClosed) return failClosed;
    result = checkLocalFallbackLimit(identifier, kind);
  }

  if (!result.success) {
    const retryAfterSec = String(
      Math.max(1, Math.ceil((result.reset - Date.now()) / 1000))
    );
    const errorMsg =
      kind === 'auth'
        ? 'Too many authentication attempts. Try again later.'
        : kind === 'sensitive'
          ? 'Demasiadas operaciones sensibles de cuenta. Intentá más tarde.'
          : kind === 'external'
            ? 'Demasiadas solicitudes a integraciones externas. Intentá más tarde.'
            : 'Demasiadas solicitudes a la IA. Intentá de nuevo en unos minutos.';

    return Response.json(
      { error: errorMsg },
      {
        status: 429,
        headers: {
          'X-RateLimit-Limit': String(result.limit),
          'X-RateLimit-Remaining': String(result.remaining),
          'X-RateLimit-Reset': String(result.reset),
          'Retry-After': retryAfterSec,
        },
      }
    );
  }

  return null;
}
