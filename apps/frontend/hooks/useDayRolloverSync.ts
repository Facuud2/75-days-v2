'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getAuthoritativeDateString,
  msUntilNextAuthoritativeMidnight,
} from '@/lib/utils/date';
import { useChallengeStore } from '@/store/useChallengeStore';

export interface UseDayRolloverSyncOptions {
  enabled?: boolean;
  onDayRollover?: (newTodayStr: string) => void | Promise<void>;
}

/**
 * Mantiene `todayStr` reactivo ante cambios de día (medianoche o reanudación
 * tras suspender el navegador/emulador) usando el huso y reloj autoritativos
 * del servidor, evitando que quede pegado el día anterior sin recargar.
 */
export function useDayRolloverSync(
  options: UseDayRolloverSyncOptions = {}
): string {
  const { enabled = true, onDayRollover } = options;
  const serverTimezoneOffset = useChallengeStore((s) => s.serverTimezoneOffset);
  const serverClockSkewMs = useChallengeStore((s) => s.serverClockSkewMs);

  const [todayStr, setTodayStr] = useState<string>(() =>
    getAuthoritativeDateString(serverTimezoneOffset, serverClockSkewMs)
  );
  const todayStrRef = useRef(todayStr);
  useEffect(() => {
    todayStrRef.current = todayStr;
  }, [todayStr]);

  const onDayRolloverRef = useRef(onDayRollover);
  useEffect(() => {
    onDayRolloverRef.current = onDayRollover;
  }, [onDayRollover]);

  const checkForRollover = useCallback(() => {
    if (!enabled) return;
    const nextToday = getAuthoritativeDateString(
      serverTimezoneOffset,
      serverClockSkewMs
    );
    if (nextToday !== todayStrRef.current) {
      todayStrRef.current = nextToday;
      setTodayStr(nextToday);
      void onDayRolloverRef.current?.(nextToday);
    }
  }, [enabled, serverTimezoneOffset, serverClockSkewMs]);

  useEffect(() => {
    if (!enabled) return;
    const rolloverCheckTimer = setTimeout(checkForRollover, 0);
    return () => clearTimeout(rolloverCheckTimer);
  }, [enabled, checkForRollover]);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || typeof document === 'undefined') {
      return;
    }

    let midnightTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleMidnightCheck = () => {
      if (midnightTimer) clearTimeout(midnightTimer);
      const delayMs = msUntilNextAuthoritativeMidnight(
        serverTimezoneOffset,
        serverClockSkewMs
      );
      midnightTimer = setTimeout(() => {
        checkForRollover();
        scheduleMidnightCheck();
      }, delayMs);
    };

    const handleResume = () => {
      if (document.visibilityState === 'visible') {
        checkForRollover();
        scheduleMidnightCheck();
      }
    };

    scheduleMidnightCheck();
    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('focus', handleResume);
    window.addEventListener('online', handleResume);

    return () => {
      if (midnightTimer) clearTimeout(midnightTimer);
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('focus', handleResume);
      window.removeEventListener('online', handleResume);
    };
  }, [enabled, serverTimezoneOffset, serverClockSkewMs, checkForRollover]);

  return todayStr;
}
