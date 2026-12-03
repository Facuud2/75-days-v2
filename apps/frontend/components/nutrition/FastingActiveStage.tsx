'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import {
  BarChart3,
  CheckCircle2,
  Clock,
  Flame,
  SlidersHorizontal,
  Target,
  Utensils,
} from 'lucide-react';
import toast from 'react-hot-toast';
import type { FastingSession, FastingStats } from '@/lib/api/health';
import {
  computeFastingClock,
  formatDurationShort,
  getFastingPhase,
  MAX_FASTING_HOURS,
  MIN_RECORDABLE_MINUTES,
} from '@/lib/utils/fasting';
import { useChallengeStore } from '@/store/useChallengeStore';

interface FastingActiveStageProps {
  session: FastingSession;
  stats: FastingStats | null;
  todayDate: string;
  onEndFasting: (options?: { discard?: boolean }) => Promise<void>;
  onOpenAdjust: () => void;
  onOpenStats: () => void;
  onOpenReadOnlyToday: () => void;
}

const RING_SIZE = 212;
const RING_STROKE = 14;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export default function FastingActiveStage({
  session,
  stats,
  todayDate,
  onEndFasting,
  onOpenAdjust,
  onOpenStats,
  onOpenReadOnlyToday,
}: FastingActiveStageProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [clockView, setClockView] = useState<'primary' | 'alternate'>('primary');
  const [isEnding, setIsEnding] = useState(false);
  const [confirmEarlyDiscard, setConfirmEarlyDiscard] = useState(false);
  const autoCapTriggeredRef = useRef(false);

  const logs = useChallengeStore((s) => s.logs);
  const customGoalsTemplate = useChallengeStore((s) => s.customGoalsTemplate);

  useEffect(() => {
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [session.id, session.startedAt]);

  const clock = useMemo(() => computeFastingClock(session, nowMs), [session, nowMs]);
  const phase = useMemo(() => getFastingPhase(clock.elapsedMinutes), [clock.elapsedMinutes]);

  // Auto-close once when live tick crosses the 48h hard cap
  useEffect(() => {
    if (clock.isCappedAt48h && !autoCapTriggeredRef.current) {
      autoCapTriggeredRef.current = true;
      void onEndFasting().then(() => {
        toast('Ayuno cerrado automáticamente al alcanzar el tope de 48 horas.');
      });
    }
  }, [clock.isCappedAt48h, onEndFasting]);

  const isCountdown = session.mode === 'countdown' && typeof session.targetHours === 'number';

  // Resolve linked Dashboard goal details
  const linkedGoal = useMemo(() => {
    if (!session.linkedGoalId) return null;
    const todayLog = logs[todayDate];
    const fromLog = todayLog?.goals?.find(
      (g) => g.id === session.linkedGoalId || g.templateId === session.linkedGoalId
    );
    if (fromLog) return fromLog;
    const fromTemplate = customGoalsTemplate.find((t) => t.id === session.linkedGoalId);
    if (fromTemplate) {
      return {
        id: fromTemplate.id ?? session.linkedGoalId,
        title: fromTemplate.title,
        completed: false,
      };
    }
    return null;
  }, [session.linkedGoalId, logs, todayDate, customGoalsTemplate]);

  // Main orbital display values
  const primaryReadout = useMemo(() => {
    if (!isCountdown) {
      return {
        label: 'Transcurrido',
        time: clock.formattedElapsed,
        hint: `Tope máximo ${MAX_FASTING_HOURS}h`,
      };
    }
    if (clock.isGoalMet) {
      if (clockView === 'alternate') {
        return {
          label: 'Total transcurrido',
          time: clock.formattedElapsed,
          hint: 'Tocá para ver tiempo extra',
        };
      }
      return {
        label: 'Meta cumplida · Extra',
        time: `+${clock.formattedOvertime}`,
        hint: 'Tocá para ver total transcurrido',
      };
    }
    if (clockView === 'alternate') {
      return {
        label: 'Transcurrido',
        time: clock.formattedElapsed,
        hint: 'Tocá para ver restante',
      };
    }
    return {
      label: 'Restante',
      time: clock.formattedRemaining,
      hint: 'Tocá para ver transcurrido',
    };
  }, [isCountdown, clock, clockView]);

  const startDate = useMemo(() => new Date(session.startedAt), [session.startedAt]);
  const estimatedEndDate = useMemo(() => {
    const hours = isCountdown && session.targetHours ? session.targetHours : MAX_FASTING_HOURS;
    return new Date(startDate.getTime() + hours * 3600 * 1000);
  }, [startDate, isCountdown, session.targetHours]);

  const formatShortStamp = (dt: Date) => {
    if (Number.isNaN(dt.getTime())) return '—';
    const dtYmd = format(dt, 'yyyy-MM-dd');
    const timeStr = format(dt, 'HH:mm');
    if (dtYmd === todayDate) return `Hoy ${timeStr}`;
    return `${format(dt, 'EEE d', { locale: es })} ${timeStr}`;
  };

  const strokeDashoffset =
    RING_CIRCUMFERENCE - (clock.progressPct / 100) * RING_CIRCUMFERENCE;
  const ringStrokeColor = clock.isGoalMet ? 'var(--status-success)' : '#b8d420';

  const handleFinishClick = async () => {
    if (clock.elapsedMinutes < MIN_RECORDABLE_MINUTES && !confirmEarlyDiscard) {
      setConfirmEarlyDiscard(true);
      return;
    }
    setIsEnding(true);
    try {
      await onEndFasting({ discard: false });
      toast.success(
        clock.isGoalMet
          ? '¡Ayuno completado y registrado!'
          : `Ayuno guardado (${formatDurationShort(clock.elapsedMinutes)})`
      );
    } catch {
      toast.error('No se pudo finalizar el ayuno');
    } finally {
      setIsEnding(false);
      setConfirmEarlyDiscard(false);
    }
  };

  const handleDiscardEarly = async () => {
    setIsEnding(true);
    try {
      await onEndFasting({ discard: true });
      toast('Ayuno descartado');
    } catch {
      toast.error('No se pudo descartar el ayuno');
    } finally {
      setIsEnding(false);
      setConfirmEarlyDiscard(false);
    }
  };

  const last7Days = stats?.last7Days ?? [];
  const max7DayHours = Math.max(16, ...last7Days.map((d) => d.hours));

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 px-1">
        <h1 className="text-2xl font-extrabold tracking-[-0.025em] text-[var(--text-primary)]">
          Nutrición
        </h1>
        <span className="inline-flex items-center gap-2 rounded-full border border-[#b8d420]/35 bg-[#b8d420]/15 px-3 py-1.5 text-xs font-bold text-[#657900] dark:text-[#b8d420]">
          <span className="h-2 w-2 rounded-full bg-[#b8d420]" aria-hidden="true" />
          {isCountdown ? `En ayuno · ${session.targetHours}h` : 'En ayuno · Libre'}
        </span>
      </div>

      {/* Main Orbital Hero Card */}
      <section
        aria-label="Temporizador de ayuno activo"
        className="relative overflow-hidden rounded-[28px] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 sm:p-6"
      >
        <div
          className="pointer-events-none absolute inset-x-0 -top-24 mx-auto h-56 w-56 rounded-full opacity-20 blur-3xl"
          style={{ background: ringStrokeColor }}
          aria-hidden="true"
        />

        <div className="relative flex flex-col items-center gap-4">
          <button
            type="button"
            onClick={() => isCountdown && setClockView((v) => (v === 'primary' ? 'alternate' : 'primary'))}
            className={`group relative grid place-items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
              isCountdown ? 'cursor-pointer' : 'cursor-default'
            }`}
            style={{ width: RING_SIZE, height: RING_SIZE }}
            aria-label={isCountdown ? 'Alternar entre tiempo restante y transcurrido' : 'Tiempo transcurrido de ayuno'}
          >
            <svg
              width={RING_SIZE}
              height={RING_SIZE}
              viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}
              className="-rotate-90"
              aria-hidden="true"
            >
              <circle
                cx={RING_SIZE / 2}
                cy={RING_SIZE / 2}
                r={RING_RADIUS}
                fill="none"
                stroke="var(--surface-inset)"
                strokeWidth={RING_STROKE}
              />
              <circle
                cx={RING_SIZE / 2}
                cy={RING_SIZE / 2}
                r={RING_RADIUS}
                fill="none"
                stroke={ringStrokeColor}
                strokeWidth={RING_STROKE}
                strokeLinecap="round"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={strokeDashoffset}
                className="transition-[stroke-dashoffset] duration-700 ease-out"
              />
            </svg>

            <div className="relative flex flex-col items-center text-center">
              <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                {primaryReadout.label}
              </span>
              <span
                aria-live="off"
                className="mt-1 text-[38px] font-extrabold leading-none tracking-[-0.03em] text-[var(--text-primary)] tabular-nums"
              >
                {primaryReadout.time}
              </span>
              <span className="mt-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                {primaryReadout.hint}
              </span>
            </div>
          </button>

          {/* Metabolic Phase Pill */}
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)]">
            <Flame size={14} className="text-[#b8d420]" aria-hidden="true" />
            <span>
              <strong className="font-bold">{phase.label}</strong>
              {' · '}
              <span className="tabular-nums text-[var(--text-secondary)]">
                {formatDurationShort(clock.elapsedMinutes)}
              </span>
            </span>
          </div>

          {/* Start & Target Inset Pills */}
          <div className="grid w-full grid-cols-2 gap-2.5">
            <div className="rounded-[16px] border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3.5 py-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                <Clock size={12} aria-hidden="true" />
                <span>Inicio</span>
              </div>
              <div className="mt-0.5 text-sm font-bold text-[var(--text-primary)] tabular-nums">
                {formatShortStamp(startDate)}
              </div>
            </div>
            <div className="rounded-[16px] border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3.5 py-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                <Target size={12} aria-hidden="true" />
                <span>{isCountdown ? `Meta ${session.targetHours}h` : 'Tope 48h'}</span>
              </div>
              <div className="mt-0.5 text-sm font-bold text-[var(--text-primary)] tabular-nums">
                {formatShortStamp(estimatedEndDate)}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2-Column Bento Row: Ritmo 7 días + Meta vinculada */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={onOpenStats}
          className="flex cursor-pointer flex-col justify-between gap-3 rounded-[22px] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 text-left transition-colors hover:bg-[var(--surface-raised)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <div className="flex w-full items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Ritmo 7 días
            </span>
            <BarChart3 size={14} className="text-[var(--text-muted)]" aria-hidden="true" />
          </div>

          <div className="flex h-14 w-full items-end justify-between gap-1.5">
            {(last7Days.length > 0
              ? last7Days
              : ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((dayShort, idx) => ({
                  date: String(idx),
                  dayShort,
                  hours: 0,
                  isToday: idx === 6,
                }))
            ).map((day) => {
              const liveHours = day.isToday
                ? Math.max(day.hours, clock.elapsedMinutes / 60)
                : day.hours;
              const pct = Math.max(12, Math.min(100, Math.round((liveHours / max7DayHours) * 100)));
              return (
                <div
                  key={day.date}
                  className="flex h-full flex-1 flex-col items-center justify-end gap-1"
                >
                  <div
                    className={`w-full rounded-full transition-all ${
                      day.isToday
                        ? 'bg-[#b8d420]'
                        : liveHours > 0
                          ? 'bg-[#b8d420]/45'
                          : 'bg-[var(--surface-inset)]'
                    }`}
                    style={{ height: `${pct}%` }}
                  />
                  <span
                    className={`text-[10px] font-semibold ${
                      day.isToday ? 'text-[#657900] dark:text-[#b8d420]' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {day.dayShort}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="text-xs font-semibold text-[var(--text-primary)] tabular-nums">
            {stats && stats.totalCompleted > 0
              ? `${stats.totalCompleted} ${stats.totalCompleted === 1 ? 'ayuno' : 'ayunos'} · ${stats.avgDurationHours}h prom`
              : 'Ver estadísticas e historial →'}
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenAdjust}
          className="flex cursor-pointer flex-col justify-between gap-3 rounded-[22px] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 text-left transition-colors hover:bg-[var(--surface-raised)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <div className="flex w-full items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Meta del día
            </span>
            <CheckCircle2
              size={14}
              className={linkedGoal?.completed ? 'text-[var(--status-success)]' : 'text-[var(--text-muted)]'}
              aria-hidden="true"
            />
          </div>

          {linkedGoal ? (
            <>
              <div>
                <div className="truncate text-sm font-bold text-[var(--text-primary)]">
                  {linkedGoal.title}
                </div>
                <div className="mt-0.5 text-xs text-[var(--text-muted)] tabular-nums">
                  Dashboard · {Math.round(clock.progressPct)}%
                </div>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-inset)]">
                <div
                  className="h-full rounded-full bg-[var(--accent-fill)] transition-all duration-500"
                  style={{ width: `${Math.min(100, clock.progressPct)}%` }}
                />
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                {clock.isGoalMet ? 'Lista para marcar al finalizar' : 'Se marca al cumplir la meta'}
              </div>
            </>
          ) : (
            <>
              <div>
                <div className="text-sm font-bold text-[var(--text-primary)]">
                  Sin meta vinculada
                </div>
                <div className="mt-1 text-xs text-[var(--text-muted)]">
                  Podés vincular este ayuno a una meta diaria del Dashboard.
                </div>
              </div>
              <div className="text-xs font-semibold text-[var(--accent-text)]">
                Vincular desde Ajustar →
              </div>
            </>
          )}
        </button>
      </section>

      {/* Early-finish guard (< 15 min) */}
      {confirmEarlyDiscard ? (
        <div className="rounded-[20px] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            Llevás menos de {MIN_RECORDABLE_MINUTES} minutos de ayuno.
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            ¿Querés descartarlo para no ensuciar tus estadísticas o guardarlo igual?
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isEnding}
              onClick={() => void handleDiscardEarly()}
              className="min-h-[44px] flex-1 cursor-pointer rounded-full bg-[var(--surface-inset)] px-4 text-xs font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-raised)]"
            >
              Descartar
            </button>
            <button
              type="button"
              disabled={isEnding}
              onClick={() => void handleFinishClick()}
              className="min-h-[44px] flex-1 cursor-pointer rounded-full bg-[var(--accent-fill)] px-4 text-xs font-bold text-[var(--on-accent)] transition-opacity hover:opacity-90"
            >
              Guardar igual
            </button>
            <button
              type="button"
              disabled={isEnding}
              onClick={() => setConfirmEarlyDiscard(false)}
              className="min-h-[44px] cursor-pointer rounded-full px-3 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              Seguir
            </button>
          </div>
        </div>
      ) : (
        /* Primary Actions */
        <div className="space-y-2.5 pt-1">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={isEnding}
              onClick={() => void handleFinishClick()}
              className="min-h-[48px] flex-1 cursor-pointer rounded-full bg-[var(--accent-fill)] px-5 text-sm font-bold text-[var(--on-accent)] transition-all hover:opacity-95 active:scale-[0.98] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              {isEnding ? 'Finalizando…' : 'Finalizar ayuno'}
            </button>
            <button
              type="button"
              disabled={isEnding}
              onClick={onOpenAdjust}
              className="inline-flex min-h-[48px] cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-raised)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <SlidersHorizontal size={15} aria-hidden="true" />
              <span>Ajustar</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenReadOnlyToday}
            className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-full text-xs font-semibold text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <Utensils size={13} aria-hidden="true" />
            <span>Ver resumen de hoy (solo lectura)</span>
          </button>
        </div>
      )}
    </div>
  );
}
