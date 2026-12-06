'use client';

import type { ReactNode } from 'react';
import type { ProfileAvatarFrame } from '@/lib/utils/cosmeticsCatalog';

interface AvatarFrameProps {
  frame: ProfileAvatarFrame;
  size?: 'sm' | 'md' | 'lg';
  children: ReactNode;
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'h-12 w-12',
  md: 'h-16 w-16',
  lg: 'h-20 w-20',
};

/**
 * Envuelve el avatar con el marco cosmético equipado (CSS/SVG liviano,
 * respetando prefers-reduced-motion vía .pv2-frame-spin).
 */
export default function AvatarFrame({
  frame,
  size = 'lg',
  children,
  className = '',
}: AvatarFrameProps) {
  const sizeClass = SIZE_CLASSES[size];

  if (frame === 'none') {
    return (
      <div className={`relative inline-flex ${sizeClass} ${className}`}>
        {children}
      </div>
    );
  }

  let ringBackground = 'var(--accent-fill)';
  let glowShadow = 'none';
  let spin = false;

  switch (frame) {
    case 'neon-ring':
      ringBackground = 'var(--accent-fill)';
      glowShadow = '0 0 18px color-mix(in srgb, var(--accent-fill) 45%, transparent)';
      break;
    case 'ember-pulse':
      ringBackground = 'linear-gradient(135deg, #f97316, #ef4444)';
      glowShadow = '0 0 18px rgba(249, 115, 22, 0.42)';
      break;
    case 'gold-crest':
      ringBackground = 'linear-gradient(135deg, #fde047, #d97706)';
      glowShadow = '0 0 18px rgba(245, 158, 11, 0.4)';
      break;
    case 'conic-aura':
      ringBackground =
        'conic-gradient(from 0deg, #f43f5e, #f59e0b, #10b981, #38bdf8, #f43f5e)';
      glowShadow = '0 0 22px rgba(56, 189, 248, 0.32)';
      spin = true;
      break;
    case 'laurel-75':
      ringBackground = 'linear-gradient(135deg, #10b981, #fbbf24)';
      glowShadow = '0 0 20px rgba(16, 185, 129, 0.4)';
      break;
    case 'pro-pulse':
      ringBackground = 'linear-gradient(135deg, #22d3ee, #818cf8)';
      glowShadow = '0 0 20px rgba(34, 211, 238, 0.4)';
      break;
    case 'elite-crown':
      ringBackground =
        'conic-gradient(from 0deg, #fde047, #f59e0b, #e879f9, #38bdf8, #fde047)';
      glowShadow = '0 0 24px rgba(245, 158, 11, 0.48)';
      spin = true;
      break;
  }

  return (
    <div
      className={`relative inline-flex items-center justify-center rounded-full p-[3px] ${sizeClass} ${className}`}
      style={{ boxShadow: glowShadow }}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 rounded-full ${
          spin ? 'pv2-frame-spin' : ''
        }`}
        style={{ background: ringBackground }}
      />
      <div
        className="relative z-10 h-full w-full overflow-hidden rounded-full"
        style={{ backgroundColor: 'var(--surface-card)' }}
      >
        {children}
      </div>
    </div>
  );
}
