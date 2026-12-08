'use client';

import { Crown } from 'lucide-react';
import type { SquadMemberView } from '@/lib/api/squad';
import type { SquadMetric } from '@/lib/utils/squadScoring';
import MemberAvatar from './MemberAvatar';
import { metricRawValue, splitMetricValue } from './squadMetrics';

interface SquadRankingProps {
  members: SquadMemberView[];
  metric: SquadMetric;
  selectedUserId: string | null;
  onSelectMember: (userId: string) => void;
}

/**
 * 3+ member fallback. Same single hero card, ranking rows instead of a 1v1.
 */
export default function SquadRanking({
  members,
  metric,
  selectedUserId,
  onSelectMember,
}: SquadRankingProps) {
  const maxValue = Math.max(...members.map((member) => metricRawValue(member, metric)), 1);

  return (
    <section
      aria-label="Tabla de posiciones del día"
      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4"
    >
      <div className="flex items-baseline justify-between gap-2 pb-1">
        <h2 className="text-base font-bold text-[var(--text-primary)]">Hoy</h2>
        <span className="text-xs font-semibold text-[var(--text-muted)]">
          {members.length} participantes
        </span>
      </div>

      <ul className="divide-y divide-[var(--divider)]">
        {members.map((member) => {
          const { value, unit } = splitMetricValue(member, metric);
          const barPct = Math.max(
            4,
            Math.min(100, Math.round((metricRawValue(member, metric) / maxValue) * 100))
          );
          const isSelected = selectedUserId === member.userId;
          const isLeader = member.rank === 1;

          return (
            <li key={member.userId}>
              <button
                type="button"
                onClick={() => onSelectMember(member.userId)}
                aria-pressed={isSelected}
                className={`flex min-h-12 w-full items-center gap-3 py-2 text-left transition-colors active:bg-[var(--surface-raised)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                  isSelected ? 'bg-[var(--surface-raised)]' : ''
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-extrabold tabular-nums ${
                    isLeader
                      ? 'bg-amber-500 text-[#111111]'
                      : 'bg-[var(--surface-inset)] text-[var(--text-muted)]'
                  }`}
                >
                  {isLeader ? <Crown size={12} /> : member.rank}
                </span>
                <MemberAvatar name={member.name} avatarUrl={member.avatarUrl} size={32} />

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate text-sm font-bold text-[var(--text-primary)]">
                      {member.isSelf ? `${member.name} · Vos` : member.name}
                    </span>
                    <span className="shrink-0 text-sm font-black tabular-nums text-[var(--text-primary)]">
                      {value}
                      <span className="ml-1 text-xs font-semibold text-[var(--text-muted)]">
                        {unit}
                      </span>
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--progress-track)]">
                      <div
                        className="h-full rounded-full transition-[width] duration-500 ease-out motion-reduce:transition-none"
                        style={{
                          width: `${barPct}%`,
                          backgroundColor: isLeader
                            ? 'var(--accent-fill)'
                            : 'var(--border-control)',
                        }}
                      />
                    </div>
                    <span className="shrink-0 text-xs tabular-nums text-[var(--text-muted)]">
                      {member.goalsCompleted}/{member.goalsTotal} · {member.streak}d
                    </span>
                  </div>
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
