'use client';

import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';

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
 * scope: in `profile` scope the scene's `.ptheme-*` class on `<body>` would
 * override `--accent-fill`, `--accent-text`, `--surface-card`, `--app-bg`, and
 * `--color-rose-*` from `html[data-palette]`, breaking the user's selected
 * palette across the app. In `profile` scope we only expose `data-app-theme`
 * on `<html>` and render `.app-theme-backdrop`.
 */
export default function AppThemeSync({ sceneScope = 'global' }: AppThemeSyncProps) {
  const pathname = usePathname();
  const profileTheme = useThemeStore((state) => state.profileTheme);
  const profileThemeConfig = useThemeStore((state) => state.profileThemeConfig);
  const previewProfileTheme = useThemePreviewStore(
    (state) => state.previewProfileTheme,
  );
  const previewProfileThemeConfig = useThemePreviewStore(
    (state) => state.previewProfileThemeConfig,
  );
  const hasProfilePreview =
    previewProfileTheme !== null && previewProfileTheme !== 'none';
  // On `/profile`, ProfileThemeShell renders the full local scene preview;
  // on every other route, AppThemeSync renders the previewed scene so it
  // persists across navigation.
  const isLocalProfilePreview = hasProfilePreview && pathname === '/profile';
  const activeThemeId = hasProfilePreview ? previewProfileTheme : profileTheme;
  const activeThemeConfig = hasProfilePreview
    ? previewProfileThemeConfig
    : profileThemeConfig;
  const appearance = useResolvedAppearance();
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  const resolved = useMemo(
    () => resolveProfileThemeState(activeThemeId, activeThemeConfig, appearance),
    [activeThemeId, activeThemeConfig, appearance],
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;

    const root = document.documentElement;
    const body = document.body;
    const appliedVars: string[] = [];

    PROFILE_THEME_CLASSES.forEach((className) => body.classList.remove(className));

    if (isLocalProfilePreview || !resolved.theme || !resolved.mergedConfig) {
      root.removeAttribute('data-app-theme');
      return;
    }

    root.setAttribute('data-app-theme', resolved.theme.id);

    if (sceneScope === 'profile') {
      // Palette mode: do NOT add `ptheme-*` to `<body>`, because both
      // `styles/profile-themes-pack-*.css` and `body[class*='ptheme-']` in
      // `globals.css` define `--accent-fill`, `--surface-card`, `--app-bg`, etc.
      // directly on `body` and would override `html[data-palette]`.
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
  }, [isLocalProfilePreview, resolved, sceneScope]);

  if (isLocalProfilePreview || !mounted || !resolved.theme || !resolved.mergedConfig) {
    return null;
  }

  return (
    <div className="app-theme-backdrop" aria-hidden="true">
      {resolved.theme.renderBackdrop(resolved.mergedConfig, appearance)}
    </div>
  );
}
