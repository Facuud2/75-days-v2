'use client';

import type { CSSProperties, ReactNode } from 'react';
import { useResolvedAppearance } from '@/hooks/useResolvedAppearance';
import { resolveProfileThemeState } from '@/lib/themes/resolveProfileThemeState';

export { resolveProfileThemeState };

export interface ProfileThemeShellProps {
  themeId?: string | null;
  themeConfig?: Partial<import('@/lib/themes/profileThemeTypes').ProfileThemeCustomState> | null;
  className?: string;
  children: ReactNode;
}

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
