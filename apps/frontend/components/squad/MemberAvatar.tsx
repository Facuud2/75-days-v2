'use client';

import { useState } from 'react';
import { getInitial } from '@/lib/utils/display';

interface MemberAvatarProps {
  name: string;
  avatarUrl: string | null;
  /** Visual diameter in px. Defaults to 36 (scorebug). */
  size?: number;
}

/**
 * Squad avatar. Always paired with the member name next to it, so the image
 * and the fallback initial are decorative for assistive technology.
 */
export default function MemberAvatar({ name, avatarUrl, size = 36 }: MemberAvatarProps) {
  const [imgError, setImgError] = useState(false);
  const initial = getInitial(name);

  if (avatarUrl && !imgError) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={avatarUrl}
        alt=""
        aria-hidden="true"
        width={size}
        height={size}
        className="rounded-full object-cover border border-[var(--border-subtle)] shrink-0"
        style={{ width: size, height: size }}
        onError={() => setImgError(true)}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className="rounded-full flex items-center justify-center font-bold shrink-0 border border-[var(--border-subtle)]"
      style={{
        width: size,
        height: size,
        fontSize: Math.max(11, Math.round(size * 0.36)),
        backgroundColor: 'var(--accent-soft)',
        color: 'var(--accent-text)',
      }}
    >
      {initial}
    </div>
  );
}
