import { create } from 'zustand';
import {
  squadService,
  type SquadPayload,
  type SquadPrivacyPatch,
} from '@/lib/api/squad';
import type { SquadMetric } from '@/lib/utils/squadScoring';

interface SquadState {
  squad: SquadPayload | null;
  selectedDate: string | null;
  activeMetric: SquadMetric;
  isLoading: boolean;
  isMutating: boolean;
  error: string | null;

  fetchSquad: (date?: string, metric?: SquadMetric) => Promise<void>;
  createSquad: (name?: string) => Promise<boolean>;
  joinSquad: (inviteCode: string) => Promise<boolean>;
  leaveSquad: () => Promise<boolean>;
  regenerateInvite: () => Promise<string | null>;
  updatePrivacy: (patch: SquadPrivacyPatch) => Promise<boolean>;
  setSelectedDate: (date: string) => Promise<void>;
  setActiveMetric: (metric: SquadMetric) => Promise<void>;
  clearError: () => void;
  reset: () => void;
}

export const useSquadStore = create<SquadState>((set, get) => ({
  squad: null,
  selectedDate: null,
  activeMetric: 'score',
  isLoading: false,
  isMutating: false,
  error: null,

  fetchSquad: async (date, metric) => {
    const targetDate = date ?? get().selectedDate ?? undefined;
    const targetMetric = metric ?? get().activeMetric;
    set({ isLoading: true, error: null });
    try {
      const res = await squadService.getCurrentSquad({
        date: targetDate,
        metric: targetMetric,
      });
      set({
        squad: res.squad,
        selectedDate: res.squad?.selectedDate ?? targetDate ?? null,
        activeMetric: res.squad?.metric ?? targetMetric,
        isLoading: false,
      });
    } catch (err: any) {
      set({
        isLoading: false,
        error: err?.message || 'No pudimos cargar tu duelo',
      });
    }
  },

  createSquad: async (name) => {
    set({ isMutating: true, error: null });
    try {
      await squadService.createSquad(name);
      await get().fetchSquad();
      set({ isMutating: false });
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
    set({ selectedDate: date });
    await get().fetchSquad(date, get().activeMetric);
  },

  setActiveMetric: async (metric) => {
    set({ activeMetric: metric });
    await get().fetchSquad(get().selectedDate ?? undefined, metric);
  },

  clearError: () => set({ error: null }),
  reset: () =>
    set({
      squad: null,
      selectedDate: null,
      activeMetric: 'score',
      isLoading: false,
      isMutating: false,
      error: null,
    }),
}));
