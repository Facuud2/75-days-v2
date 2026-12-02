'use client';

import { ArrowUp, Check } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';

export type UploadButtonPhase = 'idle' | 'uploading' | 'uploaded';

interface LiquidUploadButtonProps {
  phase: UploadButtonPhase;
  /** Progress percentage from 0 to 100 during `uploading`. */
  progress: number;
  idleLabel?: string;
  idleSublabel?: string;
  uploadingLabel?: string;
  uploadingSublabel?: string;
  uploadedLabel?: string;
  uploadedSublabel?: string;
  isDragOver?: boolean;
  dragOverLabel?: string;
  disabled?: boolean;
  onClick: () => void;
}

/**
 * Split-chamber upload button with a liquid rising fill and state morph
 * (`idle` -> `uploading` -> `uploaded`), themed to the active site palette.
 */
export default function LiquidUploadButton({
  phase,
  progress,
  idleLabel = 'Subir o arrastrar fotos',
  idleSublabel = 'Hasta 3 imágenes',
  uploadingLabel = 'Subiendo…',
  uploadingSublabel,
  uploadedLabel = '¡Cargado!',
  uploadedSublabel,
  isDragOver = false,
  dragOverLabel = 'Soltá las fotos acá',
  disabled = false,
  onClick,
}: LiquidUploadButtonProps) {
  const reduceMotion = useReducedMotion();
  const clampedProgress = Math.min(100, Math.max(0, progress));
  const isBusy = phase === 'uploading';
  const isDone = phase === 'uploaded';

  const title = isDragOver
    ? dragOverLabel
    : isDone
      ? uploadedLabel
      : isBusy
        ? uploadingLabel
        : idleLabel;

  const subtitle = isDragOver
    ? undefined
    : isDone
      ? uploadedSublabel
      : isBusy
        ? uploadingSublabel ?? `${Math.round(clampedProgress)}%`
        : idleSublabel;

  return (
    <motion.button
      type="button"
      disabled={disabled || isBusy}
      onClick={onClick}
      aria-busy={isBusy}
      animate={
        reduceMotion
          ? undefined
          : {
              scale: isDragOver ? 1.02 : 1,
            }
      }
      whileTap={reduceMotion || isBusy ? undefined : { scale: 0.98 }}
      transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
      className={`group relative flex min-h-[3.35rem] w-full cursor-pointer items-stretch overflow-hidden rounded-2xl border text-left transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-default ${
        isDone
          ? 'border-emerald-400/40 bg-[var(--status-success)] text-white'
          : isDragOver
            ? 'border-[var(--accent-fill)] bg-[var(--accent-fill)] text-[var(--on-accent)] ring-2 ring-[var(--accent-fill)]/40'
            : 'border-white/10 bg-[var(--accent-fill)] text-[var(--on-accent)] hover:bg-[var(--accent-fill-hover)]'
      }`}
      style={{ outlineColor: 'var(--focus-ring)' }}
    >
      {/* Left chamber: status copy */}
      <div className="relative flex min-w-0 flex-1 flex-col justify-center px-4 py-2">
        <span className="truncate text-sm font-bold leading-tight tracking-tight">
          {title}
        </span>
        {subtitle ? (
          <span className="mt-0.5 truncate text-[11px] font-medium opacity-80 tabular-nums">
            {subtitle}
          </span>
        ) : null}
      </div>

      {/* Right chamber: arrow -> rising liquid wave -> checkmark */}
      <div
        className={`relative flex w-14 shrink-0 items-center justify-center overflow-hidden border-l transition-colors duration-200 ${
          isDone
            ? 'border-white/25 bg-black/10'
            : 'border-white/15 bg-black/15'
        }`}
        aria-hidden="true"
      >
        {/* Rising liquid fill during upload */}
        {isBusy ? (
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-full transition-transform duration-150 ease-linear"
            style={{
              transform: `translate3d(0, ${100 - clampedProgress}%, 0)`,
            }}
          >
            {/* Organic rotating wave crest */}
            <div className="liquid-upload-wave absolute left-1/2 -top-2 h-28 w-28 rounded-[42%] bg-white/90" />
            <div className="absolute inset-x-0 top-3 bottom-0 bg-white/90" />
          </div>
        ) : null}

        {isDone ? (
          <motion.span
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.75 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
            className="relative z-10 flex items-center justify-center text-white"
          >
            <Check size={20} strokeWidth={2.6} />
          </motion.span>
        ) : isBusy ? (
          <span
            className={`relative z-10 text-[11px] font-extrabold tabular-nums transition-colors ${
              clampedProgress > 52 ? 'text-zinc-900' : 'text-white'
            }`}
          >
            {Math.round(clampedProgress)}%
          </span>
        ) : (
          <span className="relative z-10 flex items-center justify-center transition-transform duration-200 group-hover:-translate-y-0.5">
            <ArrowUp size={19} strokeWidth={2.3} />
          </span>
        )}
      </div>
    </motion.button>
  );
}
