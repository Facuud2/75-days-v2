'use client';

import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ChevronUp, Dumbbell, Footprints, Timer } from 'lucide-react';
import { useActiveWorkoutStore } from '@/store/useActiveWorkoutStore';
import { formatDurationClock } from '@/lib/constants/fitness';

function ActiveWorkoutBannerContent({
  startedAt,
  title,
  sessionMode,
  restEndsAt,
  completedSets,
  totalSets,
  onExpand,
}: {
  startedAt: number | null;
  title: string;
  sessionMode: 'strength' | 'cardio';
  restEndsAt: number | null;
  completedSets: number;
  totalSets: number;
  onExpand: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const elapsedSec = startedAt ? Math.max(0, Math.floor((now - startedAt) / 1000)) : 0;
  const restRemainingSec = restEndsAt ? Math.max(0, Math.ceil((restEndsAt - now) / 1000)) : 0;

  const progressPct = useMemo(() => {
    if (sessionMode === 'strength' && totalSets > 0) {
      return Math.min(100, Math.round((completedSets / totalSets) * 100));
    }
    // Cardio / free session: progress toward 45-min daily goal
    return Math.min(100, Math.round((elapsedSec / (45 * 60)) * 100));
  }, [sessionMode, completedSets, totalSets, elapsedSec]);

  const ModeIcon = sessionMode === 'cardio' ? Footprints : Dumbbell;

  return (
    <motion.div
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
      animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
      exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 14 }}
      transition={{ duration: reduceMotion ? 0.1 : 0.2, ease: [0.22, 1, 0.36, 1] }}
      className="pointer-events-none fixed inset-x-0 bottom-[calc(4.6rem+env(safe-area-inset-bottom,0px))] z-[75] flex justify-center px-3 lg:inset-x-auto lg:bottom-5 lg:right-5 lg:px-0"
    >
      <button
        type="button"
        onClick={onExpand}
        aria-label={`Volver a ${title || 'entrenamiento activo'}`}
        className="pointer-events-auto relative flex w-full max-w-md cursor-pointer items-center justify-between gap-3 overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-raised)]/95 px-3.5 py-2.5 text-left shadow-[0_8px_24px_rgba(0,0,0,0.16)] backdrop-blur-md transition-[border-color,transform] duration-150 hover:border-[var(--border-control)] active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] dark:shadow-[0_10px_28px_rgba(0,0,0,0.48)] lg:w-[320px]"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-fill)]/12 text-[var(--accent-text)]">
            <ModeIcon className="h-4 w-4" aria-hidden="true" />
            <span
              className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[var(--accent-fill)] ring-2 ring-[var(--surface-raised)]"
              aria-hidden="true"
            />
          </span>

          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold leading-tight text-[var(--text-primary)]">
              {title || 'Entrenamiento activo'}
            </p>
            <div className="mt-0.5 flex items-center gap-2 text-[11px] font-medium text-[var(--text-muted)] tabular-nums">
              <span className="font-semibold text-[var(--accent-text)]">
                {formatDurationClock(elapsedSec)}
              </span>
              {sessionMode === 'strength' && totalSets > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    {completedSets}/{totalSets} series
                  </span>
                </>
              )}
              {restRemainingSec > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-fill)]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-text)]">
                  <Timer className="h-2.5 w-2.5" aria-hidden="true" />
                  {formatDurationClock(restRemainingSec)}
                </span>
              )}
            </div>
          </div>
        </div>

        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--surface-inset)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)]">
          Abrir
          <ChevronUp className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
        </span>

        {/* Hairline progress bar */}
        <span
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--progress-track)]"
        >
          <span
            className="block h-full bg-[var(--accent-fill)] transition-[width] duration-300 ease-out"
            style={{ width: `${progressPct}%` }}
          />
        </span>
      </button>
    </motion.div>
  );
}

/**
 * Compact, theme-aware floating dock shown when a live workout is minimized.
 */
export default function ActiveWorkoutBanner() {
  const isActive = useActiveWorkoutStore((s) => s.isActive);
  const isMinimized = useActiveWorkoutStore((s) => s.isMinimized);
  const startedAt = useActiveWorkoutStore((s) => s.startedAt);
  const title = useActiveWorkoutStore((s) => s.title);
  const sessionMode = useActiveWorkoutStore((s) => s.sessionMode);
  const restEndsAt = useActiveWorkoutStore((s) => s.restEndsAt);
  const exercises = useActiveWorkoutStore((s) => s.exercises);
  const setMinimized = useActiveWorkoutStore((s) => s.setMinimized);

  const { completedSets, totalSets } = useMemo(() => {
    let completed = 0;
    let total = 0;
    for (const ex of exercises) {
      total += ex.sets.length;
      for (const s of ex.sets) {
        if (s.completed) completed += 1;
      }
    }
    return { completedSets: completed, totalSets: total };
  }, [exercises]);

  return (
    <AnimatePresence>
      {isActive && isMinimized ? (
        <ActiveWorkoutBannerContent
          key="active-workout-dock"
          startedAt={startedAt}
          title={title}
          sessionMode={sessionMode}
          restEndsAt={restEndsAt}
          completedSets={completedSets}
          totalSets={totalSets}
          onExpand={() => setMinimized(false)}
        />
      ) : null}
    </AnimatePresence>
  );
}
