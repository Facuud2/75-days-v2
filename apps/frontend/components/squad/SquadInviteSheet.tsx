'use client';

import { Copy, RefreshCw, Share2 } from 'lucide-react';
import SquadSheet from './SquadSheet';

interface SquadInviteSheetProps {
  code: string;
  isOwner: boolean;
  isMutating: boolean;
  isFull: boolean;
  onCopy: () => void;
  onShare: () => void;
  onRegenerate: () => void;
  onClose: () => void;
}

export default function SquadInviteSheet({
  code,
  isOwner,
  isMutating,
  isFull,
  onCopy,
  onShare,
  onRegenerate,
  onClose,
}: SquadInviteSheetProps) {
  return (
    <SquadSheet title="Invitar al duelo" titleId="squad-invite-title" onClose={onClose}>
      <p className="text-sm text-[var(--text-muted)]">
        {isFull
          ? 'El duelo está completo. Compartí el código si querés armar otro grupo.'
          : 'Compartí este código de 8 caracteres para que tu compañero se sume.'}
      </p>

      <p
        aria-label={`Código de invitación: ${code}`}
        className="select-all break-all py-5 text-center font-mono text-[28px] font-extrabold leading-none tracking-[0.22em] text-[var(--text-primary)]"
      >
        {code}
      </p>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onCopy}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] text-sm font-bold text-[var(--text-primary)] transition-[transform,background-color] duration-150 ease-out hover:bg-[var(--surface-raised)] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <Copy size={16} aria-hidden="true" />
          Copiar
        </button>
        <button
          type="button"
          onClick={onShare}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl text-sm font-bold transition-[transform,opacity] duration-150 ease-out active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          style={{ backgroundColor: 'var(--accent-fill)', color: 'var(--on-accent)' }}
        >
          <Share2 size={16} aria-hidden="true" />
          Compartir
        </button>
      </div>

      {isOwner && (
        <button
          type="button"
          disabled={isMutating}
          onClick={onRegenerate}
          className="mt-2 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl text-xs font-semibold text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)] active:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:opacity-50"
        >
          <RefreshCw size={14} aria-hidden="true" />
          Generar un código nuevo
        </button>
      )}
    </SquadSheet>
  );
}
