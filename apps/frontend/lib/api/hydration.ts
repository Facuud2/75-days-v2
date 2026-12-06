import { baseRequest, HEALTH_API_BASE_URL } from './base';
import type { HydrationDrinkType } from '../utils/hydration';

export interface HydrationEntry {
  id: string;
  date: string;
  amountMl: number;
  drinkType: HydrationDrinkType | string;
  loggedAt: string;
  notes: string | null;
}

export interface HydrationDaySummary {
  date: string;
  totalMl: number;
  goalMl: number;
  progressPct: number;
  entriesCount: number;
  entries: HydrationEntry[];
}

export interface LogHydrationPayload {
  date: string;
  amountMl: number;
  drinkType: HydrationDrinkType;
  loggedAt?: string;
  notes?: string;
}

export interface LogHydrationResponse {
  entry: HydrationEntry;
  summary: HydrationDaySummary;
  goalSync: {
    synced: boolean;
    updatedDailyGoals: number;
    updatedLog?: unknown;
  };
}

export const hydrationService = {
  getDay: (date: string) =>
    baseRequest<HydrationDaySummary>(`/nutrition/hydration?date=${encodeURIComponent(date)}`, {
      baseUrl: HEALTH_API_BASE_URL,
    }),

  log: (payload: LogHydrationPayload) =>
    baseRequest<LogHydrationResponse>('/nutrition/hydration', {
      baseUrl: HEALTH_API_BASE_URL,
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  remove: (id: string) =>
    baseRequest<{ deletedId: string; summary: HydrationDaySummary }>(
      `/nutrition/hydration/${encodeURIComponent(id)}`,
      {
        baseUrl: HEALTH_API_BASE_URL,
        method: 'DELETE',
      }
    ),

  updateGoal: (dailyWaterGoalMl: number) =>
    baseRequest<{ dailyWaterGoalMl: number }>('/nutrition/hydration/goal', {
      baseUrl: HEALTH_API_BASE_URL,
      method: 'PUT',
      body: JSON.stringify({ dailyWaterGoalMl }),
    }),
};
