import { z } from 'zod';
import {
  detectMetricSource,
  type DynamicMetricSource,
} from './goalInference';


export const GOAL_BINDING_VERSION = 1 as const;

export const GOAL_FOOD_CATEGORIES = [
  'meat',
  'poultry',
  'fish_seafood',
  'egg',
  'dairy',
  'vegetable',
  'fruit',
  'grain',
  'legume',
  'nuts_seeds',
  'oil_fat',
  'sweet',
  'beverage',
  'other',
] as const;

export const goalMetricSourceSchema = z.enum([
  'workout_minutes',
  'workout_distance_km',
  'workout_steps',
  'workout_sessions',
  'workout_calories',
  'nutrition_calories',
  'nutrition_meals',
  'nutrition_food_grams',
  'nutrition_protein_g',
  'nutrition_carbs_g',
  'nutrition_fat_g',
  'nutrition_fiber_g',
  'nutrition_sugar_g',
  'weight_loss_kg',
  'weight_target_kg',
]);

export const goalBindingSchema = z.discriminatedUnion('kind', [
  z.object({
    version: z.literal(GOAL_BINDING_VERSION),
    kind: z.literal('manual'),
    comparison: z.enum(['gte', 'lte', 'eq']).default('gte'),
  }).strict(),
  z.object({
    version: z.literal(GOAL_BINDING_VERSION),
    kind: z.literal('metric'),
    source: goalMetricSourceSchema,
    aggregation: z.enum(['sum', 'count', 'latest', 'delta']),
    comparison: z.enum(['gte', 'lte', 'eq']),
    unitScale: z.number().finite().positive().max(1_000_000).optional(),
    filters: z.object({
      sport: z.enum(['walking', 'running', 'cycling', 'swimming', 'strength', 'yoga']).optional(),
      environment: z.array(z.enum(['home', 'gym', 'outdoor'])).max(3).optional(),
      foodCategories: z.array(z.enum(GOAL_FOOD_CATEGORIES)).max(GOAL_FOOD_CATEGORIES.length).optional(),
    }).strict().optional(),
  }).strict(),
]);

export type GoalBinding = z.infer<typeof goalBindingSchema>;
export type GoalMetricSource = z.infer<typeof goalMetricSourceSchema>;
export type GoalSport = 'walking' | 'running' | 'cycling' | 'swimming' | 'strength' | 'yoga';
export type GoalEnvironment = 'home' | 'gym' | 'outdoor';
export type GoalFoodCategory = (typeof GOAL_FOOD_CATEGORIES)[number];

const DEFAULT_AGGREGATION: Record<DynamicMetricSource, 'sum' | 'count' | 'latest' | 'delta'> = {
  workout_minutes: 'sum',
  workout_distance_km: 'sum',
  workout_steps: 'sum',
  workout_sessions: 'count',
  workout_calories: 'sum',
  nutrition_calories: 'sum',
  nutrition_meals: 'count',
  nutrition_food_grams: 'sum',
  nutrition_protein_g: 'sum',
  nutrition_carbs_g: 'sum',
  nutrition_fat_g: 'sum',
  nutrition_fiber_g: 'sum',
  nutrition_sugar_g: 'sum',
  weight_loss_kg: 'delta',
  weight_target_kg: 'latest',
};

export function createMetricBinding(
  source: GoalMetricSource,
  options: {
    comparison?: 'gte' | 'lte' | 'eq';
    unitScale?: number;
    sport?: GoalSport;
    environment?: GoalEnvironment[];
    foodCategories?: GoalFoodCategory[];
  } = {}
): GoalBinding {
  return {
    version: GOAL_BINDING_VERSION,
    kind: 'metric',
    source,
    aggregation: DEFAULT_AGGREGATION[source],
    comparison: options.comparison ?? 'gte',
    ...(options.unitScale !== undefined ? { unitScale: options.unitScale } : {}),
    ...((options.sport || options.environment?.length || options.foodCategories?.length)
      ? {
          filters: {
            ...(options.sport ? { sport: options.sport } : {}),
            ...(options.environment?.length ? { environment: options.environment } : {}),
            ...(options.foodCategories?.length ? { foodCategories: options.foodCategories } : {}),
          },
        }
      : {}),
  };
}

export class GoalBindingValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GoalBindingValidationError';
  }
}

export function validateGoalBindingForTask(params: {
  binding: GoalBinding;
  measurementType: string;
}): GoalBinding {
  const { binding, measurementType } = params;
  if (binding.kind === 'manual') return binding;
  if (measurementType === 'boolean') {
    throw new GoalBindingValidationError('Las tareas booleanas no pueden vincularse a una métrica acumulable.');
  }
  if (binding.aggregation !== DEFAULT_AGGREGATION[binding.source]) {
    throw new GoalBindingValidationError(`La agregación ${binding.aggregation} no es válida para ${binding.source}.`);
  }
  if (binding.filters?.foodCategories?.length && binding.source !== 'nutrition_food_grams') {
    throw new GoalBindingValidationError('Los filtros de alimentos solo se permiten en nutrition_food_grams.');
  }
  if (
    (binding.filters?.sport || binding.filters?.environment?.length) &&
    !binding.source.startsWith('workout_')
  ) {
    throw new GoalBindingValidationError('Los filtros de deporte/entorno solo se permiten en métricas de actividad.');
  }
  if (binding.source === 'nutrition_food_grams' && !binding.filters?.foodCategories?.length) {
    throw new GoalBindingValidationError('Elegí al menos una categoría de alimento para sumar sus gramos.');
  }
  return binding;
}

export const UPPER_BOUND_GOAL_REGEX =
  /\b(m[aá]ximo|max|menos\s+de|sin\s+superar|l[ií]mite|no\s+superar|no\s+exceder|debajo\s+de)\b/i;

export function isUpperBoundGoalText(
  title: string,
  description?: string | null
): boolean {
  return UPPER_BOUND_GOAL_REGEX.test(`${title} ${description ?? ''}`);
}

export function bindingFromLegacyFields(params: {
  title: string;
  description?: string | null;
  targetUnit?: string | null;
  metricSource?: string | null;
  sportFilter?: string | null;
  completionOperator?: string | null;
}): GoalBinding {
  const {
    title,
    description,
    targetUnit,
    metricSource,
    sportFilter,
    completionOperator,
  } = params;
  const explicitComparison =
    completionOperator === 'lte' ||
    completionOperator === 'eq' ||
    completionOperator === 'gte'
      ? completionOperator
      : null;
  const upperBoundText = isUpperBoundGoalText(title, description);

  if (metricSource === 'manual') {
    return {
      version: GOAL_BINDING_VERSION,
      kind: 'manual',
      comparison: explicitComparison ?? (upperBoundText ? 'lte' : 'gte'),
    };
  }

  const inferred = detectMetricSource(title, description, targetUnit);
  const source = (metricSource ?? inferred.metricSource) as GoalMetricSource | null;
  if (!source) {
    return {
      version: GOAL_BINDING_VERSION,
      kind: 'manual',
      comparison: explicitComparison ?? (upperBoundText ? 'lte' : 'gte'),
    };
  }

  const comparison =
    explicitComparison ??
    (source === 'nutrition_sugar_g' || upperBoundText ? 'lte' : 'gte');
  const effectiveSport = (sportFilter ?? inferred.sportFilter) as GoalSport | null;
  return {
    version: GOAL_BINDING_VERSION,
    kind: 'metric',
    source,
    aggregation: DEFAULT_AGGREGATION[source],
    comparison,
    ...(effectiveSport && source.startsWith('workout_')
      ? { filters: { sport: effectiveSport } }
      : {}),
  };
}

export function bindingToLegacyFields(binding: GoalBinding): {
  metricSource: DynamicMetricSource | 'manual';
  sportFilter: GoalSport | null;
  completionOperator: 'gte' | 'lte' | 'eq';
} {
  if (binding.kind === 'manual') {
    return {
      metricSource: 'manual',
      sportFilter: null,
      completionOperator: binding.comparison,
    };
  }
  return {
    metricSource: binding.source as DynamicMetricSource,
    sportFilter: binding.filters?.sport ?? null,
    completionOperator: binding.comparison,
  };
}

export const GOAL_METRIC_SOURCE_LABELS: Record<GoalMetricSource, string> = {
  workout_minutes: 'minutos de entrenamiento',
  workout_distance_km: 'kilómetros recorridos',
  workout_steps: 'pasos de entrenamiento',
  workout_sessions: 'sesiones de entrenamiento',
  workout_calories: 'calorías quemadas',
  nutrition_calories: 'calorías consumidas',
  nutrition_meals: 'comidas registradas',
  nutrition_food_grams: 'gramos de alimentos',
  nutrition_protein_g: 'proteína consumida',
  nutrition_carbs_g: 'carbohidratos consumidos',
  nutrition_fat_g: 'grasas consumidas',
  nutrition_fiber_g: 'fibra consumida',
  nutrition_sugar_g: 'azúcares consumidos',
  weight_loss_kg: 'kilos perdidos',
  weight_target_kg: 'peso registrado',
};

export const GOAL_FOOD_CATEGORY_LABELS: Record<GoalFoodCategory, string> = {
  meat: 'carne',
  poultry: 'pollo/pavo',
  fish_seafood: 'pescado/mariscos',
  egg: 'huevo',
  dairy: 'lácteos',
  vegetable: 'verduras',
  fruit: 'frutas',
  grain: 'granos',
  legume: 'legumbres',
  nuts_seeds: 'frutos secos',
  oil_fat: 'grasas/aceites',
  sweet: 'dulces',
  beverage: 'bebidas',
  other: 'otros',
};

const SPORT_LABELS: Record<GoalSport, string> = {
  walking: 'caminata',
  running: 'running',
  cycling: 'ciclismo',
  swimming: 'natación',
  strength: 'fuerza',
  yoga: 'yoga',
};

const ENVIRONMENT_LABELS: Record<GoalEnvironment, string> = {
  home: 'casa',
  gym: 'gimnasio',
  outdoor: 'aire libre',
};

const COMPARISON_SYMBOLS = { gte: '≥', lte: '≤', eq: '=' } as const;

/**
 * Texto corto y estable para mostrar o enviar a la IA. No depende del target:
 * el objetivo numérico se muestra aparte para que el usuario lo vea explícito.
 */
export function describeGoalBinding(binding: GoalBinding): string {
  if (binding.kind === 'manual') {
    return binding.comparison === 'lte'
      ? 'Manual (se cumple mientras no se marque como excedido)'
      : 'Manual (se completa al marcarlo)';
  }

  const parts: string[] = [GOAL_METRIC_SOURCE_LABELS[binding.source]];
  if (binding.filters?.sport) {
    parts.push(`solo ${SPORT_LABELS[binding.filters.sport]}`);
  }
  if (binding.filters?.environment?.length) {
    parts.push(
      `entorno ${binding.filters.environment
        .map((env) => ENVIRONMENT_LABELS[env])
        .join('/')}`
    );
  }
  if (binding.filters?.foodCategories?.length) {
    parts.push(
      `categorías ${binding.filters.foodCategories
        .map((cat) => GOAL_FOOD_CATEGORY_LABELS[cat])
        .join(', ')}`
    );
  }
  if (binding.unitScale && binding.unitScale !== 1) {
    parts.push(`×${binding.unitScale}`);
  }
  return `${binding.aggregation === 'count' ? 'Cantidad de' : 'Suma de'} ${parts.join(' · ')}`;
}

export function describeGoalCompletion(
  binding: GoalBinding,
  targetValue: number,
  targetUnit?: string | null
): string {
  const symbol = COMPARISON_SYMBOLS[binding.comparison];
  const unit = targetUnit?.trim() ? ` ${targetUnit.trim()}` : '';
  return `${symbol} ${targetValue}${unit}`;
}

export function describeGoalRule(
  binding: GoalBinding,
  targetValue: number,
  targetUnit?: string | null
): string {
  return `${describeGoalBinding(binding)} (${describeGoalCompletion(
    binding,
    targetValue,
    targetUnit
  )})`;
}

export interface GoalRuleProposal {
  measurementType?: 'count' | 'numeric';
  targetValue?: number;
  targetUnit?: string | null;
  cadence?: 'daily' | 'weekly' | 'monthly';
  metricSource: GoalMetricSource | 'manual';
  comparison: 'gte' | 'lte' | 'eq';
  unitScale?: number;
  sport?: GoalSport | null;
  environment?: GoalEnvironment[];
  foodCategories?: GoalFoodCategory[];
}

/**
 * Convierte la propuesta que devuelve la IA en un binding canónico validado.
 * No calcula contadores: solo normaliza la regla declarativa.
 */
export function proposalToBinding(proposal: GoalRuleProposal): GoalBinding {
  if (proposal.metricSource === 'manual') {
    return {
      version: GOAL_BINDING_VERSION,
      kind: 'manual',
      comparison: proposal.comparison,
    };
  }
  return createMetricBinding(proposal.metricSource, {
    comparison: proposal.comparison,
    ...(proposal.unitScale !== undefined ? { unitScale: proposal.unitScale } : {}),
    ...(proposal.sport ? { sport: proposal.sport } : {}),
    ...(proposal.environment?.length ? { environment: proposal.environment } : {}),
    ...(proposal.foodCategories?.length
      ? { foodCategories: proposal.foodCategories }
      : {}),
  });
}

export function evaluateGoalBindingValue(params: {
  binding: GoalBinding;
  rawValue: number;
  targetValue: number;
}): { currentValue: number; completed: boolean } {
  const { binding, rawValue, targetValue } = params;
  if (!Number.isFinite(rawValue) || !Number.isFinite(targetValue)) {
    return { currentValue: 0, completed: false };
  }
  const scale = binding.kind === 'metric' ? binding.unitScale ?? 1 : 1;
  const currentValue = Math.round(rawValue * scale * 100) / 100;
  const comparison = binding.comparison;
  const epsilon = 1e-9;
  const completed = comparison === 'lte'
    ? currentValue <= targetValue + epsilon
    : comparison === 'eq'
      ? Math.abs(currentValue - targetValue) <= epsilon
      : currentValue + epsilon >= targetValue;
  return { currentValue, completed };
}
