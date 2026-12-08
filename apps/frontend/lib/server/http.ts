import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { getServerConfig } from './config';
import { getCorePrisma } from './db';
import { createRequestId, logWarn, reportServerError } from './logger';
import {
  acquireUserAiConcurrencySlot,
  enforceRateLimit,
  enforceUserAiBurst,
  enforceUserAiQuota,
  RateLimitKind,
} from './rateLimit';
import { getEntitlements, type PlanFeatureKey } from '../plans/entitlements';
import { buildFeatureDeniedResponse, getUserPlanTier } from './utils/planTier';

const DEFAULT_MAX_BODY_BYTES = 256 * 1024; // 256 KB
const AUTH_MAX_BODY_BYTES = 64 * 1024; // 64 KB
const MEDIA_MAX_BODY_BYTES = 5 * 1024 * 1024; // 5 MB (base64 images / audio)

function resolveMaxBodyBytes(options: RouteOptions): number {
  if (typeof options.maxBodyBytes === 'number' && options.maxBodyBytes > 0) {
    return options.maxBodyBytes;
  }
  if (options.rateLimit === 'ai') return MEDIA_MAX_BODY_BYTES;
  if (options.rateLimit === 'auth') return AUTH_MAX_BODY_BYTES;
  return DEFAULT_MAX_BODY_BYTES;
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export interface ControllerRequest {
  body: any;
  query: Record<string, string | undefined>;
  params: Record<string, string>;
  headers: {
    authorization?: string;
    [key: string]: string | undefined;
  };
  user?: {
    id: string;
  };
  rawRequest: Request;
}

export interface ControllerResponse {
  status(code: number): ControllerResponse;
  json(payload: unknown): ControllerResponse;
  send(payload?: unknown): ControllerResponse;
  setHeader(name: string, value: string): ControllerResponse;
  redirect(url: string, statusCode?: number): ControllerResponse;
}

export type ControllerHandler = (
  req: ControllerRequest,
  res: ControllerResponse
) => unknown | Promise<unknown>;

export interface RouteOptions {
  auth?: boolean;
  internalAuth?: boolean;
  rateLimit?: RateLimitKind;
  devOnly?: boolean;
  maxBodyBytes?: number;
  requiredFeature?: PlanFeatureKey;
}

export const AUTH_COOKIE_NAME = 'auth_token';
export const SESSION_MAX_AGE_SECONDS = 604800; // 7 days

export function setSessionCookie(res: ControllerResponse, token: string): void {
  const secureAttr = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${AUTH_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly${secureAttr}; SameSite=Lax; Path=/; Max-Age=${SESSION_MAX_AGE_SECONDS}`
  );
}

export function clearSessionCookie(res: ControllerResponse): void {
  const secureAttr = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${AUTH_COOKIE_NAME}=; HttpOnly${secureAttr}; SameSite=Lax; Path=/; Max-Age=0`
  );
}

export function extractAuthCookie(cookieHeader?: string | null): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eqIndex = part.indexOf('=');
    if (eqIndex === -1) continue;
    const name = part.slice(0, eqIndex).trim();
    if (name === AUTH_COOKIE_NAME) {
      const rawValue = part.slice(eqIndex + 1).trim();
      if (!rawValue) return null;
      try {
        return decodeURIComponent(rawValue);
      } catch {
        return rawValue;
      }
    }
  }
  return null;
}

function verifyJwtToken(token: string): { id: string; tv?: number } | null {
  if (!token) return null;

  try {
    const { jwtSecret } = getServerConfig();
    const decoded = jwt.verify(token, jwtSecret, {
      algorithms: ['HS256'],
    }) as Record<string, unknown> | string;
    if (
      !decoded ||
      typeof decoded !== 'object' ||
      typeof decoded.id !== 'string' ||
      decoded.id.length === 0 ||
      'purpose' in decoded
    ) {
      return null;
    }
    if ('tv' in decoded && decoded.tv !== undefined) {
      if (typeof decoded.tv !== 'number' || !Number.isInteger(decoded.tv) || decoded.tv < 0) {
        return null;
      }
      return { id: decoded.id, tv: decoded.tv };
    }
    return { id: decoded.id };
  } catch {
    return null;
  }
}

export function verifyBearerToken(authHeader?: string | null): { id: string; tv?: number } | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  return verifyJwtToken(token);
}

async function verifyUserTokenVersion(userId: string, tokenTv?: number): Promise<boolean> {
  let prisma: ReturnType<typeof getCorePrisma>;
  try {
    prisma = getCorePrisma();
  } catch (err) {
    if (process.env.NODE_ENV === 'test') {
      return true;
    }
    throw err;
  }

  if (typeof prisma?.user?.findUnique !== 'function') {
    if (process.env.NODE_ENV === 'test') {
      return true;
    }
    throw new Error('Prisma user model is unavailable');
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: userId },
    select: { tokenVersion: true },
  });

  if (!dbUser) {
    return false;
  }

  const dbTokenVersion = typeof dbUser.tokenVersion === 'number' ? dbUser.tokenVersion : 0;
  if (dbTokenVersion > 0) {
    return tokenTv === dbTokenVersion;
  }
  if (tokenTv !== undefined && tokenTv !== dbTokenVersion) {
    return false;
  }
  return true;
}

async function resolveAuthenticatedUser(
  req: Request
): Promise<{ user: { id: string }; hasAnyToken: boolean } | { user: null; hasAnyToken: boolean }> {
  const authHeader = req.headers.get('authorization') ?? undefined;
  const cookieHeader = req.headers.get('cookie') ?? undefined;

  let verified = verifyBearerToken(authHeader);
  const hasBearer = Boolean(authHeader?.startsWith('Bearer '));
  let hasAnyToken = hasBearer;

  if (!verified && !hasBearer) {
    const cookieToken = extractAuthCookie(cookieHeader);
    if (cookieToken) {
      hasAnyToken = true;
      verified = verifyJwtToken(cookieToken);
    }
  }

  if (!verified) {
    return { user: null, hasAnyToken };
  }

  const tokenVersionOk = await verifyUserTokenVersion(verified.id, verified.tv);
  if (!tokenVersionOk) {
    return { user: null, hasAnyToken: true };
  }

  return { user: { id: verified.id }, hasAnyToken };
}

export async function authenticateRequest(req: Request): Promise<{ id: string } | null> {
  try {
    const result = await resolveAuthenticatedUser(req);
    return result.user;
  } catch {
    return null;
  }
}

function isDevEndpointsAllowed(): boolean {
  if (process.env.NODE_ENV === 'production') return false;
  return (
    process.env.NODE_ENV === 'development' ||
    process.env.NODE_ENV === 'test' ||
    process.env.ENABLE_DEV_ENDPOINTS === 'true'
  );
}

export async function handleRoute(
  req: Request,
  context: { params?: Promise<Record<string, string>> | Record<string, string> } | undefined,
  handler: ControllerHandler,
  options: RouteOptions = {}
): Promise<Response> {
  const startedAt = Date.now();
  const requestId = createRequestId(req.headers.get('x-request-id'));
  const withRequestId = (response: Response): Response => {
    const headers = new Headers(response.headers);
    headers.set('X-Request-Id', requestId);
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  };

  let safePathname = '';
  try {
    try {
      safePathname = new URL(req.url).pathname;
    } catch {
      safePathname = req.url;
    }

    if (options.devOnly && !isDevEndpointsAllowed()) {
      return withRequestId(
        Response.json(
          { error: 'Dev endpoints are disabled in this environment' },
          { status: 403 }
        )
      );
    }

    if (options.rateLimit) {
      const rateLimitResponse = await enforceRateLimit(req, options.rateLimit);
      if (rateLimitResponse) {
        return withRequestId(rateLimitResponse);
      }
    }

    let user: { id: string } | undefined;

    if (options.auth) {
      const authResult = await resolveAuthenticatedUser(req);
      if (!authResult.user) {
        const errorMsg = authResult.hasAnyToken
          ? 'Unauthorized: Invalid token'
          : 'Unauthorized: No token provided';
        return withRequestId(Response.json({ error: errorMsg }, { status: 401 }));
      }

      user = authResult.user;
    }

    if (options.requiredFeature && user) {
      const currentTier = await getUserPlanTier(user.id);
      const deniedResponse = buildFeatureDeniedResponse(currentTier, options.requiredFeature);
      if (deniedResponse) {
        return withRequestId(deniedResponse);
      }
    }

    let releaseAiSlot: (() => void) | undefined;
    if (options.rateLimit === 'ai' && user) {
      const burstResponse = await enforceUserAiBurst(user.id);
      if (burstResponse) {
        return withRequestId(burstResponse);
      }
      const slot = acquireUserAiConcurrencySlot(user.id);
      if (!slot.allowed) {
        return withRequestId(slot.response);
      }
      releaseAiSlot = slot.release;
      const currentTier = await getUserPlanTier(user.id);
      const dailyLimit = getEntitlements(currentTier).aiDailyQuota;
      const quotaResponse = await enforceUserAiQuota(user.id, {
        dailyLimit,
        currentTier,
      });
      if (quotaResponse) {
        releaseAiSlot();
        releaseAiSlot = undefined;
        return withRequestId(quotaResponse);
      }
    }

    try {
      if (options.internalAuth) {
        const { internalApiKey } = getServerConfig();
        const providedKey = req.headers.get('x-internal-api-key');
        // Fail closed: require a non-empty INTERNAL_API_KEY and constant-time match
        if (
          !internalApiKey ||
          !providedKey ||
          !timingSafeStringEqual(providedKey, internalApiKey)
        ) {
          return withRequestId(
            Response.json(
              { error: 'Forbidden: Invalid internal API key' },
              { status: 403 }
            )
          );
        }
      }

      const url = new URL(req.url);
      safePathname = url.pathname;
      const query: Record<string, string | undefined> = {};
      url.searchParams.forEach((value, key) => {
        query[key] = value;
      });

      const resolvedParams = context?.params ? await context.params : {};

      const maxBodyBytes = resolveMaxBodyBytes(options);
      let body: any = {};
      const method = req.method.toUpperCase();
      if (method !== 'GET' && method !== 'HEAD') {
        const contentLength = Number(req.headers.get('content-length') || 0);
        if (Number.isFinite(contentLength) && contentLength > maxBodyBytes) {
          return withRequestId(Response.json({ error: 'Payload too large' }, { status: 413 }));
        }
        const text = await req.text().catch(() => '');
        if (Buffer.byteLength(text, 'utf8') > maxBodyBytes) {
          return withRequestId(Response.json({ error: 'Payload too large' }, { status: 413 }));
        }
        if (text.trim()) {
          try {
            body = JSON.parse(text);
          } catch {
            return withRequestId(Response.json({ error: 'Invalid JSON payload' }, { status: 400 }));
          }
        }
      }

      const headersObj: Record<string, string | undefined> = {};
      req.headers.forEach((value, key) => {
        headersObj[key.toLowerCase()] = value;
      });

      const controllerReq: ControllerRequest = {
        body,
        query,
        params: resolvedParams,
        headers: headersObj,
        user,
        rawRequest: req,
      };

      let statusCode = 200;
      const responseHeaders = new Headers({
        'X-Content-Type-Options': 'nosniff',
        'X-Request-Id': requestId,
        ...(options.auth || options.internalAuth ? { 'Cache-Control': 'no-store' } : {}),
      });
      let finalResponse: Response | null = null;

      const controllerRes: ControllerResponse = {
        status(code: number) {
          statusCode = code;
          return controllerRes;
        },
        setHeader(name: string, value: string) {
          responseHeaders.set(name, value);
          return controllerRes;
        },
        json(payload: unknown) {
          responseHeaders.set('Content-Type', 'application/json; charset=utf-8');
          finalResponse = new Response(JSON.stringify(payload), {
            status: statusCode,
            headers: responseHeaders,
          });
          return controllerRes;
        },
        send(payload?: unknown) {
          if (statusCode === 204 || payload === undefined || payload === null) {
            finalResponse = new Response(null, {
              status: statusCode,
              headers: responseHeaders,
            });
          } else if (typeof payload === 'string') {
            finalResponse = new Response(payload, {
              status: statusCode,
              headers: responseHeaders,
            });
          } else {
            responseHeaders.set('Content-Type', 'application/json; charset=utf-8');
            finalResponse = new Response(JSON.stringify(payload), {
              status: statusCode,
              headers: responseHeaders,
            });
          }
          return controllerRes;
        },
        redirect(redirectUrl: string, code = 302) {
          responseHeaders.set('Location', redirectUrl);
          finalResponse = new Response(null, {
            status: code,
            headers: responseHeaders,
          });
          return controllerRes;
        },
      };

      await handler(controllerReq, controllerRes);

      const durationMs = Date.now() - startedAt;
      if (durationMs > 1000) {
        logWarn('api.slow_request', {
          requestId,
          method,
          path: safePathname,
          statusCode,
          durationMs,
        });
      }

      if (finalResponse) {
        return finalResponse;
      }

      return new Response(null, { status: statusCode, headers: responseHeaders });
    } finally {
      releaseAiSlot?.();
    }
  } catch (error) {
    reportServerError(error, {
      requestId,
      method: req.method,
      path: safePathname,
      durationMs: Date.now() - startedAt,
    });
    return Response.json(
      { error: 'Internal server error', requestId },
      { status: 500, headers: { 'X-Request-Id': requestId } }
    );
  }
}
