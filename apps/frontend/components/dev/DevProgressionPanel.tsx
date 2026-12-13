'use client';

import { useEffect, useState } from 'react';
import { Loader2, Minus, Plus, Sparkles, Star, X } from 'lucide-react';
import {
  devService,
  type AdjustProgressionPayload,
  type DevProgressionState,
} from '@/lib/api/dev';

const MAX_VALUE = 1_000_000;

const POINT_PRESETS = [
  { label: '0', value: 0 },
  { label: '500', value: 500 },
  { label: '1.5k', value: 1500 },
  { label: '5k', value: 5000 },
] as const;

const XP_PRESETS = [
  { label: '+500', value: 500 },
  { label: '+2k', value: 2000 },
  { label: '+10k', value: 10000 },
] as const;

type Props = {
  onUpdated?: () => Promise<void> | void;
  onClose?: () => void;
  visible?: boolean;
  showNotifications?: boolean;
};

function parseNonNegativeInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < 0) return null;
  return Math.min(MAX_VALUE, parsed);
}

export default function DevProgressionPanel({
  onUpdated,
  onClose,
  visible = true,
  showNotifications = true,
}: Props) {
  const [pointsInput, setPointsInput] = useState('1500');
  const [xpInput, setXpInput] = useState('1000');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<DevProgressionState | null>(null);

  useEffect(() => {
    if (!visible || !onClose) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [visible, onClose]);

  if (process.env.NODE_ENV !== 'development' || !visible) return null;

  const isBusy = busyKey !== null;

  const applyProgression = async (
    key: string,
    payload: AdjustProgressionPayload,
    successMessage: string
  ) => {
    setBusyKey(key);
    setFeedback(null);
    try {
      const next = await devService.adjustProgression(payload);
      setSnapshot(next);
      await onUpdated?.();
      if (showNotifications) {
        setFeedback(successMessage);
      }
    } catch (error: any) {
      setFeedback(error?.message || 'No se pudo actualizar la progresión');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSetPoints = (value?: number) => {
    const target = value ?? parseNonNegativeInt(pointsInput);
    if (target === null) {
      setFeedback('Ingresá un número entero válido (≥ 0) para puntos.');
      return;
    }
    setPointsInput(String(target));
    void applyProgression(
      value !== undefined ? `pts-preset-${target}` : 'pts-set',
      { setCosmeticPoints: target },
      `Puntos fijados en ${target.toLocaleString('es-AR')}`
    );
  };

  const handleXpAction = (mode: 'add' | 'sub' | 'set', presetValue?: number) => {
    const amount = presetValue ?? parseNonNegativeInt(xpInput);
    if (amount === null || (mode !== 'set' && amount === 0)) {
      setFeedback('Ingresá una cantidad entera válida para experiencia.');
      return;
    }

    if (mode === 'set') {
      setXpInput(String(amount));
      void applyProgression(
        'xp-set',
        { setExperience: amount },
        `Experiencia fijada en ${amount.toLocaleString('es-AR')} XP`
      );
      return;
    }

    const delta = mode === 'add' ? amount : -amount;
    void applyProgression(
      presetValue !== undefined ? `xp-preset-${presetValue}` : `xp-${mode}`,
      { experience: delta },
      `${delta > 0 ? '+' : ''}${delta.toLocaleString('es-AR')} XP aplicados`
    );
  };

  return (
    <div
      role="region"
      aria-label="Debug de progresión"
      className="
        absolute bottom-[calc(100%+0.5rem)] left-1/2 z-[65] w-80 max-w-[calc(100vw-1.5rem)] -translate-x-1/2
        origin-bottom rounded-2xl border border-white/10 bg-neutral-900/95 p-3.5 shadow-2xl backdrop-blur
        animate-in fade-in-0 zoom-in-95 slide-in-from-bottom-2 duration-200 ease-out
      "
    >
      {/* Header */}
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
            dev · progresión
          </p>
          {snapshot && (
            <span className="rounded-full bg-white/5 px-2 py-0.5 text-[11px] font-medium text-zinc-300 tabular-nums">
              Nv. {snapshot.level}
            </span>
          )}
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar panel de progresión"
            className="flex size-6 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-white/10 hover:text-white"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>

      <div className="space-y-2.5">
        {/* Puntos cosméticos (valor concreto) */}
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
              <Star className="size-3.5 text-amber-400" />
              Puntos
            </span>
            <span className="text-[10px] text-zinc-400 tabular-nums">
              {snapshot ? `${snapshot.cosmeticPoints.toLocaleString('es-AR')} pts` : 'Valor concreto'}
            </span>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSetPoints();
            }}
            className="flex items-center gap-1.5"
          >
            <input
              type="number"
              min={0}
              max={MAX_VALUE}
              step={1}
              inputMode="numeric"
              disabled={isBusy}
              value={pointsInput}
              onChange={(e) => setPointsInput(e.target.value)}
              placeholder="Ej: 1500"
              aria-label="Valor concreto de puntos"
              className="w-full min-w-0 rounded-xl border border-white/10 bg-zinc-800/90 px-2.5 py-1.5 text-xs text-zinc-100 tabular-nums outline-none transition placeholder:text-zinc-500 focus:border-amber-400/70 disabled:opacity-40"
            />
            <button
              type="submit"
              disabled={isBusy}
              className="flex shrink-0 items-center justify-center gap-1 rounded-xl bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-300 transition hover:bg-amber-500/30 disabled:opacity-40"
            >
              {busyKey === 'pts-set' && <Loader2 className="size-3 animate-spin" />}
              Fijar
            </button>
          </form>

          <div className="mt-2 grid grid-cols-4 gap-1">
            {POINT_PRESETS.map((preset) => (
              <button
                key={preset.value}
                type="button"
                disabled={isBusy}
                onClick={() => handleSetPoints(preset.value)}
                className="flex items-center justify-center rounded-lg border border-white/5 bg-white/[0.04] py-1 text-[11px] font-medium text-zinc-300 tabular-nums transition hover:bg-white/10 hover:text-white disabled:opacity-40"
              >
                {busyKey === `pts-preset-${preset.value}` ? (
                  <Loader2 className="size-3 animate-spin" />
                ) : (
                  preset.label
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Experiencia (cantidad editable + presets) */}
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
              <Sparkles className="size-3.5 text-violet-400" />
              Experiencia
            </span>
            <span className="text-[10px] text-zinc-400 tabular-nums">
              {snapshot ? `${snapshot.totalXp.toLocaleString('es-AR')} XP` : 'Agregar o fijar'}
            </span>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleXpAction('add');
            }}
            className="space-y-1.5"
          >
            <input
              type="number"
              min={0}
              max={MAX_VALUE}
              step={1}
              inputMode="numeric"
              disabled={isBusy}
              value={xpInput}
              onChange={(e) => setXpInput(e.target.value)}
              placeholder="Cantidad de XP (ej. 1000)"
              aria-label="Cantidad de experiencia"
              className="w-full rounded-xl border border-white/10 bg-zinc-800/90 px-2.5 py-1.5 text-xs text-zinc-100 tabular-nums outline-none transition placeholder:text-zinc-500 focus:border-violet-400/70 disabled:opacity-40"
            />

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleXpAction('sub')}
                className="flex items-center justify-center gap-1 rounded-xl bg-rose-500/15 py-1.5 text-[11px] font-semibold text-rose-300 transition hover:bg-rose-500/25 disabled:opacity-40"
              >
                {busyKey === 'xp-sub' ? (
                  <Loader2 className="size-3 animate-spin" />
                ) : (
                  <Minus className="size-3" />
                )}
                Restar
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="flex items-center justify-center gap-1 rounded-xl bg-violet-500/25 py-1.5 text-[11px] font-semibold text-violet-200 transition hover:bg-violet-500/35 disabled:opacity-40"
              >
                {busyKey === 'xp-add' ? (
                  <Loader2 className="size-3 animate-spin" />
                ) : (
                  <Plus className="size-3" />
                )}
                Agregar
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleXpAction('set')}
                className="flex items-center justify-center gap-1 rounded-xl border border-white/10 bg-white/5 py-1.5 text-[11px] font-semibold text-zinc-200 transition hover:bg-white/10 disabled:opacity-40"
              >
                {busyKey === 'xp-set' && <Loader2 className="size-3 animate-spin" />}
                Fijar
              </button>
            </div>
          </form>

          <div className="mt-2 grid grid-cols-3 gap-1">
            {XP_PRESETS.map((preset) => (
              <button
                key={preset.value}
                type="button"
                disabled={isBusy}
                onClick={() => handleXpAction('add', preset.value)}
                className="flex items-center justify-center rounded-lg border border-white/5 bg-white/[0.04] py-1 text-[11px] font-medium text-zinc-300 tabular-nums transition hover:bg-white/10 hover:text-white disabled:opacity-40"
              >
                {busyKey === `xp-preset-${preset.value}` ? (
                  <Loader2 className="size-3 animate-spin" />
                ) : (
                  preset.label
                )}
              </button>
            ))}
          </div>
        </div>
      </div>

      {feedback && (
        <p className="mt-2.5 text-center text-[11px] text-zinc-400 tabular-nums">{feedback}</p>
      )}
    </div>
  );
}
