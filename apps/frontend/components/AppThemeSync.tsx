'use client';

import { useEffect, useMemo, useSyncExternalStore } from 'react';

import { resolveProfileThemeState } from '@/lib/themes/resolveProfileThemeState';
import { useResolvedAppearance } from '@/hooks/useResolvedAppearance';
import { PROFILE_THEMES } from '@/lib/themes/profileThemes';
import { useThemePreviewStore } from '@/store/useThemePreviewStore';
import { useThemeStore } from '@/store/useThemeStore';

const PROFILE_THEME_CLASSES = PROFILE_THEMES.map((theme) => theme.className);

interface AppThemeSyncProps {
  /**
   * `global`: the scene paints the whole app (strict `theme` palette mode).
   * `profile`: the scene only contributes the backdrop; colour keeps coming
   * from the user's palette (`palette` mode).
   */
  sceneScope?: 'global' | 'profile';
}

/**
 * Applies the equipped Steam-style profile scene to the whole application.
 *
 * The profile scene already owned a complete design language (palette,
 * surface texture, atmosphere and ornaments). This controller promotes that
 * language to <body> and renders the scene backdrop behind every route, while
 * the profile view keeps using its local shell for previews.
 *
 * The colour bridge (`body[class*='ptheme-']`) is only enabled in `global`
 * scope: in `profile` scope the scene's colours would override the palette the
 * user chose in Settings, which is exactly the regression this guards against.
 * Both scopes still add the `ptheme-*` class, because scene-scoped materials
 * (opaque card/sheet surfaces) are needed in either mode; only the colour
 * variables are gated by the scope.
 */
export default function AppThemeSync({ sceneScope = 'global' }: AppThemeSyncProps) {
  const profileTheme = useThemeStore((state) => state.profileTheme);
  const profileThemeConfig = useThemeStore((state) => state.profileThemeConfig);
  const previewProfileTheme = useThemePreviewStore(
    (state) => state.previewProfileTheme,
  );
  const isPreviewing = previewProfileTheme !== null;
  const appearance = useResolvedAppearance();
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  const resolved = useMemo(
    () => resolveProfileThemeState(profileTheme, profileThemeConfig, appearance),
    [profileTheme, profileThemeConfig, appearance],
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;

    const root = document.documentElement;
    const body = document.body;
    const appliedVars: string[] = [];

    PROFILE_THEME_CLASSES.forEach((className) => body.classList.remove(className));

    if (isPreviewing || !resolved.theme || !resolved.mergedConfig) {
      root.removeAttribute('data-app-theme');
      return;
    }

    root.setAttribute('data-app-theme', resolved.theme.id);

    if (sceneScope === 'profile') {
      // Palette mode: no colour variables, so the chosen palette keeps painting
      // the app. The scene class is still applied so scene-scoped materials
      // (e.g. opaque `.pv2-card` surfaces) win over the default translucent ones
      // and the backdrop cannot bleed through cards.
      body.classList.add(resolved.theme.className);

      return () => {
        PROFILE_THEME_CLASSES.forEach((className) => body.classList.remove(className));
        root.removeAttribute('data-app-theme');
      };
    }

    body.classList.add(resolved.theme.className);

    const vars = resolved.theme.buildCssVars(resolved.mergedConfig);
    for (const [key, value] of Object.entries(vars)) {
      appliedVars.push(key);
      body.style.setProperty(key, value);
    }

    return () => {
      PROFILE_THEME_CLASSES.forEach((className) => body.classList.remove(className));
      root.removeAttribute('data-app-theme');
      appliedVars.forEach((key) => body.style.removeProperty(key));
    };
  }, [isPreviewing, resolved, sceneScope]);

  if (isPreviewing || !mounted || !resolved.theme || !resolved.mergedConfig) {
    return null;
  }

  return (
    <div className="app-theme-backdrop" aria-hidden="true">
      {resolved.theme.renderBackdrop(resolved.mergedConfig, appearance)}
    </div>
  );
}
