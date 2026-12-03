'use client';

import { useEffect, useState } from 'react';
import { ArrowLeft, Check, RotateCcw, Utensils } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import type { CompressedAiImage } from '@/lib/utils/image';
import { REDUCED_MOTION_TRANSITION } from '@/lib/motion/sheetPhysics';

interface MealScannerPreparingProps {
  capturedImage: CompressedAiImage | null;
  saveStatus: 'idle' | 'saving' | 'saved' | 'error';
  saveError: string | null;
  onBack: () => void;
  onRetry: () => void;
}

export function MealScannerPreparing({
  capturedImage,
  saveStatus,
  saveError,
  onBack,
  onRetry,
}: MealScannerPreparingProps) {
  const reduceMotion = useReducedMotion();
  const [almostReady, setAlmostReady] = useState(false);

  useEffect(() => {
    if (saveStatus !== 'saving') return;
    const timer = window.setTimeout(() => setAlmostReady(true), 650);
    return () => window.clearTimeout(timer);
  }, [saveStatus]);

  const isAlmostReady = saveStatus === 'saving' && almostReady;
  const progressLength =
    saveStatus === 'saved' ? 1 : isAlmostReady ? 0.82 : 0.35;

  const statusText =
    saveStatus === 'error'
      ? 'No pudimos guardar tu comida'
      : saveStatus === 'saved'
        ? 'Casi listo...'
        : isAlmostReady
          ? 'Casi listo...'
          : 'Preparando información...';

  return (
    <div className="fixed inset-0 z-[100] flex flex-col overflow-hidden bg-[var(--surface-page)] text-[var(--text-primary)] select-none">
      {/* Subtle ambient accent glow */}
      <div
        className="pointer-events-none absolute inset-0 opacity-12"
        style={{
          background:
            'radial-gradient(circle at 50% 44%, var(--accent-fill) 0%, transparent 65%)',
        }}
        aria-hidden="true"
      />

      {/* Top Left Back Button */}
      <div className="relative z-10 flex items-center px-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <button
          type="button"
          onClick={onBack}
          disabled={saveStatus === 'saved'}
          aria-label="Volver a Mi comida"
          className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[var(--text-primary)] shadow-xs transition-transform duration-100 active:scale-95 disabled:opacity-40"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {/* Center Circular Photo + Animated Progress Ring */}
      <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-6 pb-16">
        <div className="relative flex h-60 w-60 items-center justify-center sm:h-64 sm:w-64">
          {/* Outer SVG Progress Ring */}
          <svg
            viewBox="0 0 260 260"
            className="absolute inset-0 h-full w-full -rotate-90"
            aria-hidden="true"
          >
            <circle
              cx="130"
              cy="130"
              r="122"
              fill="none"
              stroke="var(--border-subtle)"
              strokeWidth="8"
            />
            <motion.circle
              cx="130"
              cy="130"
              r="122"
              fill="none"
              stroke="var(--accent-fill)"
              strokeWidth="8"
              strokeLinecap="round"
              initial={{ pathLength: reduceMotion ? progressLength : 0.12 }}
              animate={{ pathLength: progressLength }}
              transition={
                reduceMotion
                  ? REDUCED_MOTION_TRANSITION
                  : { duration: 0.55, ease: [0.22, 1, 0.36, 1] }
              }
            />
          </svg>

          {/* Circular Photo or Emblem */}
          <div className="relative h-52 w-52 overflow-hidden rounded-full border-4 border-[var(--surface-card)] bg-[var(--surface-inset)] shadow-xl sm:h-56 sm:w-56">
            {capturedImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={capturedImage.previewUrl}
                alt="Preparando información de tu comida"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-[var(--surface-card)] text-[var(--accent-text)]">
                <Utensils className="h-16 w-16" strokeWidth={1.6} aria-hidden="true" />
              </div>
            )}

            {/* Subtle scrim + crisp white Checkmark on saved */}
            {saveStatus === 'saved' ? (
              <motion.div
                initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.65 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={
                  reduceMotion
                    ? REDUCED_MOTION_TRANSITION
                    : { type: 'spring', stiffness: 420, damping: 24 }
                }
                className="absolute inset-0 flex items-center justify-center bg-black/25"
              >
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[var(--accent-fill)] text-[var(--on-accent)] shadow-lg">
                  <Check className="h-8 w-8" strokeWidth={3} aria-hidden="true" />
                </span>
              </motion.div>
            ) : null}
          </div>
        </div>

        {/* Status Copy */}
        <p
          role="status"
          aria-live="polite"
          className="mt-7 text-center text-[19px] font-bold tracking-[-0.02em] text-[var(--text-primary)]"
        >
          {statusText}
        </p>

        {saveStatus === 'error' ? (
          <div
            role="alert"
            className="mt-4 flex max-w-xs flex-col items-center gap-3 text-center"
          >
            <p className="text-[13.5px] leading-snug text-[var(--status-danger)]">
              {saveError || 'Ocurrió un error al guardar la comida.'}
            </p>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onBack}
                className="min-h-10 cursor-pointer rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 text-[13px] font-semibold text-[var(--text-primary)] active:scale-95"
              >
                Volver
              </button>
              <button
                type="button"
                onClick={() => {
                  setAlmostReady(false);
                  onRetry();
                }}
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--accent-fill)] px-4 text-[13px] font-semibold text-[var(--on-accent)] active:scale-95"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reintentar
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
