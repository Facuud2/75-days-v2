'use client';

import { useId, useState } from 'react';
import {
  Activity,
  Bike,
  ChevronDown,
  Flame,
  Footprints,
  Gauge,
  Lock,
  Pause,
  Play,
  Sparkles,
  Unlock,
  Waves,
} from 'lucide-react';
import { formatDurationClock } from '@/lib/constants/fitness';
import type { OutdoorTrackerTelemetry } from '@/hooks/useOutdoorTracker';

interface CardioLiveViewProps {
  sport: string;
  title: string;
  elapsedSec: number;
  elapsedMin: number;
  estimatedKcal: number;
  intensity: 'low' | 'medium' | 'high';
  isPaused: boolean;
  isFinishing: boolean;
  telemetry: OutdoorTrackerTelemetry;
  onMinimize: () => void;
  onTogglePause: () => void;
  onOpenFinish: () => void;
}

const SPORT_ICON: Record<string, typeof Activity> = {
  walking: Activity,
  running: Footprints,
  cycling: Bike,
  swimming: Waves,
  yoga: Sparkles,
  other: Flame,
};

const SPORT_STAGE_TINT: Record<string, string> = {
  cycling:
    'radial-gradient(circle at 26% 40%, rgba(255,149,0,0.26) 0%, rgba(250,17,79,0.12) 44%, rgba(9,9,11,0) 74%)',
  running:
    'radial-gradient(circle at 26% 40%, rgba(250,17,79,0.26) 0%, rgba(34,197,94,0.12) 44%, rgba(9,9,11,0) 74%)',
  walking:
    'radial-gradient(circle at 26% 40%, rgba(34,197,94,0.24) 0%, rgba(14,165,233,0.12) 44%, rgba(9,9,11,0) 74%)',
  swimming:
    'radial-gradient(circle at 26% 40%, rgba(14,165,233,0.28) 0%, rgba(56,189,248,0.12) 44%, rgba(9,9,11,0) 74%)',
  yoga:
    'radial-gradient(circle at 26% 40%, rgba(167,139,250,0.26) 0%, rgba(250,17,79,0.10) 44%, rgba(9,9,11,0) 74%)',
  other:
    'radial-gradient(circle at 26% 40%, rgba(250,17,79,0.24) 0%, rgba(255,149,0,0.12) 44%, rgba(9,9,11,0) 74%)',
};

const INTENSITY_RATIO: Record<'low' | 'medium' | 'high', number> = {
  low: 0.45,
  medium: 0.75,
  high: 1.0,
};

function clampRatio(v: number): number {
  if (!Number.isFinite(v) || v <= 0) return 0;
  return Math.min(1, v);
}

function formatDistanceDisplay(meters: number): { value: string; unit: string } {
  if (meters < 1000) {
    return { value: String(Math.round(meters)), unit: 'm' };
  }
  return {
    value: (meters / 1000).toFixed(2).replace('.', ','),
    unit: 'km',
  };
}

function formatPaceDisplay(paceSecPerKm: number | null): string {
  if (!paceSecPerKm || !Number.isFinite(paceSecPerKm) || paceSecPerKm <= 0 || paceSecPerKm > 3600) {
    return "--'--\"";
  }
  const mins = Math.floor(paceSecPerKm / 60);
  const secs = Math.round(paceSecPerKm % 60);
  return `${mins}'${String(secs).padStart(2, '0')}"`;
}

/**
 * Zero-friction Outdoor / Cardio Live Cockpit (Anillos en Escenario + Grid Automático).
 * Preserves full visual continuity with ImmersiveStrengthStage while eliminating all manual
 * form fields during the workout: live GPS distance, steps, pace, calories, Pause/Resume,
 * and an anti-accidental-touch OLED Pocket Lock mode.
 */
export default function CardioLiveView({
  sport,
  title,
  elapsedSec,
  elapsedMin,
  estimatedKcal,
  intensity,
  isPaused,
  isFinishing,
  telemetry,
  onMinimize,
  onTogglePause,
  onOpenFinish,
}: CardioLiveViewProps) {
  const uid = useId();
  const energyGradId = `${uid}-energy`;
  const timeGradId = `${uid}-time`;
  const rhythmGradId = `${uid}-rhythm`;

  const [pocketMode, setPocketMode] = useState(false);
  const [unlockTapCount, setUnlockTapCount] = useState(0);

  const SportIcon = SPORT_ICON[sport] || Activity;
  const stageTint = SPORT_STAGE_TINT[sport] || SPORT_STAGE_TINT.other;

  const goalMin = 45;
  const goalSec = goalMin * 60;
  const timeRatio = clampRatio(elapsedSec / goalSec);
  const timePct = Math.min(100, Math.round(timeRatio * 100));
  const goalReached = elapsedSec >= goalSec;

  const energyTarget = 500;
  const energyRatio = clampRatio(estimatedKcal / energyTarget);
  const intensityRatio = INTENSITY_RATIO[intensity] ?? 0.75;

  const dist = formatDistanceDisplay(telemetry.distanceMeters);
  const paceLabel = formatPaceDisplay(telemetry.paceSecPerKm);
  const speedLabel = telemetry.speedKmh.toFixed(1).replace('.', ',');
  const isFootSport = sport === 'walking' || sport === 'running';

  const gpsStatusLabel =
    sport === 'yoga'
      ? 'Sesión guiada'
      : isPaused
        ? 'En pausa'
        : telemetry.gpsStatus === 'active'
          ? 'GPS activo · Auto'
          : telemetry.gpsStatus === 'searching'
            ? 'Buscando GPS...'
            : telemetry.gpsStatus === 'denied'
              ? 'Sin permiso GPS'
              : 'Modo automático';

  const gpsDotColor =
    isPaused
      ? 'bg-amber-400'
      : telemetry.gpsStatus === 'active'
        ? 'bg-emerald-400'
        : telemetry.gpsStatus === 'searching'
          ? 'bg-sky-400 animate-pulse'
          : 'bg-[#ffffff]/50';

  const handlePocketTap = () => {
    if (unlockTapCount >= 1) {
      setPocketMode(false);
      setUnlockTapCount(0);
      return;
    }
    setUnlockTapCount(1);
    window.setTimeout(() => {
      setUnlockTapCount(0);
    }, 1800);
  };

  // Concentric 3-ring geometry
  const size = 152;
  const center = size / 2;
  const stroke = 11;

  const rOuter = 64;
  const cOuter = 2 * Math.PI * rOuter;
  const offsetOuter = cOuter * (1 - Math.max(0.03, energyRatio));

  const rMiddle = 49;
  const cMiddle = 2 * Math.PI * rMiddle;
  const offsetMiddle = cMiddle * (1 - Math.max(0.03, timeRatio));

  const rInner = 34;
  const cInner = 2 * Math.PI * rInner;
  const offsetInner = cInner * (1 - Math.max(0.03, intensityRatio));

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[var(--surface-page)] text-[var(--text-primary)]">
      {/* TOP STAGE: Atmospheric 3-Ring Telemetry + Hero Distance/Pace */}
      <div className="relative flex flex-1 flex-col justify-between overflow-hidden bg-[#09090b] px-4 pt-[calc(0.75rem+env(safe-area-inset-top,0px))] pb-9">
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: stageTint }}
          aria-hidden="true"
        />
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.07]"
          viewBox="0 0 400 320"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
        >
          <path
            d="M-40 240 C 60 180, 140 280, 240 210 C 310 160, 360 190, 440 130"
            fill="none"
            stroke="#ffffff"
            strokeWidth="1.2"
          />
          <path
            d="M-40 190 C 70 130, 160 220, 260 155 C 330 110, 380 140, 440 85"
            fill="none"
            stroke="#ffffff"
            strokeWidth="1.2"
          />
          <path
            d="M-40 140 C 80 85, 175 160, 280 100 C 345 62, 390 82, 440 40"
            fill="none"
            stroke="#ffffff"
            strokeWidth="1.2"
          />
        </svg>

        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[var(--surface-page)] via-[var(--surface-page)]/40 to-transparent"
          aria-hidden="true"
        />

        {/* Floating Minimalist Header */}
        <header className="relative z-20 mx-auto flex w-full max-w-xl items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={onMinimize}
            aria-label="Minimizar entrenamiento"
            className="flex h-11 w-11 shrink-0 cursor-pointer select-none touch-manipulation items-center justify-center rounded-full border border-[#ffffff]/20 bg-black/55 text-[#ffffff] backdrop-blur-md transition-transform duration-100 ease-out active:scale-95 hover:bg-black/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffffff]"
          >
            <ChevronDown className="h-5 w-5" strokeWidth={2.25} aria-hidden="true" />
          </button>

          <div className="min-w-0 flex-1 text-center">
            <p className="truncate text-[15px] font-bold tracking-[-0.015em] text-[#ffffff]">
              {title || 'Actividad al aire libre'}
            </p>
            <p className="mt-0.5 inline-flex items-center justify-center gap-1.5 text-[11px] font-semibold text-[#ffffff]/80">
              <span className={`h-1.5 w-1.5 rounded-full ${gpsDotColor}`} aria-hidden="true" />
              {gpsStatusLabel}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setPocketMode(true)}
            aria-label="Activar Modo Bolsillo"
            title="Modo Bolsillo (pantalla oscura)"
            className="flex h-11 w-11 shrink-0 cursor-pointer select-none touch-manipulation items-center justify-center rounded-full border border-[#ffffff]/20 bg-black/55 text-[#ffffff] backdrop-blur-md transition-transform duration-100 ease-out active:scale-95 hover:bg-black/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffffff]"
          >
            <Lock className="h-4 w-4" strokeWidth={2.25} aria-hidden="true" />
          </button>
        </header>

        {/* Centerpiece: Concentric 3-Ring Gauge + Primary Automated Readouts */}
        <div className="relative z-10 mx-auto my-auto flex w-full max-w-xl items-center justify-between gap-5 py-3">
          <div
            className="relative flex h-[152px] w-[152px] shrink-0 items-center justify-center"
            role="img"
            aria-label={`Progreso ${timePct}%, ${elapsedMin} de ${goalMin} minutos, ${dist.value} ${dist.unit}, ${estimatedKcal} kilocalorías`}
          >
            <svg viewBox={`0 0 ${size} ${size}`} className="h-full w-full -rotate-90" aria-hidden="true">
              <defs>
                <linearGradient id={energyGradId} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FA114F" />
                  <stop offset="100%" stopColor="#FF5277" />
                </linearGradient>
                <linearGradient id={timeGradId} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#22C55E" />
                  <stop offset="100%" stopColor="#92E82A" />
                </linearGradient>
                <linearGradient id={rhythmGradId} x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#0EA5E9" />
                  <stop offset="100%" stopColor="#38BDF8" />
                </linearGradient>
              </defs>

              <circle cx={center} cy={center} r={rOuter} fill="none" stroke="#FA114F" strokeOpacity={0.2} strokeWidth={stroke} />
              <circle
                cx={center}
                cy={center}
                r={rOuter}
                fill="none"
                stroke={`url(#${energyGradId})`}
                strokeWidth={stroke}
                strokeLinecap="round"
                strokeDasharray={cOuter}
                strokeDashoffset={offsetOuter}
                className="transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none"
              />

              <circle cx={center} cy={center} r={rMiddle} fill="none" stroke="#22C55E" strokeOpacity={0.2} strokeWidth={stroke} />
              <circle
                cx={center}
                cy={center}
                r={rMiddle}
                fill="none"
                stroke={`url(#${timeGradId})`}
                strokeWidth={stroke}
                strokeLinecap="round"
                strokeDasharray={cMiddle}
                strokeDashoffset={offsetMiddle}
                className="transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none"
              />

              <circle cx={center} cy={center} r={rInner} fill="none" stroke="#0EA5E9" strokeOpacity={0.2} strokeWidth={stroke} />
              <circle
                cx={center}
                cy={center}
                r={rInner}
                fill="none"
                stroke={`url(#${rhythmGradId})`}
                strokeWidth={stroke}
                strokeLinecap="round"
                strokeDasharray={cInner}
                strokeDashoffset={offsetInner}
                className="transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none"
              />
            </svg>

            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <SportIcon className="h-5 w-5 text-[#ffffff]" aria-hidden="true" />
              <span className="mt-1 text-lg font-extrabold leading-none text-[#ffffff] tabular-nums">
                {timePct}%
              </span>
            </div>
          </div>

          <div className="min-w-0 flex-1 space-y-3.5">
            <div>
              <p className="text-[11px] font-semibold text-[#ffffff]/65">Distancia</p>
              <p className="mt-0.5 text-[34px] font-black leading-none tracking-[-0.03em] text-[#ffffff] tabular-nums">
                {dist.value}{' '}
                <span className="text-base font-bold text-[#ffffff]/70">{dist.unit}</span>
              </p>
            </div>

            <div>
              <p className="text-[11px] font-semibold text-[#ffffff]/65">
                {sport === 'cycling' ? 'Velocidad' : 'Ritmo promedio'}
              </p>
              <p className="mt-0.5 text-xl font-extrabold leading-tight text-[#92E82A] tabular-nums">
                {sport === 'cycling' ? `${speedLabel} km/h` : `${paceLabel} /km`}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM HALF: Zero-Form Floating Telemetry Dock */}
      <div className="relative z-20 mx-auto -mt-5 w-full max-w-xl shrink-0 px-3.5 pb-[calc(0.9rem+env(safe-area-inset-bottom,0px))]">
        <section
          aria-label="Telemetría automática del entrenamiento"
          className="flex flex-col gap-3 rounded-[28px] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3.5 shadow-xl sm:p-4"
        >
          {/* 1. Live Control Capsule: Pause/Resume | Clock | Finish */}
          <div
            className={`flex items-center justify-between gap-2 rounded-[20px] px-3 py-2.5 transition-colors ${
              isPaused
                ? 'bg-amber-400 text-[#422006]'
                : 'bg-emerald-500 text-[#052e16] dark:bg-emerald-400 dark:text-[#052e16]'
            }`}
          >
            <button
              type="button"
              onClick={onTogglePause}
              aria-label={isPaused ? 'Reanudar entrenamiento' : 'Pausar entrenamiento'}
              className="flex h-11 w-11 shrink-0 cursor-pointer select-none touch-manipulation items-center justify-center rounded-full bg-black/15 text-current transition-transform duration-100 ease-out active:scale-95 hover:bg-black/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
            >
              {isPaused ? (
                <Play className="h-5 w-5 translate-x-0.5 fill-current" aria-hidden="true" />
              ) : (
                <Pause className="h-5 w-5 fill-current" aria-hidden="true" />
              )}
            </button>

            <div className="min-w-0 flex-1 text-center">
              <p className="text-[26px] font-black leading-none tracking-[-0.03em] tabular-nums">
                {formatDurationClock(elapsedSec)}
              </p>
              <p className="mt-1 text-[11px] font-bold opacity-80 tabular-nums">
                {isPaused
                  ? 'Sesión en pausa'
                  : goalReached
                    ? 'Meta de 45 min cumplida'
                    : `${elapsedMin} / ${goalMin} min · Reto 75 Days`}
              </p>
            </div>

            <button
              type="button"
              onClick={onOpenFinish}
              disabled={isFinishing}
              className="inline-flex h-11 shrink-0 cursor-pointer select-none touch-manipulation items-center justify-center rounded-full bg-[#052e16] px-4 text-xs font-bold text-[#ffffff] transition-transform duration-100 ease-out active:scale-95 hover:bg-[#064e3b] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#052e16]"
            >
              {isFinishing ? 'Guardando...' : 'Terminar'}
            </button>
          </div>

          {/* 2. 2x2 Automated Telemetry Grid (Zero Manual Inputs) */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-[18px] border border-[var(--border-subtle)]/75 bg-[var(--surface-raised)] px-3.5 py-3">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-muted)]">
                <Footprints className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span>{isFootSport ? 'Pasos' : 'Meta diaria'}</span>
              </div>
              <p className="mt-1 text-2xl font-extrabold leading-tight tracking-[-0.025em] text-[var(--text-primary)] tabular-nums">
                {isFootSport ? telemetry.steps.toLocaleString('es-AR') : `${timePct}%`}
              </p>
            </div>

            <div className="rounded-[18px] border border-[var(--border-subtle)]/75 bg-[var(--surface-raised)] px-3.5 py-3">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-muted)]">
                <Flame className="h-3.5 w-3.5 text-rose-500 dark:text-rose-400" aria-hidden="true" />
                <span>Calorías</span>
              </div>
              <p className="mt-1 text-2xl font-extrabold leading-tight tracking-[-0.025em] text-[var(--text-primary)] tabular-nums">
                {estimatedKcal}{' '}
                <span className="text-xs font-semibold text-[var(--text-muted)]">kcal</span>
              </p>
            </div>

            <div className="rounded-[18px] border border-[var(--border-subtle)]/75 bg-[var(--surface-raised)] px-3.5 py-3">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-muted)]">
                <Gauge className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                <span>Ritmo</span>
              </div>
              <p className="mt-1 text-2xl font-extrabold leading-tight tracking-[-0.025em] text-[var(--text-primary)] tabular-nums">
                {paceLabel}
                <span className="ml-1 text-xs font-semibold text-[var(--text-muted)]">/km</span>
              </p>
            </div>

            <div className="rounded-[18px] border border-[var(--border-subtle)]/75 bg-[var(--surface-raised)] px-3.5 py-3">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-muted)]">
                <Activity className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                <span>Velocidad</span>
              </div>
              <p className="mt-1 text-2xl font-extrabold leading-tight tracking-[-0.025em] text-[var(--text-primary)] tabular-nums">
                {speedLabel}{' '}
                <span className="text-xs font-semibold text-[var(--text-muted)]">km/h</span>
              </p>
            </div>
          </div>

          {/* 3. Pocket Mode CTA (OLED Black Lock for pocket walking) */}
          <button
            type="button"
            onClick={() => setPocketMode(true)}
            className="flex h-11 w-full cursor-pointer select-none touch-manipulation items-center justify-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-4 text-xs font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-inset)] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <Lock className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
            <span>Modo Bolsillo · Bloquear pantalla</span>
          </button>
        </section>
      </div>

      {/* OLED POCKET MODE OVERLAY (anti-accidental-touch pure black screen) */}
      {pocketMode && (
        <button
          type="button"
          onClick={handlePocketTap}
          aria-label="Modo Bolsillo activo. Tocá dos veces para desbloquear."
          className="fixed inset-0 z-[140] flex flex-col items-center justify-between bg-[#000000] px-6 py-16 text-center text-[#ffffff] select-none touch-manipulation focus:outline-none"
        >
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#ffffff]/15 px-3 py-1 text-[11px] font-semibold text-[#ffffff]/55">
            <Lock className="h-3 w-3" aria-hidden="true" />
            Modo Bolsillo activo
          </span>

          <div className="space-y-2">
            <p className="text-5xl font-black tracking-[-0.04em] text-[#ffffff]/80 tabular-nums">
              {formatDurationClock(elapsedSec)}
            </p>
            <p className="text-sm font-semibold text-[#ffffff]/45 tabular-nums">
              {dist.value} {dist.unit}
              {isFootSport ? ` · ${telemetry.steps.toLocaleString('es-AR')} pasos` : ''}
              {' · '}
              {estimatedKcal} kcal
            </p>
          </div>

          <span className="inline-flex items-center gap-2 rounded-full border border-[#ffffff]/20 bg-[#ffffff]/10 px-4 py-2 text-xs font-semibold text-[#ffffff]/75">
            <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
            {unlockTapCount > 0 ? 'Tocá una vez más para desbloquear' : 'Tocá 2 veces para desbloquear'}
          </span>
        </button>
      )}
    </div>
  );
}
