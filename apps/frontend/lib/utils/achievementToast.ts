import toast from 'react-hot-toast';
import { useSettingsStore } from '@/store/useSettingsStore';

export interface NewlyUnlockedAchievementNotice {
  code: string;
  title: string;
  tier?: string;
  xpReward: number;
  rewardCosmetic?: {
    type: string;
    id: string;
    label: string;
  };
}

const notifiedAchievementCodes = new Set<string>();

export function resetNotifiedAchievementsForTest(): void {
  notifiedAchievementCodes.clear();
}

export function notifyNewlyUnlockedAchievements(
  items: NewlyUnlockedAchievementNotice[] | undefined,
  options?: {
    enabled?: boolean;
    toastFn?: (message: string) => void;
  }
): number {
  if (!Array.isArray(items) || items.length === 0) return 0;

  const isEnabled =
    options?.enabled ??
    (typeof window !== 'undefined'
      ? useSettingsStore.getState().notifications.achievements
      : false);

  if (!isEnabled) return 0;

  const fresh: NewlyUnlockedAchievementNotice[] = [];
  for (const item of items) {
    if (!item?.code || notifiedAchievementCodes.has(item.code)) continue;
    notifiedAchievementCodes.add(item.code);
    fresh.push(item);
  }

  if (fresh.length === 0) return 0;

  const emit =
    options?.toastFn ??
    ((msg: string) => toast.success(msg, { duration: 4000 }));

  if (fresh.length > 3) {
    const totalXp = fresh.reduce((acc, item) => acc + (item.xpReward || 0), 0);
    emit(`¡Desbloqueaste ${fresh.length} logros nuevos! (+${totalXp} XP)`);
    return fresh.length;
  }

  for (const item of fresh) {
    if (item.rewardCosmetic?.label) {
      emit(
        `Logro desbloqueado: ${item.title} (+${item.xpReward} XP · Desbloqueaste ${item.rewardCosmetic.label})`
      );
    } else {
      emit(`Logro desbloqueado: ${item.title} (+${item.xpReward} XP)`);
    }
  }

  return fresh.length;
}
