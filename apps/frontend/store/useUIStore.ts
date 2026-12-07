import { create } from 'zustand';
import type { AssistantTarget } from '@/components/tasks/TaskRuleAssistant';

export type AiAssistantMode = 'coach' | 'tasks';

interface UIState {
  isQuickActionsOpen: boolean;
  openQuickActions: () => void;
  closeQuickActions: () => void;
  isPlansModalOpen: boolean;
  openPlansModal: () => void;
  closePlansModal: () => void;
  isLogMealModalOpen: boolean;
  openLogMealModal: () => void;
  closeLogMealModal: () => void;
  isLogWorkoutModalOpen: boolean;
  isQuickLogWorkout: boolean;
  openLogWorkoutModal: (quickLog?: boolean) => void;
  closeLogWorkoutModal: () => void;
  isLogWorkoutMenuOpen: boolean;
  openLogWorkoutMenu: () => void;
  closeLogWorkoutMenu: () => void;
  isLogWeightModalOpen: boolean;
  openLogWeightModal: () => void;
  closeLogWeightModal: () => void;
  isLogStepsSheetOpen: boolean;
  logStepsDate: string | null;
  openLogStepsSheet: (date?: string) => void;
  closeLogStepsSheet: () => void;
  isTutorialOpen: boolean;
  openTutorial: () => void;
  closeTutorial: () => void;
  isMembershipSheetOpen: boolean;
  membershipSheetReason: string | null;
  openMembershipSheet: (reason?: string) => void;
  closeMembershipSheet: () => void;
  isAiAssistantOpen: boolean;
  aiAssistantMode: AiAssistantMode;
  aiTaskRuleTarget: AssistantTarget | null;
  openAiAssistant: () => void;
  closeAiAssistant: () => void;
  toggleAiAssistant: () => void;
  setAiAssistantMode: (mode: AiAssistantMode) => void;
  openTaskRuleAssistant: (target?: AssistantTarget | null) => void;
}

export const useUIStore = create<UIState>((set) => ({
  isQuickActionsOpen: false,
  openQuickActions: () => set({ isQuickActionsOpen: true }),
  closeQuickActions: () => set({ isQuickActionsOpen: false }),
  isPlansModalOpen: false,
  openPlansModal: () => set({ isPlansModalOpen: true }),
  closePlansModal: () => set({ isPlansModalOpen: false }),
  isLogMealModalOpen: false,
  openLogMealModal: () => set({ isLogMealModalOpen: true }),
  closeLogMealModal: () => set({ isLogMealModalOpen: false }),
  isLogWorkoutModalOpen: false,
  isQuickLogWorkout: false,
  openLogWorkoutModal: (quickLog = false) =>
    set({
      isLogWorkoutModalOpen: true,
      isQuickLogWorkout: quickLog,
      isLogWorkoutMenuOpen: false,
    }),
  closeLogWorkoutModal: () => set({ isLogWorkoutModalOpen: false, isQuickLogWorkout: false }),
  isLogWorkoutMenuOpen: false,
  openLogWorkoutMenu: () => set({ isLogWorkoutMenuOpen: true }),
  closeLogWorkoutMenu: () => set({ isLogWorkoutMenuOpen: false }),
  isLogWeightModalOpen: false,
  openLogWeightModal: () => set({ isLogWeightModalOpen: true }),
  closeLogWeightModal: () => set({ isLogWeightModalOpen: false }),
  isLogStepsSheetOpen: false,
  logStepsDate: null,
  openLogStepsSheet: (date) =>
    set({ isLogStepsSheetOpen: true, logStepsDate: date ?? null }),
  closeLogStepsSheet: () =>
    set({ isLogStepsSheetOpen: false, logStepsDate: null }),
  isTutorialOpen: false,
  openTutorial: () => set({ isTutorialOpen: true }),
  closeTutorial: () => set({ isTutorialOpen: false }),
  isMembershipSheetOpen: false,
  membershipSheetReason: null,
  openMembershipSheet: (reason) =>
    set({ isMembershipSheetOpen: true, membershipSheetReason: reason ?? null }),
  closeMembershipSheet: () =>
    set({ isMembershipSheetOpen: false, membershipSheetReason: null }),
  isAiAssistantOpen: false,
  aiAssistantMode: 'coach',
  aiTaskRuleTarget: null,
  openAiAssistant: () => set({ isAiAssistantOpen: true }),
  closeAiAssistant: () =>
    set({ isAiAssistantOpen: false, aiTaskRuleTarget: null }),
  toggleAiAssistant: () =>
    set((state) => ({
      isAiAssistantOpen: !state.isAiAssistantOpen,
      ...(state.isAiAssistantOpen ? { aiTaskRuleTarget: null } : {}),
    })),
  setAiAssistantMode: (mode) => set({ aiAssistantMode: mode }),
  openTaskRuleAssistant: (target = null) =>
    set({
      isAiAssistantOpen: true,
      aiAssistantMode: 'tasks',
      aiTaskRuleTarget: target ?? null,
    }),
}));
