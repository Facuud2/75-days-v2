'use client';

import { useEffect, useMemo } from 'react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { Check, ChevronLeft, ChevronRight, Circle, Flame, Footprints, Trophy } from 'lucide-react';
import type { ChallengeDay } from '@/lib/calendar/challengeDays';
import { formatDurationShort } from '@/lib/utils/fasting';
import { useChallengeStore } from '@/store/useChallengeStore';
import { useHealthStore } from '@/store/useHealthStore';
import { getQuestTasksForDate, useQuestStore } from '@/store/useQuestStore';
import { parseProgressPhotos } from '@/lib/utils/progressPhotos';

const STATUS_META: Record<
  ChallengeDay['status'],
  { label: string; subtitle: string; className: string }
> = {
  success: {
    label: 'Completado',
    subtitle: 'Todo al día',
    className: 'bg-[var(--status-success)]/15 text-[var(--status-success)]',
  },
  fail: {
    label: 'No cumplido',
    subtitle: 'Día cerrado',
    className: 'bg-[var(--status-danger)]/15 text-[var(--status-danger)]',
  },
  rest: {
    label: 'Descanso',
    subtitle: 'Recuperación',
    className: 'bg-[var(--status-info)]/15 text-[var(--status-info)]',
  },
  pending: {
    label: 'Pendiente',
    subtitle: 'En curso',
    className: 'bg-[var(--status-warning)]/15 text-[var(--status-warning)]',
  },
  future: {
    label: 'Próximo',
    subtitle: 'Por venir',
    className: 'bg-[var(--surface-inset)] text-[var(--text-muted)]',
  },
  inactive: {
    label: 'Fuera del reto',
    subtitle: 'Sin reto activo',
    className: 'bg-[var(--surface-inset)] text-[var(--text-muted)]',
  },
};

function capitalize(value: string): string {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

export default function SelectedDayPanel({
  day,
  onPreviousDay,
  onNextDay,
}: {
  day: ChallengeDay;
  onPreviousDay?: () => void;
  onNextDay?: () => void;
}) {
  const customGoalsTemplate = useChallengeStore((s) => s.customGoalsTemplate);
  const dayNutrition = useHealthStore((s) => s.dailyStatsByDate[day.date]);
  const fetchProfileBundle = useHealthStore((s) => s.fetchProfileBundle);
  const quests = useQuestStore((s) => s.quests);
  const fetchQuests = useQuestStore((s) => s.fetchQuests);

  const isFuture = day.status === 'future' || day.status === 'inactive';

  useEffect(() => {
    if (!isFuture) {
      void fetchProfileBundle(day.date, { skipCoreProfile: true });
      if (!quests.length) {
        void fetchQuests();
      }
    }
  }, [day.date, fetchProfileBundle, fetchQuests, isFuture, quests.length]);

  const goals = useMemo(() => {
    if (day.log?.goals?.length) return day.log.goals;
    if (isFuture || !customGoalsTemplate?.length) return [];
    return customGoalsTemplate
      .filter((g) => (g.cadence || 'daily') === 'daily')
      .map((g, idx) => ({
        ...g,
        id: g.id ? `template-${g.id}` : `template-${idx}`,
        completed: false,
        currentValue: 0,
      }));
  }, [day.log?.goals, isFuture, customGoalsTemplate]);

  const applicableQuests = useMemo(() => {
    if (isFuture) return [];
    return quests
      .map((quest) => ({
        quest,
        evalState: getQuestTasksForDate(quest, day.date),
      }))
      .filter((entry) => entry.evalState.applicable && entry.evalState.tasks.length > 0);
  }, [quests, day.date, isFuture]);

  const completedCount = goals.filter((g) => g.completed).length;
  const photoCount = parseProgressPhotos(day.log?.photoUrl).length;
  const statusMeta = STATUS_META[day.status];
  const consumedKcal = dayNutrition?.consumed ? Math.round(dayNutrition.consumed) : 0;

  const dateTitle = day.isToday
    ? `${capitalize(format(day.dateValue, 'EEEE d', { locale: es }))} · Hoy`
    : capitalize(format(day.dateValue, "EEEE d 'de' MMM", { locale: es }));

  return (
    <section
      aria-label={`Pulso del día ${day.dayNumber}`}
      className="rounded-[22px] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 sm:p-5 lg:sticky lg:top-6"
    >
      {/* Cabecera limpia sin truncado */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-base font-bold tracking-[-0.01em] text-[var(--text-primary)]">
            {dateTitle}
          </h2>
          <p className="mt-0.5 text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
            Día {day.dayNumber} de 75 · {statusMeta.subtitle}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <span
            className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold tabular-nums ${statusMeta.className}`}
          >
            {goals.length > 0 ? `${completedCount} / ${goals.length} metas` : statusMeta.label}
          </span>
          <button
            type="button"
            disabled={!onPreviousDay}
            onClick={onPreviousDay}
            aria-label="Día anterior"
            className="grid h-7 w-7 cursor-pointer place-items-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-inset)] text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-raised)] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ChevronLeft size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={!onNextDay}
            onClick={onNextDay}
            aria-label="Día siguiente"
            className="grid h-7 w-7 cursor-pointer place-items-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-inset)] text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-raised)] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ChevronRight size={14} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Chips de lectura rápida (metas + misiones) */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {goals.length > 0 ? (
          goals.map((goal) => {
            const hasTarget =
              (goal.measurementType === 'count' || goal.measurementType === 'numeric') &&
              typeof goal.targetValue === 'number' &&
              goal.targetValue > 0;
            const currentVal =
              typeof goal.currentValue === 'number'
                ? goal.currentValue
                : goal.completed
                  ? goal.targetValue ?? 1
                  : 0;

            return (
              <span
                key={goal.id}
                className={`inline-flex items-center gap-1.5 rounded-[10px] border px-2.5 py-1.5 text-xs font-medium ${
                  goal.completed
                    ? 'border-[var(--status-success)]/25 bg-[var(--status-success)]/10 text-[var(--status-success)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-inset)] text-[var(--text-muted)]'
                }`}
              >
                {goal.completed ? (
                  <Check size={12} strokeWidth={2.75} aria-hidden="true" />
                ) : (
                  <Circle size={10} aria-hidden="true" />
                )}
                <span>{goal.title}</span>
                {hasTarget && (
                  <span className="tabular-nums opacity-80">
                    {currentVal}/{goal.targetValue}
                    {goal.targetUnit ? ` ${goal.targetUnit}` : ''}
                  </span>
                )}
              </span>
            );
          })
        ) : (
          <p className="text-xs text-[var(--text-muted)]">
            {isFuture
              ? 'Este día todavía está por venir.'
              : 'Sin metas registradas en esta fecha.'}
          </p>
        )}

        {applicableQuests.map(({ quest, evalState }) => {
          const done = evalState.tasks.filter((t) => t.completed).length;
          return (
            <span
              key={quest.id}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)]"
            >
              <Trophy size={11} className="text-[var(--status-success)]" aria-hidden="true" />
              <span>{quest.title}</span>
              <span className="tabular-nums text-[var(--text-muted)]">
                {done}/{evalState.tasks.length}
              </span>
            </span>
          );
        })}
      </div>

      {/* Línea compacta de pasos / comidas / ayuno / nota si existen */}
      {!isFuture && dayNutrition && (dayNutrition.steps ?? 0) > 0 && (
        <p className="mt-2.5 flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)] tabular-nums">
          <Footprints size={12} className="shrink-0 text-emerald-500" aria-hidden="true" />
          <span>
            Pasos: {(dayNutrition.steps ?? 0).toLocaleString('es-AR')} /{' '}
            {(dayNutrition.stepGoal ?? 8000).toLocaleString('es-AR')}
          </span>
        </p>
      )}
      {!isFuture && dayNutrition && dayNutrition.meals.length > 0 && (
        <p className="mt-2.5 truncate text-[11px] text-[var(--text-muted)]">
          Comidas: {dayNutrition.meals.map((m) => m.name).join(', ')}
        </p>
      )}
      {!isFuture && dayNutrition?.fastingSessions && dayNutrition.fastingSessions.length > 0 && (
        <p className="mt-1 flex items-center gap-1.5 truncate text-[11px] font-medium text-[#657900] dark:text-[#b8d420] tabular-nums">
          <Flame size={11} aria-hidden="true" />
          <span>
            Ayuno:{' '}
            {dayNutrition.fastingSessions
              .map((f) => {
                const start = format(new Date(f.startedAt), 'HH:mm');
                if (f.status === 'active') return `En curso (desde ${start})`;
                const dur = formatDurationShort(f.durationMin ?? 0);
                const end = f.endedAt ? format(new Date(f.endedAt), 'HH:mm') : '';
                return end ? `${dur} (${start}–${end})` : dur;
              })
              .join(' · ')}
          </span>
        </p>
      )}
      {!isFuture && day.log?.notes?.trim() && (
        <p className="mt-1 truncate text-[11px] italic text-[var(--text-muted)]">
          “{day.log.notes.trim()}”
        </p>
      )}

      {/* Pie de métricas en una línea */}
      {!isFuture && (
        <div className="mt-3 flex items-center justify-between border-t border-[var(--divider)] pt-2.5 text-xs tabular-nums text-[var(--text-muted)]">
          <span>
            <strong className="font-semibold text-[var(--text-primary)]">
              {consumedKcal > 0 ? consumedKcal : '—'}
            </strong>{' '}
            kcal
          </span>
          <span>
            <strong className="font-semibold text-[var(--text-primary)]">
              {day.log?.weight ? day.log.weight : '—'}
            </strong>{' '}
            kg
          </span>
          <span>
            <strong className="font-semibold text-[var(--text-primary)]">{photoCount}</strong>{' '}
            {photoCount === 1 ? 'foto' : 'fotos'}
          </span>
        </div>
      )}
    </section>
  );
}
