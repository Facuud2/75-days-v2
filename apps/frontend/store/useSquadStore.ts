import { create } from 'zustand';
import {
  squadService,
  type SquadPayload,
  type SquadPrivacyPatch,
} from '@/lib/api/squad';
import type { SquadMetric } from '@/lib/utils/squadScoring';
import { useChallengeStore } from './useChallengeStore';

export type SquadLiveStatus = 'idle' | 'connecting' | 'live' | 'polling' | 'offline';

export const SQUAD_SYNC_CHANNEL = '75days-squad-sync';

export function broadcastSquadLocalChange(reason = 'local_change'): void {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return;
  }
  try {
    const channel = new BroadcastChannel(SQUAD_SYNC_CHANNEL);
    channel.postMessage({
      type: 'squad_local_change',
      reason,
      timestamp: Date.now(),
    });
    channel.close();
  } catch {
    // Ignore BroadcastChannel errors in restricted contexts
  }
}

let latestFetchSeq = 0;

interface SquadState {
  squad: SquadPayload | null;
  selectedDate: string | null;
  manualDate: string | null;
  activeMetric: SquadMetric;
  isLoading: boolean;
  isMutating: boolean;
  error: string | null;
  liveStatus: SquadLiveStatus;
  lastSyncedAt: number | null;

  fetchSquad: (
    date?: string,
    metric?: SquadMetric,
    options?: { silent?: boolean }
  ) => Promise<void>;
  createSquad: (name?: string) => Promise<boolean>;
  joinSquad: (inviteCode: string) => Promise<boolean>;
  leaveSquad: () => Promise<boolean>;
  regenerateInvite: () => Promise<string | null>;
  updatePrivacy: (patch: SquadPrivacyPatch) => Promise<boolean>;
  setSelectedDate: (date: string) => Promise<void>;
  setActiveMetric: (metric: SquadMetric) => Promise<void>;
  setLiveStatus: (status: SquadLiveStatus) => void;
  clearError: () => void;
  reset: () => void;
}

export const useSquadStore = create<SquadState>((set, get) => ({
  squad: null,
  selectedDate: null,
  manualDate: null,
  activeMetric: 'score',
  isLoading: false,
  isMutating: false,
  error: null,
  liveStatus: 'idle',
  lastSyncedAt: null,

  fetchSquad: async (date, metric, options) => {
    const seq = ++latestFetchSeq;
    const silent = Boolean(options?.silent);
    const targetDate = date ?? get().manualDate ?? undefined;
    const targetMetric = metric ?? get().activeMetric;
    if (!silent) {
      set({ isLoading: true, error: null });
    }
    try {
      const res = await squadService.getCurrentSquad({
        date: targetDate,
        metric: targetMetric,
      });
      if (seq !== latestFetchSeq) return;
      if (res.squad?.serverNow || typeof res.squad?.timezoneOffset === 'number') {
        useChallengeStore.getState().setServerTimeAnchor({
          serverNow: res.squad.serverNow,
          timezoneOffset: res.squad.timezoneOffset,
        });
      }
      const nextManualDate =
        get().manualDate && res.squad?.today && get().manualDate! >= res.squad.today
          ? null
          : get().manualDate;
      set({
        squad: res.squad,
        selectedDate: res.squad?.selectedDate ?? targetDate ?? null,
        manualDate: nextManualDate,
        activeMetric: res.squad?.metric ?? targetMetric,
        lastSyncedAt: Date.now(),
        ...(silent ? {} : { isLoading: false }),
      });
    } catch (err: any) {
      if (seq !== latestFetchSeq) return;
      if (!silent) {
        set({
          isLoading: false,
          error: err?.message || 'No pudimos cargar tu duelo',
        });
      }
    }
  },

  createSquad: async (name) => {
    set({ isMutating: true, error: null });
    try {
      await squadService.createSquad(name);
      await get().fetchSquad();
      set({ isMutating: false });
      broadcastSquadLocalChange('squad_created');
      return true;
    } catch (err: any) {
      set({
        isMutating: false,
        error: err?.message || 'No se pudo crear el duelo',
      });
      return false;
    }
  },

  joinSquad: async (inviteCode) => {
    set({ isMutating: true, error: null });
    try {
      await squadService.joinSquad(inviteCode);
      await get().fetchSquad();
      set({ isMutating: false });
      broadcastSquadLocalChange('member_joined');
      return true;
    } catch (err: any) {
      set({
        isMutating: false,
        error: err?.message || 'Código inválido o duelo completo',
      });
      return false;
    }
  },

  leaveSquad: async () => {
    set({ isMutating: true, error: null });
    try {
      await squadService.leaveSquad();
      set({ squad: null, selectedDate: null, isMutating: false });
      broadcastSquadLocalChange('member_left');
      return true;
    } catch (err: any) {
      set({
        isMutating: false,
        error: err?.message || 'No se pudo salir del duelo',
      });
      return false;
    }
  },

  regenerateInvite: async () => {
    set({ isMutating: true, error: null });
    try {
      const res = await squadService.regenerateInviteCode();
      const current = get().squad;
      if (current) {
        set({
          squad: { ...current, inviteCode: res.inviteCode },
          isMutating: false,
        });
      } else {
        set({ isMutating: false });
      }
      broadcastSquadLocalChange('invite_updated');
      return res.inviteCode;
    } catch (err: any) {
      set({
        isMutating: false,
        error: err?.message || 'No se pudo regenerar el código',
      });
      return null;
    }
  },

  updatePrivacy: async (patch) => {
    set({ isMutating: true, error: null });
    try {
      const res = await squadService.updatePrivacy(patch);
      const current = get().squad;
      if (current) {
        set({
          squad: {
            ...current,
            members: current.members.map((m) =>
              m.isSelf
                ? {
                    ...m,
                    privacy: {
                      shareWeight: res.privacy.shareWeight,
                      shareNutritionDetails: res.privacy.shareNutritionDetails,
                      sharePhotos: res.privacy.sharePhotos,
                    },
                  }
                : m
            ),
          },
          isMutating: false,
        });
      } else {
        set({ isMutating: false });
      }
      broadcastSquadLocalChange('privacy_updated');
      return true;
    } catch (err: any) {
      set({
        isMutating: false,
        error: err?.message || 'No se pudo actualizar la privacidad',
      });
      return false;
    }
  },

  setSelectedDate: async (date) => {
    const squadToday = get().squad?.today;
    set({
      selectedDate: date,
      manualDate: squadToday && date >= squadToday ? null : date,
    });
    await get().fetchSquad(date, get().activeMetric);
  },

  setActiveMetric: async (metric) => {
    set({ activeMetric: metric });
    await get().fetchSquad(get().selectedDate ?? undefined, metric);
  },

  setLiveStatus: (liveStatus) => set({ liveStatus }),

  clearError: () => set({ error: null }),
  reset: () => {
    latestFetchSeq += 1;
    set({
      squad: null,
      selectedDate: null,
      manualDate: null,
      activeMetric: 'score',
      isLoading: false,
      isMutating: false,
      error: null,
      liveStatus: 'idle',
      lastSyncedAt: null,
    });
  },
}));
