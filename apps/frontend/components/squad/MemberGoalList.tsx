'use client';

import { CheckCircle2, Circle, Lock, Sparkles } from 'lucide-react';
import type { SquadMemberView } from '@/lib/api/squad';

interface MemberGoalListProps {
  member: SquadMemberView;
}

function goalRightMeta(memberGoal: SquadMemberView['goals'][number]): string {
  if (!memberGoal.isMasked && memberGoal.measurementType !== 'boolean') {
    const unit = memberGoal.targetUnit ? ` ${memberGoal.targetUnit}` : '';
    return `${memberGoal.currentValue}/${memberGoal.targetValue}${unit}`;
  }
  return memberGoal.completed ? 'Cumplida' : 'Pendiente';
}

/**
 * Flat goal rows + side quests separated by hairlines. No nested cards.
 */
export default function MemberGoalList({ member }: MemberGoalListProps) {
  return (
    <div className="space-y-5 pt-1">
      <section aria-labelledby="squad-goals-heading">
        <div className="flex items-baseline justify-between gap-2 pb-1">
          <h2 id="squad-goals-heading" className="text-base font-bold text-[var(--text-primary)]">
            Metas de hoy
          </h2>
          <span className="text-xs font-semibold tabular-nums text-[var(--text-muted)]">
            {member.goalsCompleted} de {member.goalsTotal} listas
          </span>
        </div>

        {member.goals.length === 0 ? (
          <p className="py-3 text-sm text-[var(--text-muted)]">
            No hay metas registradas para esta fecha.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--divider)]">
            {member.goals.map((goal) => (
              <li key={goal.id} className="flex min-h-11 items-center gap-3 py-3">
                {goal.completed ? (
                  <CheckCircle2
                    size={18}
                    aria-hidden="true"
                    className="shrink-0 text-[var(--status-success)]"
                  />
                ) : (
                  <Circle
                    size={18}
                    aria-hidden="true"
                    className="shrink-0 text-[var(--text-muted)]"
                  />
                )}
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-[var(--text-primary)]">
                  {goal.title}
                </span>
                <span className="sr-only">{goal.completed ? 'Cumplida' : 'Pendiente'}</span>
                {goal.isPrivate && (
                  <Lock
                    size={14}
                    role="img"
                    aria-label="Meta privada"
                    className="shrink-0 text-[var(--text-muted)]"
                  />
                )}
                <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-[var(--text-muted)]">
                  {goalRightMeta(goal)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {member.sideQuests.length > 0 && (
        <section aria-labelledby="squad-quests-heading">
          <div className="flex items-baseline justify-between gap-2 pb-1">
            <h2
              id="squad-quests-heading"
              className="text-base font-bold text-[var(--text-primary)]"
            >
              Misiones
            </h2>
            <span className="text-xs font-semibold tabular-nums text-[var(--text-muted)]">
              {member.sideQuestsAdvancedToday} hoy
            </span>
          </div>
          <ul className="divide-y divide-[var(--divider)]">
            {member.sideQuests.map((quest) => (
              <li key={quest.id} className="flex min-h-11 items-center gap-3 py-3">
                <Sparkles
                  size={18}
                  aria-hidden="true"
                  className={`shrink-0 ${
                    quest.advancedToday
                      ? 'text-[var(--status-info)]'
                      : 'text-[var(--text-muted)]'
                  }`}
                />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-[var(--text-primary)]">
                  {quest.title}
                </span>
                {quest.isPrivate && (
                  <Lock
                    size={14}
                    role="img"
                    aria-label="Misión privada"
                    className="shrink-0 text-[var(--text-muted)]"
                  />
                )}
                <span className="shrink-0 whitespace-nowrap text-right text-xs tabular-nums text-[var(--text-muted)]">
                  {quest.progress}/{quest.durationDays}d
                  <span className="block">
                    {quest.advancedToday ? 'Avanzó hoy' : 'Sin avance'}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {member.photoUrl && (
        <section aria-label="Foto diaria">
          <h2 className="pb-2 text-base font-bold text-[var(--text-primary)]">Foto diaria</h2>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={member.photoUrl}
            alt={`Foto de progreso de ${member.isSelf ? 'tu día' : member.name}`}
            className="h-44 w-full max-w-xs rounded-xl object-cover"
          />
        </section>
      )}
    </div>
  );
}
