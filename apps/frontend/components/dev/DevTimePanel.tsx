'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Clock, RotateCcw, Trophy, FastForward, Rewind, Loader2, CheckCircle2, Flame, Swords } from 'lucide-react';
import { devService, type SimulateDayAction, type TimeTravelFillMode } from '@/lib/api/dev';
import { useChallengeStore } from '@/store/useChallengeStore';
import { useQuestStore } from '@/store/useQuestStore';
import { useHealthStore } from '@/store/useHealthStore';
import { useAuthStore } from '@/store/useAuthStore';
import { useSquadStore } from '@/store/useSquadStore';

const FILL_MODES: { value: TimeTravelFillMode; label: string }[] = [
  { value: 'success', label: 'Completar días' },
  { value: 'fail', label: 'Dejar sin hacer (fail)' },
  { value: 'none', label: 'Solo mover fecha' },
];

/**
 * Solo dev: panel flotante para simular el paso del tiempo (avanzar/retroceder
 * días, completar los 75 días o reiniciar la cuenta desde cero contra la DB local).
 * Nunca debe renderizarse ni importarse en producción.
 */
export default function DevTimePanel() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [fillMode, setFillMode] = useState<TimeTravelFillMode>('success');
  const [confirmReset, setConfirmReset] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const isActive = useChallengeStore((s) => s.isActive);
  const currentDay = useChallengeStore((s) => s.currentDay);
  const streak = useChallengeStore((s) => s.streak);
  const fetchCurrentChallenge = useChallengeStore((s) => s.fetchCurrentChallenge);

  const closePanel = () => {
    setOpen(false);
    setConfirmReset(false);
  };

  useEffect(() => {
    if (process.env.NODE_ENV !== 'development') return;
    if (!isActive) {
      fetchCurrentChallenge().catch(() => {});
    }
  }, [isActive, fetchCurrentChallenge]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setConfirmReset(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        setConfirmReset(false);
      }
    };

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (process.env.NODE_ENV !== 'development') return null;

  const runAction = async (key: string, fn: () => Promise<void>, message?: string) => {
    setBusyAction(key);
    setFeedback(null);
    try {
      await fn();
      if (message) setFeedback(message);
    } catch (err: any) {
      setFeedback(err?.message || 'Error ejecutando acción dev');
    } finally {
      setBusyAction(null);
    }
  };

  const refreshSquadIfRelevant = async () => {
    const isOnSquad = typeof window !== 'undefined' && window.location.pathname.startsWith('/squad');
    if (isOnSquad || useSquadStore.getState().squad !== null) {
      await useSquadStore.getState().fetchSquad();
    }
  };

  const handleTimeTravel = (days: number) =>
    runAction(
      `travel-${days}`,
      async () => {
        await devService.timeTravel(days, fillMode);
        await fetchCurrentChallenge();
        await refreshSquadIfRelevant();
      },
      days > 0 ? `+${days}d aplicado` : `${days}d aplicado`
    );

  const handleSimulateDay = (action: SimulateDayAction, label: string) =>
    runAction(
      `sim-${action}`,
      async () => {
        await devService.simulateDay(action);
        await fetchCurrentChallenge();
        await refreshSquadIfRelevant();
      },
      label
    );

  const handleComplete75 = () =>
    runAction(
      'complete-75',
      async () => {
        await devService.completeChallenge();
        await fetchCurrentChallenge();
        await refreshSquadIfRelevant();
      },
      'Desafío completado (Día 75/75)'
    );

  const handleResetAccount = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    setConfirmReset(false);
    runAction('reset', async () => {
      await devService.resetAccount(true);
      useChallengeStore.getState().reset();
      useQuestStore.getState().reset();
      useHealthStore.getState().reset();
      await useAuthStore.getState().checkAuth();
      setOpen(false);
      router.push('/onboarding');
    });
  };

  const busy = busyAction !== null;

  const statusLabel = isActive ? `Día ${currentDay}/75` : 'Sin reto';

  return (
    <div ref={rootRef} className="fixed bottom-20 left-3 z-[60] sm:relative sm:bottom-auto sm:left-auto sm:z-auto">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="dev-time-panel"
        title="Debug de tiempo y cuenta"
        aria-label={`Debug de tiempo y cuenta: ${statusLabel}`}
        onClick={() => {
          if (open) closePanel();
          else setOpen(true);
        }}
        className={`
          flex h-10 w-10 items-center justify-center rounded-full border p-0 text-sm font-medium shadow-lg
          sm:h-auto sm:w-auto sm:gap-2 sm:px-4 sm:py-2.5
          transition-[background-color,border-color,color,box-shadow] duration-200 ease-out
          active:scale-[0.97]
          ${open
            ? 'border-sky-500 bg-zinc-900 text-white ring-2 ring-sky-500/40'
            : 'border-zinc-600 bg-zinc-900/95 text-zinc-300 hover:text-white'}
        `}
      >
        {busy ? (
          <Loader2 className="size-4 shrink-0 animate-spin text-sky-400" aria-hidden="true" />
        ) : (
          <Clock className="size-4 shrink-0 text-sky-400" aria-hidden="true" />
        )}
        <span className="hidden tabular-nums sm:inline" aria-hidden="true">
          {statusLabel}
        </span>
      </button>

      {open && (
        <div
          id="dev-time-panel"
          role="region"
          aria-label="Debug de tiempo y cuenta"
          className="
            absolute bottom-[calc(100%+0.5rem)] left-0 sm:left-auto sm:right-0 z-[65] w-72 max-w-[calc(100vw-1.5rem)] max-h-[75dvh] overflow-y-auto
            origin-bottom-left sm:origin-bottom-right rounded-2xl border border-white/10 bg-neutral-900/95 p-3 shadow-2xl backdrop-blur
            animate-in fade-in-0 zoom-in-95 slide-in-from-bottom-2 duration-200 ease-out
          "
        >
          <div className="mb-2.5 flex items-center justify-between">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
              dev · tiempo y cuenta
            </p>
            <span className="rounded-full bg-white/5 px-2 py-0.5 text-[11px] font-medium text-zinc-300 tabular-nums">
              {isActive ? `Racha ${streak}d` : 'Inactivo'}
            </span>
          </div>

          {/* Modo al avanzar */}
          <label className="mb-2 block">
            <span className="mb-1 block text-[11px] text-zinc-400">Al avanzar días:</span>
            <select
              value={fillMode}
              disabled={busy}
              onChange={(e) => setFillMode(e.target.value as TimeTravelFillMode)}
              className="w-full rounded-xl border border-white/10 bg-zinc-800/90 px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-sky-500"
            >
              {FILL_MODES.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>

          {/* Botones de salto temporal */}
          <div className="mb-2.5 grid grid-cols-4 gap-1.5">
            <button
              type="button"
              disabled={!isActive || busy}
              onClick={() => handleTimeTravel(-1)}
              className="flex items-center justify-center gap-1 rounded-xl border border-white/10 bg-white/5 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white/10 disabled:opacity-40"
            >
              <Rewind className="size-3" />
              -1d
            </button>
            <button
              type="button"
              disabled={!isActive || busy}
              onClick={() => handleTimeTravel(1)}
              className="flex items-center justify-center gap-1 rounded-xl border border-white/10 bg-white/5 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white/10 disabled:opacity-40"
            >
              +1d
              <FastForward className="size-3" />
            </button>
            <button
              type="button"
              disabled={!isActive || busy}
              onClick={() => handleTimeTravel(7)}
              className="rounded-xl border border-white/10 bg-white/5 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white/10 disabled:opacity-40"
            >
              +7d
            </button>
            <button
              type="button"
              disabled={!isActive || busy}
              onClick={() => handleTimeTravel(30)}
              className="rounded-xl border border-white/10 bg-white/5 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white/10 disabled:opacity-40"
            >
              +30d
            </button>
          </div>

          {/* Simular día y duelo */}
          <div className="mb-2.5 space-y-1.5 border-t border-white/10 pt-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
              Simular día y duelo
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                disabled={!isActive || busy}
                onClick={() => handleSimulateDay('complete_today', 'Hoy al 100%')}
                className="flex items-center justify-center gap-1 rounded-xl bg-emerald-500/15 py-1.5 text-[11px] font-semibold text-emerald-300 transition hover:bg-emerald-500/25 disabled:opacity-40"
              >
                <CheckCircle2 className="size-3" />
                Hoy 100%
              </button>
              <button
                type="button"
                disabled={!isActive || busy}
                onClick={() => handleSimulateDay('partial_today', 'Hoy al 50%')}
                className="rounded-xl bg-amber-500/15 py-1.5 text-[11px] font-semibold text-amber-300 transition hover:bg-amber-500/25 disabled:opacity-40"
              >
                Hoy 50%
              </button>
              <button
                type="button"
                disabled={!isActive || busy}
                onClick={() => handleSimulateDay('fail_today', 'Hoy fallado')}
                className="rounded-xl bg-rose-500/15 py-1.5 text-[11px] font-semibold text-rose-300 transition hover:bg-rose-500/25 disabled:opacity-40"
              >
                Fallar hoy
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={!isActive || busy}
                onClick={() => handleSimulateDay('miss_yesterday', 'Ayer perdido (reset)')}
                className="flex items-center justify-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 py-1.5 text-[11px] font-semibold text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-40"
              >
                <Flame className="size-3" />
                Perder ayer
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleSimulateDay('resync_squad_yesterday', 'Ayer re-liquidado')}
                className="flex items-center justify-center gap-1 rounded-xl border border-sky-500/30 bg-sky-500/10 py-1.5 text-[11px] font-semibold text-sky-300 transition hover:bg-sky-500/20 disabled:opacity-40"
              >
                <Swords className="size-3" />
                Re-liquidar ayer
              </button>
            </div>
          </div>

          {/* Acciones de ciclo de vida */}
          <div className="space-y-1.5 border-t border-white/10 pt-2.5">
            <button
              type="button"
              disabled={!isActive || busy}
              onClick={handleComplete75}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/25 disabled:opacity-40"
            >
              <Trophy className="size-3.5" />
              Completar 75 días
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={handleResetAccount}
              className={`flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition disabled:opacity-40 ${
                confirmReset
                  ? 'bg-rose-500 text-white hover:bg-rose-600'
                  : 'bg-rose-500/15 text-rose-300 hover:bg-rose-500/25'
              }`}
            >
              <RotateCcw className="size-3.5" />
              {confirmReset ? 'Confirmar reinicio total' : 'Reiniciar cuenta desde cero'}
            </button>
          </div>

          {feedback && (
            <p className="mt-2 text-center text-[11px] text-zinc-400">{feedback}</p>
          )}
        </div>
      )}
    </div>
  );
}
