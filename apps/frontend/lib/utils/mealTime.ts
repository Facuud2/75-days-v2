import { getLocalDateString } from './date';

export type MealSlotType = 'breakfast' | 'lunch' | 'dinner' | 'snack';

const SLOT_DEFAULT_TIME: Record<MealSlotType, string> = {
  breakfast: '08:30',
  lunch: '13:00',
  snack: '17:00',
  dinner: '21:00',
};

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

export function getCurrentLocalTimeHHmm(now: Date = new Date()): string {
  return `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
}

export function defaultTimeForMealSlot(
  mealType: string,
  date: string,
  today: string = getLocalDateString()
): string {
  if (date === today) {
    return getCurrentLocalTimeHHmm();
  }
  return SLOT_DEFAULT_TIME[mealType as MealSlotType] ?? '12:00';
}

export function formatMealTime(createdAt?: string | null): string | null {
  if (!createdAt) return null;
  const parsed = new Date(createdAt);
  if (Number.isNaN(parsed.getTime())) return null;
  return `${pad2(parsed.getHours())}:${pad2(parsed.getMinutes())}`;
}

export function extractTimeHHmm(
  createdAt?: string | null,
  fallbackMealType: string = 'lunch'
): string {
  return (
    formatMealTime(createdAt) ??
    SLOT_DEFAULT_TIME[fallbackMealType as MealSlotType] ??
    '12:00'
  );
}

/**
 * Combina YYYY-MM-DD y HH:mm en hora local del usuario a un ISO string UTC.
 */
export function buildMealTimestamp(dateStr: string, timeHHmm: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeHHmm.split(':').map(Number);
  const safeY = Number.isFinite(y) ? y : new Date().getFullYear();
  const safeM = Number.isFinite(m) ? m : new Date().getMonth() + 1;
  const safeD = Number.isFinite(d) ? d : new Date().getDate();
  const safeH = Number.isFinite(hh) ? Math.min(23, Math.max(0, hh)) : 12;
  const safeMin = Number.isFinite(mm) ? Math.min(59, Math.max(0, mm)) : 0;
  return new Date(safeY, safeM - 1, safeD, safeH, safeMin, 0, 0).toISOString();
}
