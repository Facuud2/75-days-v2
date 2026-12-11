import { PROFILE_THEME_BY_ID } from './profileThemes';
import type { ProfileThemeId } from '@/lib/utils/cosmeticsCatalog';
import type { ColorPalette, PaletteConfig } from '@/store/useThemeStore';

/**
 * A profile scene has its own colours but is not an exclusive *global* theme,
 * so it has no entry in `EXCLUSIVE_PALETTES`. This map gives each scene a
 * representative global palette so that adopting the scene's colours keeps
 * `data-palette`, the shop and the backend consistent.
 */
export const PROFILE_THEME_PALETTE: Record<
  Exclude<ProfileThemeId, 'none'>,
  ColorPalette
> = {
  'synthwave-grid': 'cyber-pulse',
  'obsidian-tribal': 'obsidian-gold',
  'neotokyo-kitsune': 'cyber-pulse',
  'candlelit-occult': 'track-sunset',
  'vice-sunset': 'track-sunset',
  'chromatic-glitch': 'prism-holo',
};

/**
 * The three most representative colours of a scene, in the order the shop
 * prompt shows them. `previewSwatches` usually starts with the background, so
 * we skip the first entry to keep the accent colours.
 */
export function getProfileThemePalettePreview(
  themeId: ProfileThemeId | string | null | undefined,
): string[] {
  if (!themeId || themeId === 'none') return [];
  const theme = PROFILE_THEME_BY_ID[themeId as Exclude<ProfileThemeId, 'none'>];
  if (!theme) return [];
  const swatches = theme.previewSwatches ?? [];
  const accentSwatches = swatches.length > 3 ? swatches.slice(1, 4) : swatches.slice(0, 3);
  return accentSwatches.slice(0, 3);
}

/**
 * The palette that should be adopted when the user accepts the scene's
 * colours. Falls back to the scene preview when no mapping exists.
 */
export function getProfileThemePaletteConfig(
  themeId: ProfileThemeId | string | null | undefined,
): PaletteConfig | null {
  if (!themeId || themeId === 'none') return null;
  const theme = PROFILE_THEME_BY_ID[themeId as Exclude<ProfileThemeId, 'none'>];
  if (!theme) return null;
  const preview = getProfileThemePalettePreview(themeId);
  if (preview.length === 0) return null;
  return {
    label: theme.name,
    primary: preview[0],
    secondary: preview[1] ?? preview[0],
    accent: preview[2] ?? preview[0],
    preview,
  };
}
