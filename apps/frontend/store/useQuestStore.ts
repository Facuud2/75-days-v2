import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { differenceInCalendarDays, format, parseISO } from 'date-fns';
import toast from 'react-hot-toast';
import { apiClient } from '@/lib/api/client';
import { isUniversalStepsGoalLike } from '@/lib/utils/steps';
import {
  applyHealthStepsOptimisticFromGoal,
  applyHealthStepsSyncFromServer,
} from './healthStepsBridge';
import { useChallengeStore } from './useChallengeStore';
import { broadcastSquadLocalChange } from './useSquadStore';
import type { XpAwardFeedback } from '@/lib/utils/progression';

export interface SideQuest {
  id: string;
  userId: string;
  title: string;
  description: string | null;
  difficulty: string;
  durationDays: number;
  icon: string | null;
  startedAt: string;
  progress: number;
  completed: boolean;
  todayCompleted?: boolean;
  completionCount: number;
  currentRun: SideQuestRun | null;
}

export interface SideQuestTaskLog {
  periodKey: string;
  value: number;
  completedAt?: string | null;
}

export interface SideQuestTask {
  id: string;
  title: string;
  description: string | null;
  icon: string | null;
  order: number;
  frequency: string;
  measurementType?: 'boolean' | 'count' | 'numeric';
  targetValue: number | null;
  targetUnit: string | null;
  completed: boolean;
  completedAt: string | null;
  currentValue?: number;
  periodTarget?: number;
  periodKey?: string;
  logs?: SideQuestTaskLog[];
}

export interface SideQuestRun {
  id: string;
  runNumber: number;
  startedAt: string;
  completedAt: string | null;
  completed: boolean;
  currentDay?: number;
  currentWeek?: number;
  totalWeeks?: number;
  currentMonth?: number;
  totalMonths?: number;
  tasks: SideQuestTask[];
}

export interface SideQuestTemplate {
  id: string;
  title: string;
  description: string | null;
  difficulty: string;
  durationDays: number;
  icon: string | null;
  tasks?: SideQuestTask[];
}

interface QuestStore {
  quests: SideQuest[];
  availableQuests: SideQuestTemplate[];
  isLoading: boolean;
  isValidating: boolean;
  error: string | null;
  fetchQuests: () => Promise<void>;
  fetchAvailableQuests: () => Promise<void>;
  subscribeToQuest: (title: string, difficulty: string, durationDays: number) => Promise<boolean>;
  createCustomQuest: (quest: CreateQuestInput) => Promise<boolean>;
  progressQuest: (id: string) => Promise<void>;
  toggleTask: (
    questId: string,
    taskId: string,
    action?: 'toggle' | 'increment' | 'decrement' | 'set',
    options?: { delta?: number; value?: number; date?: string }
  ) => Promise<void>;
  restartQuest: (id: string) => Promise<void>;
  hydrateFromSync: (quests: SideQuest[], availableQuests: SideQuestTemplate[]) => void;
  reset: () => void;
}

export interface CreateQuestInput {
  title: string;
  description: string;
  icon: string;
  difficulty: string;
  durationDays: number;
  tasks: Array<
    Pick<
      SideQuestTask,
      'title' | 'description' | 'icon' | 'frequency' | 'measurementType' | 'targetValue' | 'targetUnit'
    >
  >;
}

let questSyncSeq = 0;
let tempQuestSeq = 0;
const inFlightQuestTitles = new Set<string>();

interface QuestTaskSyncEntry {
  latestBody: Record<string, unknown>;
  seq: number;
  waiters: Array<{ resolve: () => void; reject: (err: unknown) => void }>;
  rollbackSteps?: () => void;
}
let questTaskSeqCounter = 0;
const questTaskSyncQueue = new Map<string, QuestTaskSyncEntry>();

const normalizeQuestTitle = (title: string) => title.trim().toLowerCase();

const deduplicateQuests = (quests: SideQuest[]): SideQuest[] => {
  const byKey = new Map<string, SideQuest>();
  for (const quest of quests) {
    const key = normalizeQuestTitle(quest.title) || quest.id;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, quest);
      continue;
    }
    const questIsReal = !quest.id.startsWith('temp_');
    const existingIsReal = !existing.id.startsWith('temp_');
    if (questIsReal !== existingIsReal) {
      if (questIsReal) byKey.set(key, quest);
      continue;
    }
    const questScore = (quest.completionCount ?? 0) * 10000 + (quest.progress ?? 0);
    const existingScore =
      (existing.completionCount ?? 0) * 10000 + (existing.progress ?? 0);
    if (questScore > existingScore) {
      byKey.set(key, quest);
    }
  }
  return Array.from(byKey.values());
};

export const getQuestRunStartDateStr = (quest: SideQuest): string | null => {
  const raw = quest.currentRun?.startedAt ?? quest.startedAt;
  if (!raw) return null;
  const startDateObj = new Date(raw);
  if (Number.isNaN(startDateObj.getTime())) return null;
  return format(startDateObj, 'yyyy-MM-dd');
};

export const getTaskPeriodKeyForDate = (
  frequency: string,
  dateStr: string,
  runStartDateStr: string
): string => {
  if (frequency === 'once') return 'once';
  const dayOffset = Math.max(
    0,
    differenceInCalendarDays(parseISO(dateStr), parseISO(runStartDateStr))
  );
  if (frequency === 'monthly') {
    const monthNum = Math.floor(dayOffset / 30) + 1;
    return `month-${monthNum}`;
  }
  if (frequency === 'weekly') {
    const weekNum = Math.floor(dayOffset / 7) + 1;
    return `week-${weekNum}`;
  }
  return dateStr;
};

export const getQuestTasksForDate = (
  quest: SideQuest,
  dateStr: string
): {
  applicable: boolean;
  dayNumber: number;
  weekNumber: number;
  runStartDateStr: string | null;
  tasks: SideQuestTask[];
} => {
  const run = quest.currentRun;
  const runStartDateStr = getQuestRunStartDateStr(quest);
  const todayStr = format(new Date(), 'yyyy-MM-dd');
  if (!run || !runStartDateStr || dateStr < runStartDateStr || dateStr > todayStr) {
    return { applicable: false, dayNumber: 1, weekNumber: 1, runStartDateStr, tasks: [] };
  }

  const dayOffset = Math.max(
    0,
    differenceInCalendarDays(parseISO(dateStr), parseISO(runStartDateStr))
  );
  const safeDuration = Math.max(1, quest.durationDays || 1);
  const dayNumber = Math.min(safeDuration, dayOffset + 1);
  const weekNumber = Math.floor(dayOffset / 7) + 1;

  const tasks = (run.tasks || []).map((task) => {
    const periodTarget = getTaskPeriodTargetClient(task);
    const periodKey = getTaskPeriodKeyForDate(task.frequency, dateStr, runStartDateStr);
    const logs = task.logs;
    let currentValue = 0;
    let completed = false;
    let completedAt: string | null = null;

    if (Array.isArray(logs)) {
      const log = logs.find((l) => l.periodKey === periodKey);
      currentValue = log ? Math.round(Math.max(0, log.value) * 100) / 100 : 0;
      completed = currentValue >= periodTarget;
      completedAt = completed ? log?.completedAt ?? null : null;
    } else if (task.periodKey === periodKey || dateStr === todayStr) {
      currentValue =
        typeof task.currentValue === 'number'
          ? task.currentValue
          : task.completed
            ? periodTarget
            : 0;
      completed = currentValue >= periodTarget;
      completedAt = task.completedAt ?? null;
    }

    return {
      ...task,
      periodKey,
      periodTarget,
      currentValue,
      completed,
      completedAt,
    };
  });

  return {
    applicable: true,
    dayNumber,
    weekNumber,
    runStartDateStr,
    tasks,
  };
};

const getTaskPeriodTargetClient = (task: SideQuestTask): number => {
  if (typeof task.periodTarget === 'number' && task.periodTarget > 0) {
    return task.periodTarget;
  }
  if (
    task.measurementType &&
    task.measurementType !== 'boolean' &&
    typeof task.targetValue === 'number' &&
    task.targetValue > 0
  ) {
    return task.targetValue;
  }
  if (typeof task.targetValue === 'number' && task.targetValue > 1) {
    return task.targetValue;
  }
  return 1;
};

const normalizeQuestForToday = (quest: SideQuest): SideQuest => {
  if (!quest.currentRun || quest.currentRun.completed) return quest;
  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const startDateObj = new Date(quest.currentRun.startedAt);
  const startStr = Number.isNaN(startDateObj.getTime())
    ? todayStr
    : format(startDateObj, 'yyyy-MM-dd');
  const dayOffset = Math.max(
    0,
    differenceInCalendarDays(parseISO(todayStr), parseISO(startStr))
  );
  const currentDay = Math.min(Math.max(1, quest.durationDays || 1), dayOffset + 1);
  const currentWeek = Math.floor(dayOffset / 7) + 1;
  const currentMonth = Math.floor(dayOffset / 30) + 1;

  const tasks = (quest.currentRun.tasks || []).map((task) => {
    const expectedPeriodKey =
      task.frequency === 'once'
        ? 'once'
        : task.frequency === 'monthly'
          ? `month-${currentMonth}`
          : task.frequency === 'weekly'
            ? `week-${currentWeek}`
            : todayStr;
    if (task.periodKey && task.periodKey !== expectedPeriodKey) {
      return {
        ...task,
        completed: false,
        completedAt: null,
        currentValue: 0,
        periodKey: expectedPeriodKey,
      };
    }
    return task;
  });

  const dailyTasks = tasks.filter((t) => t.frequency === 'daily');
  const todayCompleted =
    dailyTasks.length > 0
      ? dailyTasks.every((t) => t.completed)
      : tasks.length > 0 && tasks.every((t) => t.completed);

  return {
    ...quest,
    todayCompleted,
    currentRun: {
      ...quest.currentRun,
      currentDay,
      currentWeek,
      tasks,
    },
  };
};

export const useQuestStore = create<QuestStore>()(
  persist(
    (set, get) => ({
      quests: [],
      availableQuests: [],
      isLoading: false,
      isValidating: false,
      error: null,

      fetchQuests: async () => {
        const seq = ++questSyncSeq;
        const hasCached = (get().quests?.length ?? 0) > 0;
        set({ isLoading: !hasCached, isValidating: true, error: null });
        try {
          const tzOffset = new Date().getTimezoneOffset();
          const response = await apiClient<SideQuest[]>(
            `/quests?timezoneOffset=${encodeURIComponent(String(tzOffset))}`
          );
          if (seq !== questSyncSeq) return;
          set({
            quests: Array.isArray(response)
              ? deduplicateQuests(response).map(normalizeQuestForToday)
              : [],
            isLoading: false,
            isValidating: false,
          });
        } catch (error: any) {
          if (seq !== questSyncSeq) return;
          set({
            error: error.message || 'Failed to fetch quests',
            isLoading: false,
            isValidating: false,
          });
        }
      },

      fetchAvailableQuests: async () => {
        const hasCached = (get().availableQuests?.length ?? 0) > 0;
        if (!hasCached) set({ error: null });
        try {
          const response = await apiClient<SideQuestTemplate[]>('/quests/available');
          set({
            availableQuests: Array.isArray(response) ? response : [],
            isLoading: false,
          });
        } catch (error: any) {
          set({
            error: error.message || 'Failed to fetch available quests',
            isLoading: false,
          });
        }
      },

      subscribeToQuest: async (title: string, difficulty: string, durationDays: number) => {
        const trimmedTitle = title.trim();
        const normalized = normalizeQuestTitle(trimmedTitle);
        const previousQuests = get().quests || [];
        if (!normalized) {
          return false;
        }
        if (
          inFlightQuestTitles.has(normalized) ||
          previousQuests.some((q) => normalizeQuestTitle(q.title) === normalized)
        ) {
          return true;
        }

        inFlightQuestTitles.add(normalized);
        ++questSyncSeq;
        const template = (get().availableQuests || []).find(
          (t) => normalizeQuestTitle(t.title) === normalized
        );
        const seqId = ++tempQuestSeq;
        const tempId = `temp_quest_${Date.now()}_${seqId}`;
        const nowIso = new Date().toISOString();

        // Optimistic update en Frame 0 (0ms): inserta la misión inmediatamente
        const optimisticQuest: SideQuest = {
          id: tempId,
          userId: '',
          title: trimmedTitle,
          description: template?.description ?? null,
          difficulty,
          durationDays,
          icon: template?.icon ?? 'target',
          startedAt: nowIso,
          progress: 0,
          completed: false,
          completionCount: 0,
          currentRun: {
            id: `temp_run_${Date.now()}_${seqId}`,
            runNumber: 1,
            startedAt: nowIso,
            completedAt: null,
            completed: false,
            tasks: (template?.tasks || []).map((t, idx) => ({
              id: t.id || `temp_task_${idx}_${Date.now()}_${seqId}`,
              title: t.title,
              description: t.description ?? null,
              icon: t.icon ?? 'target',
              order: t.order ?? idx,
              frequency: t.frequency ?? 'daily',
              targetValue: t.targetValue ?? null,
              targetUnit: t.targetUnit ?? null,
              completed: false,
              completedAt: null,
            })),
          },
        };

        set({
          quests: deduplicateQuests([optimisticQuest, ...previousQuests]),
          error: null,
        });

        try {
          const response = await apiClient<SideQuest>('/quests', {
            method: 'POST',
            body: JSON.stringify({ title: trimmedTitle, difficulty, durationDays }),
          });
          set((state) => ({
            quests: deduplicateQuests(
              (state.quests || []).map((q) => (q.id === tempId ? response : q))
            ),
            isLoading: false,
          }));
          broadcastSquadLocalChange('quest_updated');
          return true;
        } catch (error: any) {
          set({
            quests: previousQuests,
            error: error.message || 'Failed to subscribe to quest',
            isLoading: false,
          });
          return false;
        } finally {
          inFlightQuestTitles.delete(normalized);
        }
      },

      createCustomQuest: async (quest) => {
        const trimmedTitle = quest.title.trim();
        const normalized = normalizeQuestTitle(trimmedTitle);
        const previousQuests = get().quests || [];
        if (
          !normalized ||
          inFlightQuestTitles.has(normalized) ||
          previousQuests.some((q) => normalizeQuestTitle(q.title) === normalized)
        ) {
          return true;
        }

        inFlightQuestTitles.add(normalized);
        ++questSyncSeq;
        const seqId = ++tempQuestSeq;
        const tempId = `temp_custom_${Date.now()}_${seqId}`;
        const nowIso = new Date().toISOString();

        // Optimistic update en Frame 0 (0ms)
        const optimisticQuest: SideQuest = {
          id: tempId,
          userId: '',
          title: trimmedTitle,
          description: quest.description || null,
          difficulty: quest.difficulty,
          durationDays: quest.durationDays,
          icon: quest.icon || 'target',
          startedAt: nowIso,
          progress: 0,
          completed: false,
          completionCount: 0,
          currentRun: {
            id: `temp_run_${Date.now()}_${seqId}`,
            runNumber: 1,
            startedAt: nowIso,
            completedAt: null,
            completed: false,
            tasks: (quest.tasks || []).map((t, idx) => ({
              id: `temp_task_${idx}_${Date.now()}_${seqId}`,
              title: t.title,
              description: t.description ?? null,
              icon: t.icon ?? 'target',
              order: idx,
              frequency: t.frequency ?? 'daily',
              targetValue: t.targetValue ?? null,
              targetUnit: t.targetUnit ?? null,
              completed: false,
              completedAt: null,
            })),
          },
        };

        set({
          quests: deduplicateQuests([optimisticQuest, ...previousQuests]),
          error: null,
        });

        try {
          const response = await apiClient<SideQuest>('/quests', {
            method: 'POST',
            body: JSON.stringify({ ...quest, title: trimmedTitle }),
          });
          set((state) => ({
            quests: deduplicateQuests(
              (state.quests || []).map((q) => (q.id === tempId ? response : q))
            ),
            isLoading: false,
          }));
          broadcastSquadLocalChange('quest_updated');
          return true;
        } catch (error: any) {
          set({
            quests: previousQuests,
            error: error.message || 'No se pudo crear la misión',
            isLoading: false,
          });
          return false;
        } finally {
          inFlightQuestTitles.delete(normalized);
        }
      },

      progressQuest: async (id: string) => {
        ++questSyncSeq;
        const previousQuests = get().quests || [];

        set({
          quests: previousQuests.map((q) => {
            if (q.id === id && !q.completed) {
              const newProgress = q.progress + 1;
              const completed = newProgress >= q.durationDays;
              return { ...q, progress: newProgress, completed };
            }
            return q;
          }),
        });

        try {
          const response = (await apiClient<SideQuest & { goalSync?: any }>(`/quests/${id}/progress`, {
            method: 'PUT',
          })) as any;
          const { goalSync, ...cleanQuest } = response ?? {};
          set({
            quests: (get().quests || []).map((q) => (q.id === id ? cleanQuest : q)),
          });
          if (goalSync?.synced) {
            useChallengeStore.getState().applyWorkoutGoalSync(goalSync);
          }
          broadcastSquadLocalChange('quest_updated');
        } catch (error: any) {
          set({ quests: previousQuests, error: error.message || 'Failed to update quest progress' });
        }
      },

      toggleTask: async (questId, taskId, action = 'toggle', options) => {
        ++questSyncSeq;
        const previousQuests = get().quests || [];
        const nowIso = new Date().toISOString();
        const tzOffset = new Date().getTimezoneOffset();
        const todayStr = format(new Date(), 'yyyy-MM-dd');
        const targetDateStr = options?.date ?? todayStr;
        const step = options?.delta ?? 1;

        let computedTargetValue = typeof options?.value === 'number' ? options.value : 0;
        let isStepsTask = false;

        // Optimistic update completo en Frame 0 (0ms): tarea, logs por periodo, progreso por días, estado completado y contador
        set({
          quests: previousQuests.map((quest) => {
            if (quest.id !== questId || !quest.currentRun) return quest;
            const runStartStr = getQuestRunStartDateStr(quest) ?? todayStr;
            const prevTasks = quest.currentRun.tasks || [];
            const prevDaily = prevTasks.filter((t) => t.frequency === 'daily');
            const prevTargetState = getQuestTasksForDate(quest, targetDateStr);
            const prevTargetDaily = prevTargetState.tasks.filter((t) => t.frequency === 'daily');
            const wasTargetDayDone =
              prevTargetDaily.length > 0 && prevTargetDaily.every((t) => t.completed);

            const updatedTasks = prevTasks.map((task) => {
              if (task.id !== taskId) return task;
              isStepsTask =
                (task.frequency ?? 'daily') === 'daily' && isUniversalStepsGoalLike(task);
              const periodTarget = getTaskPeriodTargetClient(task);
              const targetPeriodKey = getTaskPeriodKeyForDate(
                task.frequency,
                targetDateStr,
                runStartStr
              );
              const todayPeriodKey = getTaskPeriodKeyForDate(
                task.frequency,
                todayStr,
                runStartStr
              );
              const isDynamic =
                (task.measurementType && task.measurementType !== 'boolean') ||
                periodTarget > 1;

              const existingLogs = Array.isArray(task.logs) ? task.logs : undefined;
              let currentValue: number;
              if (existingLogs) {
                const match = existingLogs.find((l) => l.periodKey === targetPeriodKey);
                currentValue = match ? Math.round(Math.max(0, match.value) * 100) / 100 : 0;
              } else if (targetPeriodKey === todayPeriodKey) {
                currentValue =
                  typeof task.currentValue === 'number'
                    ? task.currentValue
                    : task.completed
                      ? periodTarget
                      : 0;
              } else {
                currentValue = 0;
              }

              let nextValue = currentValue;
              if (action === 'set' && typeof options?.value === 'number') {
                nextValue = Math.round(Math.max(0, options.value) * 100) / 100;
              } else if (isDynamic) {
                if (action === 'decrement') {
                  nextValue = Math.round(Math.max(0, currentValue - step) * 100) / 100;
                } else if (action === 'increment') {
                  nextValue = Math.round((currentValue + step) * 100) / 100;
                } else {
                  nextValue = currentValue >= periodTarget ? 0 : periodTarget;
                }
              } else {
                if (action === 'decrement') nextValue = 0;
                else if (action === 'increment') nextValue = 1;
                else nextValue = currentValue >= 1 ? 0 : 1;
              }

              computedTargetValue = nextValue;

              const nextLogs: SideQuestTaskLog[] = [
                ...(existingLogs ?? []).filter((l) => l.periodKey !== targetPeriodKey),
                ...(nextValue > 0
                  ? [{ periodKey: targetPeriodKey, value: nextValue, completedAt: nowIso }]
                  : []),
              ];

              const isUpdatingTodayPeriod = targetPeriodKey === todayPeriodKey;
              const completed = nextValue >= periodTarget;
              return {
                ...task,
                periodTarget,
                logs: nextLogs,
                ...(isUpdatingTodayPeriod
                  ? {
                      currentValue: nextValue,
                      completed,
                      completedAt: completed ? nowIso : null,
                    }
                  : {}),
              };
            });

            const nextQuestDraft: SideQuest = {
              ...quest,
              currentRun: {
                ...quest.currentRun,
                tasks: updatedTasks,
              },
            };
            const nextTargetState = getQuestTasksForDate(nextQuestDraft, targetDateStr);
            const nextTargetDaily = nextTargetState.tasks.filter((t) => t.frequency === 'daily');
            const nextTargetDayDone =
              nextTargetDaily.length > 0 && nextTargetDaily.every((t) => t.completed);

            const dailyTasks = updatedTasks.filter((t) => t.frequency === 'daily');
            const onceTasks = updatedTasks.filter((t) => t.frequency === 'once');
            const nextTodayDone =
              dailyTasks.length > 0
                ? dailyTasks.every((t) => t.completed)
                : updatedTasks.length > 0 && updatedTasks.every((t) => t.completed);
            const allOnceDone =
              onceTasks.length === 0 || onceTasks.every((t) => t.completed);

            const safeDuration = Math.max(1, quest.durationDays || 1);
            let nextProgress = quest.progress ?? 0;
            if (prevDaily.length > 0) {
              if (!wasTargetDayDone && nextTargetDayDone) {
                nextProgress = Math.min(safeDuration, nextProgress + 1);
              } else if (wasTargetDayDone && !nextTargetDayDone) {
                nextProgress = Math.max(0, nextProgress - 1);
              }
            } else if (updatedTasks.every((t) => t.frequency === 'once')) {
              const doneOnce = onceTasks.filter((t) => t.completed).length;
              nextProgress = allOnceDone
                ? safeDuration
                : Math.floor((doneOnce / Math.max(1, onceTasks.length)) * safeDuration);
            }

            const runCompleted =
              prevDaily.length > 0
                ? nextProgress >= safeDuration && allOnceDone
                : updatedTasks.every((t) => t.frequency === 'once')
                  ? allOnceDone
                  : quest.completed;
            const wasCompleted = quest.completed;

            return {
              ...quest,
              progress: nextProgress,
              completed: runCompleted,
              todayCompleted: nextTodayDone,
              completionCount:
                runCompleted && !wasCompleted
                  ? quest.completionCount + 1
                  : !runCompleted && wasCompleted
                    ? Math.max(0, quest.completionCount - 1)
                    : quest.completionCount,
              currentRun: {
                ...quest.currentRun,
                completed: runCompleted,
                completedAt: runCompleted ? quest.currentRun.completedAt ?? nowIso : null,
                tasks: updatedTasks,
              },
            };
          }),
        });

        const taskSyncKey = `${questId}:${taskId}:${targetDateStr}`;
        const initialBody: Record<string, unknown> = {
          action,
          ...(typeof options?.delta === 'number' ? { delta: options.delta } : {}),
          ...(typeof options?.value === 'number' ? { value: options.value } : {}),
          ...(options?.date ? { date: options.date } : {}),
          timezoneOffset: tzOffset,
        };
        const coalescedBody: Record<string, unknown> = {
          action: 'set',
          value: computedTargetValue,
          ...(options?.date ? { date: options.date } : {}),
          timezoneOffset: tzOffset,
        };

        const rollbackSteps = isStepsTask
          ? applyHealthStepsOptimisticFromGoal(targetDateStr, computedTargetValue)
          : undefined;

        const existingEntry = questTaskSyncQueue.get(taskSyncKey);
        if (existingEntry) {
          existingEntry.latestBody = coalescedBody;
          existingEntry.seq = ++questTaskSeqCounter;
          return new Promise<void>((resolve, reject) => {
            existingEntry.waiters.push({ resolve, reject });
          });
        }

        const entry: QuestTaskSyncEntry = {
          latestBody: initialBody,
          seq: ++questTaskSeqCounter,
          waiters: [],
          rollbackSteps,
        };
        questTaskSyncQueue.set(taskSyncKey, entry);

        try {
          let lastResponse: any = null;
          while (true) {
            const targetBody = entry.latestBody;
            const targetSeq = entry.seq;

            lastResponse = (await apiClient<SideQuest & { goalSync?: any }>(
              `/quests/${questId}/tasks/${taskId}`,
              {
                method: 'PATCH',
                body: JSON.stringify(targetBody),
              }
            )) as any;

            if (entry.seq === targetSeq) {
              break;
            }
          }

          const { goalSync, stepsSync, xpAward, ...cleanQuest } = lastResponse ?? {};
          set({ quests: (get().quests || []).map((q) => (q.id === questId ? cleanQuest : q)) });
          if (goalSync?.synced) {
            useChallengeStore.getState().applyWorkoutGoalSync(goalSync);
          }
          if (stepsSync) {
            applyHealthStepsSyncFromServer(stepsSync);
          }
          if (xpAward?.awarded) {
            const award = xpAward as XpAwardFeedback;
            if (award.leveledUp && award.newLevel) {
              toast.success(`¡Subiste a Nivel ${award.newLevel}! (+${award.amount} XP)`);
            } else if (award.isCrit) {
              toast.success(`¡Crítico ×2! +${award.amount} XP`);
            }
          }
          broadcastSquadLocalChange('quest_updated');
          for (const w of entry.waiters) w.resolve();
        } catch (error: any) {
          entry.rollbackSteps?.();
          set({ quests: previousQuests, error: error.message || 'No se pudo actualizar la tarea' });
          for (const w of entry.waiters) w.reject(error);
        } finally {
          questTaskSyncQueue.delete(taskSyncKey);
        }
      },

      restartQuest: async (id) => {
        ++questSyncSeq;
        const previousQuests = get().quests || [];
        const nowIso = new Date().toISOString();

        // Optimistic update en Frame 0 (0ms)
        set({
          quests: previousQuests.map((quest) => {
            if (quest.id !== id) return quest;
            return {
              ...quest,
              progress: 0,
              completed: false,
              todayCompleted: false,
              currentRun: quest.currentRun
                ? {
                    ...quest.currentRun,
                    runNumber: (quest.currentRun.runNumber ?? 1) + 1,
                    startedAt: nowIso,
                    completedAt: null,
                    completed: false,
                    currentDay: 1,
                    currentWeek: 1,
                    tasks: (quest.currentRun.tasks || []).map((t) => ({
                      ...t,
                      completed: false,
                      completedAt: null,
                      currentValue: 0,
                    })),
                  }
                : null,
            };
          }),
        });

        try {
          const response = await apiClient<SideQuest>(`/quests/${id}/restart`, {
            method: 'POST',
          });
          set({ quests: (get().quests || []).map((q) => (q.id === id ? response : q)) });
          broadcastSquadLocalChange('quest_updated');
        } catch (error: any) {
          set({ quests: previousQuests, error: error.message || 'No se pudo reiniciar la misión' });
        }
      },

      hydrateFromSync: (quests, availableQuests) => {
        ++questSyncSeq;
        set({
          quests: Array.isArray(quests)
            ? deduplicateQuests(quests).map(normalizeQuestForToday)
            : get().quests,
          availableQuests: Array.isArray(availableQuests)
            ? availableQuests
            : get().availableQuests,
          isLoading: false,
          isValidating: false,
          error: null,
        });
      },

      reset: () => {
        ++questSyncSeq;
        inFlightQuestTitles.clear();
        questTaskSyncQueue.clear();
        set({ quests: [], availableQuests: [], isLoading: false, isValidating: false, error: null });
      },
    }),
    {
      name: 'quest-storage',
      partialize: (state) => ({
        quests: state.quests,
        availableQuests: state.availableQuests,
      }),
      onRehydrateStorage: () => (state) => {
        if (state?.quests?.length) {
          state.quests = state.quests.map(normalizeQuestForToday);
        }
      },
    }
  )
);
