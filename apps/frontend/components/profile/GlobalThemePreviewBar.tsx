'use client';

import { useEffect } from 'react';
import { Eye, X } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { getCosmeticById } from '@/lib/utils/cosmeticsCatalog';
import { getProfileThemeById } from '@/lib/themes/profileThemes';
import { useThemePreviewStore } from '@/store/useThemePreviewStore';

interface GlobalThemePreviewBarProps {
  palette: string;
}

export default function GlobalThemePreviewBar({ palette }: GlobalThemePreviewBarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const previewProfileTheme = useThemePreviewStore((s) => s.previewProfileTheme);
  const clearPreview = useThemePreviewStore((s) => s.clearPreview);
  const requestOpenCustomizeTab = useThemePreviewStore((s) => s.requestOpenCustomizeTab);

  useEffect(() => {
    if (previewProfileTheme && previewProfileTheme !== 'none' && pathname !== '/profile') {
      router.prefetch('/profile');
    }
  }, [previewProfileTheme, pathname, router]);

  // On `/profile`, ProfileThemePreviewBar owns the scene preview controls.
  if (previewProfileTheme && previewProfileTheme !== 'none' && pathname === '/profile') {
    return null;
  }

  const profileThemeDef =
    previewProfileTheme && previewProfileTheme !== 'none'
      ? getProfileThemeById(previewProfileTheme)
      : null;
  const item = getCosmeticById(palette, 'globalTheme');
  const name = profileThemeDef?.name ?? item?.name ?? palette;

  const onExit = () => {
    const wasPreviewingProfileTheme = Boolean(
      previewProfileTheme && previewProfileTheme !== 'none',
    );
    // Exiting the preview must also drop the local copy of the theme that the
    // customize sheet keeps, otherwise tapping the same card again would not
    // re-trigger the preview.
    clearPreview();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('theme-preview:exit'));
    }
    if (wasPreviewingProfileTheme && pathname !== '/profile') {
      requestOpenCustomizeTab('profileTheme');
      router.push('/profile');
    }
  };

  return (
    <div
      className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] left-1/2 z-[60] flex w-[min(calc(100vw-1rem),560px)] -translate-x-1/2 items-center gap-2.5 rounded-2xl border px-3 py-2.5 shadow-2xl backdrop-blur-xl sm:w-[min(calc(100vw-1.5rem),560px)] sm:gap-3 sm:px-3.5 sm:py-3 lg:bottom-6"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--surface-card) 92%, transparent)',
        borderColor: 'var(--accent-fill)',
      }}
      role="status"
      aria-label={`Vista previa global de ${name}`}
    >
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
        style={{ backgroundColor: 'var(--accent-fill)', color: 'var(--on-accent)' }}
      >
        <Eye size={17} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[10px] font-bold uppercase tracking-[0.12em] sm:text-[11px]" style={{ color: 'var(--accent-text)' }}>
          Vista previa global
        </p>
        <p className="truncate text-xs font-semibold sm:text-sm" style={{ color: 'var(--text-primary)' }}>
          {name} · navegá por todos los sectores para verlo
        </p>
      </div>
      <button
        type="button"
        onClick={onExit}
        className="inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 text-xs font-semibold transition-opacity hover:opacity-80 sm:px-3"
        style={{ borderColor: 'var(--border-control)', color: 'var(--text-secondary)' }}
      >
        <X size={14} aria-hidden="true" />
        Salir
      </button>
    </div>
  );
}
