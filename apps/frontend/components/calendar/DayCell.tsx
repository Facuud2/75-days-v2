'use client';

import type { ChallengeDay } from '@/lib/calendar/challengeDays';

const statusLabels = {
  success: 'Completado',
  fail: 'No cumplido',
  rest: 'Descanso',
  pending: 'Pendiente',
  future: 'Futuro',
  inactive: 'Fuera del reto',
} as const;

const dotColorByStatus: Record<ChallengeDay['status'], string | null> = {
  success: 'bg-[var(--status-success)]',
  fail: 'bg-[var(--status-danger)]',
  rest: 'bg-[var(--status-info)]',
  pending: 'bg-[var(--status-warning)]',
  future: null,
  inactive: null,
};

export default function DayCell({
  day,
  selected = false,
  onSelect,
  tabIndex = 0,
  onKeyDown,
  buttonRef,
}: {
  day: ChallengeDay;
  selected?: boolean;
  onSelect: () => void;
  tabIndex?: number;
  onKeyDown?: (event: React.KeyboardEvent<HTMLButtonElement>) => void;
  buttonRef?: (element: HTMLButtonElement | null) => void;
}) {
  const statusLabel = statusLabels[day.status];
  const goalsLabel = day.totalGoals ? `, ${day.completedGoals} de ${day.totalGoals} metas` : '';
  const dotClass = dotColorByStatus[day.status];

  return (
    <button
      type="button"
      ref={buttonRef}
      onClick={onSelect}
      onKeyDown={onKeyDown}
      tabIndex={tabIndex}
      aria-pressed={selected}
      aria-current={day.isToday ? 'date' : undefined}
      aria-label={`Día ${day.dayNumber}, ${day.date}: ${statusLabel}${goalsLabel}`}
      data-testid={`challenge-day-${day.dayNumber}`}
      className={`calendar-day group relative flex min-h-[2.6rem] w-full cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] ${
        day.status === 'future' || day.status === 'inactive'
          ? 'text-[var(--text-muted)]'
          : 'text-[var(--text-primary)]'
      }`}
    >
      <span
        className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold tabular-nums transition-colors ${
          selected
            ? 'bg-[var(--accent-fill)] text-[var(--on-accent)] font-bold shadow-sm'
            : day.isToday
              ? 'ring-1.5 ring-[var(--accent-text)] text-[var(--accent-text)] font-bold'
              : 'group-hover:bg-[var(--surface-inset)]'
        }`}
      >
        {day.dayNumber}
      </span>
      <span className="flex h-1.5 items-center justify-center" aria-hidden="true">
        {dotClass ? <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} /> : null}
      </span>
    </button>
  );
}
