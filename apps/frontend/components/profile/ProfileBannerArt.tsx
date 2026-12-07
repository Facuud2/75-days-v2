'use client';

import type { ProfileBannerId } from '@/lib/utils/cosmeticsCatalog';
import { useResolvedAppearance } from '@/hooks/useResolvedAppearance';

interface ProfileBannerArtProps {
  banner: ProfileBannerId;
  className?: string;
}

/**
 * Portadas procedurales CSS/SVG livianas (alternativa a subir foto).
 * Se adaptan a modo oscuro/claro y no requieren assets externos.
 */
export default function ProfileBannerArt({
  banner,
  className = '',
}: ProfileBannerArtProps) {
  const appearance = useResolvedAppearance();

  if (banner === 'topo-mesh') {
    return (
      <div
        className={`relative h-full w-full overflow-hidden ${className}`}
        style={{
          backgroundColor: 'var(--surface-inset)',
          backgroundImage:
            'radial-gradient(circle at 22% 30%, color-mix(in srgb, var(--accent-fill) 24%, transparent), transparent 60%), radial-gradient(circle at 82% 70%, color-mix(in srgb, var(--accent-fill) 16%, transparent), transparent 55%)',
        }}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 400 180"
          preserveAspectRatio="none"
          className="h-full w-full opacity-35"
        >
          <path
            d="M0,120 C80,70 160,160 250,100 C320,55 360,95 400,75"
            fill="none"
            stroke="var(--accent-fill)"
            strokeWidth="1.5"
          />
          <path
            d="M0,90 C90,45 170,130 260,72 C330,28 370,68 400,50"
            fill="none"
            stroke="var(--accent-fill)"
            strokeWidth="1.2"
          />
          <path
            d="M0,150 C95,105 180,175 275,125 C340,92 375,122 400,105"
            fill="none"
            stroke="var(--text-muted)"
            strokeWidth="1"
          />
        </svg>
      </div>
    );
  }

  if (banner === 'heat-wave') {
    return (
      <div
        className={`relative h-full w-full overflow-hidden ${className}`}
        style={{
          background:
            'linear-gradient(135deg, rgba(249, 115, 22, 0.36) 0%, rgba(190, 18, 60, 0.34) 55%, var(--surface-inset) 100%)',
        }}
        aria-hidden="true"
      >
        <div
          className="absolute inset-0 opacity-45"
          style={{
            backgroundImage:
              'radial-gradient(circle at 75% 25%, rgba(251, 191, 36, 0.38), transparent 52%), radial-gradient(circle at 20% 80%, rgba(244, 63, 94, 0.36), transparent 55%)',
          }}
        />
      </div>
    );
  }

  if (banner === 'pro-wave') {
    return (
      <div
        className={`relative h-full w-full overflow-hidden ${className}`}
        style={{
          background:
            'linear-gradient(135deg, rgba(14, 165, 233, 0.32) 0%, rgba(99, 102, 241, 0.34) 58%, var(--surface-inset) 100%)',
        }}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 400 180"
          preserveAspectRatio="none"
          className="h-full w-full opacity-40"
        >
          <path
            d="M0,130 Q100,60 200,110 T400,70 L400,180 L0,180 Z"
            fill="rgba(34, 211, 238, 0.18)"
          />
          <path
            d="M0,145 Q120,90 220,130 T400,95"
            fill="none"
            stroke="#22d3ee"
            strokeWidth="1.6"
          />
        </svg>
      </div>
    );
  }

  if (banner === 'elite-obsidian') {
    const isLight = appearance === 'light';
    return (
      <div
        className={`relative h-full w-full overflow-hidden ${className}`}
        style={{
          background: isLight
            ? 'linear-gradient(135deg, #fbf8f1 0%, #f3ead3 55%, rgba(217, 119, 6, 0.24) 100%)'
            : 'linear-gradient(135deg, rgba(24, 24, 27, 0.92) 0%, rgba(120, 53, 15, 0.42) 55%, rgba(245, 158, 11, 0.25) 100%)',
        }}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 400 180"
          preserveAspectRatio="none"
          className="h-full w-full opacity-35"
        >
          <polygon
            points="0,180 140,40 280,140 400,20 400,180"
            fill={isLight ? 'rgba(180, 83, 9, 0.14)' : 'rgba(245, 158, 11, 0.16)'}
          />
          <line
            x1="0"
            y1="140"
            x2="400"
            y2="35"
            stroke={isLight ? '#b45309' : '#fbbf24'}
            strokeWidth="1.25"
          />
        </svg>
      </div>
    );
  }

  return null;
}
