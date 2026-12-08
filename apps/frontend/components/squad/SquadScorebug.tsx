'use client';

import { HelpCircle } from 'lucide-react';
import type { SquadMemberView } from '@/lib/api/squad';
import type { SquadMetric } from '@/lib/utils/squadScoring';
import MemberAvatar from './MemberAvatar';
import { diffUnit, metricRawValue, splitMetricValue, tugShares } from './squadMetrics';

interface SquadScorebugProps {
  left: SquadMemberView;
  right: SquadMemberView | null;
  metric: SquadMetric;
  dateLabel: string;
  day: number | null;
  recentlyUpdated: boolean;
  onSelectMember: (userId: string) => void;
  onOpenScoring: () => void;
  onShareCode: () => void;
}

function buildDiffLabel(
  left: SquadMemberView,
  right: SquadMemberView | null,
  metric: SquadMetric
): string {
  if (!right) return 'Esperando rival';
  const leftValue = metricRawValue(left, metric);
  const rightValue = metricRawValue(right, metric);
  if (leftValue === rightValue) return 'Empate';

  const leader = leftValue > rightValue ? left : right;
  const diff = Math.abs(leftValue - rightValue).toLocaleString('es-AR');
  return `${leader.isSelf ? 'Vos' : leader.name} +${diff} ${diffUnit(metric)}`;
}

function PlayerColumn({
  member,
  metric,
  align,
  onSelect,
}: {
  member: SquadMemberView;
  metric: SquadMetric;
  align: 'left' | 'right';
  onSelect: (userId: string) => void;
}) {
  const isRight = align === 'right';
  const { value, unit } = splitMetricValue(member, metric);
  const secondary =
    member.hasActiveChallenge === false
      ? `Sin desafío · Nv.${member.level}`
      : `${member.streak}d racha`;

  return (
    <button
      type="button"
      onClick={() => onSelect(member.userId)}
      aria-label={`Ver el día de ${member.isSelf ? 'vos' : member.name}`}
      className={`min-w-0 rounded-xl p-1 transition-[background-color,opacity] duration-150 ease-out hover:bg-[var(--surface-raised)] active:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
        isRight ? 'text-right' : 'text-left'
      }`}
    >
      <div className={`flex items-center gap-2 ${isRight ? 'flex-row-reverse' : ''}`}>
        <MemberAvatar name={member.name} avatarUrl={member.avatarUrl} size={36} />
        <div className="min-w-0">
          <p className="truncate text-sm font-bold leading-tight text-[var(--text-primary)]">
            {member.name}
          </p>
          <p className="truncate text-xs text-[var(--text-muted)]">
            {member.isSelf ? `Vos · ${secondary}` : secondary}
          </p>
        </div>
      </div>

      <div className={`mt-2.5 flex items-baseline gap-1 ${isRight ? 'justify-end' : ''}`}>
        <span className="text-[32px] font-black leading-none tracking-tight tabular-nums text-[var(--text-primary)]">
          {value}
        </span>
        <span className="text-xs font-semibold text-[var(--text-muted)]">{unit}</span>
      </div>
      <p className="mt-1 text-xs tabular-nums text-[var(--text-muted)]">
        {member.goalsCompleted}/{member.goalsTotal} metas
      </p>
    </button>
  );
}

/**
 * The only card on the page: today's 1v1 scoreboard with a single
 * full-width tug-of-war bar.
 */
export default function SquadScorebug({
  left,
  right,
  metric,
  dateLabel,
  day,
  recentlyUpdated,
  onSelectMember,
  onOpenScoring,
  onShareCode,
}: SquadScorebugProps) {
  const { leftPct, rightPct } = tugShares(left, right, metric);
  const diffLabel = buildDiffLabel(left, right, metric);
  const barLabel = right
    ? `Vos ${leftPct}% del marcador de hoy, ${right.name} ${rightPct}%`
    : 'Todavía no hay rival en el duelo';

  return (
    <section
      aria-label="Marcador del día"
      className={`space-y-4 rounded-2xl border bg-[var(--surface-card)] p-4 transition-[border-color,box-shadow] duration-300 ${
        recentlyUpdated
          ? 'border-emerald-400/60 shadow-[0_0_20px_rgba(16,185,129,0.14)]'
          : 'border-[var(--border-subtle)]'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-[var(--text-muted)]">
          {dateLabel}
          {day ? ` · Día ${day}/75` : ''}
        </p>
        <button
          type="button"
          onClick={onOpenScoring}
          aria-label="¿Cómo se puntúa?"
          className="hit-44 inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)] active:bg-[var(--surface-raised)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <HelpCircle size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
        <PlayerColumn member={left} metric={metric} align="left" onSelect={onSelectMember} />

        <div className="flex items-center justify-center px-1 pb-8">
          <span
            aria-hidden="true"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-xs font-black tracking-wider"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-text)' }}
          >
            VS
          </span>
        </div>

        {right ? (
          <PlayerColumn member={right} metric={metric} align="right" onSelect={onSelectMember} />
        ) : (
          <div className="flex min-w-0 flex-col items-end justify-center pb-1 text-right">
            <p className="text-sm font-bold text-[var(--text-muted)]">Sin rival aún</p>
            <button
              type="button"
              onClick={onShareCode}
              className="mt-1 inline-flex min-h-11 items-center text-xs font-bold text-[var(--accent-text)] underline-offset-2 hover:underline active:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              Compartir código
            </button>
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        <div
          role="img"
          aria-label={barLabel}
          className="flex h-2 w-full overflow-hidden rounded-full bg-[var(--progress-track)]"
        >
          <div
            className="h-full transition-[width] duration-500 ease-out motion-reduce:transition-none"
            style={{ width: `${leftPct}%`, backgroundColor: 'var(--accent-fill)' }}
          />
          {right && (
            <div
              className="h-full transition-[width] duration-500 ease-out motion-reduce:transition-none"
              style={{ width: `${rightPct}%`, backgroundColor: 'var(--border-control)' }}
            />
          )}
        </div>
        <div className="grid grid-cols-3 items-baseline gap-2 text-xs tabular-nums">
          <span className="font-semibold text-[var(--accent-text)]">{leftPct}%</span>
          <span className="truncate text-center font-semibold text-[var(--text-primary)]">
            {diffLabel}
          </span>
          <span className="text-right text-[var(--text-muted)]">{rightPct}%</span>
        </div>
      </div>
    </section>
  );
}
