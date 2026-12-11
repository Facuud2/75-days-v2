import type { ReactNode } from 'react';

import { getProfileThemeById } from './profileThemes';
import type {
  ProfileThemeAppearance,
  ProfileThemeCustomState,
  ProfileThemeDefinition,
} from './profileThemeTypes';

function clampSlider(val: unknown, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(0, Math.min(100, Math.round(val)));
}

/**
 * Resolves an equipped profile theme into its definition + merged config.
 *
 * Lives outside the profile CSS import graph so app-wide consumers (e.g.
 * AppThemeSync) can compute the equipped theme without pulling the ~30KB of
 * profile theme stylesheets into every route's bundle.
 */
export function resolveProfileThemeState(
  themeId?: string | null,
  config?: Partial<ProfileThemeCustomState> | null,
  mode: ProfileThemeAppearance = 'dark',
): {
  theme: ProfileThemeDefinition | null;
  mergedConfig: ProfileThemeCustomState | null;
  avatarOverlay: ReactNode;
} {
  if (!themeId || themeId === 'none' || themeId === 'default-flat') {
    return { theme: null, mergedConfig: null, avatarOverlay: null };
  }

  const theme = getProfileThemeById(themeId);
  if (!theme) {
    return { theme: null, mergedConfig: null, avatarOverlay: null };
  }

  const mergedConfig: ProfileThemeCustomState = {
    cardDepth: clampSlider(config?.cardDepth, theme.defaultCustom.cardDepth),
    atmosphere: clampSlider(config?.atmosphere, theme.defaultCustom.atmosphere),
    glow: clampSlider(config?.glow, theme.defaultCustom.glow),
    toneShift: clampSlider(config?.toneShift, theme.defaultCustom.toneShift),
    ornaments:
      typeof config?.ornaments === 'boolean'
        ? config.ornaments
        : theme.defaultCustom.ornaments,
  };

  const avatarOverlay =
    theme.renderAvatarOverlay && mergedConfig.ornaments
      ? theme.renderAvatarOverlay(mergedConfig, mode)
      : null;

  return { theme, mergedConfig, avatarOverlay };
}
