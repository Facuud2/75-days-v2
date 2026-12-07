import { describe, expect, it } from 'vitest';
import {
  computeEffectiveDaySteps,
  detectStepGoalMismatch,
  estimateCaloriesFromSteps,
  extractActiveStepGoalTarget,
  syncStepTargetIntoGoalTemplates,
} from '@/lib/utils/steps';

describe('Universal Steps Utilities', () => {
  describe('estimateCaloriesFromSteps', () => {
    it('returns 0 for 0 or negative steps', () => {
      expect(estimateCaloriesFromSteps(0)).toBe(0);
      expect(estimateCaloriesFromSteps(-500)).toBe(0);
    });

    it('estimates conservative NEAT calories for standard adult', () => {
      // 10,000 * 0.04 = 400 kcal for 70kg / 170cm
      expect(estimateCaloriesFromSteps(10000, 70, 170)).toBe(400);
    });

    it('scales with weight and height', () => {
      const lighter = estimateCaloriesFromSteps(5000, 55, 160);
      const heavier = estimateCaloriesFromSteps(5000, 90, 185);
      expect(heavier).toBeGreaterThan(lighter);
    });
  });

  describe('computeEffectiveDaySteps (anti-double-counting)', () => {
    it('uses manualSteps when higher than workout steps and computes extraStepCalories only on extra steps', () => {
      const res = computeEffectiveDaySteps({
        manualSteps: 10000,
        workouts: [{ sport: 'running', durationMin: 30, distanceKm: 4 }], // 4 * 1250 = 5000 steps
        weightKg: 70,
        heightCm: 170,
      });

      expect(res.workoutSteps).toBe(5000);
      expect(res.manualSteps).toBe(10000);
      expect(res.effectiveSteps).toBe(10000);
      expect(res.extraSteps).toBe(5000);
      expect(res.extraStepCalories).toBe(200);
    });

    it('uses workoutSteps when manualSteps is lower (0 extraStepCalories)', () => {
      const res = computeEffectiveDaySteps({
        manualSteps: 2000,
        workouts: [{ sport: 'walking', durationMin: 60, distanceKm: null }], // 60 * 100 = 6000 steps
        weightKg: 70,
        heightCm: 170,
      });

      expect(res.workoutSteps).toBe(6000);
      expect(res.effectiveSteps).toBe(6000);
      expect(res.extraSteps).toBe(0);
      expect(res.extraStepCalories).toBe(0);
    });
  });

  describe('detectStepGoalMismatch', () => {
    it('detects mismatch between global 8000 and numeric daily goal 10000', () => {
      const mismatches = detectStepGoalMismatch({
        globalStepGoal: 8000,
        dailyGoals: [
          {
            id: 'g1',
            title: 'Caminar 10.000 pasos',
            measurementType: 'numeric',
            targetValue: 10000,
            targetUnit: 'pasos',
          },
        ],
      });

      expect(mismatches).toHaveLength(1);
      expect(mismatches[0]).toMatchObject({
        source: 'challenge',
        targetSteps: 10000,
      });
    });

    it('returns empty array when global goal matches task target', () => {
      const mismatches = detectStepGoalMismatch({
        globalStepGoal: 10000,
        dailyGoals: [
          {
            id: 'g1',
            title: 'Caminar 10.000 pasos',
            measurementType: 'numeric',
            targetValue: 10000,
            targetUnit: 'pasos',
          },
        ],
      });

      expect(mismatches).toHaveLength(0);
    });

    it('detects Hard plan altRequiredSteps (8000) when global goal is 10000', () => {
      const mismatches = detectStepGoalMismatch({
        globalStepGoal: 10000,
        dailyGoals: [
          {
            id: 'g-hard',
            title: 'Segundo Entrenamiento',
            description: '45 minutos, debe ser al aire libre (O cumplir al menos 8000 pasos).',
            icon: 'sun',
            measurementType: 'boolean',
            targetValue: 1,
          },
        ],
      });

      expect(mismatches).toHaveLength(1);
      expect(mismatches[0].targetSteps).toBe(8000);
    });

    it('detects daily side quest step mismatch and ignores weekly side quest', () => {
      const mismatches = detectStepGoalMismatch({
        globalStepGoal: 8000,
        sideQuestTasks: [
          {
            id: 'q-daily',
            title: 'Meta diaria de pasos',
            frequency: 'daily',
            targetValue: 12000,
            targetUnit: 'pasos',
          },
          {
            id: 'q-weekly',
            title: 'Pasos semanales',
            frequency: 'weekly',
            targetValue: 70000,
            targetUnit: 'pasos',
          },
        ],
      });

      expect(mismatches).toHaveLength(1);
      expect(mismatches[0]).toMatchObject({
        source: 'quest',
        targetSteps: 12000,
      });
    });
  });

  describe('bidirectional step target helpers', () => {
    it('extracts active daily step target from Custom numeric and Hard altRequiredSteps goals', () => {
      expect(
        extractActiveStepGoalTarget([
          {
            title: 'Caminar 10.000 pasos',
            cadence: 'daily',
            measurementType: 'numeric',
            targetValue: 10000,
            targetUnit: 'pasos',
          },
        ])
      ).toBe(10000);

      expect(
        extractActiveStepGoalTarget([
          {
            title: 'Segundo Entrenamiento',
            description: '45 minutos, debe ser al aire libre (O cumplir al menos 8000 pasos).',
            cadence: 'daily',
            measurementType: 'boolean',
            targetValue: 1,
          },
        ])
      ).toBe(8000);
    });

    it('syncs new step target into Custom numeric and Hard altRequiredSteps templates', () => {
      const customSync = syncStepTargetIntoGoalTemplates(
        [
          {
            title: 'Caminar 8.000 pasos',
            cadence: 'daily',
            measurementType: 'numeric',
            targetValue: 8000,
            targetUnit: 'pasos',
          },
          {
            title: 'Pasos semanales',
            cadence: 'weekly',
            measurementType: 'numeric',
            targetValue: 70000,
            targetUnit: 'pasos',
          },
        ],
        12000
      );

      expect(customSync.updated).toBe(true);
      expect(customSync.templates[0].targetValue).toBe(12000);
      expect(customSync.templates[0].title).toContain('12.000');
      expect(customSync.templates[1].targetValue).toBe(70000);

      const hardSync = syncStepTargetIntoGoalTemplates(
        [
          {
            title: 'Segundo Entrenamiento',
            description: '45 minutos, debe ser al aire libre (O cumplir al menos 8000 pasos).',
            cadence: 'daily',
            measurementType: 'boolean',
            targetValue: 1,
          },
        ],
        10000
      );

      expect(hardSync.updated).toBe(true);
      expect(hardSync.templates[0].description).toContain('10000 pasos');
      expect(extractActiveStepGoalTarget(hardSync.templates)).toBe(10000);
    });
  });
});
