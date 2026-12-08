'use client';

import { useRef } from 'react';
import type { SquadMemberView } from '@/lib/api/squad';
import MemberAvatar from './MemberAvatar';

interface MemberDayTabsProps {
  members: SquadMemberView[];
  activeUserId: string;
  panelId: string;
  onSelectMember: (userId: string) => void;
}

export function tabDomId(userId: string): string {
  return `squad-tab-${userId}`;
}

/**
 * Underlined segmented tabs (44px) for "Tu día" / rival. Accessible tablist
 * with arrow-key navigation, aria-controls and horizontal snap.
 */
export default function MemberDayTabs({
  members,
  activeUserId,
  panelId,
  onSelectMember,
}: MemberDayTabsProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
    if (!keys.includes(event.key)) return;

    const currentIndex = members.findIndex((member) => member.userId === activeUserId);
    if (currentIndex < 0) return;

    event.preventDefault();
    let nextIndex = currentIndex;
    if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % members.length;
    if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + members.length) % members.length;
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = members.length - 1;

    const nextMember = members[nextIndex];
    onSelectMember(nextMember.userId);
    requestAnimationFrame(() => {
      document.getElementById(tabDomId(nextMember.userId))?.focus();
    });
  };

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label="Detalle del día por participante"
      onKeyDown={handleKeyDown}
      className="flex snap-x snap-proximity items-center gap-1 overflow-x-auto overscroll-x-contain border-b border-[var(--divider)]"
    >
      {members.map((member) => {
        const isActive = activeUserId === member.userId;
        return (
          <button
            key={member.userId}
            id={tabDomId(member.userId)}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-controls={panelId}
            tabIndex={isActive ? 0 : -1}
            onClick={() => onSelectMember(member.userId)}
            className={`inline-flex min-h-11 shrink-0 snap-start items-center gap-2 border-b-2 px-3 text-sm font-semibold transition-colors active:bg-[var(--surface-raised)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
              isActive
                ? 'border-[var(--accent-fill)] text-[var(--text-primary)]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <MemberAvatar name={member.name} avatarUrl={member.avatarUrl} size={24} />
            <span className="whitespace-nowrap">
              {member.isSelf ? 'Tu día' : member.name}
            </span>
            <span className="text-xs font-bold tabular-nums text-[var(--text-muted)]">
              {member.completionPct}%
            </span>
          </button>
        );
      })}
    </div>
  );
}
