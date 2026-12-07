'use client';

import { useEffect, useRef, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  useVelocity,
} from 'motion/react';
import type { CompressedAiImage } from '@/lib/utils/image';
import {
  REDUCED_MOTION_TRANSITION,
  SHEET_ENTER_SPRING,
} from '@/lib/motion/sheetPhysics';

const ANALYZING_MESSAGES = [
  '¿Qué hay ahí...',
  'Identificando alimentos...',
  'Revisando base de datos...',
  'Calculando calorías y macros...',
] as const;

const HALFTONE_UP_STYLE = {
  backgroundImage:
    'radial-gradient(circle, rgba(253, 224, 71, 0.62) 2.5px, transparent 3px), linear-gradient(to top, rgba(250, 204, 21, 0.52), rgba(250, 204, 21, 0.16) 55%, transparent)',
  backgroundSize: '14px 14px, 100% 100%',
  WebkitMaskImage:
    'linear-gradient(to top, black 0%, rgba(0,0,0,0.75) 50%, transparent 100%)',
  maskImage:
    'linear-gradient(to top, black 0%, rgba(0,0,0,0.75) 50%, transparent 100%)',
} as const;

const HALFTONE_DOWN_STYLE = {
  backgroundImage:
    'radial-gradient(circle, rgba(253, 224, 71, 0.62) 2.5px, transparent 3px), linear-gradient(to bottom, rgba(250, 204, 21, 0.52), rgba(250, 204, 21, 0.16) 55%, transparent)',
  backgroundSize: '14px 14px, 100% 100%',
  WebkitMaskImage:
    'linear-gradient(to bottom, black 0%, rgba(0,0,0,0.75) 50%, transparent 100%)',
  maskImage:
    'linear-gradient(to bottom, black 0%, rgba(0,0,0,0.75) 50%, transparent 100%)',
} as const;

interface MealScannerAnalyzingProps {
  capturedImage: CompressedAiImage | null;
  textDescription?: string;
  onCancel: () => void;
}

export function MealScannerAnalyzing({
  capturedImage,
  textDescription,
  onCancel,
}: MealScannerAnalyzingProps) {
  const reduceMotion = useReducedMotion();
  const [stepIdx, setStepIdx] = useState(0);
  const trackRef = useRef<HTMLDivElement | null>(null);

  const barY = useMotionValue(80);
  const rawVelocity = useVelocity(barY);
  const smoothVelocity = useSpring(rawVelocity, {
    stiffness: 320,
    damping: 28,
    mass: 0.5,
  });

  // Trailing halftone above the bar when moving downward (positive velocity)
  const downScaleY = useTransform(smoothVelocity, [0, 900], [0.18, 1.15], {
    clamp: true,
  });
  const downOpacity = useTransform(smoothVelocity, [0, 750], [0.08, 1], {
    clamp: true,
  });

  // Trailing halftone below the bar when moving upward (negative velocity)
  const upScaleY = useTransform(smoothVelocity, [0, -900], [0.18, 1.15], {
    clamp: true,
  });
  const upOpacity = useTransform(smoothVelocity, [0, -750], [0.08, 1], {
    clamp: true,
  });

  // Dynamic halo intensity & spread driven by instantaneous bar speed
  const haloOpacity = useTransform(
    smoothVelocity,
    (v) => 0.45 + Math.min(1, Math.abs(v) / 900) * 0.5
  );
  const haloScaleY = useTransform(
    smoothVelocity,
    (v) => 0.85 + Math.min(1, Math.abs(v) / 900) * 0.55
  );

  useEffect(() => {
    const interval = window.setInterval(() => {
      setStepIdx((prev) => (prev + 1) % ANALYZING_MESSAGES.length);
    }, 1500);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!capturedImage || reduceMotion) return;

    let cancelled = false;
    let activeControls: ReturnType<typeof animate> | null = null;

    const getBounds = () => {
      const height =
        trackRef.current?.clientHeight ||
        (typeof window !== 'undefined' ? window.innerHeight * 0.72 : 520);
      return {
        top: Math.round(height * 0.14),
        bottom: Math.round(height * 0.82),
      };
    };

    const runSweep = (direction: 'down' | 'up') => {
      if (cancelled) return;
      const { top, bottom } = getBounds();
      const target = direction === 'down' ? bottom : top;

      activeControls = animate(barY, target, {
        type: 'spring',
        stiffness: 105,
        damping: 12,
        mass: 0.95,
        restDelta: 2,
        restSpeed: 14,
        onComplete: () => {
          if (!cancelled) {
            runSweep(direction === 'down' ? 'up' : 'down');
          }
        },
      });
    };

    const { top } = getBounds();
    barY.set(top);
    runSweep('down');

    return () => {
      cancelled = true;
      activeControls?.stop();
    };
  }, [capturedImage, reduceMotion, barY]);

  if (!capturedImage) {
    const trimmedDescription = textDescription?.trim();

    return (
      <motion.div
        initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={reduceMotion ? REDUCED_MOTION_TRANSITION : SHEET_ENTER_SPRING}
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 text-[var(--text-primary)] shadow-sm select-none"
        role="status"
        aria-live="polite"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <motion.span
              animate={
                reduceMotion
                  ? undefined
                  : { scale: [1, 1.07, 1], opacity: [0.9, 1, 0.9] }
              }
              transition={
                reduceMotion
                  ? undefined
                  : { duration: 1.8, repeat: Infinity, ease: 'easeInOut' }
              }
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft,rgba(244,63,94,0.12))] text-[var(--accent-text,var(--color-rose-500))]"
              aria-hidden="true"
            >
              <Sparkles className="h-5 w-5" strokeWidth={2} />
            </motion.span>
            <div className="min-w-0 flex-1 overflow-hidden">
              <AnimatePresence mode="wait">
                <motion.p
                  key={ANALYZING_MESSAGES[stepIdx]}
                  initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                  className="truncate text-[17px] font-bold tracking-[-0.015em] text-[var(--text-primary)]"
                >
                  {ANALYZING_MESSAGES[stepIdx]}
                </motion.p>
              </AnimatePresence>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Analizando tu descripción con IA
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancelar análisis"
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--surface-inset)] text-[var(--text-primary)] transition-transform duration-100 active:scale-95"
          >
            <X className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
          </button>
        </div>

        {trimmedDescription ? (
          <p className="mt-3.5 line-clamp-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3.5 py-2.5 text-[13px] leading-relaxed text-[var(--text-secondary)]">
            “{trimmedDescription}”
          </p>
        ) : null}

        <div
          className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-inset)]"
          aria-hidden="true"
        >
          {reduceMotion ? (
            <div className="h-full w-3/5 rounded-full bg-[var(--accent-fill)] opacity-80" />
          ) : (
            <motion.div
              className="h-full w-2/5 rounded-full bg-[var(--accent-fill)]"
              initial={{ x: '-100%' }}
              animate={{ x: '350%' }}
              transition={{
                duration: 1.4,
                repeat: Infinity,
                ease: [0.4, 0, 0.2, 1],
              }}
            />
          )}
        </div>
      </motion.div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col justify-end overflow-hidden bg-black text-[#ffffff] select-none"
      role="status"
      aria-live="polite"
    >
      {/* Full-screen captured photo */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={capturedImage.previewUrl}
        alt="Comida en análisis"
        className="absolute inset-0 h-full w-full object-cover"
      />
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/30 via-transparent to-black/55"
        aria-hidden="true"
      />

      {/* Animated Golden Scanner Bar + Directional Halftone Dot-Matrix Trail */}
      <div
        ref={trackRef}
        className="pointer-events-none absolute inset-x-0 top-0 bottom-24 overflow-hidden"
        aria-hidden="true"
      >
        {reduceMotion ? (
          <div className="absolute inset-x-0 top-1/2 -translate-y-1/2">
            <div className="h-32 w-full" style={HALFTONE_UP_STYLE} />
            <div className="h-[4px] w-full bg-gradient-to-r from-amber-300 via-yellow-300 to-amber-300 shadow-[0_0_24px_6px_rgba(250,204,21,0.75)]" />
          </div>
        ) : (
          <motion.div
            className="absolute inset-x-0 top-0 will-change-transform"
            style={{ y: barY }}
          >
            {/* Upward-fading trail behind the bar when sweeping downward */}
            <motion.div
              className="pointer-events-none absolute inset-x-0 bottom-full h-36 origin-bottom"
              style={{
                ...HALFTONE_UP_STYLE,
                scaleY: downScaleY,
                opacity: downOpacity,
              }}
            />

            {/* Downward-fading trail behind the bar when sweeping upward */}
            <motion.div
              className="pointer-events-none absolute inset-x-0 top-full h-36 origin-top"
              style={{
                ...HALFTONE_DOWN_STYLE,
                scaleY: upScaleY,
                opacity: upOpacity,
              }}
            />

            {/* Dynamic speed-reactive golden halo */}
            <motion.div
              className="pointer-events-none absolute inset-x-0 -top-3 h-7 bg-gradient-to-b from-transparent via-yellow-300/45 to-transparent blur-md"
              style={{
                opacity: haloOpacity,
                scaleY: haloScaleY,
              }}
            />

            {/* Core laser scanner bar */}
            <div className="relative h-[4px] w-full bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-300 shadow-[0_0_26px_6px_rgba(250,204,21,0.8)]" />
          </motion.div>
        )}
      </div>

      {/* Bottom Rounded Status Sheet */}
      <motion.div
        initial={reduceMotion ? { opacity: 0 } : { y: 36, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={reduceMotion ? REDUCED_MOTION_TRANSITION : SHEET_ENTER_SPRING}
        className="relative z-20 rounded-t-[28px] border-t border-[var(--border-subtle)] bg-[var(--surface-card)] px-5 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-[var(--text-primary)] shadow-[0_-12px_40px_rgba(0,0,0,0.38)]"
      >
        <div className="mx-auto flex max-w-lg items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft,rgba(244,63,94,0.12))] text-[var(--accent-text,var(--color-rose-500))]"
              aria-hidden="true"
            >
              <Sparkles className="h-5 w-5" strokeWidth={2} />
            </span>
            <div className="min-w-0 flex-1 overflow-hidden">
              <AnimatePresence mode="wait">
                <motion.p
                  key={ANALYZING_MESSAGES[stepIdx]}
                  initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                  className="truncate text-[17px] font-bold tracking-[-0.015em] text-[var(--text-primary)]"
                >
                  {ANALYZING_MESSAGES[stepIdx]}
                </motion.p>
              </AnimatePresence>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancelar análisis"
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--surface-inset)] text-[var(--text-primary)] transition-transform duration-100 active:scale-95"
          >
            <X className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
          </button>
        </div>
      </motion.div>
    </div>
  );
}
