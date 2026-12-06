import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  notifyNewlyUnlockedAchievements,
  resetNotifiedAchievementsForTest,
} from '@/lib/utils/achievementToast';

describe('achievementToast', () => {
  beforeEach(() => {
    resetNotifiedAchievementsForTest();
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
});
