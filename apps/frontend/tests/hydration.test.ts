import { describe, expect, it } from 'vitest';
import {
  convertWaterMlToGoalUnit,
  formatHydrationVolume,
  getDrinkTypeMeta,
  isHydrationDailyGoal,
} from '@/lib/utils/hydration';

describe('Hydration utilities', () => {
  it('converts ml to goal units (L, ml, vasos)', () => {
    expect(convertWaterMlToGoalUnit(1500, 'L')).toBe(1.5);
    expect(convertWaterMlToGoalUnit(2750, 'litros')).toBe(2.75);
    expect(convertWaterMlToGoalUnit(1500, 'ml')).toBe(1500);
    expect(convertWaterMlToGoalUnit(1000, 'vasos')).toBe(4);
    expect(convertWaterMlToGoalUnit(-200, 'L')).toBe(0);
  });

  it('detects numeric hydration DailyGoals by icon or title', () => {
    expect(
      isHydrationDailyGoal({ icon: 'droplet', title: 'Agua (3L)', measurementType: 'numeric' })
    ).toBe(true);
    expect(
      isHydrationDailyGoal({ icon: 'target', title: 'Tomar agua', measurementType: 'numeric' })
    ).toBe(true);
    expect(
      isHydrationDailyGoal({ icon: 'droplet', title: 'Agua', measurementType: 'boolean' })
    ).toBe(false);
    expect(
      isHydrationDailyGoal({ icon: 'dumbbell', title: 'Entrenar', measurementType: 'numeric' })
    ).toBe(false);
  });

  it('formats hydration volume and resolves drink metadata safely', () => {
    expect(formatHydrationVolume(250)).toBe('250 ml');
    expect(formatHydrationVolume(1500)).toBe('1.5 L');
    expect(getDrinkTypeMeta('mate').label).toBe('Mate');
    expect(getDrinkTypeMeta('unknown').id).toBe('water');
  });
});
