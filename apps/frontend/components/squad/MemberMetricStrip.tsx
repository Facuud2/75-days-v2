'use client';

import type { SquadMemberView } from '@/lib/api/squad';

interface MemberMetricStripProps {
  member: SquadMemberView;
}

/**
 * Three-metric strip separated by hairlines (no box inside a box).
 */
export default function MemberMetricStrip({ member }: MemberMetricStripProps) {
  const optional =
    member.caloriesConsumed !== null || member.weight !== null
      ? [
          member.caloriesConsumed !== null && member.dailyCalorieGoal !== null
            ? `${Math.round(member.caloriesConsumed)} / ${member.dailyCalorieGoal} kcal`
            : null,
          member.weight !== null ? `${member.weight} kg` : null,
        ].filter(Boolean).join(' · ')
      : '';

  return (
    <div>
      <dl className="grid grid-cols-3 divide-x divide-[var(--divider)] border-y border-[var(--divider)]">
        <div className="px-3 py-3">
          <dt className="text-xs text-[var(--text-muted)]">Pasos</dt>
          <dd className="mt-0.5 truncate text-base font-bold tabular-nums text-[var(--text-primary)]">
            {member.steps.toLocaleString('es-AR')}
          </dd>
        </div>
        <div className="px-3 py-3">
          <dt className="text-xs text-[var(--text-muted)]">Entreno</dt>
          <dd className="mt-0.5 truncate text-base font-bold tabular-nums text-[var(--text-primary)]">
            {member.workoutMin} min
          </dd>
        </div>
        <div className="px-3 py-3">
          <dt className="text-xs text-[var(--text-muted)]">Dieta</dt>
          <dd
            className={`mt-0.5 truncate text-base font-bold ${
              member.dietCompliant
                ? 'text-[var(--status-success)]'
                : 'text-[var(--text-muted)]'
            }`}
          >
            {member.dietCompliant ? 'Cumplida' : 'Sin dieta'}
          </dd>
        </div>
      </dl>
      {optional && (
        <p className="pt-2 text-xs tabular-nums text-[var(--text-muted)]">{optional}</p>
      )}
    </div>
  );
}
