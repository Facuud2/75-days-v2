'use client';

import { create } from 'zustand';

import type { ProfileThemeId } from '@/lib/utils/cosmeticsCatalog';
import type { ColorPalette } from './useThemeStore';

interface ThemePreviewState {
  previewPalette: ColorPalette | null;
  /** Scene being previewed on /profile. While set, the equipped scene must not
   *  paint globally or its selectors would override the preview surfaces. */
  previewProfileTheme: ProfileThemeId | null;
  startPreview: (palette: ColorPalette) => void;
  clearPreview: () => void;
  setProfileThemePreview: (theme: ProfileThemeId | null) => void;
}

/** Ephemeral global-theme preview. Deliberately not persisted. */
export const useThemePreviewStore = create<ThemePreviewState>((set) => ({
  previewPalette: null,
  previewProfileTheme: null,
  startPreview: (palette) => set({ previewPalette: palette }),
  clearPreview: () => set({ previewPalette: null }),
  setProfileThemePreview: (theme) => set({ previewProfileTheme: theme }),
}));
