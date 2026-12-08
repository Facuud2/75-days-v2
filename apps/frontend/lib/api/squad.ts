import { apiClient } from './client';
import type {
  MaskedSquadGoal,
  MaskedSquadSideQuest,
  SquadMetric,
} from '@/lib/utils/squadScoring';

export interface SquadMemberView {
  userId: string;
  name: string;
  avatarUrl: string | null;
  profileQuote: string | null;
  level: number;
  totalXp: number;
  role: string;
  joinedAt: string;
  isSelf: boolean;
  hasActiveChallenge?: boolean;
  challengeDay: number;
  difficulty: string;
  streak: number;
  status: string;
  goalsCompleted: number;
  goalsTotal: number;
  completionPct: number;
  perfectDayBonus: number;
  sideQuestBonus: number;
  score: number;
  rank: number;
  sideQuestsAdvancedToday: number;
  steps: number;
  dailyStepGoal: number;
  workoutMin: number;
  workoutsLogged: number;
  dietCompliant: boolean;
  workoutCompliant: boolean;
  caloriesConsumed: number | null;
  dailyCalorieGoal: number | null;
  weight: number | null;
  photoUrl: string | null;
  privacy: {
    shareWeight: boolean;
    shareNutritionDetails: boolean;
    sharePhotos: boolean;
  };
  goals: MaskedSquadGoal[];
  sideQuests: MaskedSquadSideQuest[];
}

export interface SquadHistoryDay {
  date: string;
  members: Array<{
    userId: string;
    status: string;
    completionPct: number;
  }>;
}

export interface SquadYesterdayWinner {
  date: string;
  winnerUserId: string;
  winnerName: string;
  winnerScore: number;
  xpAwarded: number;
}

export interface SquadPayload {
  id: string;
  name: string;
  inviteCode: string;
  maxMembers: number;
  status: string;
  createdById: string;
  createdAt: string;
  today: string;
  serverNow?: string;
  timezoneOffset?: number;
  selectedDate: string;
  metric: SquadMetric;
  myRole: string;
  members: SquadMemberView[];
  historyDays: SquadHistoryDay[];
  yesterdayWinner: SquadYesterdayWinner | null;
}

export interface SquadPrivacyPatch {
  shareWeight?: boolean;
  shareNutritionDetails?: boolean;
  sharePhotos?: boolean;
}

export interface SquadRevisionPayload {
  squadId: string;
  rev: number;
  updatedAt: number;
  actorUserId: string | null;
  reason: string;
}

export const squadService = {
  getCurrentSquad: (params?: { date?: string; metric?: SquadMetric }) => {
    const query = new URLSearchParams();
    if (params?.date) query.set('date', params.date);
    if (params?.metric) query.set('metric', params.metric);
    if (typeof Date !== 'undefined') {
      query.set('timezoneOffset', String(new Date().getTimezoneOffset()));
    }
    const qs = query.toString();
    return apiClient<{ squad: SquadPayload | null }>(`/squad${qs ? `?${qs}` : ''}`);
  },

  createSquad: (name?: string) => {
    return apiClient<{ squad: unknown }>('/squad', {
      method: 'POST',
      body: JSON.stringify(name ? { name } : {}),
    });
  },

  joinSquad: (inviteCode: string) => {
    return apiClient<{ squad: unknown }>('/squad/join', {
      method: 'POST',
      body: JSON.stringify({ inviteCode }),
    });
  },

  regenerateInviteCode: () => {
    return apiClient<{ id: string; inviteCode: string }>('/squad/invite/regenerate', {
      method: 'POST',
    });
  },

  updatePrivacy: (patch: SquadPrivacyPatch) => {
    return apiClient<{
      privacy: {
        id: string;
        shareWeight: boolean;
        shareNutritionDetails: boolean;
        sharePhotos: boolean;
      };
    }>('/squad/privacy', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  leaveSquad: () => {
    return apiClient<{ left: boolean }>('/squad/leave', {
      method: 'POST',
    });
  },

  getSquadRevision: () => {
    return apiClient<{ revision: SquadRevisionPayload | null }>('/squad/revision');
  },
};
