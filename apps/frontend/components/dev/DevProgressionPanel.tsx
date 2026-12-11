'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader2, Minus, Plus, Sparkles, Star } from 'lucide-react';
import { devService } from '@/lib/api/dev';

const STEP = 100;

type Props = {
  onUpdated?: () => Promise<void> | void;
  visible?: boolean;
  showNotifications?: boolean;
};

export default function DevProgressionPanel({ onUpdated, visible = true, showNotifications = true }: Props) {
  const [busy, setBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [showNotif, setShowNotif] = useState<boolean>(showNotifications);

  if (process.env.NODE_ENV !== 'development' || !visible) return null;

  const adjust = async (kind: 'points' | 'experience', amount: number) => {
    const key = `${kind}-${amount}`;
    setBusy(key);
    setFeedback(null);
    try {
      await devService.adjustProgression(kind === 'points' ? amount : 0, kind === 'experience' ? amount : 0);
      await onUpdated?.();
      setFeedback(`${kind === 'points' ? 'Puntos' : 'Experiencia'} ${amount > 0 ? 'actualizados' : 'reducidos'}`);
    } catch (error: any) {
      setFeedback(error?.message || 'No se pudo actualizar la progresión');
    } finally {
      setBusy(null);
    }
  };

  const control = (kind: 'points' | 'experience', label: string, Icon: typeof Star) => (
    <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
      <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-white/80">
        <Icon className="size-3.5 text-violet-300" />
        {label}
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {[-STEP, STEP].map((amount) => {
          const key = `${kind}-${amount}`;
          const isBusy = busy === key;
          return (
            <button key={amount} type="button" disabled={busy !== null} onClick={() => adjust(kind, amount)} className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-bold transition disabled:opacity-40 ${amount > 0 ? 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25' : 'bg-rose-500/15 text-rose-300 hover:bg-rose-500/25'}`}>
              {isBusy ? <Loader2 className="size-3 animate-spin" /> : amount > 0 ? <Plus className="size-3" /> : <Minus className="size-3" />}
              {amount > 0 ? `+${amount}` : amount}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="max-w-[18rem] w-full rounded-2xl border border-violet-300/20 bg-slate-950/95 p-3 shadow-2xl shadow-violet-950/30 backdrop-blur-xl">
      {/* Header con toggle de notificaciones */}
      <div className="flex items-center justify-between mb-3">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.16em] text-violet-300">Debug progression</p>
          <p className="text-[11px] text-white/50">Solo visible en desarrollo</p>
        </div>
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={showNotif}
            onChange={(e) => setShowNotif(e.target.checked)}
            className="w-4 h-4 rounded bg-slate-800 border border-violet-500/30 text-violet-300 focus:ring-violet-500"
          />
          <span className="text-[10px] text-white/80">Notificaciones</span>
        </label>
      </div>

      {busy ? (
        <div className="mb-2">
          <Loader2 className="size-4 animate-spin text-violet-300" />
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2">
        {control('points', 'Puntos', Star)}
        {control('experience', 'Experiencia', Sparkles)}
      </div>

      {/* Feedback condicional según el toggle de notificaciones */}
      {showNotif && feedback && <p className="mt-2 text-center text-[10px] text-white/55">{feedback}</p>}
    </div>
  );
}
