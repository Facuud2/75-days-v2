'use client';

import { useEffect, useRef } from 'react';
import { squadService, type SquadRevisionPayload } from '@/lib/api/squad';
import { SQUAD_SYNC_CHANNEL, useSquadStore } from '@/store/useSquadStore';
import { useChallengeStore } from '@/store/useChallengeStore';
import { getAuthoritativeDateString } from '@/lib/utils/date';

export interface UseSquadRealtimeOptions {
  enabled: boolean;
  squadId: string | null | undefined;
  selfUserId: string | null | undefined;
  onRemoteUpdate?: (payload: SquadRevisionPayload) => void;
}

const SSE_BACKOFF_MS = [1500, 3000, 6000] as const;
const MAX_SSE_ERRORS_BEFORE_POLLING = 3;
const POLLING_INTERVAL_MS = 3000;
const SSE_RETRY_FROM_POLLING_MS = 60_000;
const UPDATE_DEBOUNCE_MS = 100;
const WATCHDOG_INTERVAL_MS = 8000;
const STALL_THRESHOLD_MS = 18000;
const RESUME_CHECK_THROTTLE_MS = 500;

function parseEventData<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function useSquadRealtime({
  enabled,
  squadId,
  selfUserId,
  onRemoteUpdate,
}: UseSquadRealtimeOptions): void {
  const onRemoteUpdateRef = useRef(onRemoteUpdate);
  const selfUserIdRef = useRef(selfUserId);

  useEffect(() => {
    onRemoteUpdateRef.current = onRemoteUpdate;
    selfUserIdRef.current = selfUserId;
  }, [onRemoteUpdate, selfUserId]);

  const lastRevRef = useRef<number>(0);

  useEffect(() => {
    lastRevRef.current = 0;

    const { setLiveStatus } = useSquadStore.getState();

    if (!enabled || !squadId) {
      setLiveStatus('idle');
      return;
    }

    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    let disposed = false;
    let sse: EventSource | null = null;
    let consecutiveErrors = 0;
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let pollingTimer: ReturnType<typeof setInterval> | null = null;
    let sseRetryTimer: ReturnType<typeof setInterval> | null = null;
    let watchdogTimer: ReturnType<typeof setInterval> | null = null;
    let lastEventAt = Date.now();
    let lastResumeCheckAt = 0;

    const isVisibleAndOnline = () =>
      document.visibilityState === 'visible' &&
      (typeof navigator === 'undefined' || navigator.onLine);

    const scheduleSilentRefresh = (immediate = false) => {
      if (debounceTimer) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      if (immediate) {
        void useSquadStore.getState().fetchSquad(undefined, undefined, { silent: true });
        return;
      }
      debounceTimer = setTimeout(() => {
        debounceTimer = null;
        if (!disposed) {
          void useSquadStore.getState().fetchSquad(undefined, undefined, { silent: true });
        }
      }, UPDATE_DEBOUNCE_MS);
    };

    const closeSse = () => {
      if (watchdogTimer) {
        clearInterval(watchdogTimer);
        watchdogTimer = null;
      }
      if (sse) {
        sse.close();
        sse = null;
      }
    };

    const stopPolling = () => {
      if (pollingTimer) {
        clearInterval(pollingTimer);
        pollingTimer = null;
      }
      if (sseRetryTimer) {
        clearInterval(sseRetryTimer);
        sseRetryTimer = null;
      }
    };

    const clearReconnectTimer = () => {
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    };

    const checkRevisionAndRefresh = async () => {
      try {
        const res = await squadService.getSquadRevision();
        if (disposed || !res.revision) return;
        const revPayload = res.revision;
        const prevRev = lastRevRef.current;
        if (revPayload.rev > prevRev) {
          lastRevRef.current = revPayload.rev;
          scheduleSilentRefresh(true);
          if (
            prevRev > 0 &&
            revPayload.actorUserId &&
            revPayload.actorUserId !== selfUserIdRef.current
          ) {
            onRemoteUpdateRef.current?.(revPayload);
          }
        }
      } catch {
        // Ignore transient revision check errors
      }
    };

    const startPolling = () => {
      if (disposed || pollingTimer) return;
      closeSse();
      clearReconnectTimer();
      useSquadStore.getState().setLiveStatus('polling');

      pollingTimer = setInterval(() => {
        if (disposed || !isVisibleAndOnline()) return;
        void checkRevisionAndRefresh();
      }, POLLING_INTERVAL_MS);

      sseRetryTimer = setInterval(() => {
        if (disposed || !isVisibleAndOnline()) return;
        consecutiveErrors = 0;
        connectSse();
      }, SSE_RETRY_FROM_POLLING_MS);
    };

    const connectSse = (opts?: { keepLiveStatus?: boolean }) => {
      if (disposed || typeof EventSource === 'undefined') return;

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        useSquadStore.getState().setLiveStatus('offline');
        return;
      }

      if (document.visibilityState !== 'visible') {
        return;
      }

      closeSse();
      clearReconnectTimer();

      if (!opts?.keepLiveStatus) {
        useSquadStore.getState().setLiveStatus('connecting');
      }

      const url = `/api/squad/stream?sinceRev=${lastRevRef.current}`;
      const source = new EventSource(url);
      sse = source;
      lastEventAt = Date.now();

      watchdogTimer = setInterval(() => {
        if (disposed || sse !== source || !isVisibleAndOnline()) return;
        if (Date.now() - lastEventAt > STALL_THRESHOLD_MS) {
          void checkRevisionAndRefresh();
          closeSse();
          connectSse();
        }
      }, WATCHDOG_INTERVAL_MS);

      source.addEventListener('ready', (event) => {
        if (disposed || sse !== source) return;
        lastEventAt = Date.now();
        consecutiveErrors = 0;
        stopPolling();
        useSquadStore.getState().setLiveStatus('live');

        const payload = parseEventData<SquadRevisionPayload>((event as MessageEvent).data);
        if (payload?.rev) {
          if (lastRevRef.current > 0 && payload.rev > lastRevRef.current) {
            scheduleSilentRefresh();
          }
          lastRevRef.current = Math.max(lastRevRef.current, payload.rev);
        }
      });

      source.addEventListener('ping', () => {
        if (disposed || sse !== source) return;
        lastEventAt = Date.now();
      });

      source.addEventListener('update', (event) => {
        if (disposed || sse !== source) return;
        lastEventAt = Date.now();
        consecutiveErrors = 0;
        stopPolling();
        useSquadStore.getState().setLiveStatus('live');

        const payload = parseEventData<SquadRevisionPayload>((event as MessageEvent).data);
        if (payload?.rev && payload.rev > lastRevRef.current) {
          lastRevRef.current = payload.rev;
          scheduleSilentRefresh();
          if (payload.actorUserId && payload.actorUserId !== selfUserIdRef.current) {
            onRemoteUpdateRef.current?.(payload);
          }
        }
      });

      source.addEventListener('reconnect', (event) => {
        if (disposed || sse !== source) return;
        lastEventAt = Date.now();
        const payload = parseEventData<{ rev?: number }>((event as MessageEvent).data);
        if (payload?.rev) {
          lastRevRef.current = Math.max(lastRevRef.current, payload.rev);
        }
        closeSse();
        connectSse({ keepLiveStatus: true });
      });

      source.addEventListener('no-squad', () => {
        if (disposed || sse !== source) return;
        closeSse();
        stopPolling();
        clearReconnectTimer();
        useSquadStore.getState().setLiveStatus('idle');
      });

      source.addEventListener('error', () => {
        if (disposed || sse !== source) return;
        closeSse();

        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          stopPolling();
          clearReconnectTimer();
          useSquadStore.getState().setLiveStatus('offline');
          return;
        }

        if (document.visibilityState !== 'visible') {
          return;
        }

        consecutiveErrors += 1;
        if (consecutiveErrors >= MAX_SSE_ERRORS_BEFORE_POLLING) {
          startPolling();
          return;
        }

        const delay =
          SSE_BACKOFF_MS[Math.min(consecutiveErrors - 1, SSE_BACKOFF_MS.length - 1)];
        useSquadStore.getState().setLiveStatus('connecting');
        clearReconnectTimer();
        reconnectTimer = setTimeout(() => {
          reconnectTimer = null;
          if (!disposed) {
            connectSse();
          }
        }, delay);
      });
    };

    const handleOffline = () => {
      closeSse();
      clearReconnectTimer();
      stopPolling();
      useSquadStore.getState().setLiveStatus('offline');
    };

    const handleResume = () => {
      if (disposed) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        handleOffline();
        return;
      }
      if (document.visibilityState !== 'visible') return;

      const now = Date.now();
      const { serverTimezoneOffset, serverClockSkewMs } = useChallengeStore.getState();
      const currentToday = getAuthoritativeDateString(
        serverTimezoneOffset,
        serverClockSkewMs,
        now
      );
      const squadToday = useSquadStore.getState().squad?.today;
      const dayRolledOver = Boolean(squadToday && squadToday !== currentToday);

      if (dayRolledOver) {
        lastResumeCheckAt = now;
        scheduleSilentRefresh(true);
      } else if (now - lastResumeCheckAt >= RESUME_CHECK_THROTTLE_MS) {
        lastResumeCheckAt = now;
        void checkRevisionAndRefresh();
      }

      if (!sse || sse.readyState === EventSource.CLOSED) {
        consecutiveErrors = 0;
        stopPolling();
        connectSse();
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') {
        closeSse();
        clearReconnectTimer();
        stopPolling();
      } else {
        handleResume();
      }
    };

    // BroadcastChannel for instant (<20ms) same-browser multi-tab silent refresh
    let broadcastChannel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        broadcastChannel = new BroadcastChannel(SQUAD_SYNC_CHANNEL);
        broadcastChannel.onmessage = () => {
          if (!disposed) {
            scheduleSilentRefresh(true);
          }
        };
      } catch {
        broadcastChannel = null;
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleResume);
    window.addEventListener('online', handleResume);
    window.addEventListener('offline', handleOffline);

    // Initial connection
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      useSquadStore.getState().setLiveStatus('offline');
    } else if (document.visibilityState === 'visible') {
      connectSse();
    }

    return () => {
      disposed = true;
      if (debounceTimer) clearTimeout(debounceTimer);
      clearReconnectTimer();
      stopPolling();
      closeSse();
      if (broadcastChannel) {
        try {
          broadcastChannel.close();
        } catch {
          // ignore
        }
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleResume);
      window.removeEventListener('online', handleResume);
      window.removeEventListener('offline', handleOffline);
    };
  }, [enabled, squadId]);
}
