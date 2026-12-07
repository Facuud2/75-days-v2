'use client';

import { useEffect, useState } from 'react';
import { useThemeStore, type AppearanceMode } from '@/store/useThemeStore';
import type { ProfileThemeAppearance } from '@/lib/themes/profileThemeTypes';

function resolveAppearance(appearance: AppearanceMode): ProfileThemeAppearance {
  if (typeof document !== 'undefined') {
    const attr = document.documentElement.getAttribute('data-appearance');
    if (attr === 'light' || attr === 'dark') {
      return attr;
    }
  }

  if (appearance === 'light' || appearance === 'dark') {
    return appearance;
  }

  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  }

  return 'dark';
}

/**
 * Resuelve la apariencia efectiva ('light' | 'dark') combinando useThemeStore,
 * el atributo data-appearance en <html> y prefers-color-scheme cuando es 'system'.
 * Devuelve 'dark' en SSR y en el primer render para evitar hydration mismatches.
 */
export function useResolvedAppearance(): ProfileThemeAppearance {
  const appearance = useThemeStore((s) => s.appearance);
  const [resolved, setResolved] = useState<ProfileThemeAppearance>('dark');

  useEffect(() => {
    const sync = () => {
      setResolved(resolveAppearance(appearance));
    };

    sync();

    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-appearance'],
    });

    const mediaQuery =
      appearance === 'system' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;

    if (mediaQuery) {
      mediaQuery.addEventListener('change', sync);
    }

    return () => {
      observer.disconnect();
      if (mediaQuery) {
        mediaQuery.removeEventListener('change', sync);
      }
    };
  }, [appearance]);

  return resolved;
}
