import { authenticateRequest } from '@/lib/server/http';
import { getCorePrisma } from '@/lib/server/db';
import {
  getSquadRealtimeBackend,
  getSquadRevision,
  subscribeSquadLocal,
  type SquadRevisionSnapshot,
} from '@/lib/server/utils/squadRealtime';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

function buildSseHeaders(backend: 'redis' | 'db'): Record<string, string> {
  return {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
    'X-Squad-Realtime-Backend': backend,
  };
}

const PING_INTERVAL_MS = 8000;
const RECONNECT_AFTER_MS = 25000;

function formatSseEvent(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

export async function GET(req: Request): Promise<Response> {
  try {
    const user = await authenticateRequest(req);
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const prisma = getCorePrisma();
    const membership = await prisma.squadMember.findFirst({
      where: {
        userId: user.id,
        squad: { status: 'active' },
      },
      select: { squadId: true },
    });

    const encoder = new TextEncoder();

    const backend = getSquadRealtimeBackend();
    const sseHeaders = buildSseHeaders(backend);
    const pollIntervalMs = backend === 'redis' ? 1000 : 1500;

    if (!membership) {
      const noSquadStream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(encoder.encode('event: no-squad\ndata: {}\n\n'));
          controller.close();
        },
      });
      return new Response(noSquadStream, { status: 200, headers: sseHeaders });
    }

    const squadId = membership.squadId;
    let sinceRev = 0;
    try {
      const url = new URL(req.url);
      const rawSinceRev = Number(url.searchParams.get('sinceRev'));
      if (Number.isFinite(rawSinceRev) && rawSinceRev > 0) {
        sinceRev = rawSinceRev;
      }
    } catch {
      sinceRev = 0;
    }

    const initialSnapshot = await getSquadRevision(squadId);

    let cleanup = () => {};

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        let closed = false;
        let lastSentRev = initialSnapshot.rev;
        let pollInFlight = false;

        let pollTimer: ReturnType<typeof setInterval> | null = null;
        let pingTimer: ReturnType<typeof setInterval> | null = null;
        let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
        let unsubscribeLocal: (() => void) | null = null;

        const safeEnqueue = (chunk: string) => {
          if (closed) return;
          try {
            controller.enqueue(encoder.encode(chunk));
          } catch {
            cleanup();
          }
        };

        const sendUpdateIfNewer = (snapshot: SquadRevisionSnapshot) => {
          if (closed || snapshot.rev <= lastSentRev) return;
          lastSentRev = snapshot.rev;
          safeEnqueue(formatSseEvent('update', snapshot));
        };

        cleanup = () => {
          if (closed) return;
          closed = true;
          if (pollTimer) {
            clearInterval(pollTimer);
            pollTimer = null;
          }
          if (pingTimer) {
            clearInterval(pingTimer);
            pingTimer = null;
          }
          if (reconnectTimer) {
            clearTimeout(reconnectTimer);
            reconnectTimer = null;
          }
          if (unsubscribeLocal) {
            unsubscribeLocal();
            unsubscribeLocal = null;
          }
          try {
            req.signal?.removeEventListener('abort', cleanup);
          } catch {
            // Ignore signal cleanup errors
          }
          try {
            controller.close();
          } catch {
            // Already closed
          }
        };

        if (req.signal?.aborted) {
          cleanup();
          return;
        }
        req.signal?.addEventListener('abort', cleanup);

        safeEnqueue('retry: 1500\n\n');
        safeEnqueue(formatSseEvent('ready', initialSnapshot));
        if (sinceRev > 0 && initialSnapshot.rev > sinceRev) {
          safeEnqueue(formatSseEvent('update', initialSnapshot));
        }

        unsubscribeLocal = subscribeSquadLocal(squadId, (snapshot) => {
          sendUpdateIfNewer(snapshot);
        });

        pollTimer = setInterval(async () => {
          if (closed || pollInFlight) return;
          pollInFlight = true;
          try {
            const latest = await getSquadRevision(squadId);
            sendUpdateIfNewer(latest);
          } catch {
            // Ignore transient poll errors
          } finally {
            pollInFlight = false;
          }
        }, pollIntervalMs);

        pingTimer = setInterval(() => {
          safeEnqueue(formatSseEvent('ping', { ts: Date.now() }));
        }, PING_INTERVAL_MS);

        reconnectTimer = setTimeout(() => {
          safeEnqueue(formatSseEvent('reconnect', { rev: lastSentRev }));
          cleanup();
        }, RECONNECT_AFTER_MS);
      },
      cancel() {
        cleanup();
      },
    });

    return new Response(stream, { status: 200, headers: sseHeaders });
  } catch {
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
