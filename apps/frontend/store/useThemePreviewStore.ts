'use client';

import { create } from 'zustand';

import type { ProfileThemeConfig, ProfileThemeId } from '@/lib/utils/cosmeticsCatalog';
import { PROFILE_THEME_PALETTE } from '@/lib/themes/profileThemePalette';
import type { ColorPalette } from './useThemeStore';

interface ThemePreviewState {
  previewPalette: ColorPalette | null;
  /** Scene being previewed across routes. While set on `/profile`, the local
   *  ProfileThemeShell renders it; on other routes AppThemeSync takes over. */
  previewProfileTheme: ProfileThemeId | null;
  previewProfileThemeConfig: ProfileThemeConfig | null;
  /** One-shot tab to reopen when returning to `/profile` from GlobalThemePreviewBar. */
  pendingCustomizeTab: string | null;
  startPreview: (palette: ColorPalette) => void;
  clearPreview: () => void;
  setProfileThemePreview: (
    theme: ProfileThemeId | null,
    config?: ProfileThemeConfig | null,
  ) => void;
  clearProfileThemePreview: () => void;
  requestOpenCustomizeTab: (tab: string) => void;
  consumePendingCustomizeTab: () => string | null;
}

/** Ephemeral global-theme preview. Deliberately not persisted. */
export const useThemePreviewStore = create<ThemePreviewState>((set, get) => ({
  previewPalette: null,
  previewProfileTheme: null,
  previewProfileThemeConfig: null,
  pendingCustomizeTab: null,
  startPreview: (palette) =>
    set({
      previewPalette: palette,
      previewProfileTheme: null,
      previewProfileThemeConfig: null,
    }),
  clearPreview: () =>
    set({
      previewPalette: null,
      previewProfileTheme: null,
      previewProfileThemeConfig: null,
    }),
  setProfileThemePreview: (theme, config = null) => {
    if (!theme || theme === 'none') {
      set((state) => ({
        previewProfileTheme: null,
        previewProfileThemeConfig: null,
        previewPalette: state.previewProfileTheme ? null : state.previewPalette,
      }));
      return;
    }
    const mappedPalette =
      PROFILE_THEME_PALETTE[theme as Exclude<ProfileThemeId, 'none'>] ?? null;
    set((state) => ({
      previewProfileTheme: theme,
      previewProfileThemeConfig: config,
      previewPalette: mappedPalette ?? state.previewPalette,
    }));
  },
  clearProfileThemePreview: () =>
    set((state) => ({
      previewProfileTheme: null,
      previewProfileThemeConfig: null,
      previewPalette: state.previewProfileTheme ? null : state.previewPalette,
    })),
  requestOpenCustomizeTab: (tab) => set({ pendingCustomizeTab: tab }),
  consumePendingCustomizeTab: () => {
    const tab = get().pendingCustomizeTab;
    if (tab !== null) {
      set({ pendingCustomizeTab: null });
    }
    return tab;
  },
}));
