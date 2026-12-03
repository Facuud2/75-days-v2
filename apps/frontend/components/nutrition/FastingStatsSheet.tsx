'use client';

import { useEffect } from 'react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { AnimatePresence, motion, useDragControls, useReducedMotion } from 'motion/react';
import { Award, CalendarDays, Clock, Flame, X } from 'lucide-react';
import type { FastingSession, FastingStats } from '@/lib/api/health';
import { formatDurationShort } from '@/lib/utils/fasting';
import {
  REDUCED_MOTION_TRANSITION,
  SHEET_ENTER_SPRING,
  SHEET_EXIT_TRANSITION,
  shouldDismissSheet,
} from '@/lib/motion/sheetPhysics';

interface FastingStatsSheetProps {
  isOpen: boolean;
  stats: FastingStats | null;
  history: FastingSession[];
  onClose: () => void;
}

export default function FastingStatsSheet({
  isOpen,
  stats,
  history,
  onClose,
}: FastingStatsSheetProps) {
  const dragControls = useDragControls();
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const enterTransition = reduceMotion ? REDUCED_MOTION_TRANSITION : SHEET_ENTER_SPRING;
  const exitTransition = reduceMotion ? REDUCED_MOTION_TRANSITION : SHEET_EXIT_TRANSITION;

  const weekdayBreakdown = stats?.weekdayBreakdown ?? [];
  const maxWeekdayCount = Math.max(1, ...weekdayBreakdown.map((w) => w.count));

  return (
    <AnimatePresence>
      {isOpen ? (
        <motion.div
          className="fixed inset-0 z-[95] flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="presentation"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0.1 : 0.18 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="fasting-stats-title"
            className="max-h-[90dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-[24px] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] pt-3 sm:rounded-[24px] sm:pb-5"
            initial={reduceMotion ? { opacity: 0 } : { y: '100%' }}
            animate={reduceMotion ? { opacity: 1 } : { y: 0, transition: enterTransition }}
            exit={reduceMotion ? { opacity: 0 } : { y: '100%', transition: exitTransition }}
            drag="y"
            dragListener={false}
            dragControls={dragControls}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.04, bottom: 0.42 }}
            onDragEnd={(_, info) => {
              if (shouldDismissSheet(info.offset.y, info.velocity.y)) onClose();
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="mx-auto mb-3 h-1.5 w-11 cursor-grab touch-none rounded-full bg-[var(--border-control)]/40 active:cursor-grabbing sm:hidden"
              aria-hidden="true"
              onPointerDown={(e) => dragControls.start(e)}
            />

            <div className="flex items-center justify-between gap-3">
              <div>
                <h2
                  id="fasting-stats-title"
                  className="text-lg font-extrabold tracking-[-0.02em] text-[var(--text-primary)]"
                >
                  Estadísticas de ayuno
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Tu historial, horarios habituales y días con más constancia.
                </p>
              </div>
              <button
                type="button"
                aria-label="Cerrar estadísticas"
                onClick={onClose}
                className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--surface-inset)] text-[var(--text-secondary)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
              >
                <X size={18} />
              </button>
            </div>

            {/* KPI Grid */}
            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] p-3">
                <div className="text-[11px] font-semibold text-[var(--text-muted)]">Ayunos</div>
                <div className="mt-1 text-xl font-extrabold text-[var(--text-primary)] tabular-nums">
                  {stats?.totalCompleted ?? 0}
                </div>
              </div>
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] p-3">
                <div className="text-[11px] font-semibold text-[var(--text-muted)]">Promedio</div>
                <div className="mt-1 text-xl font-extrabold text-[var(--text-primary)] tabular-nums">
                  {stats?.avgDurationHours ?? 0}h
                </div>
              </div>
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] p-3">
                <div className="text-[11px] font-semibold text-[var(--text-muted)]">Racha</div>
                <div className="mt-1 text-xl font-extrabold text-[#657900] dark:text-[#b8d420] tabular-nums">
                  {stats?.currentStreakDays ?? 0}d
                </div>
              </div>
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] p-3">
                <div className="text-[11px] font-semibold text-[var(--text-muted)]">Más largo</div>
                <div className="mt-1 text-xl font-extrabold text-[var(--text-primary)] tabular-nums">
                  {stats?.longestDurationHours ?? 0}h
                </div>
              </div>
            </div>

            {/* Typical Schedule */}
            <div className="mt-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                  <Clock size={14} className="text-[#b8d420]" aria-hidden="true" />
                  Horario habitual
                </span>
                <span className="text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
                  {stats?.typicalStartTime && stats?.typicalEndTime
                    ? `Inicio ~${stats.typicalStartTime} · Fin ~${stats.typicalEndTime}`
                    : 'Sin datos suficientes'}
                </span>
              </div>
              {stats && stats.totalHours > 0 && (
                <p className="mt-1.5 text-[11px] text-[var(--text-muted)] tabular-nums">
                  Acumulaste <strong>{stats.totalHours} horas</strong> totales de ayuno registrado.
                </p>
              )}
            </div>

            {/* Weekday Distribution */}
            {weekdayBreakdown.length > 0 && (
              <div className="mt-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] p-3.5">
                <div className="mb-3 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                    <CalendarDays size={14} aria-hidden="true" />
                    Frecuencia por día de la semana
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">Cantidad</span>
                </div>
                <div className="grid h-20 grid-cols-7 items-end gap-2">
                  {weekdayBreakdown.map((day) => {
                    const pct =
                      day.count === 0
                        ? 10
                        : Math.max(20, Math.round((day.count / maxWeekdayCount) * 100));
                    return (
                      <div
                        key={day.dayIndex}
                        className="flex h-full flex-col items-center justify-end gap-1"
                        title={`${day.label}: ${day.count} ayunos (${day.avgHours}h prom)`}
                      >
                        <span className="text-[10px] font-semibold text-[var(--text-muted)] tabular-nums">
                          {day.count > 0 ? day.count : ''}
                        </span>
                        <div
                          className={`w-full max-w-[22px] rounded-full ${
                            day.count > 0 ? 'bg-[#b8d420]' : 'bg-[var(--surface-card)]'
                          }`}
                          style={{ height: `${pct}%` }}
                        />
                        <span className="text-[11px] font-bold text-[var(--text-secondary)]">
                          {day.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Recent History */}
            <div className="mt-4">
              <h3 className="text-xs font-bold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                Historial reciente
              </h3>
              {history.length === 0 ? (
                <div className="mt-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] p-4 text-center text-xs text-[var(--text-muted)]">
                  Todavía no tenés ayunos completados. Cuando termines el primero va a aparecer acá.
                </div>
              ) : (
                <div className="mt-2 space-y-2">
                  {history.slice(0, 15).map((item) => {
                    const start = new Date(item.startedAt);
                    const end = item.endedAt ? new Date(item.endedAt) : null;
                    const dateLabel = Number.isNaN(start.getTime())
                      ? item.date
                      : format(start, "EEE d 'de' MMM", { locale: es });
                    const rangeLabel =
                      !Number.isNaN(start.getTime()) && end && !Number.isNaN(end.getTime())
                        ? `${format(start, 'HH:mm')} → ${format(end, 'HH:mm')}`
                        : format(start, 'HH:mm');
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs font-bold capitalize text-[var(--text-primary)]">
                            <span>{dateLabel}</span>
                            {item.status === 'capped' && (
                              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                                Tope 48h
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-[11px] text-[var(--text-muted)] tabular-nums">
                            {rangeLabel} ·{' '}
                            {item.mode === 'countdown' && item.targetHours
                              ? `Meta ${item.targetHours}h`
                              : 'Contador libre'}
                          </div>
                        </div>
                        <div className="inline-flex shrink-0 items-center gap-1.5 text-sm font-extrabold text-[var(--text-primary)] tabular-nums">
                          {item.targetHours && (item.durationMin ?? 0) >= item.targetHours * 60 ? (
                            <Award size={14} className="text-[#b8d420]" aria-hidden="true" />
                          ) : (
                            <Flame size={14} className="text-[var(--text-muted)]" aria-hidden="true" />
                          )}
                          <span>{formatDurationShort(item.durationMin ?? 0)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
