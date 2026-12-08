'use client';

import { Settings2, UserPlus } from 'lucide-react';
import type { SquadLiveStatus } from '@/store/useSquadStore';

interface SquadHeaderProps {
  title: string;
  liveStatus: SquadLiveStatus;
  showActions: boolean;
  onOpenInvite: () => void;
  onOpenSettings: () => void;
}

const LIVE_LABEL: Record<SquadLiveStatus, string> = {
  idle: 'Conectando',
  connecting: 'Conectando',
  live: 'En vivo',
  polling: 'Sincronizando',
  offline: 'Sin conexión',
};

/**
 * One-row header. Title + 8px live dot (role=status) + at most two 40px
 * controls with a 44px hit area.
 */
export default function SquadHeader({
  title,
  liveStatus,
  showActions,
  onOpenInvite,
  onOpenSettings,
}: SquadHeaderProps) {
  const label = LIVE_LABEL[liveStatus];
  const isLive = liveStatus === 'live';

  return (
    <header className="flex min-h-11 items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2">
        <h1 className="truncate text-[22px] font-extrabold leading-tight tracking-tight text-[var(--text-primary)]">
          {title}
        </h1>
        <span role="status" aria-label={label} className="relative flex h-2 w-2 shrink-0">
          {isLive && (
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75 motion-reduce:animate-none" />
          )}
          <span
            aria-hidden="true"
            className={`relative inline-flex h-2 w-2 rounded-full ${
              isLive
                ? 'bg-emerald-500'
                : liveStatus === 'offline'
                  ? 'bg-slate-400'
                  : 'bg-amber-500'
            }`}
          />
        </span>
      </div>

      {showActions && (
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            aria-label="Invitar al duelo"
            onClick={onOpenInvite}
            className="hit-44 inline-flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)] active:bg-[var(--surface-raised)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <UserPlus size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Privacidad y ajustes del duelo"
            onClick={onOpenSettings}
            className="hit-44 inline-flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)] active:bg-[var(--surface-raised)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <Settings2 size={18} aria-hidden="true" />
          </button>
        </div>
      )}
    </header>
  );
}
