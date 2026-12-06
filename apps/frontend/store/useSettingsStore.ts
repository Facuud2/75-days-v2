import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import toast from 'react-hot-toast';
import {
  normalizePlanTier,
  PLAN_LABELS,
  type PlanTier,
} from '@/lib/plans/entitlements';
import { userService, type AiDailyUsage } from '@/lib/api/users';
import { useAuthStore } from './useAuthStore';

export type NotificationKey = 'daily' | 'streak' | 'achievements' | 'weekly';
export type PlanId = PlanTier;

const PLAN_SYNC_TTL_MS = 60_000;
let inflightPlanSync: Promise<void> | null = null;
let lastPlanSyncAt = 0;

export interface NotificationPreferences {
  daily: boolean;
  streak: boolean;
  achievements: boolean;
  weekly: boolean;
}

interface SettingsState {
  notifications: NotificationPreferences;
  selectedPlan: PlanTier;
  aiUsage: AiDailyUsage | null;
  isUpdatingPlan: boolean;
  goalStepOverrides: Record<string, number>;
  setNotification: (key: NotificationKey, value: boolean) => void;
  toggleNotification: (key: NotificationKey) => void;
  setSelectedPlan: (plan: PlanTier | string) => void;
  setAiUsage: (usage: AiDailyUsage | null) => void;
  syncPlanFromServer: (force?: boolean) => Promise<void>;
  changePlanTier: (tier: PlanTier) => Promise<void>;
  setGoalStepOverride: (key: string, step: number | null) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set, get) => ({
      notifications: {
        daily: true,
        streak: true,
        achievements: false,
        weekly: false,
      },
      selectedPlan: 'basico',
      aiUsage: null,
      isUpdatingPlan: false,
      goalStepOverrides: {},
      setNotification: (key, value) =>
        set((state) => ({
          notifications: { ...state.notifications, [key]: value },
        })),
      toggleNotification: (key) =>
        set((state) => ({
          notifications: {
            ...state.notifications,
            [key]: !state.notifications[key],
          },
        })),
      setSelectedPlan: (plan) => set({ selectedPlan: normalizePlanTier(plan) }),
      setAiUsage: (aiUsage) => set({ aiUsage }),
      syncPlanFromServer: async (force = false) => {
        if (!useAuthStore.getState().token) return;
        const now = Date.now();
        if (!force && lastPlanSyncAt > 0 && now - lastPlanSyncAt < PLAN_SYNC_TTL_MS) {
          return;
        }
        if (inflightPlanSync) return inflightPlanSync;
        inflightPlanSync = (async () => {
          try {
            const data = await userService.getPlan();
            const normalized = normalizePlanTier(data.planTier);
            lastPlanSyncAt = Date.now();
            set({ selectedPlan: normalized, aiUsage: data.aiUsage });
            if (useAuthStore.getState().user?.planTier !== normalized) {
              useAuthStore.getState().updateProfile({ planTier: normalized });
            }
          } catch (error) {
            console.warn('[useSettingsStore.syncPlanFromServer]', error);
          } finally {
            inflightPlanSync = null;
          }
        })();
        return inflightPlanSync;
      },
      changePlanTier: async (tier) => {
        const prevTier = get().selectedPlan;
        const normalized = normalizePlanTier(tier);
        set({ selectedPlan: normalized, isUpdatingPlan: true });
        useAuthStore.getState().updateProfile({ planTier: normalized });
        try {
          const data = await userService.updatePlan(normalized);
          const confirmedTier = normalizePlanTier(data.planTier);
          set({
            selectedPlan: confirmedTier,
            aiUsage: data.aiUsage,
            isUpdatingPlan: false,
          });
          useAuthStore.getState().updateProfile({ planTier: confirmedTier });
          toast.success(`Plan actualizado a ${PLAN_LABELS[confirmedTier]}`);
        } catch (error: any) {
          set({ selectedPlan: prevTier, isUpdatingPlan: false });
          useAuthStore.getState().updateProfile({ planTier: prevTier });
          toast.error(error?.message || 'No se pudo cambiar el plan');
          throw error;
        }
      },
      setGoalStepOverride: (key, step) =>
        set((state) => {
          const next = { ...(state.goalStepOverrides || {}) };
          if (step === null || !Number.isFinite(step) || step <= 0) {
            delete next[key];
          } else {
            next[key] = Math.round(step * 100) / 100;
          }
          return { goalStepOverrides: next };
        }),
    }),
    {
      name: 'settings-preferences-storage',
      version: 3,
      partialize: (state) => ({
        notifications: state.notifications,
        selectedPlan: state.selectedPlan,
        goalStepOverrides: state.goalStepOverrides,
      }),
      migrate: (persisted: any) => ({
        notifications: persisted?.notifications ?? {
          daily: true,
          streak: true,
          achievements: false,
          weekly: false,
        },
        selectedPlan: normalizePlanTier(persisted?.selectedPlan),
        goalStepOverrides: persisted?.goalStepOverrides ?? {},
      }),
    }
  )
);
