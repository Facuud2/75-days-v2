import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  formatMetricReadout,
  formatMetricUnitForAmount,
} from '../lib/utils/goalInference';
import { useQuestStore } from '../store/useQuestStore';
import * as apiClientMod from '../lib/api/client';

describe('real-user-edge-cases — pluralization & rapid-click coalescing', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useQuestStore.getState().reset();
  });

  it('formatMetricUnitForAmount singularizes regular Spanish units when target is 1 and preserves plurals/abbreviations', () => {
    expect(formatMetricUnitForAmount(1, 'sesiones')).toBe('sesión');
    expect(formatMetricUnitForAmount(1, 'días')).toBe('día');
    expect(formatMetricUnitForAmount(1, 'págs')).toBe('pág');
    expect(formatMetricUnitForAmount(1, 'controles')).toBe('control');
    expect(formatMetricUnitForAmount(1, 'horas')).toBe('hora');
    expect(formatMetricUnitForAmount(1, 'veces')).toBe('vez');
    expect(formatMetricUnitForAmount(1, 'Sesiones')).toBe('Sesión');

    // Plurals and non-singular units stay intact
    expect(formatMetricUnitForAmount(3, 'sesiones')).toBe('sesiones');
    expect(formatMetricUnitForAmount(2, 'días')).toBe('días');
    expect(formatMetricUnitForAmount(10, 'págs')).toBe('págs');
    expect(formatMetricUnitForAmount(1, 'km')).toBe('km');
    expect(formatMetricUnitForAmount(1, 'L')).toBe('L');
    expect(formatMetricUnitForAmount(1, 'min')).toBe('min');

    expect(formatMetricReadout(1, 1, 'sesiones')).toBe('1 / 1 sesión');
    expect(formatMetricReadout(0, 1, 'días')).toBe('0 / 1 día');
    expect(formatMetricReadout(1, 1, 'controles')).toBe('1 / 1 control');
    expect(formatMetricReadout(2, 3, 'sesiones')).toBe('2 / 3 sesiones');
  });

  it('useQuestStore.toggleTask coalesces rapid clicks without out-of-order stale overwrites', async () => {
    const todayIso = new Date().toISOString();
    const baseQuest = {
      id: 'q-rapid',
      templateId: 'tpl-rapid',
      title: 'Misión rápida',
      description: 'Test',
      icon: 'target',
      difficulty: 'Medium',
      durationDays: 14,
      progress: 0,
      completed: false,
      todayCompleted: false,
      completionCount: 0,
      currentRun: {
        id: 'run-1',
        runNumber: 1,
        startedAt: todayIso,
        completed: false,
        currentDay: 1,
        currentWeek: 1,
        tasks: [
          {
            id: 't-bool',
            title: 'Check rápido',
            frequency: 'daily',
            measurementType: 'boolean',
            targetValue: 1,
            periodTarget: 1,
            currentValue: 0,
            completed: false,
            logs: [],
          },
        ],
      },
    };

    useQuestStore.setState({ quests: [baseQuest as any] });

    let resolveFirst!: (val: unknown) => void;
    const firstCallDeferred = new Promise((res) => {
      resolveFirst = res;
    });

    const calls: any[] = [];
    const spy = vi.spyOn(apiClientMod, 'apiClient').mockImplementation(async (_url, init) => {
      const parsed = JSON.parse(String(init?.body ?? '{}'));
      calls.push(parsed);
      if (calls.length === 1) {
        return firstCallDeferred as any;
      }
      // Second (coalesced) call returns final OFF state (0)
      return {
        ...baseQuest,
        todayCompleted: false,
        currentRun: {
          ...baseQuest.currentRun,
          tasks: [
            {
              ...baseQuest.currentRun.tasks[0],
              currentValue: parsed.value ?? 0,
              completed: Boolean(parsed.value && parsed.value >= 1),
              logs: [],
            },
          ],
        },
      } as any;
    });

    // Rapidly toggle 4 times: 0 -> 1 -> 0 -> 1 -> 0
    const p1 = useQuestStore.getState().toggleTask('q-rapid', 't-bool', 'toggle');
    const p2 = useQuestStore.getState().toggleTask('q-rapid', 't-bool', 'toggle');
    const p3 = useQuestStore.getState().toggleTask('q-rapid', 't-bool', 'toggle');
    const p4 = useQuestStore.getState().toggleTask('q-rapid', 't-bool', 'toggle');

    // Optimistic state should reflect final 4th click (0 -> false) immediately
    expect(
      useQuestStore.getState().quests[0].currentRun?.tasks?.[0]?.completed
    ).toBe(false);

    // Resolve delayed first server call with stale completed=true
    resolveFirst({
      ...baseQuest,
      todayCompleted: true,
      currentRun: {
        ...baseQuest.currentRun,
        tasks: [
          {
            ...baseQuest.currentRun.tasks[0],
            currentValue: 1,
            completed: true,
          },
        ],
      },
    });

    await Promise.all([p1, p2, p3, p4]);

    // Only 2 network requests (initial + 1 coalesced final state), NOT 4 racing requests
    expect(spy).toHaveBeenCalledTimes(2);
    expect(calls[0].action).toBe('toggle');
    expect(calls[1]).toMatchObject({ action: 'set', value: 0 });
    expect(
      useQuestStore.getState().quests[0].currentRun?.tasks?.[0]?.completed
    ).toBe(false);
  });
});
