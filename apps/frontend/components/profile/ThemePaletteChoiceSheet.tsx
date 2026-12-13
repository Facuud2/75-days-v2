'use client';

import { Check, Palette } from 'lucide-react';
import BottomSheet from './BottomSheet';
import { getProfileThemePalettePreview } from '@/lib/themes/profileThemePalette';
import { getIncludedGlobalThemeForProfileTheme } from '@/lib/utils/cosmeticsCatalog';
import { PROFILE_THEME_PALETTES } from '@/store/useThemeStore';

interface ThemePaletteChoiceSheetProps {
  open: boolean;
  onClose: () => void;
  themeId: string | null;
  themeName: string;
  busy?: boolean;
  onChoose: (choice: 'adopt' | 'keep') => void;
}

export default function ThemePaletteChoiceSheet({
  open,
  onClose,
  themeId,
  themeName,
  busy = false,
  onChoose,
}: ThemePaletteChoiceSheetProps) {
  const includedPaletteId = getIncludedGlobalThemeForProfileTheme(themeId);
  const includedPaletteLabel = includedPaletteId
    ? PROFILE_THEME_PALETTES[includedPaletteId]?.label
    : null;
  const previewColors = themeId ? getProfileThemePalettePreview(themeId) : [];

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="¿Qué paleta usamos?"
      description={
        themeId
          ? `Vas a equipar ${themeName}. Elegí si querés mantener tu paleta de colores actual o cambiarla con los colores del tema.`
          : undefined
      }
    >
      {themeId ? (
        <div className="space-y-3 pb-2">
          <div
            className="flex items-center gap-3 rounded-xl border p-3"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--surface-inset)',
            }}
          >
            <div className="flex gap-1.5" aria-hidden="true">
              {previewColors.map((color, i) => (
                <span
                  key={i}
                  className="h-6 w-6 rounded-full border border-black/15 dark:border-white/15"
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
            <div className="min-w-0">
              <p
                className="truncate text-sm font-semibold"
                style={{ color: 'var(--text-primary)' }}
              >
                {includedPaletteLabel
                  ? `Paleta ${includedPaletteLabel}`
                  : `Paleta de ${themeName}`}
              </p>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Colores incluidos con {themeName}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => onChoose('adopt')}
            className="flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors hover:opacity-90 disabled:opacity-50"
            style={{
              borderColor: 'var(--accent-fill)',
              backgroundColor: 'var(--surface-card)',
            }}
          >
            <span>
              <span
                className="block text-sm font-semibold"
                style={{ color: 'var(--text-primary)' }}
              >
                Usar la paleta del tema
              </span>
              <span className="block text-xs" style={{ color: 'var(--text-muted)' }}>
                La app toma los colores de {themeName}
              </span>
            </span>
            <Check size={18} style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => onChoose('keep')}
            className="flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors hover:opacity-90 disabled:opacity-50"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--surface-card)',
            }}
          >
            <span>
              <span
                className="block text-sm font-semibold"
                style={{ color: 'var(--text-primary)' }}
              >
                Mantener mi paleta actual
              </span>
              <span className="block text-xs" style={{ color: 'var(--text-muted)' }}>
                El tema aporta solo texturas y atmósfera
              </span>
            </span>
            <Palette size={18} style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </BottomSheet>
  );
}
