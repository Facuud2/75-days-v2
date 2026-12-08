import { z } from 'zod';
import { getHealthPrisma } from '../../db';
import { ControllerRequest, ControllerResponse } from '../../http';
import { logWarn } from '../../logger';
import { notifySquadUpdate } from '../../utils/squadRealtime';
import { HEALTH_NUTRITION_XP } from '../../../utils/progression';
import { safeAwardXpEvent } from '../../utils/xpEngine';
import { syncHealthMetricsToGoals } from '../../utils/dynamicGoalSync';
import { isSafeImageUrl, isValidCalendarDate } from '../../utils/validation';
import { GOAL_FOOD_CATEGORIES } from '../../../utils/goalBinding';

const MealFoodItemSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    category: z.enum(GOAL_FOOD_CATEGORIES).default('other'),
    weightGrams: z.number().finite().min(0).max(5000),
    confidence: z.number().min(0).max(1).nullable().optional(),
    source: z.enum(['manual', 'ai', 'catalog']).default('manual'),
  })
  .strict();

const MealEntrySchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD')
    .refine(isValidCalendarDate, 'Invalid calendar date'),
  mealType: z.enum(['breakfast', 'lunch', 'dinner', 'snack']),
  name: z.string().trim().min(1).max(200),
  calories: z.number().min(0).max(25000),
  proteinG: z.number().min(0).max(2000).default(0),
  carbG: z.number().min(0).max(2000).default(0),
  fatG: z.number().min(0).max(2000).default(0),
  fiberG: z.number().min(0).max(1000).default(0),
  sugarG: z.number().min(0).max(2000).default(0),
  photoUrl: z
    .string()
    .max(500_000)
    .refine(isSafeImageUrl, 'Invalid photoUrl format')
    .nullable()
    .optional(),
  servingAmount: z.number().positive().max(10000).nullable().optional(),
  servingUnit: z.enum(['g', 'ml', 'u', 'porcion']).nullable().optional(),
  routineItemId: z.string().max(120).nullable().optional(),
  foodItems: z.array(MealFoodItemSchema).max(50).optional(),
  createdAt: z
    .string()
    .refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid createdAt timestamp')
    .optional(),
}).strict();

const GoalsSchema = z.object({
  dailyCalorieGoal: z.number().int().positive().max(25000).optional(),
  proteinGoalG: z.number().positive().max(2000).optional(),
  carbGoalG: z.number().positive().max(2000).optional(),
  fatGoalG: z.number().positive().max(2000).optional(),
  dailyStepGoal: z.number().int().min(1000).max(100000).optional(),
  weightKg: z.number().min(20).max(500).optional(),
}).strict();

const PUBLIC_HEALTH_PROFILE_SELECT = {
  id: true,
  userId: true,
  dailyCalorieGoal: true,
  proteinGoalG: true,
  carbGoalG: true,
  fatGoalG: true,
  dailyStepGoal: true,
  weightKg: true,
  heightCm: true,
  stravaAthleteId: true,
  updatedAt: true,
  createdAt: true,
} as const;

export const logMeal = async (req: ControllerRequest, res: ControllerResponse) => {
  const prisma = getHealthPrisma();
  const userId = req.user!.id;
  const parsed = MealEntrySchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      error: 'Datos inválidos para guardar la comida. Revisá los campos e intentá de nuevo.',
      message: 'Datos inválidos para guardar la comida. Revisá los campos e intentá de nuevo.',
      details: parsed.error.flatten(),
    });
  }

  const { createdAt, foodItems, ...mealFields } = parsed.data;
  const meal = await prisma.mealEntry.create({
    data: {
      userId,
      ...mealFields,
      ...(foodItems?.length
        ? {
            foodItems: {
              create: foodItems.map((item) => ({
                name: item.name,
                category: item.category,
                weightGrams: item.weightGrams,
                confidence: item.confidence ?? null,
                source: item.source,
              })),
            },
          }
        : {}),
      ...(createdAt ? { createdAt: new Date(createdAt) } : {}),
    },
    include: { foodItems: true },
  });

  const [goalSyncRes, xpAwardRes, squadNotifyRes] = await Promise.allSettled([
    syncHealthMetricsToGoals({
      userId,
      date: meal.date,
      timezoneOffset: req.headers?.['x-timezone-offset'] ?? req.query?.timezoneOffset,
      sources: ['nutrition'],
    }),
    safeAwardXpEvent({
      userId,
      source: 'health_nutrition',
      sourceKey: `health_nutrition:${meal.date}`,
      baseAmount: HEALTH_NUTRITION_XP,
      allowCrit: true,
    }),
    notifySquadUpdate(userId, 'nutrition_updated'),
  ]);

  let goalSync = null;
  if (goalSyncRes.status === 'fulfilled') {
    goalSync = goalSyncRes.value;
  } else {
    logWarn('nutritionController.logMeal.dynamicSync_skipped', {
      requestId: req.headers?.['x-request-id'],
      userId,
      error: goalSyncRes.reason,
    });
  }

  let xpAward = null;
  if (xpAwardRes.status === 'fulfilled') {
    xpAward = xpAwardRes.value;
  } else {
    logWarn('nutritionController.logMeal.xpAward_skipped', {
      requestId: req.headers?.['x-request-id'],
      userId,
      error: xpAwardRes.reason,
    });
  }

  if (squadNotifyRes.status === 'rejected') {
    logWarn('nutritionController.logMeal.squadNotify_skipped', {
      requestId: req.headers?.['x-request-id'],
      userId,
      error: squadNotifyRes.reason,
    });
  }

  return res.status(201).json({
    ...meal,
    goalSync,
    ...(xpAward?.awarded ? { xpAward } : {}),
  });
};

export const getMealsForDay = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  const prisma = getHealthPrisma();
  const userId = req.user!.id;
  const date = String(req.params.date ?? req.params.param ?? '');

  if (!isValidCalendarDate(date)) {
    return res.status(400).json({ error: 'Invalid date format. Use YYYY-MM-DD' });
  }

  const meals = await prisma.mealEntry.findMany({
    where: { userId, date },
    orderBy: { createdAt: 'asc' },
    include: { foodItems: true },
  });

  const grouped = {
    breakfast: meals.filter((m) => m.mealType === 'breakfast'),
    lunch: meals.filter((m) => m.mealType === 'lunch'),
    dinner: meals.filter((m) => m.mealType === 'dinner'),
    snack: meals.filter((m) => m.mealType === 'snack'),
  };

  const totals = meals.reduce(
    (acc, m) => ({
      calories: acc.calories + m.calories,
      proteinG: acc.proteinG + m.proteinG,
      carbG: acc.carbG + m.carbG,
      fatG: acc.fatG + m.fatG,
    }),
    { calories: 0, proteinG: 0, carbG: 0, fatG: 0 }
  );

  return res.json({ date, totals, grouped, all: meals });
};

export const deleteMeal = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  const prisma = getHealthPrisma();
  const userId = req.user!.id;
  const id = String(req.params.id ?? req.params.param ?? '');

  const meal = await prisma.mealEntry.findUnique({ where: { id } });

  if (!meal) return res.status(404).json({ error: 'Meal not found' });
  if (meal.userId !== userId) return res.status(403).json({ error: 'Forbidden' });

  await prisma.mealEntry.delete({ where: { id } });

  let goalSync = null;
  try {
    goalSync = await syncHealthMetricsToGoals({
      userId,
      date: meal.date,
      timezoneOffset: req.headers?.['x-timezone-offset'] ?? req.query?.timezoneOffset,
      sources: ['nutrition'],
    });
  } catch (err) {
    logWarn('nutritionController.deleteMeal.dynamicSync_skipped', {
      requestId: req.headers?.['x-request-id'],
      userId,
      error: err,
    });
  }

  await notifySquadUpdate(userId, 'nutrition_updated');

  return res.json({ message: 'Meal deleted successfully', goalSync });
};

export const editMeal = async (req: ControllerRequest, res: ControllerResponse) => {
  const prisma = getHealthPrisma();
  const userId = req.user!.id;
  const id = String(req.params.id ?? req.params.param ?? '');
  const parsed = MealEntrySchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      error: 'Datos inválidos para actualizar la comida. Revisá los campos e intentá de nuevo.',
      message: 'Datos inválidos para actualizar la comida. Revisá los campos e intentá de nuevo.',
      details: parsed.error.flatten(),
    });
  }

  const meal = await prisma.mealEntry.findUnique({ where: { id } });

  if (!meal) return res.status(404).json({ error: 'Meal not found' });
  if (meal.userId !== userId) return res.status(403).json({ error: 'Forbidden' });

  const { createdAt, foodItems, ...mealFields } = parsed.data;
  const updated = await prisma.mealEntry.update({
    where: { id },
    data: {
      ...mealFields,
      ...(foodItems !== undefined
        ? {
            foodItems: {
              deleteMany: {},
              create: foodItems.map((item) => ({
                name: item.name,
                category: item.category,
                weightGrams: item.weightGrams,
                confidence: item.confidence ?? null,
                source: item.source,
              })),
            },
          }
        : {}),
      ...(createdAt ? { createdAt: new Date(createdAt) } : {}),
    },
    include: { foodItems: true },
  });

  let goalSync = null;
  try {
    goalSync = await syncHealthMetricsToGoals({
      userId,
      date: updated.date,
      timezoneOffset: req.headers?.['x-timezone-offset'] ?? req.query?.timezoneOffset,
      sources: ['nutrition'],
    });
  } catch (err) {
    logWarn('nutritionController.editMeal.dynamicSync_skipped', {
      requestId: req.headers?.['x-request-id'],
      userId,
      error: err,
    });
  }

  await notifySquadUpdate(userId, 'nutrition_updated');

  return res.json({ ...updated, goalSync });
};

export const upsertGoals = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  const prisma = getHealthPrisma();
  const userId = req.user!.id;
  const parsed = GoalsSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const profile = await prisma.userHealthProfile.upsert({
    where: { userId },
    update: parsed.data,
    create: { userId, ...parsed.data },
    select: PUBLIC_HEALTH_PROFILE_SELECT,
  });

  await notifySquadUpdate(userId, 'nutrition_updated');

  return res.json(profile);
};

export const getGoals = async (req: ControllerRequest, res: ControllerResponse) => {
  const prisma = getHealthPrisma();
  const userId = req.user!.id;

  const profile = await prisma.userHealthProfile.findUnique({
    where: { userId },
    select: PUBLIC_HEALTH_PROFILE_SELECT,
  });

  if (!profile) {
    return res.json({
      userId,
      dailyCalorieGoal: 2000,
      proteinGoalG: 150,
      carbGoalG: 200,
      fatGoalG: 65,
      weightKg: 70,
      message: 'Using default goals. Use PUT /api/nutrition/goals to customize.',
    });
  }

  return res.json(profile);
};
