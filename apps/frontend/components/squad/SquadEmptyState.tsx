'use client';

import { Swords, UserPlus } from 'lucide-react';

interface SquadEmptyStateProps {
  name: string;
  inviteCode: string;
  isMutating: boolean;
  onNameChange: (value: string) => void;
  onInviteChange: (value: string) => void;
  onCreate: (event: React.FormEvent) => void;
  onJoin: (event: React.FormEvent) => void;
}

/**
 * No-squad state: one primary card to create a duel, and a flat secondary
 * "join with code" section below an "o" divider.
 */
export default function SquadEmptyState({
  name,
  inviteCode,
  isMutating,
  onNameChange,
  onInviteChange,
  onCreate,
  onJoin,
}: SquadEmptyStateProps) {
  return (
    <div className="space-y-6">
      <form
        onSubmit={onCreate}
        className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4"
      >
        <div className="flex items-start gap-3">
          <Swords
            size={22}
            aria-hidden="true"
            className="mt-0.5 shrink-0 text-[var(--accent-text)]"
          />
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)]">Creá un duelo 1v1</h2>
            <p className="mt-0.5 text-sm text-[var(--text-muted)]">
              Generá un código único para competir día a día con un compañero.
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="squad-name-input"
            className="block text-xs font-semibold text-[var(--text-muted)]"
          >
            Nombre del duelo (opcional)
          </label>
          <input
            id="squad-name-input"
            type="text"
            maxLength={60}
            value={name}
            onChange={(event) => onNameChange(event.target.value)}
            placeholder="Ej: Duelo de Diciembre"
            enterKeyHint="done"
            className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3.5 py-2 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] sm:text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={isMutating}
          className="inline-flex min-h-11 w-full items-center justify-center rounded-xl text-sm font-bold transition-[transform,opacity] duration-150 ease-out active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:opacity-60"
          style={{ backgroundColor: 'var(--accent-fill)', color: 'var(--on-accent)' }}
        >
          {isMutating ? 'Creando...' : 'Crear duelo y obtener código'}
        </button>
      </form>

      <div className="flex items-center gap-3" aria-hidden="true">
        <span className="h-px flex-1 bg-[var(--divider)]" />
        <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          o
        </span>
        <span className="h-px flex-1 bg-[var(--divider)]" />
      </div>

      <form onSubmit={onJoin} className="space-y-4">
        <div className="flex items-start gap-3">
          <UserPlus
            size={22}
            aria-hidden="true"
            className="mt-0.5 shrink-0 text-[var(--text-muted)]"
          />
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              Uníte con un código
            </h2>
            <p className="mt-0.5 text-sm text-[var(--text-muted)]">
              Pegá el código de 8 caracteres que te compartió tu compañero.
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="squad-invite-input"
            className="block text-xs font-semibold text-[var(--text-muted)]"
          >
            Código de invitación
          </label>
          <input
            id="squad-invite-input"
            type="text"
            maxLength={16}
            value={inviteCode}
            onChange={(event) => onInviteChange(event.target.value.toUpperCase())}
            placeholder="Ej: K7M9P2XQ"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            autoComplete="off"
            enterKeyHint="go"
            className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3.5 py-2 font-mono text-base uppercase tracking-widest text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] sm:text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={isMutating || inviteCode.trim().length < 4}
          className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-raised)] text-sm font-bold text-[var(--text-primary)] transition-[transform,background-color] duration-150 ease-out hover:bg-[var(--surface-inset)] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:opacity-50"
        >
          {isMutating ? 'Uniéndome...' : 'Unirme al duelo'}
        </button>
      </form>
    </div>
  );
}
