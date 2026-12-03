'use client';

import type { ChallengeDay } from '@/lib/calendar/challengeDays';
import DayCell from '@/components/calendar/DayCell';

const PHASES = [
  { label: 'Días 1–25', start: 0, end: 25 },
  { label: 'Días 26–50', start: 25, end: 50 },
  { label: 'Días 51–75', start: 50, end: 75 },
] as const;

export default function ChallengeOverviewGrid({
  days,
  selectedDayNumber,
  onSelectDay,
}: {
  days: ChallengeDay[];
  selectedDayNumber: number;
  onSelectDay: (dayNumber: number) => void;
}) {
  return (
    <div className="space-y-4">
      {PHASES.map((phase) => {
        const slice = days.slice(phase.start, phase.end);
        if (!slice.length) return null;
        const completed = slice.filter((d) => d.status === 'success' || d.status === 'rest').length;

        return (
          <div key={phase.label} className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">{phase.label}</span>
              <span className="font-medium tabular-nums text-[var(--text-muted)]">
                {completed}/{slice.length}
              </span>
            </div>
            <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
              {slice.map((day) => (
                <DayCell
                  key={day.dayNumber}
                  day={day}
                  selected={day.dayNumber === selectedDayNumber}
                  onSelect={() => onSelectDay(day.dayNumber)}
                />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
