'use client';

import { useEffect, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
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

interface MealScannerAnalyzingProps {
  capturedImage: CompressedAiImage | null;
  onCancel: () => void;
}

export function MealScannerAnalyzing({
  capturedImage,
  onCancel,
}: MealScannerAnalyzingProps) {
  const reduceMotion = useReducedMotion();
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setStepIdx((prev) => (prev + 1) % ANALYZING_MESSAGES.length);
    }, 1500);
    return () => window.clearInterval(interval);
  }, []);

  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col justify-end overflow-hidden bg-black text-[#ffffff] select-none"
      role="status"
      aria-live="polite"
    >
      {/* Full-screen captured photo or rich dark ambient backdrop */}
      {capturedImage ? (
        <>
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
        </>
      ) : (
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,rgba(250,204,21,0.18),rgba(24,24,27,0.98)_70%)]"
          aria-hidden="true"
        />
      )}

      {/* Animated Golden Scanner Bar + Halftone Dot-Matrix Trail */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 bottom-24 overflow-hidden"
        aria-hidden="true"
      >
        {reduceMotion ? (
          <div className="absolute inset-x-0 top-1/2 -translate-y-1/2">
            <div
              className="h-32 w-full"
              style={{
                backgroundImage:
                  'radial-gradient(circle, rgba(253, 224, 71, 0.58) 2.5px, transparent 3px), linear-gradient(to top, rgba(250, 204, 21, 0.45), rgba(250, 204, 21, 0.14) 55%, transparent)',
                backgroundSize: '14px 14px, 100% 100%',
                WebkitMaskImage:
                  'linear-gradient(to top, black 0%, rgba(0,0,0,0.72) 48%, transparent 100%)',
                maskImage:
                  'linear-gradient(to top, black 0%, rgba(0,0,0,0.72) 48%, transparent 100%)',
              }}
            />
            <div className="h-[4px] w-full bg-gradient-to-r from-amber-300 via-yellow-300 to-amber-300 shadow-[0_0_24px_6px_rgba(250,204,21,0.75)]" />
          </div>
        ) : (
          <motion.div
            className="absolute inset-x-0 top-0"
            initial={{ y: '8vh' }}
            animate={{ y: ['8vh', '62vh', '8vh'] }}
            transition={{
              duration: 2.8,
              repeat: Infinity,
              ease: [0.45, 0.05, 0.55, 0.95],
            }}
          >
            <div
              className="h-36 w-full"
              style={{
                backgroundImage:
                  'radial-gradient(circle, rgba(253, 224, 71, 0.62) 2.5px, transparent 3px), linear-gradient(to top, rgba(250, 204, 21, 0.52), rgba(250, 204, 21, 0.16) 55%, transparent)',
                backgroundSize: '14px 14px, 100% 100%',
                WebkitMaskImage:
                  'linear-gradient(to top, black 0%, rgba(0,0,0,0.75) 50%, transparent 100%)',
                maskImage:
                  'linear-gradient(to top, black 0%, rgba(0,0,0,0.75) 50%, transparent 100%)',
              }}
            />
            <div className="h-[4px] w-full bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-300 shadow-[0_0_26px_6px_rgba(250,204,21,0.8)]" />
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
