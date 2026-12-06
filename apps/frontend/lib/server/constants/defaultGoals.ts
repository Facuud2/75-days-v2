import type { GoalCadence, GoalMeasurementType } from '../utils/periodRules';
import {
  createMetricBinding,
  type GoalBinding,
} from '../../utils/goalBinding';

export interface DefaultGoalDefinition {
  title: string;
  description: string;
  icon: string;
  cadence: GoalCadence;
  measurementType: GoalMeasurementType;
  targetValue: number;
  targetUnit?: string;
  /** Common plans keep system-defined links that the assistant cannot edit. */
  binding: GoalBinding;
  locked: true;
}

const MANUAL: GoalBinding = { version: 1, kind: 'manual', comparison: 'gte' };

export const DEFAULT_GOALS: Record<'Soft' | 'Medium' | 'Hard', readonly DefaultGoalDefinition[]> = {
  Soft: [
    {
      title: 'Comer Saludable',
      description: 'Dieta saludable, alcohol únicamente en ocasiones sociales.',
      icon: 'utensils',
      cadence: 'daily',
      measurementType: 'boolean',
      targetValue: 1,
      binding: MANUAL,
      locked: true,
    },
    {
      title: 'Agua (3L)',
      description: 'Beber al menos 3 litros de agua.',
      icon: 'droplet',
      cadence: 'daily',
      measurementType: 'numeric',
      targetValue: 3,
      targetUnit: 'L',
      binding: MANUAL,
      locked: true,
    },
    {
      title: 'Entrenamiento',
      description: '45 minutos de actividad física (6 sesiones por semana, 1 día de descanso).',
      icon: 'dumbbell',
      cadence: 'weekly',
      measurementType: 'count',
      targetValue: 6,
      targetUnit: 'sesiones',
      binding: createMetricBinding('workout_sessions'),
      locked: true,
    },
    {
      title: 'Lectura (10 págs)',
      description: 'Leer 10 páginas de cualquier libro.',
      icon: 'book',
      cadence: 'daily',
      measurementType: 'numeric',
      targetValue: 10,
      targetUnit: 'págs',
      binding: MANUAL,
      locked: true,
    },
  ],
  Medium: [
    {
      title: 'Dieta Saludable',
      description: 'Seguir una dieta saludable. Sin alcohol.',
      icon: 'utensils',
      cadence: 'daily',
      measurementType: 'boolean',
      targetValue: 1,
      binding: MANUAL,
      locked: true,
    },
    {
      title: 'Entrenamiento',
      description: '45 minutos de actividad física.',
      icon: 'dumbbell',
      cadence: 'daily',
      measurementType: 'boolean',
      targetValue: 1,
      binding: MANUAL,
      locked: true,
    },
    {
      title: 'Lectura (10 págs)',
      description: 'Leer 10 páginas de cualquier libro.',
      icon: 'book',
      cadence: 'daily',
      measurementType: 'numeric',
      targetValue: 10,
      targetUnit: 'págs',
      binding: MANUAL,
      locked: true,
    },
    {
      title: 'Fotos de Progreso',
      description: 'Tomar 4 fotos de progreso a la semana.',
      icon: 'camera',
      cadence: 'weekly',
      measurementType: 'count',
      targetValue: 4,
      targetUnit: 'fotos',
      binding: MANUAL,
      locked: true,
    },
  ],
  Hard: [
    {
      title: 'Dieta Estricta',
      description: 'Seguir una dieta sin comidas trampa ni alcohol.',
      icon: 'utensils',
      cadence: 'daily',
      measurementType: 'boolean',
      targetValue: 1,
      binding: MANUAL,
      locked: true,
    },
    {
      title: 'Primer Entrenamiento',
      description: '45 minutos de actividad física.',
      icon: 'dumbbell',
      cadence: 'daily',
      measurementType: 'boolean',
      targetValue: 1,
      binding: MANUAL,
      locked: true,
    },
    {
      title: 'Segundo Entrenamiento',
      description: '45 minutos, debe ser al aire libre (O cumplir al menos 8000 pasos).',
      icon: 'sun',
      cadence: 'daily',
      measurementType: 'boolean',
      targetValue: 1,
      binding: MANUAL,
      locked: true,
    },
    {
      title: 'Agua (3.7L)',
      description: 'Beber un galón (aprox. 3.7 litros) de agua.',
      icon: 'droplet',
      cadence: 'daily',
      measurementType: 'numeric',
      targetValue: 3.7,
      targetUnit: 'L',
      binding: MANUAL,
      locked: true,
    },
    {
      title: 'Lectura (10 págs)',
      description: 'Leer 10 páginas de un libro de no ficción.',
      icon: 'book',
      cadence: 'daily',
      measurementType: 'numeric',
      targetValue: 10,
      targetUnit: 'págs',
      binding: MANUAL,
      locked: true,
    },
    {
      title: 'Foto de Progreso',
      description: 'Tomar una foto de progreso diaria.',
      icon: 'camera',
      cadence: 'daily',
      measurementType: 'boolean',
      targetValue: 1,
      binding: MANUAL,
      locked: true,
    },
  ],
};

export type DefaultDifficulty = keyof typeof DEFAULT_GOALS;
