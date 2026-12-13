import { PROFILE_THEME_BY_ID } from './profileThemes';
import {
  PROFILE_THEME_INCLUDED_PALETTE,
  type ProfileThemeId,
} from '@/lib/utils/cosmeticsCatalog';
import type { ColorPalette, PaletteConfig } from '@/store/useThemeStore';

/**
 * Each profile scene has its own dedicated `data-palette` ID matching its
 * scene CSS tokens 1-to-1, so adopting a scene's palette or toggling strict
 * `theme` mode keeps colours consistent without jumping to an unrelated palette.
 */
export const PROFILE_THEME_PALETTE: Record<
  Exclude<ProfileThemeId, 'none'>,
  ColorPalette
> = PROFILE_THEME_INCLUDED_PALETTE;

/**
 * The three representative colours of a scene, matching its 3-colour palette
 * in the shop and settings.
 */
export function getProfileThemePalettePreview(
  themeId: ProfileThemeId | string | null | undefined,
): string[] {
  if (!themeId || themeId === 'none') return [];
  const theme = PROFILE_THEME_BY_ID[themeId as Exclude<ProfileThemeId, 'none'>];
  if (!theme) return [];
  return (theme.previewSwatches ?? []).slice(0, 3);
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
