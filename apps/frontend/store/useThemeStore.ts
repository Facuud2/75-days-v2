import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import type {
  ExclusiveThemeId,
  ProfileThemeConfig,
  ProfileThemeId,
  ProfileThemePaletteId,
} from '@/lib/utils/cosmeticsCatalog';
import { PROFILE_THEME_PALETTE } from '@/lib/themes/profileThemePalette';

// ─── Appearance (dark / light background) ──────────────────────────────────
export type AppearanceMode = 'dark' | 'light' | 'system';

// ─── Named colour palettes ──────────────────────────────────────────────────
export type ColorPalette =
  | 'pink-neon'
  | 'fitness'
  | 'bamboo-green'
  | ExclusiveThemeId
  | ProfileThemePaletteId;

/**
 * Cómo conviven la paleta elegida en Ajustes y el tema de perfil equipado.
 *
 * - `palette`: la paleta de Ajustes manda en toda la app. El tema de perfil
 *   solo aporta efectos visuales dentro de `/profile` (y `/u/[handle]`).
 * - `theme`: modo estricto. La paleta del tema equipado manda en toda la app
 *   (la escena pinta el `<body>`) y las paletas base quedan bloqueadas.
 */
export type PaletteMode = 'palette' | 'theme';

// Keep ThemeType as an alias so older imports don't break
export type ThemeType = AppearanceMode;

export interface PaletteConfig {
  label: string;
  primary: string;
  secondary: string;
  accent: string;
  gradient?: [string, string];
  preview: string[];
  isExclusive?: boolean;
}

export const PALETTES: Record<
  'pink-neon' | 'fitness' | 'bamboo-green',
  PaletteConfig
> = {
  'pink-neon': {
    label: 'Pink Neon',
    primary: '#f43f5e',
    secondary: '#be123c',
    accent: '#fb7185',
    preview: ['#f43f5e', '#be123c', '#fb7185'],
  },
  fitness: {
    label: 'Fitness',
    primary: '#ff9500',
    secondary: '#34c759',
    accent: '#30d158',
    preview: ['#ff9500', '#34c759', '#30d158'],
  },
  'bamboo-green': {
    label: 'Bamboo Green',
    primary: '#22c55e',
    secondary: '#15803d',
    accent: '#4ade80',
    preview: ['#22c55e', '#15803d', '#4ade80'],
  },
};

// Paletas base ordenadas para renderizar (la default siempre primera).
export const BASE_PALETTE_IDS = ['pink-neon', 'fitness', 'bamboo-green'] as const;


export const EXCLUSIVE_PALETTES: Record<ExclusiveThemeId, PaletteConfig> = {
  'track-sunset': {
    label: 'Atardecer de Pista',
    primary: '#ea580c',
    secondary: '#b45309',
    accent: '#fb923c',
    gradient: ['#ea580c', '#f59e0b'],
    preview: ['#ea580c', '#f59e0b', '#fb7185'],
    isExclusive: true,
  },
  'cyber-pulse': {
    label: 'Ciber-Pulso',
    primary: '#a855f7',
    secondary: '#7e22ce',
    accent: '#e879f9',
    gradient: ['#a855f7', '#ec4899'],
    preview: ['#a855f7', '#ec4899', '#38bdf8'],
    isExclusive: true,
  },
  aurora: {
    label: 'Aurora Boreal',
    primary: '#10b981',
    secondary: '#047857',
    accent: '#22d3ee',
    gradient: ['#10b981', '#06b6d4'],
    preview: ['#10b981', '#06b6d4', '#34d399'],
    isExclusive: true,
  },
  'obsidian-gold': {
    label: 'Obsidiana & Oro',
    primary: '#f59e0b',
    secondary: '#b45309',
    accent: '#fde047',
    gradient: ['#f59e0b', '#fde047'],
    preview: ['#f59e0b', '#fde047', '#1c1917'],
    isExclusive: true,
  },
  'prism-holo': {
    label: 'Prisma Holográfico',
    primary: '#38bdf8',
    secondary: '#7c3aed',
    accent: '#f472b6',
    gradient: ['#38bdf8', '#f472b6'],
    preview: ['#38bdf8', '#c084fc', '#f472b6'],
    isExclusive: true,
  },
};

export const PROFILE_THEME_PALETTES: Record<ProfileThemePaletteId, PaletteConfig> = {
  'vice-sunset': {
    label: 'Vice Sunset',
    primary: '#ec4899',
    secondary: '#fb923c',
    accent: '#67e8f9',
    gradient: ['#ec4899', '#fb923c'],
    preview: ['#ec4899', '#fb923c', '#67e8f9'],
    isExclusive: true,
  },
  'synthwave-grid': {
    label: 'Synthwave Grid',
    primary: '#d946ef',
    secondary: '#22d3ee',
    accent: '#10b981',
    gradient: ['#d946ef', '#22d3ee'],
    preview: ['#d946ef', '#22d3ee', '#10b981'],
    isExclusive: true,
  },
  'obsidian-tribal': {
    label: 'Obsidian Tribal',
    primary: '#e11d48',
    secondary: '#f4f4f5',
    accent: '#a1a1aa',
    gradient: ['#e11d48', '#fb7185'],
    preview: ['#e11d48', '#f4f4f5', '#a1a1aa'],
    isExclusive: true,
  },
  'neotokyo-kitsune': {
    label: 'Neo-Tokyo Kitsune',
    primary: '#f43f5e',
    secondary: '#22d3ee',
    accent: '#e879f9',
    gradient: ['#f43f5e', '#22d3ee'],
    preview: ['#f43f5e', '#22d3ee', '#e879f9'],
    isExclusive: true,
  },
  'candlelit-occult': {
    label: 'Candlelit Occult',
    primary: '#991b1b',
    secondary: '#d6cfc2',
    accent: '#dc2626',
    gradient: ['#991b1b', '#dc2626'],
    preview: ['#991b1b', '#d6cfc2', '#dc2626'],
    isExclusive: true,
  },
  'chromatic-glitch': {
    label: 'Chromatic Glitch',
    primary: '#22c55e',
    secondary: '#ec4899',
    accent: '#e4e4e7',
    gradient: ['#22c55e', '#ec4899'],
    preview: ['#22c55e', '#ec4899', '#e4e4e7'],
    isExclusive: true,
  },
};

export function getPaletteConfig(palette: ColorPalette): PaletteConfig | null {
  if (palette in PALETTES) {
    return PALETTES[palette as keyof typeof PALETTES];
  }
  if (palette in EXCLUSIVE_PALETTES) {
    return EXCLUSIVE_PALETTES[palette as ExclusiveThemeId];
  }
  if (palette in PROFILE_THEME_PALETTES) {
    return PROFILE_THEME_PALETTES[palette as ProfileThemePaletteId];
  }
  return PALETTES['pink-neon'];
}

/**
 * Paleta que debe pintarse realmente según el modo activo.
 *
 * En modo `theme` (estricto) el tema equipado manda: si hay un `profileTheme`
 * equipado se usa su paleta propia; si no, si `colorPalette` es una
 * paleta exclusiva se mantiene; si no, cae a la paleta elegida en Ajustes.
 */
export function getEffectivePalette(
  colorPalette: ColorPalette,
  paletteMode: PaletteMode,
  profileTheme?: ProfileThemeId,
): ColorPalette {
  if (paletteMode === 'theme') {
    if (profileTheme && profileTheme !== 'none') {
      return (
        PROFILE_THEME_PALETTE[profileTheme as ProfileThemePaletteId] ??
        (profileTheme as ColorPalette)
      );
    }
    if (colorPalette in EXCLUSIVE_PALETTES || colorPalette in PROFILE_THEME_PALETTES) {
      return colorPalette;
    }
  }
  return colorPalette;
}

export function isStrictThemeMode(paletteMode: PaletteMode): boolean {
  return paletteMode === 'theme';
}

export function isProfileThemePalette(
  palette: ColorPalette,
): palette is ProfileThemePaletteId {
  return palette in PROFILE_THEME_PALETTES;
}

export function resolveClassicFallbackPalette(
  currentPalette: ColorPalette,
  lastNonThemePalette?: ColorPalette | null,
): ColorPalette {
  if (lastNonThemePalette && !(lastNonThemePalette in PROFILE_THEME_PALETTES)) {
    return lastNonThemePalette;
  }
  if (!(currentPalette in PROFILE_THEME_PALETTES)) {
    return currentPalette;
  }
  return 'pink-neon';
}

interface ThemeState {
  /** dark / light / system */
  appearance: AppearanceMode;
  /** named colour palette */
  colorPalette: ColorPalette;
  /** Última paleta no-tema (base o exclusiva) para restaurar al salir de modo tema. */
  lastNonThemePalette: ColorPalette;
  /** Precedencia entre la paleta elegida y el tema equipado. */
  paletteMode: PaletteMode;
  /** Steam-style profile scene currently equipped (drives the global design). */
  profileTheme: ProfileThemeId;
  /** User-tuned intensity values for the equipped profile scene. */
  profileThemeConfig: ProfileThemeConfig | null;
  setAppearance: (mode: AppearanceMode) => void;
  setColorPalette: (palette: ColorPalette) => void;
  setPaletteMode: (mode: PaletteMode) => void;
  setProfileTheme: (
    theme: ProfileThemeId,
    config?: ProfileThemeConfig | null,
  ) => void;
  resetTheme: () => void;

  // ── legacy compat ─────────────────────────────────────────────────────────
  /** @deprecated use appearance instead */
  theme: AppearanceMode;
  /** @deprecated use setAppearance instead */
  setTheme: (theme: AppearanceMode) => void;
  customColors: { primary: string; secondary: string; accent: string };
  setCustomColors: (colors: Partial<{ primary: string; secondary: string; accent: string }>) => void;
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set, get) => ({
      appearance: 'dark',
      colorPalette: 'pink-neon',
      lastNonThemePalette: 'pink-neon',
      paletteMode: 'palette',
      profileTheme: 'none',
      profileThemeConfig: null,

      setAppearance: (mode) => set({ appearance: mode, theme: mode }),
      setColorPalette: (palette) =>
        set((state) => ({
          colorPalette: palette,
          lastNonThemePalette:
            palette in PROFILE_THEME_PALETTES ? state.lastNonThemePalette : palette,
        })),
      setPaletteMode: (mode) => set({ paletteMode: mode }),
      setProfileTheme: (theme, config = null) =>
        set({
          profileTheme: theme,
          profileThemeConfig: theme === 'none' ? null : config,
        }),
      resetTheme: () =>
        set({
          colorPalette: 'pink-neon',
          lastNonThemePalette: 'pink-neon',
          paletteMode: 'palette',
          profileTheme: 'none',
          profileThemeConfig: null,
          customColors: { primary: '#f43f5e', secondary: '#be123c', accent: '#fb7185' },
        }),

      // ── legacy compat ──────────────────────────────────────────────────────
      theme: 'dark',
      setTheme: (t) => set({ theme: t, appearance: t }),
      customColors: { primary: '#f43f5e', secondary: '#be123c', accent: '#fb7185' },
      setCustomColors: (colors) =>
        set((state) => ({ customColors: { ...state.customColors, ...colors } })),
    }),
    {
      name: 'theme-storage',
      version: 7,
      migrate: (persistedState, version) => {
        const state = persistedState as ThemeState & { customPalette?: unknown };
        // Soft Blue Neon was replaced by Fitness. Keep existing users on the
        // new palette instead of leaving them with an unsupported data attr.
        if (state.colorPalette === ('soft-blue' as ColorPalette)) {
          return { ...state, colorPalette: 'fitness', lastNonThemePalette: 'fitness' };
        }
        // The free-form "custom" palette was removed; everyone falls back to
        // the default palette so no stale `data-palette="custom"` survives.
        if (state.colorPalette === ('custom' as ColorPalette)) {
          return { ...state, colorPalette: 'pink-neon', lastNonThemePalette: 'pink-neon' };
        }
        const profileTheme = state.profileTheme ?? 'none';
        let colorPalette = state.colorPalette;
        // v6 gives each profile theme its own dedicated palette ID. Migrate
        // users who previously adopted the legacy shoehorned exclusive palette
        // (e.g. vice-sunset -> track-sunset) to their theme's real palette.
        if (version < 6 && profileTheme !== 'none') {
          const legacyMapped: Record<ProfileThemePaletteId, ExclusiveThemeId> = {
            'synthwave-grid': 'cyber-pulse',
            'obsidian-tribal': 'obsidian-gold',
            'neotokyo-kitsune': 'cyber-pulse',
            'candlelit-occult': 'track-sunset',
            'vice-sunset': 'track-sunset',
            'chromatic-glitch': 'prism-holo',
          };
          if (colorPalette === legacyMapped[profileTheme as ProfileThemePaletteId]) {
            colorPalette = profileTheme as ColorPalette;
          }
        }
        // v4 adds the equipped profile scene. Older payloads simply start
        // neutral until Layout reconciles the server copy.
        // v5 adds `paletteMode`: default to `palette` so the equipped scene no
        // longer overrides the user's colour choice after visiting /profile.
        // v7 adds `lastNonThemePalette` so leaving strict theme mode restores
        // the user's previous base or exclusive palette.
        return {
          ...state,
          colorPalette,
          lastNonThemePalette:
            state.lastNonThemePalette && !(state.lastNonThemePalette in PROFILE_THEME_PALETTES)
              ? state.lastNonThemePalette
              : !(colorPalette in PROFILE_THEME_PALETTES)
                ? colorPalette
                : 'pink-neon',
          paletteMode: state.paletteMode ?? 'palette',
          profileTheme,
          profileThemeConfig: state.profileThemeConfig ?? null,
        };
      },
    }
  )
);
