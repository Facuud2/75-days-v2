'use client';

import { useEffect, useRef, useState } from 'react';

export type GpsTrackingStatus = 'idle' | 'searching' | 'active' | 'denied' | 'unsupported';

interface UseOutdoorTrackerOptions {
  enabled: boolean;
  isPaused: boolean;
  sport: string;
  onDistanceKmChange?: (km: string) => void;
  onAutoIntensityChange?: (intensity: 'low' | 'medium' | 'high') => void;
}

export interface OutdoorTrackerTelemetry {
  gpsStatus: GpsTrackingStatus;
  distanceMeters: number;
  steps: number;
  speedKmh: number;
  paceSecPerKm: number | null;
}

function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function inferIntensityFromSpeed(
  sport: string,
  speedKmh: number
): 'low' | 'medium' | 'high' | null {
  if (!Number.isFinite(speedKmh) || speedKmh < 0.8) return null;
  if (sport === 'cycling') {
    if (speedKmh < 15) return 'low';
    if (speedKmh < 22) return 'medium';
    return 'high';
  }
  if (sport === 'running') {
    if (speedKmh < 8) return 'low';
    if (speedKmh < 11) return 'medium';
    return 'high';
  }
  // Walking / default
  if (speedKmh < 4.5) return 'low';
  if (speedKmh < 6.0) return 'medium';
  return 'high';
}

function getStrideMeters(sport: string): number {
  if (sport === 'running') return 1.05;
  return 0.75; // walking / general
}

/**
 * Automated PWA outdoor workout tracker.
 * Uses Geolocation watchPosition (with accuracy & speed-spike filtering via Haversine)
 * plus optional DeviceMotion accelerometer step detection for zero-friction walking/running/cycling.
 */
export function useOutdoorTracker({
  enabled,
  isPaused,
  sport,
  onDistanceKmChange,
  onAutoIntensityChange,
}: UseOutdoorTrackerOptions): OutdoorTrackerTelemetry {
  const [gpsStatus, setGpsStatus] = useState<GpsTrackingStatus>('idle');
  const [distanceMeters, setDistanceMeters] = useState(0);
  const [motionSteps, setMotionSteps] = useState(0);
  const [speedKmh, setSpeedKmh] = useState(0);
  const [paceSecPerKm, setPaceSecPerKm] = useState<number | null>(null);

  const lastPointRef = useRef<{ lat: number; lon: number; ts: number } | null>(null);
  const totalMetersRef = useRef(0);
  const activeSecondsRef = useRef(0);
  const lastStepTsRef = useRef(0);
  const lastSyncedKmRef = useRef('');
  const lastIntensityRef = useRef<'low' | 'medium' | 'high' | null>(null);

  const onDistanceRef = useRef(onDistanceKmChange);
  const onIntensityRef = useRef(onAutoIntensityChange);
  useEffect(() => {
    onDistanceRef.current = onDistanceKmChange;
    onIntensityRef.current = onAutoIntensityChange;
  }, [onDistanceKmChange, onAutoIntensityChange]);

  // Reset telemetry when a brand-new session starts or stops
  useEffect(() => {
    if (!enabled) {
      lastPointRef.current = null;
      totalMetersRef.current = 0;
      activeSecondsRef.current = 0;
      lastSyncedKmRef.current = '';
      lastIntensityRef.current = null;
      const timer = window.setTimeout(() => {
        setGpsStatus('idle');
        setDistanceMeters(0);
        setMotionSteps(0);
        setSpeedKmh(0);
        setPaceSecPerKm(null);
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [enabled]);

  // Track active non-paused seconds for smooth average pace calculation
  useEffect(() => {
    if (!enabled || isPaused) return;
    const id = window.setInterval(() => {
      activeSecondsRef.current += 1;
      if (totalMetersRef.current >= 25 && activeSecondsRef.current >= 5) {
        const km = totalMetersRef.current / 1000;
        setPaceSecPerKm(Math.round(activeSecondsRef.current / km));
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [enabled, isPaused]);

  // Geolocation GPS watcher (skipped for yoga)
  useEffect(() => {
    if (!enabled || sport === 'yoga') return;
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      const t = window.setTimeout(() => setGpsStatus('unsupported'), 0);
      return () => window.clearTimeout(t);
    }

    if (isPaused) {
      lastPointRef.current = null;
      return;
    }

    const startTimer = window.setTimeout(() => {
      setGpsStatus((prev) => (prev === 'active' ? 'active' : 'searching'));
    }, 0);

    const maxSpeedMs = sport === 'cycling' ? 30 : 12;

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setGpsStatus('active');
        const { latitude, longitude, accuracy, speed } = pos.coords;
        const ts = pos.timestamp || Date.now();

        // Ignore very inaccurate fixes (indoor drift)
        if (typeof accuracy === 'number' && accuracy > 35) return;

        const prev = lastPointRef.current;
        if (prev) {
          const dtSec = Math.max(0.5, (ts - prev.ts) / 1000);
          const deltaM = haversineMeters(prev.lat, prev.lon, latitude, longitude);
          const instantSpeedMs = deltaM / dtSec;

          // Filter GPS jitter (< 2m) and impossible teleports (> maxSpeedMs)
          if (deltaM >= 2 && instantSpeedMs <= maxSpeedMs) {
            totalMetersRef.current += deltaM;
            setDistanceMeters(totalMetersRef.current);

            const kmStr = (totalMetersRef.current / 1000).toFixed(2);
            if (kmStr !== lastSyncedKmRef.current && totalMetersRef.current >= 10) {
              lastSyncedKmRef.current = kmStr;
              onDistanceRef.current?.(kmStr);
            }
          }

          const resolvedSpeedMs =
            typeof speed === 'number' && speed >= 0 ? speed : instantSpeedMs;
          const nextKmh = Math.round(resolvedSpeedMs * 3.6 * 10) / 10;
          if (nextKmh <= maxSpeedMs * 3.6) {
            setSpeedKmh(nextKmh);
            const inferred = inferIntensityFromSpeed(sport, nextKmh);
            if (inferred && inferred !== lastIntensityRef.current) {
              lastIntensityRef.current = inferred;
              onIntensityRef.current?.(inferred);
            }
          }
        }

        lastPointRef.current = { lat: latitude, lon: longitude, ts };
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGpsStatus('denied');
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 3000,
        timeout: 15000,
      }
    );

    return () => {
      window.clearTimeout(startTimer);
      navigator.geolocation.clearWatch(watchId);
    };
  }, [enabled, isPaused, sport]);

  // Accelerometer step detection (best-effort for walking/running)
  useEffect(() => {
    if (!enabled || isPaused) return;
    if (sport !== 'walking' && sport !== 'running') return;
    if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) return;

    const handleMotion = (event: DeviceMotionEvent) => {
      const acc = event.accelerationIncludingGravity;
      if (!acc || acc.x == null || acc.y == null || acc.z == null) return;
      const magnitude = Math.sqrt(acc.x * acc.x + acc.y * acc.y + acc.z * acc.z);
      const net = Math.abs(magnitude - 9.81);
      const now = Date.now();
      const threshold = sport === 'running' ? 3.2 : 1.9;
      if (net > threshold && now - lastStepTsRef.current >= 320) {
        lastStepTsRef.current = now;
        setMotionSteps((s) => s + 1);
      }
    };

    window.addEventListener('devicemotion', handleMotion, { passive: true });
    return () => window.removeEventListener('devicemotion', handleMotion);
  }, [enabled, isPaused, sport]);

  // Reconcile steps: prefer real accelerometer if active, or stride estimate from GPS distance
  const gpsEstimatedSteps =
    sport === 'walking' || sport === 'running'
      ? Math.round(distanceMeters / getStrideMeters(sport))
      : 0;
  const steps = Math.max(motionSteps, gpsEstimatedSteps);

  return {
    gpsStatus,
    distanceMeters,
    steps,
    speedKmh,
    paceSecPerKm,
  };
}
