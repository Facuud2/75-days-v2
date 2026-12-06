'use client';

import { useMemo, useState } from 'react';
import { CheckCircle2, Lock, Pin, Sparkles } from 'lucide-react';
import BottomSheet from './BottomSheet';
import AchievementIcon, { getAchievementCategory } from './AchievementIcon';
import ProgressBar from './ProgressBar';
import type { ProfileAchievement } from './types';
import { formatInteger, formatShortDate } from '@/lib/utils/display';

type Filter = 'todas' | 'challenge' | 'fitness' | 'health' | 'quests' | 'squad';

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'todas', label: 'Todas' },
  { value: 'challenge', label: 'Reto' },
  { value: 'fitness', label: 'Entreno' },
  { value: 'health', label: 'Salud' },
  { value: 'quests', label: 'Misiones' },
  { value: 'squad', label: 'Squad' },
];

const TIER_META: Record<string, { label: string; color: string }> = {
  bronze: { label: 'Bronce', color: '#f59e0b' },
  silver: { label: 'Plata', color: '#38bdf8' },
  gold: { label: 'Oro', color: '#c084fc' },
  platinum: { label: 'Platino', color: '#f43f5e' },
};

const LEGACY_TO_FILTER: Record<string, Exclude<Filter, 'todas'>> = {
  retos: 'challenge',
  constancia: 'challenge',
  salud: 'health',
};

const PAGE_SIZE = 12;

interface AchievementsSheetProps {
  open: boolean;
  onClose: () => void;
  achievements: ProfileAchievement[];
  pinnedCodes?: string[];
  onTogglePin?: (achievement: ProfileAchievement) => void | Promise<void>;
}

export default function AchievementsSheet({
  open,
  onClose,
  achievements,
  pinnedCodes = [],
  onTogglePin,
}: AchievementsSheetProps) {
  const [filter, setFilter] = useState<Filter>('todas');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [pinBusyId, setPinBusyId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const list = achievements || [];
    if (filter === 'todas') return list;
    return list.filter((achievement) => {
      if (achievement.category) {
        return achievement.category === filter;
      }
      const legacy = getAchievementCategory(achievement.id, achievement.title);
      return LEGACY_TO_FILTER[legacy] === filter;
    });
  }, [achievements, filter]);

  const visible = filtered.slice(0, visibleCount);

  const handleFilter = (nextFilter: Filter) => {
    setFilter(nextFilter);
    setVisibleCount(PAGE_SIZE);
  };

  const handlePinClick = async (achievement: ProfileAchievement) => {
    if (!onTogglePin || pinBusyId) return;
    setPinBusyId(achievement.id);
    try {
      await onTogglePin(achievement);
    } finally {
      setPinBusyId(null);
    }
  };

  const unlockedCount = (achievements || []).filter((achievement) => achievement.unlocked).length;
  const totalCount = (achievements || []).length;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Logros"
      description={`${formatInteger(unlockedCount)} de ${formatInteger(totalCount)} desbloqueados.`}
    >
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar logros por categoría">
        {FILTERS.map((item) => {
          const isActive = filter === item.value;
          return (
            <button
              key={item.value}
              type="button"
              onClick={() => handleFilter(item.value)}
              aria-pressed={isActive}
              className="min-h-9 rounded-full border px-3 text-xs font-medium transition-colors"
              style={{
                backgroundColor: isActive ? 'var(--text-primary)' : 'transparent',
                borderColor: isActive ? 'var(--text-primary)' : 'var(--border-control)',
                color: isActive ? 'var(--surface-page)' : 'var(--text-secondary)',
              }}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {visible.length === 0 ? (
        <p className="mt-6 text-sm" style={{ color: 'var(--text-muted)' }}>
          No hay logros en esta categoría.
        </p>
      ) : (
        <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {visible.map((achievement) => {
            const tierInfo = achievement.tier ? TIER_META[achievement.tier] : null;
            const pinKey = achievement.code || achievement.title;
            const isPinned =
              pinnedCodes.includes(pinKey) ||
              (achievement.code ? pinnedCodes.includes(achievement.title) : false);
            const unitSuffix = achievement.unit ? ` ${achievement.unit}` : '';

            return (
              <li key={achievement.id} className="pv2-inset min-w-0 p-3">
                <div className="flex items-start gap-3">
                  <AchievementIcon
                    id={achievement.code || achievement.id}
                    title={achievement.title}
                    unlocked={achievement.unlocked}
                    size={18}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3
                        className="min-w-0 text-sm font-semibold [overflow-wrap:anywhere]"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {achievement.title}
                      </h3>
                      {achievement.unlocked ? (
                        <CheckCircle2
                          size={15}
                          strokeWidth={1.5}
                          className="mt-0.5 shrink-0"
                          style={{ color: 'var(--status-success)' }}
                          aria-hidden="true"
                        />
                      ) : (
                        <Lock
                          size={14}
                          strokeWidth={1.5}
                          className="mt-0.5 shrink-0"
                          style={{ color: 'var(--text-muted)' }}
                          aria-hidden="true"
                        />
                      )}
                    </div>

                    {(tierInfo || achievement.xpReward) ? (
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider">
                        {tierInfo ? (
                          <span
                            className="rounded-full border px-2 py-0.5"
                            style={{
                              color: tierInfo.color,
                              borderColor: `color-mix(in srgb, ${tierInfo.color} 40%, var(--border-subtle))`,
                            }}
                          >
                            {tierInfo.label}
                          </span>
                        ) : null}
                        {achievement.xpReward ? (
                          <span style={{ color: 'var(--accent-text)' }}>
                            +{formatInteger(achievement.xpReward)} XP
                          </span>
                        ) : null}
                      </div>
                    ) : null}

                    {achievement.description ? (
                      <p
                        className="mt-1.5 line-clamp-2 text-xs leading-relaxed [overflow-wrap:anywhere]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {achievement.description}
                      </p>
                    ) : null}

                    {achievement.rewardCosmetic ? (
                      <p
                        className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium"
                        style={{ color: 'var(--accent-text)' }}
                      >
                        <Sparkles size={11} aria-hidden="true" />
                        <span>Recompensa: {achievement.rewardCosmetic.label}</span>
                      </p>
                    ) : null}

                    {achievement.unlocked ? (
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <p className="pv2-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {formatShortDate(achievement.unlockedAt)
                            ? `Desbloqueado ${formatShortDate(achievement.unlockedAt)}`
                            : 'Desbloqueado'}
                        </p>
                        {onTogglePin ? (
                          <button
                            type="button"
                            disabled={pinBusyId !== null}
                            onClick={() => void handlePinClick(achievement)}
                            aria-pressed={isPinned}
                            className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors disabled:opacity-50"
                            style={{
                              backgroundColor: isPinned ? 'var(--accent-fill)' : 'transparent',
                              borderColor: isPinned ? 'var(--accent-fill)' : 'var(--border-control)',
                              color: isPinned ? 'var(--on-accent)' : 'var(--text-secondary)',
                            }}
                          >
                            <Pin size={11} aria-hidden="true" />
                            {isPinned ? 'Fijado' : 'Fijar'}
                          </button>
                        ) : null}
                      </div>
                    ) : (
                      <div className="mt-2">
                        <ProgressBar
                          value={achievement.progress}
                          max={achievement.total || 1}
                          label={`Progreso de ${achievement.title}`}
                          valueText={`${formatInteger(achievement.progress)} de ${formatInteger(achievement.total)}${unitSuffix}`}
                          tone="neutral"
                        />
                        <p className="pv2-mono mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {formatInteger(achievement.progress)} / {formatInteger(achievement.total)}
                          {unitSuffix}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {visibleCount < filtered.length ? (
        <button
          type="button"
          onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
          className="pv2-ghost mt-4 w-full"
        >
          Ver más
        </button>
      ) : null}
    </BottomSheet>
  );
}
