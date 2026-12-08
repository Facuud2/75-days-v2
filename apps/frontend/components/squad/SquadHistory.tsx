'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import type { SquadPayload } from '@/lib/api/squad';
import MemberAvatar from './MemberAvatar';

interface SquadHistoryProps {
  squad: SquadPayload;
  selfStreak: number;
  onSelectDate: (date: string) => void;
}

const STATUS_LABEL: Record<string, string> = {
  success: 'completo',
  fail: 'fallido',
  pending: 'pendiente',
  none: 'sin registro',
};

function cellVisual(status: string): { className: string; style: React.CSSProperties } {
  if (status === 'success') {
    return {
      className: 'border-2',
      style: {
        borderColor: 'var(--status-success)',
        backgroundColor: 'color-mix(in srgb, var(--status-success) 18%, transparent)',
        color: 'var(--text-primary)',
      },
    };
  }
  if (status === 'fail') {
    return {
      className: 'border-2 border-dashed',
      style: {
        borderColor: 'var(--status-danger)',
        backgroundColor: 'color-mix(in srgb, var(--status-danger) 16%, transparent)',
        color: 'var(--text-primary)',
      },
    };
  }
  if (status === 'pending') {
    return {
      className: 'border border-dashed',
      style: {
        borderColor: 'var(--status-warning)',
        backgroundColor: 'color-mix(in srgb, var(--status-warning) 14%, transparent)',
        color: 'var(--text-primary)',
      },
    };
  }
  return {
    className: 'border border-transparent bg-[var(--surface-inset)]',
    style: { color: 'var(--text-muted)' },
  };
}

/**
 * Collapsed 14-day comparative grid. Cells are 44px tall, announce date +
 * member + status, and use border style (solid vs dashed) so state does not
 * depend on colour alone.
 */
export default function SquadHistory({ squad, selfStreak, onSelectDate }: SquadHistoryProps) {
  const [open, setOpen] = useState(false);

  return (
    <section className="border-t border-[var(--divider)] pt-1">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="squad-history-panel"
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-11 w-full items-center justify-between gap-2 text-left transition-colors active:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
      >
        <span className="text-sm font-semibold text-[var(--text-primary)]">
          Historial de 14 días
          {selfStreak > 0 ? (
            <span className="font-normal text-[var(--text-muted)]"> · {selfStreak}d racha</span>
          ) : null}
        </span>
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-muted)]">
          {open ? 'Ocultar' : 'Ver'}
          <ChevronDown
            size={16}
            aria-hidden="true"
            className={`transition-transform duration-150 motion-reduce:transition-none ${
              open ? 'rotate-180' : ''
            }`}
          />
        </span>
      </button>

      {open && (
        <div id="squad-history-panel" className="space-y-4 pb-3 pt-2">
          <ul className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
            <li className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 rounded-full"
                style={{ border: '2px solid var(--status-success)' }}
              />
              Completo
            </li>
            <li className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 rounded-full"
                style={{ border: '2px dashed var(--status-danger)' }}
              />
              Fallido
            </li>
            <li className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 rounded-full"
                style={{ border: '1px dashed var(--status-warning)' }}
              />
              Pendiente
            </li>
          </ul>

          {squad.members.map((member) => {
            const completedDays = squad.historyDays.reduce((acc, day) => {
              const cell = day.members.find((entry) => entry.userId === member.userId);
              return cell?.status === 'success' ? acc + 1 : acc;
            }, 0);

            return (
              <div key={member.userId} className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <MemberAvatar name={member.name} avatarUrl={member.avatarUrl} size={24} />
                    <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
                      {member.isSelf ? 'Vos' : member.name}
                    </span>
                  </div>
                  <span className="shrink-0 text-xs font-semibold tabular-nums text-[var(--text-muted)]">
                    {completedDays}/14 días
                  </span>
                </div>

                <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                  {squad.historyDays.map((day) => {
                    const cell = day.members.find((entry) => entry.userId === member.userId);
                    const status = cell?.status ?? 'none';
                    const visual = cellVisual(status);
                    const isSelected = day.date === squad.selectedDate;
                    const dateLabel = format(parseISO(day.date), "d 'de' MMMM", { locale: es });
                    const memberLabel = member.isSelf ? 'vos' : member.name;

                    return (
                      <button
                        key={day.date}
                        type="button"
                        aria-pressed={isSelected}
                        aria-label={`${dateLabel}: ${STATUS_LABEL[status] ?? status}, ${memberLabel}, ${
                          cell?.completionPct ?? 0
                        }% de metas`}
                        onClick={() => onSelectDate(day.date)}
                        className={`h-11 rounded-xl text-xs font-bold tabular-nums transition-colors active:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${visual.className} ${
                          isSelected
                            ? 'ring-2 ring-[var(--accent-fill)] ring-offset-2 ring-offset-[var(--surface-page)]'
                            : ''
                        }`}
                        style={visual.style}
                      >
                        {day.date.slice(8, 10)}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
