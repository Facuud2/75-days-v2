import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  notifyNewlyUnlockedAchievements,
  resetNotifiedAchievementsForTest,
} from '@/lib/utils/achievementToast';
import { useSettingsStore } from '@/store/useSettingsStore';

describe('achievementToast', () => {
  const initialAchievementsSetting = useSettingsStore.getState().notifications.achievements;

  beforeEach(() => {
    resetNotifiedAchievementsForTest();
  });

  afterEach(() => {
    useSettingsStore.getState().setNotification('achievements', initialAchievementsSetting);
    vi.unstubAllGlobals();
  });

  it('emite notificación individual con y sin cosmético y deduplica en la sesión', () => {
    const toastFn = vi.fn();

    const count1 = notifyNewlyUnlockedAchievements(
      [
        {
          code: 'first_day',
          title: 'Primer Paso',
          xpReward: 50,
        },
        {
          code: 'streak_7',
          title: 'Constancia',
          xpReward: 120,
          rewardCosmetic: {
            type: 'title',
            id: 'title-constancia',
            label: 'Constante',
          },
        },
      ],
      { enabled: true, toastFn }
    );

    expect(count1).toBe(2);
    expect(toastFn).toHaveBeenCalledTimes(2);
    expect(toastFn).toHaveBeenNthCalledWith(
      1,
      'Logro desbloqueado: Primer Paso (+50 XP)'
    );
    expect(toastFn).toHaveBeenNthCalledWith(
      2,
      'Logro desbloqueado: Constancia (+120 XP · Desbloqueaste Constante)'
    );

    // Segunda llamada con los mismos códigos no vuelve a notificar
    const count2 = notifyNewlyUnlockedAchievements(
      [{ code: 'first_day', title: 'Primer Paso', xpReward: 50 }],
      { enabled: true, toastFn }
    );
    expect(count2).toBe(0);
    expect(toastFn).toHaveBeenCalledTimes(2);
  });

  it('respeta enabled=false y no emite notificaciones', () => {
    const toastFn = vi.fn();
    const count = notifyNewlyUnlockedAchievements(
      [{ code: 'first_day', title: 'Primer Paso', xpReward: 50 }],
      { enabled: false, toastFn }
    );

    expect(count).toBe(0);
    expect(toastFn).not.toHaveBeenCalled();
  });

  it('agrupa en un solo toast cuando se desbloquean más de 3 logros juntos', () => {
    const toastFn = vi.fn();
    const count = notifyNewlyUnlockedAchievements(
      [
        { code: 'a1', title: 'Uno', xpReward: 50 },
        { code: 'a2', title: 'Dos', xpReward: 120 },
        { code: 'a3', title: 'Tres', xpReward: 250 },
        { code: 'a4', title: 'Cuatro', xpReward: 500 },
      ],
      { enabled: true, toastFn }
    );

    expect(count).toBe(4);
    expect(toastFn).toHaveBeenCalledTimes(1);
    expect(toastFn).toHaveBeenCalledWith('¡Desbloqueaste 4 logros nuevos! (+920 XP)');
  });

  it('emite exactamente 3 toasts individuales cuando hay 3 logros (frontera de agrupación)', () => {
    const toastFn = vi.fn();
    const count = notifyNewlyUnlockedAchievements(
      [
        { code: 'b1', title: 'Uno', xpReward: 50 },
        { code: 'b2', title: 'Dos', xpReward: 120 },
        { code: 'b3', title: 'Tres', xpReward: 250 },
      ],
      { enabled: true, toastFn }
    );

    expect(count).toBe(3);
    expect(toastFn).toHaveBeenCalledTimes(3);
  });

  it('ignora entradas vacías o sin code y filtra duplicados en lotes mixtos antes de agrupar', () => {
    const toastFn = vi.fn();
    expect(notifyNewlyUnlockedAchievements(undefined, { enabled: true, toastFn })).toBe(0);
    expect(notifyNewlyUnlockedAchievements([], { enabled: true, toastFn })).toBe(0);
    expect(
      notifyNewlyUnlockedAchievements([{ code: '', title: 'Inválido', xpReward: 50 }], {
        enabled: true,
        toastFn,
      })
    ).toBe(0);

    // Primer lote notifica c1 y c2
    notifyNewlyUnlockedAchievements(
      [
        { code: 'c1', title: 'Uno', xpReward: 50 },
        { code: 'c2', title: 'Dos', xpReward: 50 },
      ],
      { enabled: true, toastFn }
    );
    toastFn.mockClear();

    // Lote mixto: c1, c2 ya notificados + c3, c4, c5 nuevos (solo 3 frescos -> 3 toasts individuales)
    const freshCount = notifyNewlyUnlockedAchievements(
      [
        { code: 'c1', title: 'Uno', xpReward: 50 },
        { code: 'c2', title: 'Dos', xpReward: 50 },
        { code: 'c3', title: 'Tres', xpReward: 120 },
        { code: 'c4', title: 'Cuatro', xpReward: 120 },
        { code: 'c5', title: 'Cinco', xpReward: 250 },
      ],
      { enabled: true, toastFn }
    );

    expect(freshCount).toBe(3);
    expect(toastFn).toHaveBeenCalledTimes(3);
    expect(toastFn).toHaveBeenNthCalledWith(1, 'Logro desbloqueado: Tres (+120 XP)');
  });

  it('lee useSettingsStore cuando options.enabled no se especifica', () => {
    vi.stubGlobal('window', {});
    const toastFn = vi.fn();

    useSettingsStore.getState().setNotification('achievements', false);
    expect(
      notifyNewlyUnlockedAchievements([{ code: 's1', title: 'Test', xpReward: 50 }], { toastFn })
    ).toBe(0);
    expect(toastFn).not.toHaveBeenCalled();

    useSettingsStore.getState().setNotification('achievements', true);
    expect(
      notifyNewlyUnlockedAchievements([{ code: 's1', title: 'Test', xpReward: 50 }], { toastFn })
    ).toBe(1);
    expect(toastFn).toHaveBeenCalledTimes(1);
  });
});
