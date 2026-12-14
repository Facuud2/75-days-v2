import { z } from 'zod';
import { getCorePrisma } from '../../db';
import { ControllerRequest, ControllerResponse } from '../../http';
import { logWarn, reportServerError } from '../../logger';
import { notifySquadUpdate } from '../../utils/squadRealtime';
import { DEFAULT_GOALS } from '../../constants/defaultGoals';
import { localChallengeDate, parseTimezoneOffset } from '../../utils/challengeDate';
import { reconcileAndGetActiveChallenge } from '../../utils/dailyReset';
import {
  GoalBindingValidationError,
  goalBindingSchema,
} from '../../../utils/goalBinding';
import { recalculateChallengeStreak } from './logController';
import { calculateDailySuccessXp } from '../../../utils/progression';
import { safeAwardXpEvent, safeRevokeXpEvent } from '../../utils/xpEngine';
import {
  getChallengeDayNumber,
  getPeriodWindow,
  isGoalValueSatisfied,
  normalizeGoalSpec,
  sortDailyGoals,
  type NormalizedGoalSpec,
} from '../../utils/periodRules';

export const getCurrentChallenge = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const userId = req.user!.id;
    const challenge = await reconcileAndGetActiveChallenge(
      userId,
      req.query?.timezoneOffset
    );

    if (!challenge) {
      return res.status(404).json({ message: 'No active challenge found' });
    }

    return res.json(challenge);
  } catch (error) {
    reportServerError(error, {
      source: 'challengeController.getCurrentChallenge',
      requestId: req.headers?.['x-request-id'],
      userId: req.user?.id,
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
};

export const getChallengeHistory = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const userId = req.user!.id;
    const prisma = getCorePrisma();

    const challenges = await prisma.challenge.findMany({
      where: { userId },
      orderBy: { startDate: 'desc' },
      include: {
        dailyLogs: {
          include: { goals: { orderBy: { id: 'asc' } } },
          orderBy: { date: 'asc' },
        },
        periodGoals: {
          orderBy: [{ periodNumber: 'asc' }, { cadence: 'asc' }, { id: 'asc' }],
        },
      },
    });

    const history = challenges.map((challenge) => {
      const logs: Record<string, unknown> = {};
      let completedDaysCount = 0;

      for (const log of challenge.dailyLogs) {
        if (log.status === 'success') {
          completedDaysCount += 1;
        }
        logs[log.date] = {
          date: log.date,
          goals: log.goals,
          weight: log.weight ?? undefined,
          photoUrl: log.photoUrl ?? undefined,
          notes: log.notes ?? undefined,
          status: log.status,
        };
      }

      const outcome =
        challenge.challengesCompleted > 0 ||
        (challenge.currentDay >= 75 && completedDaysCount >= 75)
          ? 'completed'
          : challenge.isActive
            ? 'active'
            : 'failed';

      return {
        id: challenge.id,
        isActive: challenge.isActive,
        difficulty: challenge.difficulty,
        startDate: challenge.startDate,
        currentDay: challenge.currentDay,
        streak: challenge.streak,
        points: challenge.points,
        challengesCompleted: challenge.challengesCompleted,
        outcome,
        completedDaysCount,
        logs,
        periodGoals: challenge.periodGoals,
      };
    });

    return res.json(history);
  } catch (error) {
    reportServerError(error, {
      source: 'challengeController.getChallengeHistory',
      requestId: req.headers?.['x-request-id'],
      userId: req.user?.id,
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const goalTemplateInputSchema = z.object({
  id: z.string().max(100).optional(),
  title: z.string().min(1).max(120),
  description: z.string().max(500).nullable().optional(),
  icon: z.string().max(40).nullable().optional(),
  cadence: z.enum(['daily', 'weekly', 'monthly']).optional(),
  measurementType: z.enum(['boolean', 'count', 'numeric']).optional(),
  targetValue: z.number().finite().positive().max(1_000_000).optional(),
  targetUnit: z.string().max(30).nullable().optional(),
  binding: goalBindingSchema.nullable().optional(),
  metricSource: z
    .enum([
      'manual',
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
    ])
    .nullable()
    .optional(),
  sportFilter: z
    .enum(['walking', 'running', 'cycling', 'swimming', 'strength', 'yoga'])
    .nullable()
    .optional(),
  completionOperator: z.enum(['gte', 'lte', 'eq']).optional(),
  order: z.number().int().optional(),
  isPrivate: z.boolean().optional(),
}).strict();

const startChallengeSchema = z.object({
  difficulty: z.enum(['Soft', 'Medium', 'Hard', 'Custom']),
  timezoneOffset: z.number().optional(),
  breakStreakOnPeriodFail: z.boolean().optional(),
  customGoalsTemplate: z.array(goalTemplateInputSchema).max(15).optional(),
}).strict();

function isSameGoalTemplate(
  a: ReadonlyArray<{
    title: string;
    icon?: string | null;
    cadence?: string | null;
    measurementType?: string | null;
    targetValue?: number | null;
    targetUnit?: string | null;
    binding?: unknown;
    metricSource?: string | null;
    sportFilter?: string | null;
    completionOperator?: string | null;
  }>,
  b: ReadonlyArray<NormalizedGoalSpec>
): boolean {
  if (a.length !== b.length) return false;
  return a.every(
    (goal, index) =>
      goal.title === b[index].title &&
      (goal.icon ?? 'target') === (b[index].icon ?? 'target') &&
      (goal.cadence ?? 'daily') === b[index].cadence &&
      (goal.measurementType ?? 'boolean') === b[index].measurementType &&
      (goal.targetValue ?? 1) === b[index].targetValue &&
      (goal.targetUnit ?? null) === b[index].targetUnit &&
      JSON.stringify(goal.binding ?? null) === JSON.stringify(b[index].binding) &&
      (goal.metricSource ?? null) === b[index].metricSource &&
      (goal.sportFilter ?? null) === b[index].sportFilter &&
      (goal.completionOperator ?? 'gte') === b[index].completionOperator
  );
}

export const startChallenge = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const prisma = getCorePrisma();
    const userId = req.user!.id;
    const {
      difficulty,
      customGoalsTemplate,
      timezoneOffset,
      breakStreakOnPeriodFail,
    } = startChallengeSchema.parse(req.body);

    if (
      difficulty === 'Custom' &&
      (!customGoalsTemplate || customGoalsTemplate.length === 0)
    ) {
      return res
        .status(400)
        .json({ error: 'Custom plans require at least one custom goal.' });
    }

    const rawTemplates =
      difficulty === 'Custom' && customGoalsTemplate
        ? customGoalsTemplate
        : DEFAULT_GOALS[difficulty as keyof typeof DEFAULT_GOALS] ??
          DEFAULT_GOALS['Hard'];

    const templatesToUse = rawTemplates.map((g, idx) =>
      normalizeGoalSpec(g, idx)
    );

    const effectiveBreakStreak =
      difficulty === 'Hard'
        ? true
        : difficulty === 'Custom'
          ? Boolean(breakStreakOnPeriodFail)
          : false;

    const activeChallenge = await prisma.challenge.findFirst({
      where: { userId, isActive: true },
      include: {
        customGoalsTemplate: {
          where: { isActive: true },
          orderBy: { order: 'asc' },
        },
        dailyLogs: { include: { goals: { orderBy: { id: 'asc' } } }, orderBy: { date: 'desc' } },
        periodGoals: {
          orderBy: [{ periodNumber: 'asc' }, { cadence: 'asc' }],
        },
      },
    });

    if (
      activeChallenge &&
      activeChallenge.difficulty === difficulty &&
      activeChallenge.breakStreakOnPeriodFail === effectiveBreakStreak &&
      isSameGoalTemplate(activeChallenge.customGoalsTemplate, templatesToUse)
    ) {
      return res.status(200).json({ ...activeChallenge, unchanged: true });
    }

    if (!activeChallenge && prisma.user?.findUnique) {
      const existingUser = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true },
      });
      if (!existingUser) {
        return res.status(401).json({ error: 'User not found' });
      }
    }

    const parsedOffset = parseTimezoneOffset(timezoneOffset);
    const today = localChallengeDate(parsedOffset);
    const now = new Date();
    const localStartDate =
      typeof parsedOffset === 'number'
        ? new Date(now.getTime() - parsedOffset * 60000)
        : now;

    const week1 = getPeriodWindow('weekly', 1, localStartDate);
    const month1 = getPeriodWindow('monthly', 1, localStartDate);

    const challenge = await prisma.$transaction(async (tx) => {
      await tx.challenge.updateMany({
        where: { userId, isActive: true },
        data: { isActive: false },
      });

      const created = await tx.challenge.create({
        data: {
          userId,
          difficulty,
          breakStreakOnPeriodFail: effectiveBreakStreak,
          customGoalsTemplate: {
            create: templatesToUse.map((g) => ({
              title: g.title,
              description: g.description,
              icon: g.icon,
              cadence: g.cadence,
              measurementType: g.measurementType,
              targetValue: g.targetValue,
              targetUnit: g.targetUnit,
              metricSource: g.metricSource,
              binding: g.binding as any,
              sportFilter: g.sportFilter,
              completionOperator: g.completionOperator,
              order: g.order,
              isActive: true,
              isPrivate: g.isPrivate,
            })),
          },
        },
        include: {
          customGoalsTemplate: { orderBy: { order: 'asc' } },
        },
      });

      const dailyTemplates = created.customGoalsTemplate.filter(
        (g) => g.cadence === 'daily'
      );
      const weeklyTemplates = created.customGoalsTemplate.filter(
        (g) => g.cadence === 'weekly'
      );
      const monthlyTemplates = created.customGoalsTemplate.filter(
        (g) => g.cadence === 'monthly'
      );

      await tx.dailyLog.create({
        data: {
          challengeId: created.id,
          date: today,
          goals: {
            create: dailyTemplates.map((g) => ({
              templateId: g.id,
              title: g.title,
              description: g.description,
              icon: g.icon,
              measurementType: g.measurementType,
              targetValue: g.targetValue,
              targetUnit: g.targetUnit,
              metricSource: g.metricSource,
              binding: g.binding as any,
              sportFilter: g.sportFilter,
              completionOperator: g.completionOperator,
              isPrivate: g.isPrivate,
              currentValue: 0,
              completed: isGoalValueSatisfied(
                0,
                g.targetValue,
                g.completionOperator
              ),
            })),
          },
        },
      });

      const initialPeriodGoals = [
        ...weeklyTemplates.map((g) => ({
          challengeId: created.id,
          templateId: g.id,
          title: g.title,
          description: g.description,
          icon: g.icon,
          cadence: 'weekly',
          measurementType: g.measurementType,
          targetValue: g.targetValue,
          targetUnit: g.targetUnit,
          metricSource: g.metricSource,
          binding: g.binding as any,
          sportFilter: g.sportFilter,
          completionOperator: g.completionOperator,
          isPrivate: g.isPrivate,
          currentValue: 0,
          periodNumber: week1.periodNumber,
          periodKey: week1.periodKey,
          startDate: week1.startDate,
          endDate: week1.endDate,
          status: isGoalValueSatisfied(0, g.targetValue, g.completionOperator)
            ? 'success'
            : 'pending',
        })),
        ...monthlyTemplates.map((g) => ({
          challengeId: created.id,
          templateId: g.id,
          title: g.title,
          description: g.description,
          icon: g.icon,
          cadence: 'monthly',
          measurementType: g.measurementType,
          targetValue: g.targetValue,
          targetUnit: g.targetUnit,
          metricSource: g.metricSource,
          binding: g.binding as any,
          sportFilter: g.sportFilter,
          completionOperator: g.completionOperator,
          isPrivate: g.isPrivate,
          currentValue: 0,
          periodNumber: month1.periodNumber,
          periodKey: month1.periodKey,
          startDate: month1.startDate,
          endDate: month1.endDate,
          status: isGoalValueSatisfied(0, g.targetValue, g.completionOperator)
            ? 'success'
            : 'pending',
        })),
      ];

      if (initialPeriodGoals.length > 0) {
        await tx.periodGoalProgress.createMany({
          data: initialPeriodGoals,
        });
      }

      return tx.challenge.findUnique({
        where: { id: created.id },
        include: {
          customGoalsTemplate: {
            where: { isActive: true },
            orderBy: { order: 'asc' },
          },
          dailyLogs: { include: { goals: { orderBy: { id: 'asc' } } }, orderBy: { date: 'asc' } },
          periodGoals: {
            orderBy: [{ periodNumber: 'asc' }, { cadence: 'asc' }, { id: 'asc' }],
          },
        },
      });
    });

    if (challenge && Array.isArray(challenge.dailyLogs)) {
      challenge.dailyLogs = challenge.dailyLogs.map((log) => ({
        ...log,
        goals: sortDailyGoals(log.goals, challenge.customGoalsTemplate),
      }));
    }

    await notifySquadUpdate(userId, 'challenge_updated');

    return res.status(201).json(challenge);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res
        .status(400)
        .json({ error: 'Validation failed', details: error.issues });
    }
    if (error instanceof GoalBindingValidationError) {
      return res.status(400).json({ error: error.message });
    }
    if ((error as { code?: string })?.code === 'P2003') {
      return res.status(401).json({ error: 'User not found' });
    }
    reportServerError(error, {
      source: 'challengeController.startChallenge',
      requestId: req.headers?.['x-request-id'],
      userId: req.user?.id,
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
};

export const abandonChallenge = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const prisma = getCorePrisma();
    const userId = req.user!.id;

    const challenge = await prisma.challenge.findFirst({
      where: { userId, isActive: true },
    });

    if (!challenge) {
      return res.status(404).json({ error: 'No active challenge found' });
    }

    const startDate = new Date(challenge.startDate);
    const now = new Date();
    const differenceInHours =
      Math.abs(now.getTime() - startDate.getTime()) / 36e5;

    if (differenceInHours < 24) {
      await prisma.challenge.delete({
        where: { id: challenge.id },
      });
      await notifySquadUpdate(userId, 'challenge_updated');
      return res.json({ message: 'Challenge deleted (active < 24h)' });
    } else {
      await prisma.challenge.update({
        where: { id: challenge.id },
        data: { isActive: false },
      });
      await notifySquadUpdate(userId, 'challenge_updated');
      return res.json({
        message: 'Challenge marked inactive (history preserved)',
      });
    }
  } catch (error) {
    reportServerError(error, {
      source: 'challengeController.abandonChallenge',
      requestId: req.headers?.['x-request-id'],
      userId: req.user?.id,
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const updateCustomGoalsSchema = z.object({
  timezoneOffset: z.number().optional(),
  breakStreakOnPeriodFail: z.boolean().optional(),
  customGoalsTemplate: z.array(goalTemplateInputSchema).min(1).max(15),
}).strict();

function isSameGoalRule(
  prev: {
    binding?: unknown;
    metricSource?: string | null;
    sportFilter?: string | null;
    completionOperator?: string | null;
  },
  next: {
    binding?: unknown;
    metricSource?: string | null;
    sportFilter?: string | null;
    completionOperator?: string | null;
  }
): boolean {
  return (
    JSON.stringify(prev.binding ?? null) === JSON.stringify(next.binding ?? null) &&
    (prev.metricSource ?? null) === (next.metricSource ?? null) &&
    (prev.sportFilter ?? null) === (next.sportFilter ?? null) &&
    (prev.completionOperator ?? 'gte') === (next.completionOperator ?? 'gte')
  );
}

export const updateCustomGoals = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const prisma = getCorePrisma();
    const userId = req.user!.id;
    const { customGoalsTemplate, timezoneOffset, breakStreakOnPeriodFail } =
      updateCustomGoalsSchema.parse(req.body);

    const challenge = await prisma.challenge.findFirst({
      where: { userId, isActive: true },
      include: { customGoalsTemplate: true },
    });

    if (!challenge) {
      return res.status(404).json({ error: 'No active challenge found' });
    }

    const normalizedTemplates = customGoalsTemplate.map((g, idx) =>
      normalizeGoalSpec(g, idx)
    );

    const parsedOffset = parseTimezoneOffset(timezoneOffset);
    const today = localChallengeDate(parsedOffset);
    const now = new Date();
    const targetDate =
      typeof parsedOffset === 'number'
        ? new Date(now.getTime() - parsedOffset * 60000)
        : now;
    const start = new Date(challenge.startDate);
    const localStartDate =
      typeof parsedOffset === 'number'
        ? new Date(start.getTime() - parsedOffset * 60000)
        : start;

    const currentDayNumber = getChallengeDayNumber(targetDate, localStartDate);
    const currentWeek = getPeriodWindow('weekly', currentDayNumber, localStartDate);
    const currentMonth = getPeriodWindow(
      'monthly',
      currentDayNumber,
      localStartDate
    );

    let todayStatusChangedToSuccess = false;
    let todayStatusRevertedFromSuccess = false;
    let reconciledStreak = challenge.streak;

    const updatedChallenge = await prisma.$transaction(async (tx) => {
      const challengeUpdateData: Record<string, unknown> = {};
      if (challenge.difficulty !== 'Custom') {
        challengeUpdateData.difficulty = 'Custom';
      }
      if (typeof breakStreakOnPeriodFail === 'boolean') {
        challengeUpdateData.breakStreakOnPeriodFail = breakStreakOnPeriodFail;
      }
      if (Object.keys(challengeUpdateData).length > 0) {
        await tx.challenge.update({
          where: { id: challenge.id },
          data: challengeUpdateData,
        });
      }

      // Soft-deactivate previous templates so historical PeriodGoalProgress keeps FK integrity
      await tx.goalTemplate.updateMany({
        where: { challengeId: challenge.id, isActive: true },
        data: { isActive: false },
      });

      const createdTemplates = await Promise.all(
        normalizedTemplates.map((g) =>
          tx.goalTemplate.create({
            data: {
              challengeId: challenge.id,
              title: g.title,
              description: g.description,
              icon: g.icon,
              cadence: g.cadence,
              measurementType: g.measurementType,
              targetValue: g.targetValue,
              targetUnit: g.targetUnit,
              metricSource: g.metricSource,
              binding: g.binding as any,
              sportFilter: g.sportFilter,
              completionOperator: g.completionOperator,
              order: g.order,
              isActive: true,
              isPrivate: g.isPrivate,
            },
          })
        )
      );

      const dailyTemplates = createdTemplates.filter(
        (g) => g.cadence === 'daily'
      );
      const weeklyTemplates = createdTemplates.filter(
        (g) => g.cadence === 'weekly'
      );
      const monthlyTemplates = createdTemplates.filter(
        (g) => g.cadence === 'monthly'
      );

      // Sync today's DailyLog with new daily templates, preserving progress by title
      const todayLog = await tx.dailyLog.findUnique({
        where: { challengeId_date: { challengeId: challenge.id, date: today } },
        include: { goals: true },
      });

      if (todayLog) {
        const previousByTitle = new Map<
          string,
          {
            completed: boolean;
            currentValue: number;
            binding: unknown;
            metricSource: string | null;
            sportFilter: string | null;
            completionOperator: string | null;
          }
        >();
        for (const goal of todayLog.goals) {
          previousByTitle.set(goal.title.trim().toLowerCase(), {
            completed: goal.completed,
            currentValue: goal.currentValue,
            binding: (goal as { binding?: unknown }).binding ?? null,
            metricSource: goal.metricSource ?? null,
            sportFilter: goal.sportFilter ?? null,
            completionOperator: goal.completionOperator ?? null,
          });
        }

        await tx.dailyGoal.deleteMany({
          where: { dailyLogId: todayLog.id },
        });

        const nextGoals = dailyTemplates.map((g) => {
          const prev = previousByTitle.get(g.title.trim().toLowerCase());
          const sameRule = prev ? isSameGoalRule(prev, g) : false;
          const preservedValue =
            prev && sameRule
              ? g.measurementType === 'boolean'
                ? prev.completed
                  ? 1
                  : 0
                : prev.currentValue
              : 0;
          const completed = isGoalValueSatisfied(
            preservedValue,
            g.targetValue,
            g.completionOperator
          );
          return {
            dailyLogId: todayLog.id,
            templateId: g.id,
            title: g.title,
            description: g.description,
            icon: g.icon,
            measurementType: g.measurementType,
            targetValue: g.targetValue,
            targetUnit: g.targetUnit,
            metricSource: g.metricSource,
              binding: g.binding as any,
            sportFilter: g.sportFilter,
            completionOperator: g.completionOperator,
            isPrivate: g.isPrivate,
            currentValue: preservedValue,
            completed,
          };
        });

        if (nextGoals.length > 0) {
          await tx.dailyGoal.createMany({ data: nextGoals });
        }

        const allCompleted =
          nextGoals.length > 0 && nextGoals.every((g) => g.completed);
        if (todayLog.status !== 'fail') {
          const nextTodayStatus = allCompleted ? 'success' : 'pending';
          if (nextTodayStatus !== todayLog.status) {
            await tx.dailyLog.update({
              where: { id: todayLog.id },
              data: { status: nextTodayStatus },
            });
            todayStatusChangedToSuccess =
              nextTodayStatus === 'success' && todayLog.status !== 'success';
            todayStatusRevertedFromSuccess =
              nextTodayStatus !== 'success' && todayLog.status === 'success';

            if (todayStatusChangedToSuccess || todayStatusRevertedFromSuccess) {
              const nextPoints = todayStatusChangedToSuccess
                ? challenge.points + 10
                : Math.max(0, challenge.points - 10);
              let nextStreak = challenge.streak;
              if (tx.dailyLog?.findMany) {
                const allLogs = await tx.dailyLog.findMany({
                  where: { challengeId: challenge.id },
                  select: { date: true, status: true },
                });
                const logsWithToday = allLogs.some((l) => l.date === today)
                  ? allLogs.map((l) =>
                      l.date === today ? { ...l, status: nextTodayStatus } : l
                    )
                  : [...allLogs, { date: today, status: nextTodayStatus }];
                nextStreak = recalculateChallengeStreak(logsWithToday, today);
              }
              reconciledStreak = nextStreak;
              await tx.challenge.update({
                where: { id: challenge.id },
                data: { points: nextPoints, streak: nextStreak },
              });
            }
          }
        }
      }

      // Sync current week and current month PeriodGoalProgress (preserve progress by title)
      const currentPeriodKeys = [currentWeek.periodKey, currentMonth.periodKey];
      const existingCurrentPeriodGoals = await tx.periodGoalProgress.findMany({
        where: {
          challengeId: challenge.id,
          periodKey: { in: currentPeriodKeys },
        },
      });

      const prevPeriodByKeyAndTitle = new Map<
        string,
        {
          currentValue: number;
          status: string;
          binding: unknown;
          metricSource: string | null;
          sportFilter: string | null;
          completionOperator: string | null;
        }
      >();
      for (const pg of existingCurrentPeriodGoals) {
        prevPeriodByKeyAndTitle.set(
          `${pg.periodKey}:${pg.title.trim().toLowerCase()}`,
          {
            currentValue: pg.currentValue,
            status: pg.status,
            binding: (pg as { binding?: unknown }).binding ?? null,
            metricSource: pg.metricSource ?? null,
            sportFilter: pg.sportFilter ?? null,
            completionOperator: pg.completionOperator ?? null,
          }
        );
      }

      await tx.periodGoalProgress.deleteMany({
        where: {
          challengeId: challenge.id,
          periodKey: { in: currentPeriodKeys },
        },
      });

      const nextPeriodGoals = [
        ...weeklyTemplates.map((g) => {
          const prev = prevPeriodByKeyAndTitle.get(
            `${currentWeek.periodKey}:${g.title.trim().toLowerCase()}`
          );
          const currentValue = prev && isSameGoalRule(prev, g) ? prev.currentValue : 0;
          const status = isGoalValueSatisfied(
            currentValue,
            g.targetValue,
            g.completionOperator
          )
            ? 'success'
            : 'pending';
          return {
            challengeId: challenge.id,
            templateId: g.id,
            title: g.title,
            description: g.description,
            icon: g.icon,
            cadence: 'weekly',
            measurementType: g.measurementType,
            targetValue: g.targetValue,
            targetUnit: g.targetUnit,
            metricSource: g.metricSource,
            binding: g.binding as any,
            sportFilter: g.sportFilter,
            completionOperator: g.completionOperator,
            isPrivate: g.isPrivate,
            currentValue,
            periodNumber: currentWeek.periodNumber,
            periodKey: currentWeek.periodKey,
            startDate: currentWeek.startDate,
            endDate: currentWeek.endDate,
            status,
          };
        }),
        ...monthlyTemplates.map((g) => {
          const prev = prevPeriodByKeyAndTitle.get(
            `${currentMonth.periodKey}:${g.title.trim().toLowerCase()}`
          );
          const currentValue = prev && isSameGoalRule(prev, g) ? prev.currentValue : 0;
          const status = isGoalValueSatisfied(
            currentValue,
            g.targetValue,
            g.completionOperator
          )
            ? 'success'
            : 'pending';
          return {
            challengeId: challenge.id,
            templateId: g.id,
            title: g.title,
            description: g.description,
            icon: g.icon,
            cadence: 'monthly',
            measurementType: g.measurementType,
            targetValue: g.targetValue,
            targetUnit: g.targetUnit,
            metricSource: g.metricSource,
            binding: g.binding as any,
            sportFilter: g.sportFilter,
            completionOperator: g.completionOperator,
            isPrivate: g.isPrivate,
            currentValue,
            periodNumber: currentMonth.periodNumber,
            periodKey: currentMonth.periodKey,
            startDate: currentMonth.startDate,
            endDate: currentMonth.endDate,
            status,
          };
        }),
      ];

      if (nextPeriodGoals.length > 0) {
        await tx.periodGoalProgress.createMany({ data: nextPeriodGoals });
      }

      return tx.challenge.findUnique({
        where: { id: challenge.id },
        include: {
          customGoalsTemplate: {
            where: { isActive: true },
            orderBy: { order: 'asc' },
          },
          dailyLogs: {
            include: { goals: { orderBy: { id: 'asc' } } },
            orderBy: { date: 'asc' },
          },
          periodGoals: {
            orderBy: [{ periodNumber: 'asc' }, { cadence: 'asc' }, { id: 'asc' }],
          },
        },
      });
    });

    let finalChallenge = updatedChallenge;

    if (todayStatusChangedToSuccess) {
      await safeAwardXpEvent({
        userId,
        source: 'daily_success',
        sourceKey: `daily_success:${today}`,
        baseAmount: calculateDailySuccessXp('Custom', reconciledStreak),
        allowCrit: true,
        streak: reconciledStreak,
      });
    } else if (todayStatusRevertedFromSuccess) {
      await safeRevokeXpEvent({
        userId,
        sourceKey: `daily_success:${today}`,
      });
    }

    if (finalChallenge) {
      try {
        const [{ syncWorkoutsToChallengeGoals }, { syncHealthMetricsToGoals }, { syncHydrationToGoals }] =
          await Promise.all([
            import('../../utils/workoutGoalSync'),
            import('../../utils/dynamicGoalSync'),
            import('../../utils/hydrationGoalSync'),
          ]);

        const [workoutRes, dynamicRes, hydrationRes] = await Promise.all([
          syncWorkoutsToChallengeGoals({
            userId,
            date: today,
            timezoneOffset: parsedOffset,
          }),
          syncHealthMetricsToGoals({
            userId,
            date: today,
            timezoneOffset: parsedOffset,
            sources: ['workout', 'nutrition', 'weight', 'steps'],
          }),
          syncHydrationToGoals({
            userId,
            date: today,
          }),
        ]);

        const changed =
          (workoutRes?.updatedGoals?.length ?? 0) > 0 ||
          (dynamicRes?.updatedDailyGoals ?? 0) > 0 ||
          (dynamicRes?.updatedPeriodGoals ?? 0) > 0 ||
          (hydrationRes?.updatedDailyGoals ?? 0) > 0;

        if (changed) {
          const refreshed = await prisma.challenge.findUnique({
            where: { id: challenge.id },
            include: {
              customGoalsTemplate: {
                where: { isActive: true },
                orderBy: { order: 'asc' },
              },
              dailyLogs: {
                include: { goals: { orderBy: { id: 'asc' } } },
                orderBy: { date: 'asc' },
              },
              periodGoals: {
                orderBy: [{ periodNumber: 'asc' }, { cadence: 'asc' }, { id: 'asc' }],
              },
            },
          });
          if (refreshed) {
            finalChallenge = refreshed;
          }
        }
      } catch (syncError) {
        logWarn('challengeController.updateCustomGoals.immediateResync_skipped', {
          requestId: req.headers?.['x-request-id'],
          userId: req.user?.id,
          error: syncError,
        });
      }
    }

    if (finalChallenge && Array.isArray(finalChallenge.dailyLogs)) {
      finalChallenge.dailyLogs = finalChallenge.dailyLogs.map((log) => ({
        ...log,
        goals: sortDailyGoals(log.goals, finalChallenge!.customGoalsTemplate),
      }));
    }

    await notifySquadUpdate(userId, 'challenge_updated');

    return res.json(finalChallenge);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res
        .status(400)
        .json({ error: 'Validation failed', details: error.issues });
    }
    if (error instanceof GoalBindingValidationError) {
      return res.status(400).json({ error: error.message });
    }
    reportServerError(error, {
      source: 'challengeController.updateCustomGoals',
      requestId: req.headers?.['x-request-id'],
      userId: req.user?.id,
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
};
