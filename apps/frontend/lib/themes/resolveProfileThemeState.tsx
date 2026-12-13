import type { ReactNode } from 'react';

import { getProfileThemeById } from './profileThemes';
import type {
  ProfileThemeAppearance,
  ProfileThemeCustomState,
  ProfileThemeDefinition,
} from './profileThemeTypes';

/**
 * Resolves an equipped profile theme into its definition + standard default config.
 *
 * Lives outside the profile CSS import graph so app-wide consumers (e.g.
 * AppThemeSync) can compute the equipped theme without pulling the ~30KB of
 * profile theme stylesheets into every route's bundle.
 */
export function resolveProfileThemeState(
  themeId?: string | null,
  _config?: Partial<ProfileThemeCustomState> | null,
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

  const mergedConfig: ProfileThemeCustomState = { ...theme.defaultCustom };

  const avatarOverlay =
    theme.renderAvatarOverlay && mergedConfig.ornaments
      ? theme.renderAvatarOverlay(mergedConfig, mode)
      : null;

  return { theme, mergedConfig, avatarOverlay };
}
