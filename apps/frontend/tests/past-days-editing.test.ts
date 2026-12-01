import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, format } from 'date-fns';
import { recalculateChallengeStreak } from '../lib/server/controllers/core/logController';
import { evaluateSideQuestRun, SideQuestRunLike } from '../lib/server/utils/sideQuestRules';
import { getQuestTasksForDate, useQuestStore } from '../store/useQuestStore';
import {
  buildMealTimestamp,
  defaultTimeForMealSlot,
  extractTimeHHmm,
  formatMealTime,
} from '../lib/utils/mealTime';
import * as apiClientMod from '../lib/api/client';

describe('recalculateChallengeStreak — edición de días anteriores', () => {
  it('restaura la racha cuando se completan las metas de ayer (hoy pendiente)', () => {
    const logs = [
      { date: '2026-11-28', status: 'success' },
      { date: '2026-11-29', status: 'success' },
      { date: '2026-11-30', status: 'success' },
      { date: '2026-12-01', status: 'pending' },
    ];
    expect(recalculateChallengeStreak(logs, '2026-12-01')).toBe(3);
  });

  it('incluye hoy si hoy ya está en success', () => {
    const logs = [
      { date: '2026-11-29', status: 'fail' },
      { date: '2026-11-30', status: 'success' },
      { date: '2026-12-01', status: 'success' },
    ];
    expect(recalculateChallengeStreak(logs, '2026-12-01')).toBe(2);
  });

  it('corta la racha exactamente donde aparece un día en fail', () => {
    const logs = [
      { date: '2026-11-28', status: 'success' },
      { date: '2026-11-29', status: 'fail' },
      { date: '2026-11-30', status: 'success' },
      { date: '2026-12-01', status: 'pending' },
    ];
    expect(recalculateChallengeStreak(logs, '2026-12-01')).toBe(1);
  });
});

describe('mealTime — horarios de comidas en días anteriores', () => {
  it('usa horarios sugeridos por slot cuando la fecha es anterior a hoy', () => {
    expect(defaultTimeForMealSlot('breakfast', '2026-11-29', '2026-12-01')).toBe('08:30');
    expect(defaultTimeForMealSlot('lunch', '2026-11-29', '2026-12-01')).toBe('13:00');
    expect(defaultTimeForMealSlot('snack', '2026-11-29', '2026-12-01')).toBe('17:00');
    expect(defaultTimeForMealSlot('dinner', '2026-11-29', '2026-12-01')).toBe('21:00');
  });

  it('construye y vuelve a formatear fecha + hora en hora local sin corrimientos', () => {
    const iso = buildMealTimestamp('2026-11-29', '14:45');
    expect(formatMealTime(iso)).toBe('14:45');
    expect(extractTimeHHmm(iso, 'lunch')).toBe('14:45');
  });
});

describe('Side Quests — edición de días anteriores', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useQuestStore.getState().reset();
  });

  it('permite revertir una misión completada si se desmarca un día anterior', () => {
    const run: SideQuestRunLike = {
      id: 'run-1',
      runNumber: 1,
      startedAt: '2026-11-25T12:00:00.000Z',
      completed: true,
      tasks: [
        {
          id: 't1',
          frequency: 'daily',
          logs: [
            { periodKey: '2026-11-25', value: 1 },
            { periodKey: '2026-11-26', value: 1 },
          ],
        },
      ],
    };

    const evaluated = evaluateSideQuestRun({
      durationDays: 3,
      run,
      todayStr: '2026-11-27',
      timezoneOffset: 180,
    });
    expect(evaluated.progress).toBe(2);
    expect(evaluated.runCompleted).toBe(false);
  });

  it('filtra misiones aplicables por fecha y permite togglear un día anterior sin pisar hoy', async () => {
    const today = new Date();
    const todayStr = format(today, 'yyyy-MM-dd');
    const yesterdayStr = format(addDays(today, -1), 'yyyy-MM-dd');
    const threeDaysAgo = addDays(today, -3);
    const threeDaysAgoStr = format(threeDaysAgo, 'yyyy-MM-dd');
    const beforeStartStr = format(addDays(today, -5), 'yyyy-MM-dd');

    const spy = vi.spyOn(apiClientMod, 'apiClient').mockImplementation(async () => {
      return useQuestStore.getState().quests[0];
    });

    useQuestStore.setState({
      quests: [
        {
          id: 'q1',
          userId: 'u1',
          title: 'Lectura nocturna',
          description: null,
          difficulty: 'Easy',
          durationDays: 14,
          icon: 'book',
          startedAt: threeDaysAgo.toISOString(),
          progress: 1,
          completed: false,
          todayCompleted: true,
          completionCount: 0,
          currentRun: {
            id: 'r1',
            runNumber: 1,
            startedAt: threeDaysAgo.toISOString(),
            completedAt: null,
            completed: false,
            currentDay: 4,
            currentWeek: 1,
            totalWeeks: 2,
            tasks: [
              {
                id: 't1',
                title: 'Leer 15 min',
                description: null,
                icon: 'book',
                order: 0,
                frequency: 'daily',
                measurementType: 'boolean',
                targetValue: null,
                targetUnit: null,
                completed: true,
                completedAt: today.toISOString(),
                currentValue: 1,
                periodTarget: 1,
                periodKey: todayStr,
                logs: [{ periodKey: todayStr, value: 1 }],
              },
            ],
          },
        },
      ],
    });

    const quest = useQuestStore.getState().quests[0];
    expect(getQuestTasksForDate(quest, beforeStartStr).applicable).toBe(false);
    expect(getQuestTasksForDate(quest, threeDaysAgoStr).applicable).toBe(true);

    const yesterdayBefore = getQuestTasksForDate(quest, yesterdayStr);
    expect(yesterdayBefore.applicable).toBe(true);
    expect(yesterdayBefore.tasks[0].completed).toBe(false);

    await useQuestStore.getState().toggleTask('q1', 't1', 'toggle', { date: yesterdayStr });

    const updatedQuest = useQuestStore.getState().quests[0];
    expect(updatedQuest.progress).toBe(2);
    expect(updatedQuest.todayCompleted).toBe(true);
    expect(updatedQuest.currentRun?.tasks[0].completed).toBe(true);
    expect(getQuestTasksForDate(updatedQuest, yesterdayStr).tasks[0].completed).toBe(true);

    expect(spy).toHaveBeenCalledWith(
      '/quests/q1/tasks/t1',
      expect.objectContaining({
        method: 'PATCH',
        body: expect.stringContaining(`"date":"${yesterdayStr}"`),
      })
    );
  });
});
