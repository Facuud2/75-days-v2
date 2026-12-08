'use client';

import { LogOut } from 'lucide-react';
import type { SquadMemberView } from '@/lib/api/squad';
import SquadSheet from './SquadSheet';

type PrivacyKey = keyof SquadMemberView['privacy'];

interface SquadSettingsSheetProps {
  member: SquadMemberView;
  isMutating: boolean;
  confirmLeave: boolean;
  onTogglePrivacy: (key: PrivacyKey) => void;
  onRequestLeave: () => void;
  onCancelLeave: () => void;
  onConfirmLeave: () => void;
  onClose: () => void;
}

const PRIVACY_ITEMS: Array<{ key: PrivacyKey; label: string; description: string }> = [
  {
    key: 'shareWeight',
    label: 'Compartir peso del día',
    description: 'Tu compañero puede ver el peso que registrás.',
  },
  {
    key: 'shareNutritionDetails',
    label: 'Compartir calorías exactas',
    description: 'Además de Dieta OK, ve tus kcal consumidas vs meta.',
  },
  {
    key: 'sharePhotos',
    label: 'Compartir foto diaria',
    description: 'Habilita que vea tu foto de progreso del día.',
  },
];

export default function SquadSettingsSheet({
  member,
  isMutating,
  confirmLeave,
  onTogglePrivacy,
  onRequestLeave,
  onCancelLeave,
  onConfirmLeave,
  onClose,
}: SquadSettingsSheetProps) {
  return (
    <SquadSheet
      title="Privacidad y configuración"
      titleId="squad-settings-title"
      onClose={onClose}
    >
      <p className="pb-1 text-sm text-[var(--text-muted)]">
        Elegí qué datos del día puede ver tu compañero.
      </p>

      <ul className="divide-y divide-[var(--divider)]">
        {PRIVACY_ITEMS.map((item) => {
          const checked = member.privacy[item.key];
          const labelId = `privacy-label-${item.key}`;
          return (
            <li key={item.key}>
              <button
                type="button"
                role="switch"
                aria-checked={checked}
                aria-labelledby={labelId}
                disabled={isMutating}
                onClick={() => onTogglePrivacy(item.key)}
                className="flex min-h-14 w-full items-center justify-between gap-3 py-3 text-left transition-colors active:bg-[var(--surface-raised)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:opacity-60"
              >
                <span className="min-w-0">
                  <span
                    id={labelId}
                    className="block text-sm font-bold text-[var(--text-primary)]"
                  >
                    {item.label}
                  </span>
                  <span className="mt-0.5 block text-xs text-[var(--text-muted)]">
                    {item.description}
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors"
                  style={{
                    backgroundColor: checked ? 'var(--accent-fill)' : 'var(--surface-raised)',
                    borderColor: checked ? 'var(--accent-fill)' : 'var(--border-subtle)',
                  }}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 rounded-full shadow transition-transform duration-150 motion-reduce:transition-none ${
                      checked ? 'translate-x-5' : 'translate-x-0.5'
                    }`}
                    style={{ backgroundColor: '#ffffff' }}
                  />
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="mt-5 border-t border-[var(--divider)] pt-4">
        {!confirmLeave ? (
          <button
            type="button"
            onClick={onRequestLeave}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[var(--status-danger)] text-sm font-bold text-[var(--status-danger)] transition-colors hover:bg-[var(--surface-raised)] active:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <LogOut size={16} aria-hidden="true" />
            Salir del duelo
          </button>
        ) : (
          <div className="space-y-2">
            <p className="text-center text-sm text-[var(--text-muted)]">
              ¿Seguro que querés salir? Tu progreso personal se mantiene intacto.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onCancelLeave}
                className="min-h-11 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] text-sm font-bold text-[var(--text-primary)] transition-colors active:bg-[var(--surface-raised)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isMutating}
                onClick={onConfirmLeave}
                className="min-h-11 rounded-xl bg-[#b91c1c] text-sm font-bold text-[#ffffff] transition-colors hover:bg-[#991b1b] active:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:opacity-60"
              >
                Confirmar salida
              </button>
            </div>
          </div>
        )}
      </div>
    </SquadSheet>
  );
}
