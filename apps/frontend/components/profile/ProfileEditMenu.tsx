'use client';

import { ChevronRight, Globe, Image as ImageIcon, Palette, PanelTop, Quote, Sparkles, UserRound } from 'lucide-react';
import BottomSheet from './BottomSheet';
import type { ProfileEditMode } from '@/components/EditProfileSheet';
import type { CustomizeTab } from './CustomizeProfileSheet';

interface ProfileEditMenuProps {
  open: boolean;
  onClose: () => void;
  onSelect: (mode: ProfileEditMode) => void;
  onOpenCustomize?: (tab?: CustomizeTab) => void;
  onOpenColors?: () => void;
  onOpenPublicProfile?: () => void;
}

const OPTIONS: { mode: ProfileEditMode; label: string; icon: typeof UserRound }[] = [
  { mode: 'name', label: 'Nombre', icon: UserRound },
  { mode: 'avatar', label: 'Foto de perfil', icon: ImageIcon },
  { mode: 'quote', label: 'Frase de perfil', icon: Quote },
  { mode: 'banner', label: 'Portada', icon: PanelTop },
];

export default function ProfileEditMenu({
  open,
  onClose,
  onSelect,
  onOpenCustomize,
  onOpenColors,
  onOpenPublicProfile,
}: ProfileEditMenuProps) {
  return (
    <BottomSheet open={open} onClose={onClose} title="Editar perfil" description="Elige qué quieres cambiar.">
      <ul className="space-y-1">
        {onOpenCustomize ? (
          <li>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCustomize();
              }}
              className="pv2-row pv2-row--interactive -mx-2"
            >
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                style={{ backgroundColor: 'color-mix(in srgb, var(--accent-fill) 16%, var(--surface-inset))', color: 'var(--accent-text)' }}
                aria-hidden="true"
              >
                <Sparkles size={20} strokeWidth={1.6} />
              </span>
              <span className="min-w-0 flex-1 text-sm font-semibold" style={{ color: 'var(--accent-text)' }}>
                Personalizar y Tienda
              </span>
              <ChevronRight size={16} strokeWidth={1.5} className="shrink-0" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
            </button>
          </li>
        ) : null}
        {onOpenColors ? (
          <li>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenColors();
              }}
              className="pv2-row pv2-row--interactive -mx-2"
            >
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                style={{ backgroundColor: 'var(--surface-inset)', color: 'var(--accent-text)' }}
                aria-hidden="true"
              >
                <Palette size={20} strokeWidth={1.5} />
              </span>
              <span className="min-w-0 flex-1 text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                Paleta de colores
              </span>
              <ChevronRight size={16} strokeWidth={1.5} className="shrink-0" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
            </button>
          </li>
        ) : null}
        {OPTIONS.map((option) => {
          const Icon = option.icon;
          return (
            <li key={option.mode}>
              <button
                type="button"
                onClick={() => onSelect(option.mode)}
                className="pv2-row pv2-row--interactive -mx-2"
              >
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                  style={{ backgroundColor: 'var(--surface-inset)', color: 'var(--accent-text)' }}
                  aria-hidden="true"
                >
                  <Icon size={20} strokeWidth={1.5} />
                </span>
                <span className="min-w-0 flex-1 text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                  {option.label}
                </span>
                <ChevronRight size={16} strokeWidth={1.5} className="shrink-0" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
              </button>
            </li>
          );
        })}
        {onOpenPublicProfile ? (
          <li>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPublicProfile();
              }}
              className="pv2-row pv2-row--interactive -mx-2"
            >
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                style={{ backgroundColor: 'var(--surface-inset)', color: 'var(--accent-text)' }}
                aria-hidden="true"
              >
                <Globe size={20} strokeWidth={1.5} />
              </span>
              <span className="min-w-0 flex-1 text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                Link público (/u/...)
              </span>
              <ChevronRight size={16} strokeWidth={1.5} className="shrink-0" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
            </button>
          </li>
        ) : null}
      </ul>
    </BottomSheet>
  );
}
