'use client';

import type { CSSProperties, ReactNode } from 'react';
import '@/styles/profile-themes-pack-a.css';
import '@/styles/profile-themes-pack-b.css';
import { useResolvedAppearance } from '@/hooks/useResolvedAppearance';
import { getProfileThemeById } from '@/lib/themes/profileThemes';
import type {
  ProfileThemeAppearance,
  ProfileThemeCustomState,
  ProfileThemeDefinition,
} from '@/lib/themes/profileThemeTypes';

function clampSlider(val: unknown, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(0, Math.min(100, Math.round(val)));
}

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

export interface ProfileThemeShellProps {
  themeId?: string | null;
  themeConfig?: Partial<ProfileThemeCustomState> | null;
  className?: string;
  children: ReactNode;
}

/**
 * Envuelve la vista de perfil con el tema Steam equipado.
 * Si no hay tema activo ('none' o null), renderiza children sin alterar el DOM.
 */
export default function ProfileThemeShell({
  themeId,
  themeConfig,
  className = '',
  children,
}: ProfileThemeShellProps) {
  const mode = useResolvedAppearance();
  const { theme, mergedConfig } = resolveProfileThemeState(
    themeId,
    themeConfig,
    mode,
  );

  if (!theme || !mergedConfig) {
    return <>{children}</>;
  }

  const themeVars = theme.buildCssVars(mergedConfig) as CSSProperties;

  return (
    <div
      className={`ptheme-stage ${theme.className} relative overflow-hidden rounded-2xl ${className}`.trim()}
      style={{
        backgroundColor: 'var(--surface-page)',
        ...themeVars,
      }}
    >
      <div
        className="pointer-events-none absolute inset-0 overflow-hidden"
        aria-hidden="true"
      >
        {theme.renderBackdrop(mergedConfig, mode)}
      </div>
      <div className="relative z-10">{children}</div>
    </div>
  );
}
