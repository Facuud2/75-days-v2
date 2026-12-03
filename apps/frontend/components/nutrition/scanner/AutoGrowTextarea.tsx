'use client';

import { useCallback, useLayoutEffect, useRef } from 'react';

interface AutoGrowTextareaProps
  extends Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange'> {
  value: string;
  onChange: (value: string) => void;
  minHeightPx?: number;
  maxHeightPx?: number;
}

/**
 * Native-feeling auto-expanding textarea:
 * - Always >= 16px on coarse pointers so iOS Safari never zooms the viewport.
 * - Expands smoothly on word wrap and explicit line breaks (\n).
 */
export function AutoGrowTextarea({
  value,
  onChange,
  minHeightPx = 32,
  maxHeightPx = 160,
  className = '',
  rows = 1,
  ...rest
}: AutoGrowTextareaProps) {
  const ref = useRef<HTMLTextAreaElement | null>(null);

  const syncHeight = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    const next = Math.min(el.scrollHeight, maxHeightPx);
    el.style.height = `${Math.max(minHeightPx, next)}px`;
    el.style.overflowY = el.scrollHeight > maxHeightPx ? 'auto' : 'hidden';
  }, [maxHeightPx, minHeightPx]);

  useLayoutEffect(() => {
    syncHeight();
  }, [value, syncHeight]);

  return (
    <textarea
      ref={ref}
      rows={rows}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`resize-none text-base leading-[1.35] ${className}`}
      {...rest}
    />
  );
}
