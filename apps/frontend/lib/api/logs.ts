import { apiClient } from './client';
import { DailyLog, PeriodGoalProgress } from '../../store/useChallengeStore';

export interface UpdateMetricsData {
  weight?: number | null;
  photoUrl?: string | null;
  notes?: string | null;
}

export interface GoalProgressUpdatePayload {
  completed?: boolean;
  currentValue?: number;
  delta?: number;
}

function tzHeader(): Record<string, string> {
  if (typeof Date === 'undefined') return {};
  return { 'x-timezone-offset': String(new Date().getTimezoneOffset()) };
}

export const logService = {
  getLogs: () => {
    return apiClient<DailyLog[]>('/logs');
  },

  updateGoalStatus: (
    date: string,
    goalId: string,
    payload: boolean | GoalProgressUpdatePayload
  ) => {
    const body =
      typeof payload === 'boolean' ? { completed: payload } : payload;
    return apiClient<
      DailyLog & { challengeStreak?: number; challengePoints?: number }
    >(`/logs/${date}/goal/${goalId}`, {
      method: 'PUT',
      headers: tzHeader(),
      body: JSON.stringify(body),
    });
  },

  updatePeriodGoalProgress: (
    periodGoalId: string,
    payload: GoalProgressUpdatePayload
  ) => {
    return apiClient<
      PeriodGoalProgress & { challengeStreak?: number; challengePoints?: number }
    >(`/logs/periods/${periodGoalId}`, {
      method: 'PUT',
      headers: tzHeader(),
      body: JSON.stringify(payload),
    });
  },

  updateMetrics: (date: string, metrics: UpdateMetricsData) => {
    return apiClient<DailyLog>(`/logs/${date}/metrics`, {
      method: 'PUT',
      headers: tzHeader(),
      body: JSON.stringify(metrics),
    });
  },

  checkDailyReset: (timezoneOffset: number) => {
    return apiClient<{
      message: string;
      serverNow?: string;
      serverToday?: string;
      timezoneOffset?: number;
      streak: number;
      currentDay: number;
      logs: DailyLog[];
      periodGoals?: PeriodGoalProgress[];
    }>('/logs/check-reset', {
      method: 'POST',
      body: JSON.stringify({ timezoneOffset }),
    });
  },

  updateGoalPrivacy: (goalId: string, isPrivate: boolean) => {
    return apiClient<{ goal: { id: string; isPrivate: boolean } }>(
      `/logs/goals/${goalId}/privacy`,
      {
        method: 'PATCH',
        body: JSON.stringify({ isPrivate }),
      }
    );
  },
};
