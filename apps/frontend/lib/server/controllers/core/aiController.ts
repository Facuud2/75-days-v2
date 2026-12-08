import { z } from 'zod';
import { addDays, format, parseISO } from 'date-fns';
import { ControllerRequest, ControllerResponse } from '../../http';
import { reportServerError } from '../../logger';
import {
  ALLOWED_MEAL_IMAGE_MIMES,
  aiSideQuestDraftSchema,
  aiTaskSchema,
  aiUserContextSchema,
  analyzeMealInput,
  processCustomPlanTurn,
  processSideQuestTurn,
  suggestTaskRule,
  transcribeUserAudio,
} from '../../services/geminiService';
import { fetchCachedSystemIngredients } from '../health/customFoodController';
import { getCorePrisma, getHealthPrisma } from '../../db';
import {
  aiMealProposalItemSchema,
  recommendMealsForGoal,
} from '../../services/mealRecommendationService';
import {
  processWorkoutPlanTurn,
  type ActiveChallengeWorkoutContext,
} from '../../services/workoutPlanAiService';
import {
  processFloatingAssistantTurn,
  type FloatingAssistantUserContext,
} from '../../services/floatingAssistantService';
import { isSafeBase64Media } from '../../utils/aiSecurity';
import { localChallengeDate, parseTimezoneOffset } from '../../utils/challengeDate';
import { evaluateSideQuestRun, getRunCurrentWeekAndDay } from '../../utils/sideQuestRules';
import {
  bindingFromLegacyFields,
  describeGoalBinding,
  describeGoalRule,
  goalBindingSchema,
  proposalToBinding,
  validateGoalBindingForTask,
} from '../../../utils/goalBinding';

const SAFE_AUDIO_MIME_REGEX =
  /^(?:audio\/(?:webm|mp4|mpeg|mp3|ogg|wav|x-wav|x-m4a|aac|flac|opus)|video\/webm)(?:;\s*codecs=[\w,.\s-]+)?$/i;

const safeAudioMimeSchema = z
  .string()
  .max(80)
  .regex(SAFE_AUDIO_MIME_REGEX, 'Unsupported audio MIME type');

const safeAudioBase64Schema = z
  .string()
  .max(4_500_000)
  .refine(
    (v) => isSafeBase64Media(v, 3_500_000),
    'Audio base64 inválido o demasiado grande'
  );

const safeImageBase64Schema = z
  .string()
  .max(3_800_000)
  .refine(
    (v) => isSafeBase64Media(v, 3_000_000),
    'Imagen base64 inválida o demasiado grande'
  );

const historyItemSchema = z.object({
  role: z.enum(['user', 'assistant']),
  text: z.string().max(2500),
}).strict();

const customPlanRequestSchema = z
  .object({
    audioBase64: safeAudioBase64Schema.optional(),
    mimeType: safeAudioMimeSchema.optional(),
    textInput: z.string().max(2500).optional(),
    history: z.array(historyItemSchema).max(20).optional(),
    currentTasks: z.array(aiTaskSchema).max(12).optional(),
    selectedTaskIds: z.array(z.string().max(80)).max(12).optional(),
    understoodFacts: z.array(z.string().max(180)).max(20).optional(),
    userContext: aiUserContextSchema.optional(),
    forceProposal: z.boolean().optional(),
    askedQuestionsCount: z.number().int().min(0).max(50).optional(),
  })
  .strict()
  .refine(
    (data) =>
      Boolean(
        data.audioBase64?.trim() ||
          data.textInput?.trim() ||
          (data.forceProposal && data.history && data.history.length > 0)
      ),
    { message: 'Debés enviar un audio o un texto.' }
  );

const sideQuestRequestSchema = z
  .object({
    audioBase64: safeAudioBase64Schema.optional(),
    mimeType: safeAudioMimeSchema.optional(),
    textInput: z.string().max(2500).optional(),
    history: z.array(historyItemSchema).max(20).optional(),
    currentQuest: aiSideQuestDraftSchema.nullable().optional(),
    selectedTaskIds: z.array(z.string().max(80)).max(15).optional(),
    understoodFacts: z.array(z.string().max(180)).max(20).optional(),
    userContext: aiUserContextSchema.optional(),
    forceProposal: z.boolean().optional(),
  })
  .strict()
  .refine(
    (data) =>
      Boolean(
        data.audioBase64?.trim() ||
          data.textInput?.trim() ||
          (data.forceProposal && data.history && data.history.length > 0)
      ),
    { message: 'Debés enviar un audio o un texto.' }
  );

function parseRequestPayload<T>(
  schema: z.ZodType<T>,
  body: unknown,
  res: ControllerResponse,
  invalidMessage: string
): T | null {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    res.status(400).json({
      error: invalidMessage,
      details: parsed.error.issues,
    });
    return null;
  }
  return parsed.data;
}

function handleAiControllerError(
  req: ControllerRequest,
  res: ControllerResponse,
  action: string,
  error: unknown,
  fallbackMessage: string
) {
  reportServerError(error, {
    source: `aiController.${action}`,
    requestId: req.headers?.['x-request-id'],
    userId: req.user?.id,
    isDownstreamValidationError: error instanceof z.ZodError,
  });
  return res.status(502).json({ error: fallbackMessage });
}

export const generateCustomPlan = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  const payload = parseRequestPayload(
    customPlanRequestSchema,
    req.body,
    res,
    'Datos inválidos para generar el plan.'
  );
  if (!payload) return;

  try {
    const result = await processCustomPlanTurn(payload);
    return res.json(result);
  } catch (error) {
    return handleAiControllerError(
      req,
      res,
      'generateCustomPlan',
      error,
      'No pudimos procesar tu pedido con la IA en este momento. Intentá de nuevo.'
    );
  }
};

export const generateSideQuest = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  const payload = parseRequestPayload(
    sideQuestRequestSchema,
    req.body,
    res,
    'Datos inválidos para generar la misión secundaria.'
  );
  if (!payload) return;

  try {
    const result = await processSideQuestTurn(payload);
    return res.json(result);
  } catch (error) {
    return handleAiControllerError(
      req,
      res,
      'generateSideQuest',
      error,
      'No pudimos procesar la misión secundaria con la IA en este momento. Intentá de nuevo.'
    );
  }
};

const taskAssistantRequestSchema = z
  .object({
    scope: z.enum(['daily', 'period', 'sidequest']),
    goalId: z.string().max(120).optional(),
    questId: z.string().max(120).optional(),
    message: z.string().max(1200).optional(),
    history: z.array(historyItemSchema).max(10).optional(),
    timezoneOffset: z.number().int().min(-840).max(840).optional(),
  })
  .strict();

function resolveTaskBinding(rawBinding: unknown, fallback: {
  title: string;
  description?: string | null;
  targetUnit?: string | null;
  metricSource?: string | null;
  sportFilter?: string | null;
  completionOperator?: string | null;
}) {
  const parsed = goalBindingSchema.safeParse(rawBinding ?? null);
  if (parsed.success) return parsed.data;
  return bindingFromLegacyFields(fallback);
}

/**
 * Diagnóstico contextual: explica la regla de una tarea, muestra los registros
 * que contribuyen y propone un cambio declarativo. Nunca aplica el cambio ni
 * recalcula contadores por su cuenta; la aplicación queda para el endpoint
 * existente de edición, previa confirmación del usuario.
 */
export const assistTaskRule = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  const payload = parseRequestPayload(
    taskAssistantRequestSchema,
    req.body,
    res,
    'Datos inválidos para el asistente de reglas.'
  );
  if (!payload) return;

  try {
    const core = getCorePrisma();
    const userId = req.user!.id;
    const tzOffset = parseTimezoneOffset(payload.timezoneOffset);
    const today = localChallengeDate(tzOffset);

    const challenge = await core.challenge.findFirst({
      where: { userId, isActive: true },
    });
    if (!challenge) {
      return res.status(404).json({ error: 'No hay un reto activo.' });
    }

    let title = '';
    let description: string | null = null;
    let cadence: string = 'daily';
    let measurementType: string = 'boolean';
    let targetValue = 1;
    let targetUnit: string | null = null;
    let currentValue = 0;
    let periodTarget = 1;
    let rawBinding: unknown = null;
    let legacy = {
      title: '',
      description: null as string | null,
      targetUnit: null as string | null,
      metricSource: null as string | null,
      sportFilter: null as string | null,
      completionOperator: null as string | null,
    };
    let taskId = payload.goalId ?? '';
    let rangeStart = today;
    let rangeEnd = today;

    if (payload.scope === 'daily') {
      if (!payload.goalId) {
        return res.status(400).json({ error: 'Falta el id de la tarea diaria.' });
      }
      const goal = await core.dailyGoal.findFirst({
        where: {
          id: payload.goalId,
          dailyLog: { challengeId: challenge.id },
        },
      });
      if (!goal) {
        return res.status(404).json({ error: 'Tarea diaria no encontrada.' });
      }
      title = goal.title;
      description = goal.description;
      cadence = 'daily';
      measurementType = goal.measurementType || 'boolean';
      targetValue = goal.targetValue || 1;
      targetUnit = goal.targetUnit;
      currentValue = typeof goal.currentValue === 'number' ? goal.currentValue : 0;
      periodTarget = targetValue;
      rawBinding = goal.binding;
      legacy = {
        title: goal.title,
        description: goal.description,
        targetUnit: goal.targetUnit,
        metricSource: goal.metricSource,
        sportFilter: goal.sportFilter,
        completionOperator: goal.completionOperator,
      };
    } else if (payload.scope === 'period') {
      if (!payload.goalId) {
        return res.status(400).json({ error: 'Falta el id de la tarea periódica.' });
      }
      const periodGoal = await core.periodGoalProgress.findFirst({
        where: { id: payload.goalId, challengeId: challenge.id },
      });
      if (!periodGoal) {
        return res.status(404).json({ error: 'Tarea periódica no encontrada.' });
      }
      title = periodGoal.title;
      description = periodGoal.description;
      cadence = periodGoal.cadence;
      measurementType = periodGoal.measurementType || 'boolean';
      targetValue = periodGoal.targetValue || 1;
      targetUnit = periodGoal.targetUnit;
      currentValue =
        typeof periodGoal.currentValue === 'number' ? periodGoal.currentValue : 0;
      periodTarget = targetValue;
      rangeStart = periodGoal.startDate <= today ? periodGoal.startDate : today;
      rangeEnd = periodGoal.endDate < today ? periodGoal.endDate : today;
      if (rangeStart > rangeEnd) rangeStart = rangeEnd;
      rawBinding = periodGoal.binding;
      legacy = {
        title: periodGoal.title,
        description: periodGoal.description,
        targetUnit: periodGoal.targetUnit,
        metricSource: periodGoal.metricSource,
        sportFilter: periodGoal.sportFilter,
        completionOperator: periodGoal.completionOperator,
      };
    } else {
      if (!payload.questId || !payload.goalId) {
        return res
          .status(400)
          .json({ error: 'Faltan el id de la misión secundaria o de la tarea.' });
      }
      const quest = await core.sideQuest.findFirst({
        where: { id: payload.questId, userId },
        include: {
          runs: {
            where: { completed: false },
            orderBy: { runNumber: 'desc' },
            take: 1,
            include: { tasks: { include: { logs: true } } },
          },
        },
      });
      const run = quest?.runs?.[0];
      const task = run?.tasks.find((item: any) => item.id === payload.goalId);
      if (!quest || !run || !task) {
        return res.status(404).json({ error: 'Tarea de misión secundaria no encontrada.' });
      }
      taskId = task.id;
      title = task.title;
      description = task.description;
      cadence = task.frequency || 'daily';
      measurementType = task.measurementType || 'boolean';
      targetValue =
        typeof task.targetValue === 'number' && task.targetValue > 0 ? task.targetValue : 1;
      targetUnit = task.targetUnit ?? null;
      rawBinding = task.binding;

      const evaluated = evaluateSideQuestRun({
        durationDays: quest.durationDays,
        run,
        todayStr: today,
        timezoneOffset: tzOffset,
      });
      const state = evaluated.taskStates.get(task.id);
      currentValue = state?.currentValue ?? 0;
      periodTarget = state?.periodTarget ?? targetValue;
      if (cadence === 'weekly' || cadence === 'monthly' || cadence === 'once') {
        const runStartStr = localChallengeDate(tzOffset, new Date(run.startedAt));
        const { currentWeek, currentMonth } = getRunCurrentWeekAndDay(
          run.startedAt,
          today,
          tzOffset ?? 0
        );
        if (cadence === 'weekly') {
          const start = format(
            addDays(parseISO(runStartStr), Math.max(0, currentWeek - 1) * 7),
            'yyyy-MM-dd'
          );
          rangeStart = start > today ? today : start;
        } else if (cadence === 'monthly') {
          const start = format(
            addDays(parseISO(runStartStr), Math.max(0, currentMonth - 1) * 30),
            'yyyy-MM-dd'
          );
          rangeStart = start > today ? today : start;
        } else {
          rangeStart = runStartStr > today ? today : runStartStr;
        }
      }
      legacy = {
        title: task.title,
        description: task.description,
        targetUnit: task.targetUnit ?? null,
        metricSource: null,
        sportFilter: null,
        completionOperator: null,
      };
    }

    const willConvertToCustom =
      payload.scope !== 'sidequest' && challenge.difficulty !== 'Custom';
    const locked = false;
    const currentBinding = resolveTaskBinding(rawBinding, legacy);
    const currentBindingSummary = describeGoalRule(
      currentBinding,
      targetValue,
      targetUnit
    );

    const records: Array<{
      kind: string;
      label: string;
      date?: string;
      amount?: number;
      unit?: string;
      meta?: string;
    }> = [];

    try {
      const health = getHealthPrisma();
      const [workouts, meals, stepsRows, profile] = await Promise.all([
        health.workoutEntry.findMany({
          where: { userId, date: { gte: rangeStart, lte: rangeEnd } },
          orderBy: { date: 'desc' },
          take: 40,
        }),
        health.mealEntry.findMany({
          where: { userId, date: { gte: rangeStart, lte: rangeEnd } },
          include: { foodItems: true },
          orderBy: { date: 'desc' },
          take: 40,
        }),
        health.dailySteps.findMany({
          where: { userId, date: { gte: rangeStart, lte: rangeEnd } },
          orderBy: { date: 'desc' },
          take: 31,
        }),
        health.userHealthProfile.findUnique({ where: { userId } }),
      ]);

      for (const workout of workouts) {
        records.push({
          kind: 'workout',
          label: workout.title?.trim()
            ? `${workout.title} (${workout.sport})`
            : workout.sport,
          date: workout.date,
          amount: workout.durationMin,
          unit: 'min',
          meta: [
            workout.environment ? `entorno ${workout.environment}` : null,
            typeof workout.distanceKm === 'number' ? `${workout.distanceKm} km` : null,
            `${workout.caloriesBurned} kcal`,
          ]
            .filter(Boolean)
            .join(' · '),
        });
      }

      for (const meal of meals) {
        records.push({
          kind: 'meal',
          label: meal.name,
          date: meal.date,
          amount: Math.round(meal.calories),
          unit: 'kcal',
          meta: meal.mealType,
        });
        for (const item of meal.foodItems ?? []) {
          records.push({
            kind: 'meal_item',
            label: `${meal.name} · ${item.name}`,
            date: meal.date,
            amount: item.weightGrams,
            unit: 'g',
            meta: `categoría ${item.category}`,
          });
        }
      }

      for (const steps of stepsRows) {
        if (steps.steps > 0) {
          records.push({
            kind: 'steps',
            label: 'Pasos diarios registrados',
            date: steps.date,
            amount: steps.steps,
            unit: 'pasos',
            meta: steps.source,
          });
        }
      }

      if (profile) {
        records.push({
          kind: 'weight',
          label: 'Peso actual registrado',
          amount: profile.weightKg,
          unit: 'kg',
        });
      }
    } catch (healthError) {
      reportServerError(healthError, {
        source: 'aiController.assistTaskRule.healthContext',
        requestId: req.headers?.['x-request-id'],
        userId: req.user?.id,
      });
    }

    const result = await suggestTaskRule({
      task: {
        title,
        description,
        scope: payload.scope,
        cadence,
        measurementType,
        targetValue,
        targetUnit,
        currentValue,
        periodTarget,
        locked,
        currentBindingSummary,
      },
      records,
      message: payload.message,
      history: payload.history,
    });

    let proposal = null as
      | {
          measurementType?: 'count' | 'numeric';
          cadence?: 'daily' | 'weekly' | 'monthly';
          targetValue?: number;
          targetUnit?: string | null;
          metricSource: string;
          comparison: 'gte' | 'lte' | 'eq';
          unitScale?: number;
          sport?: string | null;
          environment?: string[];
          foodCategories?: string[];
          binding: ReturnType<typeof proposalToBinding>;
          bindingSummary: string;
        }
      | null;
    let assistantMessage = result.assistantMessage;
    let action: 'explain' | 'propose' | 'clarify' | 'locked' = locked
      ? 'locked'
      : result.action;

    if (!locked && result.action === 'propose' && result.proposal) {
      try {
        const binding = proposalToBinding(result.proposal);
        const nextMeasurementType: 'boolean' | 'count' | 'numeric' =
          (result.proposal.measurementType ??
            (measurementType === 'boolean'
              ? result.proposal.metricSource === 'manual'
                ? 'count'
                : 'numeric'
              : measurementType)) as 'boolean' | 'count' | 'numeric';
        validateGoalBindingForTask({
          binding,
          measurementType: nextMeasurementType,
        });
        const nextTarget =
          typeof result.proposal.targetValue === 'number' &&
          result.proposal.targetValue > 0
            ? result.proposal.targetValue
            : targetValue;
        const nextUnit =
          result.proposal.targetUnit !== undefined
            ? result.proposal.targetUnit
            : targetUnit;
        proposal = {
          ...result.proposal,
          measurementType:
            nextMeasurementType === 'boolean' ? undefined : nextMeasurementType,
          targetValue: nextTarget,
          targetUnit: nextUnit,
          binding,
          bindingSummary: describeGoalRule(binding, nextTarget, nextUnit),
        };
        action = 'propose';
      } catch (validationError: any) {
        action = 'explain';
        assistantMessage = `${assistantMessage}\n\nNo pude validar la regla propuesta: ${
          validationError?.message ?? 'combinación inválida'
        }. Reformulá el pedido o elegí otra fuente.`;
      }
    }

    return res.json({
      action,
      assistantMessage,
      question: result.question ?? null,
      locked,
      willConvertToCustom,
      planDifficulty: challenge.difficulty,
      periodRange: { startDate: rangeStart, endDate: rangeEnd },
      task: {
        id: taskId,
        title,
        measurementType,
        cadence,
        targetValue,
        targetUnit,
        currentValue,
        target: periodTarget,
      },
      currentBinding,
      currentBindingSummary,
      records,
      proposal,
    });
  } catch (error) {
    return handleAiControllerError(
      req,
      res,
      'assistTaskRule',
      error,
      'No pudimos analizar la regla con la IA en este momento. Intentá de nuevo.'
    );
  }
};

const transcribeRequestSchema = z
  .object({
    audioBase64: safeAudioBase64Schema.refine(
      (v) => v.length >= 8,
      'Audio demasiado corto'
    ),
    mimeType: safeAudioMimeSchema.optional(),
  })
  .strict();

export const transcribeAudio = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  const payload = parseRequestPayload(
    transcribeRequestSchema,
    req.body,
    res,
    'Audio inválido para transcribir.'
  );
  if (!payload) return;

  try {
    const result = await transcribeUserAudio(payload);
    return res.json(result);
  } catch (error) {
    return handleAiControllerError(
      req,
      res,
      'transcribeAudio',
      error,
      'No pudimos transcribir el audio en este momento. Intentá de nuevo.'
    );
  }
};

const currentMealItemInputSchema = z
  .object({
    id: z.string().max(64).optional(),
    name: z.string().trim().min(1).max(120),
    servingLabel: z.string().max(120).nullish(),
    estimatedGrams: z.number().min(0).max(5000),
    calories: z.number().min(0).max(10000),
    proteinG: z.number().min(0).max(1000),
    carbG: z.number().min(0).max(1000),
    fatG: z.number().min(0).max(1000),
    fiberG: z.number().min(0).max(500).optional(),
    sugarG: z.number().min(0).max(1000).optional(),
  })
  .strict();

export const analyzeMealRequestSchema = z
  .object({
    imageBase64: safeImageBase64Schema.optional(),
    imageMimeType: z.enum(ALLOWED_MEAL_IMAGE_MIMES).optional(),
    textDescription: z.string().max(1500).optional(),
    note: z.string().max(400).optional(),
    correctionPrompt: z.string().max(800).optional(),
    currentDishName: z.string().max(140).optional(),
    currentItems: z.array(currentMealItemInputSchema).max(25).optional(),
    mealTypeHint: z.enum(['breakfast', 'lunch', 'dinner', 'snack']).optional(),
  })
  .strict()
  .refine(
    (data) =>
      Boolean(
        data.imageBase64?.trim() ||
          data.textDescription?.trim() ||
          (data.correctionPrompt?.trim() &&
            data.currentItems &&
            data.currentItems.length > 0)
      ),
    {
      message:
        'Debés enviar una foto, una descripción de tu comida o una corrección sobre el plato actual.',
    }
  );

export const analyzeMeal = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  const payload = parseRequestPayload(
    analyzeMealRequestSchema,
    req.body,
    res,
    'Datos inválidos para analizar la comida.'
  );
  if (!payload) return;

  try {
    const referenceIngredients = await fetchCachedSystemIngredients().catch(
      () => []
    );
    const result = await analyzeMealInput({
      ...payload,
      referenceIngredients,
    });
    return res.json(result);
  } catch (error) {
    return handleAiControllerError(
      req,
      res,
      'analyzeMeal',
      error,
      'No pudimos analizar tu comida con la IA en este momento. Intentá de nuevo.'
    );
  }
};

const mealRecommendationsRequestSchema = z
  .object({
    textInput: z.string().trim().min(1, 'Escribí qué objetivo o comida buscás.').max(2000),
    scope: z.enum(['single_meal', 'full_day', 'weekly']).default('single_meal'),
    targetSlot: z.enum(['breakfast', 'lunch', 'dinner', 'snack', 'any']).optional(),
    history: z.array(historyItemSchema).max(20).optional(),
    currentDraft: z
      .object({
        routineName: z.string().max(120).optional(),
        routineDescription: z.string().max(300).optional(),
        mode: z.enum(['single_meal', 'daily', 'weekly']).optional(),
        items: z.array(aiMealProposalItemSchema).max(40),
      })
      .nullable()
      .optional(),
    consumedToday: z
      .object({
        calories: z.number().min(0).max(25000),
        proteinG: z.number().min(0).max(2000),
        carbG: z.number().min(0).max(2000),
        fatG: z.number().min(0).max(2000),
      })
      .optional(),
  })
  .strict();

export const recommendMeals = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  const payload = parseRequestPayload(
    mealRecommendationsRequestSchema,
    req.body,
    res,
    'Datos inválidos para generar recomendaciones.'
  );
  if (!payload) return;

  try {
    const userId = req.user?.id;
    let healthProfile:
      | {
          dailyCalorieGoal: number;
          proteinGoalG: number;
          carbGoalG: number;
          fatGoalG: number;
        }
      | undefined;

    if (userId) {
      const profile = await getHealthPrisma().userHealthProfile.findUnique({
        where: { userId },
        select: {
          dailyCalorieGoal: true,
          proteinGoalG: true,
          carbGoalG: true,
          fatGoalG: true,
        },
      });
      if (profile) {
        healthProfile = profile;
      }
    }

    const result = await recommendMealsForGoal({
      ...payload,
      healthProfile,
    });
    return res.json(result);
  } catch (error) {
    return handleAiControllerError(
      req,
      res,
      'recommendMeals',
      error,
      'No pudimos generar recomendaciones con la IA en este momento. Intentá de nuevo.'
    );
  }
};

const workoutPlanDraftExerciseInputSchema = z
  .object({
    exerciseId: z.string().max(160),
    exerciseName: z.string().max(200),
    primaryMuscle: z.string().max(80).nullable().optional(),
    equipment: z.string().max(80).nullable().optional(),
    targetSets: z.number().int().min(1).max(20).optional(),
    targetReps: z.string().max(32).optional(),
    defaultRestSec: z.number().int().min(0).max(600).optional(),
  })
  .strict();

const workoutPlanDraftSlotInputSchema = z
  .object({
    id: z.string().max(100).optional(),
    planId: z.string().max(100).optional(),
    routineId: z.string().max(120).nullable().optional(),
    dayOfWeek: z.number().int().min(0).max(6).nullable().optional(),
    timeOfDay: z.enum(['morning', 'afternoon', 'evening', 'any']).optional(),
    order: z.number().int().min(0).max(100).optional(),
    slotType: z.enum(['routine', 'focus', 'cardio', 'rest']).optional(),
    title: z.string().max(140),
    focusMuscles: z.array(z.string().max(40)).max(10).optional(),
    environment: z.enum(['home', 'gym', 'outdoor']).nullable().optional(),
    sport: z
      .enum(['strength', 'walking', 'running', 'cycling', 'swimming', 'yoga', 'other'])
      .optional(),
    targetDurationMin: z.number().int().min(1).max(360).nullable().optional(),
    targetSteps: z.number().int().min(0).max(100000).nullable().optional(),
    notes: z.string().max(350).nullable().optional(),
    exercises: z.array(workoutPlanDraftExerciseInputSchema).max(15).optional(),
  })
  .strict();

const workoutPlanDraftInputSchema = z.object({
  name: z.string().max(120),
  goalSummary: z.string().max(400).optional().default(''),
  scheduleType: z.enum(['daily', 'weekly', 'sequential']),
  environment: z.enum(['home', 'gym', 'outdoor', 'mixed']),
  slots: z.array(workoutPlanDraftSlotInputSchema).max(42),
}).strict();

const workoutPlanRequestSchema = z
  .object({
    textInput: z.string().max(2500).optional(),
    audioBase64: safeAudioBase64Schema.optional(),
    mimeType: safeAudioMimeSchema.optional(),
    history: z.array(historyItemSchema).max(20).optional(),
    currentDraft: workoutPlanDraftInputSchema.nullable().optional(),
    understoodFacts: z.array(z.string().max(260)).max(20).optional(),
    forceProposal: z.boolean().optional(),
  })
  .strict()
  .refine(
    (data) =>
      Boolean(
        data.textInput?.trim() ||
          data.audioBase64?.trim() ||
          (data.forceProposal && data.history && data.history.length > 0)
      ),
    { message: 'Debes escribir o grabar qué rutina querés armar.' }
  );

export const planWorkoutWithAi = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  const payload = parseRequestPayload(
    workoutPlanRequestSchema,
    req.body ?? {},
    res,
    'Datos inválidos para generar el plan de entrenamiento.'
  );
  if (!payload) return;

  try {
    const userId = req.user?.id;

    let challengeContext: ActiveChallengeWorkoutContext | null = null;
    let savedRoutines: Array<{
      id: string;
      name: string;
      sport: string;
      exerciseCount: number;
    }> = [];

    if (userId) {
      const [activeChallenge, userRoutines] = await Promise.all([
        getCorePrisma()
          .challenge.findFirst({
            where: { userId, isActive: true },
            include: {
              customGoalsTemplate: {
                where: { isActive: true },
                orderBy: { order: 'asc' },
              },
            },
          })
          .catch(() => null),
        getHealthPrisma()
          .workoutRoutine.findMany({
            where: { userId },
            orderBy: { updatedAt: 'desc' },
            take: 12,
            include: { _count: { select: { exercises: true } } },
          })
          .catch(() => []),
      ]);

      if (activeChallenge) {
        const diffLower = activeChallenge.difficulty.toLowerCase();
        const requiredWorkoutMin =
          diffLower === 'hard' ? 90 : diffLower === 'soft' ? 30 : 45;
        const workoutGoals = activeChallenge.customGoalsTemplate
          .filter((g) => {
            const text = `${g.title} ${g.description ?? ''} ${g.icon ?? ''}`.toLowerCase();
            return (
              g.icon === 'dumbbell' ||
              g.icon === 'sun' ||
              /entren|ejerc|camin|corr|pasos|cardio|gym|fuerza|workout/.test(text)
            );
          })
          .map((g) => ({
            title: g.title,
            description: g.description ?? undefined,
            targetValue: g.targetValue,
            targetUnit: g.targetUnit ?? undefined,
          }));

        challengeContext = {
          challengeTitle: `75 Days ${activeChallenge.difficulty}`,
          difficulty: activeChallenge.difficulty,
          requiredWorkoutMin,
          workoutGoals,
        };
      }

      savedRoutines = userRoutines.map((r) => ({
        id: r.id,
        name: r.name,
        sport: r.sport,
        exerciseCount: r._count.exercises,
      }));
    }

    const result = await processWorkoutPlanTurn({
      textInput: payload.textInput,
      audioBase64: payload.audioBase64,
      mimeType: payload.mimeType,
      history: payload.history,
      currentDraft: payload.currentDraft as any,
      understoodFacts: payload.understoodFacts,
      forceProposal: payload.forceProposal,
      challengeContext,
      savedRoutines,
    });

    return res.json(result);
  } catch (error) {
    return handleAiControllerError(
      req,
      res,
      'planWorkoutWithAi',
      error,
      'No pudimos armar tu plan de entrenamiento con la IA en este momento. Intentá de nuevo.'
    );
  }
};

const floatingAssistantRequestSchema = z
  .object({
    textInput: z.string().max(2000).optional(),
    audioBase64: safeAudioBase64Schema.optional(),
    mimeType: safeAudioMimeSchema.optional(),
    history: z.array(historyItemSchema).max(20).optional(),
    currentRoute: z.string().max(120).optional(),
    timezoneOffsetMin: z.number().int().min(-840).max(840).optional(),
  })
  .strict()
  .refine(
    (data) => Boolean(data.textInput?.trim() || data.audioBase64?.trim()),
    { message: 'Debés escribir un mensaje o grabar un audio.' }
  );

export const chatWithAssistant = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  const payload = parseRequestPayload(
    floatingAssistantRequestSchema,
    req.body ?? {},
    res,
    'Datos inválidos para hablar con el asistente.'
  );
  if (!payload) return;

  try {
    const userId = req.user?.id;
    const todayDate = localChallengeDate(
      parseTimezoneOffset(payload.timezoneOffsetMin)
    );
    const sevenDaysAgoDate = format(
      addDays(parseISO(todayDate), -6),
      'yyyy-MM-dd'
    );

    let userContext: FloatingAssistantUserContext = {
      todayDate,
      currentRoute: payload.currentRoute,
    };

    if (userId) {
      const core = getCorePrisma();
      const health = getHealthPrisma();

      const [
        activeChallenge,
        activeSideQuests,
        healthProfile,
        mealsToday,
        recentWorkouts,
        hydrationToday,
        stepsTodayRow,
        activeFasting,
        activeTrainingPlan,
        savedRoutines,
      ] = await Promise.all([
        core.challenge
          .findFirst({
            where: { userId, isActive: true },
            include: {
              dailyLogs: {
                where: { date: todayDate },
                take: 1,
                include: {
                  goals: {
                    orderBy: { title: 'asc' },
                  },
                },
              },
            },
          })
          .catch(() => null),
        core.sideQuest
          .findMany({
            where: { userId, completed: false },
            orderBy: { startedAt: 'desc' },
            take: 5,
            select: {
              title: true,
              progress: true,
              durationDays: true,
            },
          })
          .catch(() => []),
        health.userHealthProfile
          .findUnique({
            where: { userId },
            select: {
              dailyCalorieGoal: true,
              proteinGoalG: true,
              carbGoalG: true,
              fatGoalG: true,
              dailyStepGoal: true,
              dailyWaterGoalMl: true,
            },
          })
          .catch(() => null),
        health.mealEntry
          .findMany({
            where: { userId, date: todayDate },
            orderBy: { createdAt: 'asc' },
            select: {
              mealType: true,
              name: true,
              calories: true,
              proteinG: true,
              carbG: true,
              fatG: true,
            },
          })
          .catch(() => []),
        health.workoutEntry
          .findMany({
            where: {
              userId,
              date: { gte: sevenDaysAgoDate, lte: todayDate },
            },
            orderBy: { createdAt: 'desc' },
            select: {
              date: true,
              sport: true,
              durationMin: true,
            },
          })
          .catch(() => []),
        health.hydrationLog
          .findMany({
            where: { userId, date: todayDate },
            select: { amountMl: true },
          })
          .catch(() => []),
        health.dailySteps
          .findUnique({
            where: { userId_date: { userId, date: todayDate } },
            select: { steps: true },
          })
          .catch(() => null),
        health.fastingSession
          .findFirst({
            where: { userId, status: 'active' },
            orderBy: { startedAt: 'desc' },
            select: { startedAt: true, targetHours: true },
          })
          .catch(() => null),
        health.trainingPlan
          .findFirst({
            where: { userId, isActive: true },
            include: {
              slots: {
                orderBy: { order: 'asc' },
              },
            },
          })
          .catch(() => null),
        health.workoutRoutine
          .findMany({
            where: { userId },
            orderBy: { updatedAt: 'desc' },
            take: 8,
            select: { name: true, sport: true },
          })
          .catch(() => []),
      ]);

      const todayLog = activeChallenge?.dailyLogs[0] ?? null;
      const diffLower = activeChallenge?.difficulty?.toLowerCase() ?? 'medium';
      const requiredWorkoutMin =
        diffLower === 'hard' ? 90 : diffLower === 'soft' ? 30 : 45;

      const consumedCalories = mealsToday.reduce((sum, m) => sum + m.calories, 0);
      const consumedProteinG = mealsToday.reduce((sum, m) => sum + m.proteinG, 0);
      const consumedCarbG = mealsToday.reduce((sum, m) => sum + m.carbG, 0);
      const consumedFatG = mealsToday.reduce((sum, m) => sum + m.fatG, 0);
      const waterMl = hydrationToday.reduce((sum, h) => sum + h.amountMl, 0);

      const workoutMinToday = recentWorkouts
        .filter((w) => w.date === todayDate)
        .reduce((sum, w) => sum + w.durationMin, 0);
      const workoutMinLast7Days = recentWorkouts.reduce(
        (sum, w) => sum + w.durationMin,
        0
      );
      const recentSports = Array.from(
        new Set(recentWorkouts.map((w) => w.sport).filter(Boolean))
      ).slice(0, 5);

      const jsDay = parseISO(todayDate).getDay(); // 0 Sun .. 6 Sat
      const mondayZeroDay = (jsDay + 6) % 7; // 0 Mon .. 6 Sun
      const todaySlot = activeTrainingPlan?.slots.find(
        (slot) => slot.dayOfWeek === null || slot.dayOfWeek === mondayZeroDay
      );

      userContext = {
        todayDate,
        currentRoute: payload.currentRoute,
        challenge: activeChallenge
          ? {
              difficulty: activeChallenge.difficulty,
              currentDay: activeChallenge.currentDay,
              streak: activeChallenge.streak,
              requiredWorkoutMin,
              todayStatus: todayLog?.status ?? 'pending',
              goals: (todayLog?.goals ?? []).map((g) => ({
                title: g.title,
                completed: g.completed,
                currentValue: g.currentValue,
                targetValue: g.targetValue,
                targetUnit: g.targetUnit,
                measurementType: g.measurementType,
              })),
            }
          : null,
        activeSideQuests: activeSideQuests.map((q) => ({
          title: q.title,
          progressDays: q.progress,
          durationDays: q.durationDays,
        })),
        nutrition: {
          calorieGoal: healthProfile?.dailyCalorieGoal ?? 2000,
          proteinGoalG: healthProfile?.proteinGoalG ?? 150,
          carbGoalG: healthProfile?.carbGoalG ?? 200,
          fatGoalG: healthProfile?.fatGoalG ?? 65,
          consumedCalories,
          consumedProteinG,
          consumedCarbG,
          consumedFatG,
          mealsToday: mealsToday.map((m) => ({
            mealType: m.mealType,
            name: m.name,
            calories: m.calories,
            proteinG: m.proteinG,
          })),
          waterMl,
          waterGoalMl: healthProfile?.dailyWaterGoalMl ?? 2500,
          activeFasting: activeFasting
            ? {
                elapsedHours: Math.max(
                  0,
                  (Date.now() - activeFasting.startedAt.getTime()) / 3_600_000
                ),
                targetHours: activeFasting.targetHours,
              }
            : null,
        },
        fitness: {
          workoutMinToday,
          stepsToday: stepsTodayRow?.steps ?? 0,
          stepGoal: healthProfile?.dailyStepGoal ?? 8000,
          workoutsLast7DaysCount: recentWorkouts.length,
          workoutMinLast7Days,
          recentSports,
          activeTrainingPlan: activeTrainingPlan
            ? {
                name: activeTrainingPlan.name,
                todaySlotTitle: todaySlot?.title ?? null,
              }
            : null,
          savedRoutines,
        },
      };
    }

    const result = await processFloatingAssistantTurn({
      textInput: payload.textInput,
      audioBase64: payload.audioBase64,
      mimeType: payload.mimeType,
      history: payload.history,
      userContext,
    });

    return res.json(result);
  } catch (error) {
    return handleAiControllerError(
      req,
      res,
      'chatWithAssistant',
      error,
      'No pudimos conectar con el asistente IA en este momento. Intentá de nuevo.'
    );
  }
};
