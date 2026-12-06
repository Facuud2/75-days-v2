
const SENSITIVE_KEY_RE =
  /password|passwd|token|secret|authorization|cookie|api[-_]?key|jwt|creditcard|dsn|email|phone|address/i;

const BEARER_TOKEN_RE = /Bearer\s+[A-Za-z0-9._~+/=-]+/gi;
const EMAIL_VALUE_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;

function scrubSensitiveString(value: string): string {
  const scrubbed = value
    .replace(BEARER_TOKEN_RE, 'Bearer [REDACTED]')
    .replace(EMAIL_VALUE_RE, '[REDACTED_EMAIL]');
  return scrubbed.length > 2000 ? `${scrubbed.slice(0, 2000)}...[TRUNCATED]` : scrubbed;
}

const REQUEST_ID_RE = /^[A-Za-z0-9._-]{1,128}$/;

export type LogLevel = 'info' | 'warn' | 'error';

/**
 * Sanitizes and preserves a valid incoming `x-request-id` header or generates a UUID.
 */
export function createRequestId(incoming?: string | null): string {
  if (typeof incoming === 'string') {
    const trimmed = incoming.trim();
    if (REQUEST_ID_RE.test(trimmed)) {
      return trimmed;
    }
  }
  return globalThis.crypto.randomUUID();
}

/**
 * Recursively redacts sensitive keys (tokens, secrets, passwords, cookies, DSNs)
 * with a cycle/depth guard to keep log serialization safe.
 */
export function redactSensitive(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (depth > 6) return '[TRUNCATED]';

  if (typeof value === 'string') {
    return scrubSensitiveString(value);
  }

  if (typeof value !== 'object') return value;

  if (value instanceof Error) {
    return {
      name: value.name,
      message: scrubSensitiveString(value.message),
    };
  }

  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => redactSensitive(item, depth + 1));
  }

  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEY_RE.test(key)) {
      out[key] = '[REDACTED]';
    } else {
      out[key] = redactSensitive(val, depth + 1);
    }
  }
  return out;
}

function emitLog(level: LogLevel, event: string, context?: Record<string, unknown>): void {
  const safeContext = context ? (redactSensitive(context) as Record<string, unknown>) : {};
  const payload = {
    level,
    timestamp: new Date().toISOString(),
    event,
    ...safeContext,
  };
  const line = JSON.stringify(payload);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export function logInfo(event: string, context?: Record<string, unknown>): void {
  emitLog('info', event, context);
}

export function logWarn(event: string, context?: Record<string, unknown>): void {
  emitLog('warn', event, context);
}

export function logError(event: string, context?: Record<string, unknown>): void {
  emitLog('error', event, context);
}

function parseSentryDsn(dsn: string): { endpoint: string; publicKey: string } | null {
  try {
    const parsed = new URL(dsn.trim());
    const publicKey = parsed.username;
    const projectId = parsed.pathname.replace(/^\/+/, '').split('/')[0];
    if (!publicKey || !projectId || !parsed.host) return null;
    return {
      endpoint: `${parsed.protocol}//${parsed.host}/api/${projectId}/envelope/`,
      publicKey,
    };
  } catch {
    return null;
  }
}

/**
 * Emits a structured error log and, if `SENTRY_DSN` is configured,
 * forwards a non-blocking Sentry envelope without extra runtime dependencies.
 */
export function reportServerError(error: unknown, context?: Record<string, unknown>): void {
  const errObj = error instanceof Error ? error : new Error(String(error));
  const truncatedStack = errObj.stack ? errObj.stack.slice(0, 1500) : undefined;

  logError('server.unhandled_error', {
    ...context,
    errorName: errObj.name,
    errorMessage: errObj.message,
    ...(process.env.NODE_ENV !== 'production' && truncatedStack
      ? { stack: truncatedStack }
      : {}),
  });

  const dsn = process.env.SENTRY_DSN;
  if (!dsn) return;

  const parsedDsn = parseSentryDsn(dsn);
  if (!parsedDsn) return;

  const eventId = globalThis.crypto.randomUUID().replace(/-/g, '');
  const envelopeHeader = JSON.stringify({
    event_id: eventId,
    sent_at: new Date().toISOString(),
    dsn,
  });
  const itemHeader = JSON.stringify({ type: 'event' });
  const eventPayload = JSON.stringify({
    event_id: eventId,
    timestamp: Math.floor(Date.now() / 1000),
    platform: 'node',
    level: 'error',
    environment: process.env.VERCEL_ENV || process.env.NODE_ENV || 'development',
    exception: {
      values: [
        {
          type: errObj.name,
          value: scrubSensitiveString(errObj.message),
        },
      ],
    },
    extra: redactSensitive(context || {}),
  });

  const body = `${envelopeHeader}\n${itemHeader}\n${eventPayload}`;

  fetch(parsedDsn.endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-sentry-envelope',
      'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${parsedDsn.publicKey}, sentry_client=75days-logger/1.0`,
    },
    body,
    signal: AbortSignal.timeout(3000),
  }).catch(() => {});
}
