import { z } from 'zod';
import { getCorePrisma, getHealthPrisma } from '../../db';
import { ControllerRequest, ControllerResponse } from '../../http';
import { logWarn, reportServerError } from '../../logger';
import { notifySquadUpdate } from '../../utils/squadRealtime';
import {
  localChallengeDate,
  parseTimezoneOffset,
  resolveUserTimezoneOffset,
} from '../../utils/challengeDate';
import {
  evaluateSideQuestRun,
  getRunCurrentWeekAndDay,
  getTaskMeasurementType,
  getTaskPeriodKey,
  getTaskPeriodTarget,
  isDynamicSideQuestTask,
} from '../../utils/sideQuestRules';
import { detectMetricSource, inferGoalMeasurement, roundDynamicValue } from '../../../utils/goalInference';
import {
  computeEffectiveDaySteps,
  DEFAULT_DAILY_STEP_GOAL,
  estimateCaloriesFromSteps,
  MAX_DAILY_STEPS,
} from '../../../utils/steps';
import {
  SIDE_QUEST_DAY_BONUS_POINTS,
  SIDE_QUEST_RUN_BONUS_POINTS,
  syncSideQuestActionToChallenge,
} from '../../utils/questChallengeSync';
import {
  buildPlanRequiredPayload,
  getUserPlanTier,
} from '../../utils/planTier';
import { getPlanLimit, PLAN_LABELS } from '../../../plans/entitlements';
import {
  calculateSideQuestRunXp,
  SIDE_QUEST_DAY_XP,
  type XpAwardFeedback,
} from '../../../utils/progression';
import { safeAwardXpEvent, safeRevokeXpEvent } from '../../utils/xpEngine';
import {
  bindingFromLegacyFields,
  goalBindingSchema,
  validateGoalBindingForTask,
} from '../../../utils/goalBinding';

const taskInclude = {
  tasks: {
    orderBy: { order: 'asc' as const },
    include: { logs: true },
  },
};

export const serializeQuest = (quest: any, rawTimezoneOffset?: unknown) => {
  const run = quest.runs?.[0] ?? null;
  const tzOffset = parseTimezoneOffset(rawTimezoneOffset);
  const todayStr = localChallengeDate(tzOffset);

  if (!run) {
    return {
      id: quest.id,
      userId: quest.userId,
      templateId: quest.templateId,
      title: quest.title,
      description: quest.description,
      difficulty: quest.difficulty,
      durationDays: quest.durationDays,
      icon: quest.icon,
      startedAt: quest.startedAt,
      progress: quest.progress ?? 0,
      completed: quest.completed,
      todayCompleted: false,
      completionCount: quest.completionCount,
      isPrivate: Boolean(quest.isPrivate),
      currentRun: null,
    };
  }

  const evaluated = evaluateSideQuestRun({
    durationDays: quest.durationDays,
    run,
    todayStr,
    timezoneOffset: tzOffset,
  });

  const serializedTasks = (run.tasks ?? []).map((task: any) => {
    const state = evaluated.taskStates.get(task.id);
    const { logs: rawLogs, ...taskWithoutLogs } = task;
    return {
      ...taskWithoutLogs,
      measurementType: state?.measurementType ?? getTaskMeasurementType(task),
      completed: state?.completed ?? false,
      completedAt: state?.completedAt ?? null,
      currentValue: state?.currentValue ?? 0,
      periodTarget: state?.periodTarget ?? 1,
      periodKey: state?.periodKey ?? todayStr,
      logs: Array.isArray(rawLogs)
        ? rawLogs.map((l: any) => ({
            periodKey: l.periodKey,
            value: l.value,
            completedAt: l.completedAt ?? null,
          }))
        : [],
    };
  });

  return {
    id: quest.id,
    userId: quest.userId,
    templateId: quest.templateId,
    title: quest.title,
    description: quest.description,
    difficulty: quest.difficulty,
    durationDays: quest.durationDays,
    icon: quest.icon,
    startedAt: quest.startedAt,
    progress: evaluated.progress,
    completed: evaluated.runCompleted,
    todayCompleted: evaluated.todayCompleted,
    completionCount: quest.completionCount,
    isPrivate: Boolean(quest.isPrivate),
    currentRun: {
      id: run.id,
      runNumber: run.runNumber,
      startedAt: run.startedAt,
      completedAt: run.completedAt,
      completed: evaluated.runCompleted,
      currentDay: evaluated.currentDay,
      currentWeek: evaluated.currentWeek,
      totalWeeks: evaluated.totalWeeks,
      currentMonth: evaluated.currentMonth,
      totalMonths: evaluated.totalMonths,
      tasks: serializedTasks,
    },
  };
};

export const normalizeQuestTitle = (title: string) => title.trim().toLowerCase();

export const deduplicateSerializedQuests = <
  T extends { id: string; title: string; progress?: number; completionCount?: number }
>(
  quests: T[]
): T[] => {
  const byKey = new Map<string, T>();
  for (const quest of quests) {
    const key = normalizeQuestTitle(quest.title) || quest.id;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, quest);
      continue;
    }
    const questScore = (quest.completionCount ?? 0) * 10000 + (quest.progress ?? 0);
    const existingScore =
      (existing.completionCount ?? 0) * 10000 + (existing.progress ?? 0);
    if (questScore > existingScore) {
      byKey.set(key, quest);
    }
  }
  return Array.from(byKey.values());
};

export const questInclude = {
  runs: { orderBy: { runNumber: 'desc' as const }, take: 1, include: taskInclude },
};

export const getQuests = async (req: ControllerRequest, res: ControllerResponse) => {
  try {
    const prisma = getCorePrisma();
    const tzOffset = await resolveUserTimezoneOffset(
      req.user!.id,
      req.query?.timezoneOffset ?? req.headers?.['x-timezone-offset']
    );
    const quests = await prisma.sideQuest.findMany({
      where: { userId: req.user!.id },
      orderBy: { startedAt: 'desc' },
      include: questInclude,
    });
    return res.json(
      deduplicateSerializedQuests(quests.map((q) => serializeQuest(q, tzOffset)))
    );
  } catch (error) {
    reportServerError(error, {
      source: 'questController.getQuests',
      requestId: req.headers?.['x-request-id'],
      userId: req.user?.id,
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const TEMPLATES_TTL_MS = 5 * 60 * 1000;
let memoizedTemplates: { data: any[]; expiresAt: number } | null = null;

export async function fetchCachedAvailableQuestTemplates() {
  const now = Date.now();
  if (memoizedTemplates && memoizedTemplates.expiresAt > now) {
    return memoizedTemplates.data;
  }
  const prisma = getCorePrisma();
  const templates = await prisma.sideQuestTemplate.findMany({
    orderBy: { durationDays: 'asc' },
    include: { tasks: { orderBy: { order: 'asc' } } },
  });
  memoizedTemplates = { data: templates, expiresAt: now + TEMPLATES_TTL_MS };
  return templates;
}

export const getAvailableQuests = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const templates = await fetchCachedAvailableQuestTemplates();
    res.setHeader(
      'Cache-Control',
      'private, max-age=300, stale-while-revalidate=3600'
    );
    return res.json(templates);
  } catch (error) {
    reportServerError(error, {
      source: 'questController.getAvailableQuests',
      requestId: req.headers?.['x-request-id'],
      userId: req.user?.id,
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const addQuestSchema = z.object({
  title: z.string().min(1).max(120),
  description: z.string().max(2000).nullish().transform((v) => v ?? ''),
  icon: z.string().max(40).nullish().transform((v) => v || 'target'),
  difficulty: z.enum(['Easy', 'Medium', 'Hard']),
  durationDays: z.number().int().positive().max(365),
  isPrivate: z.boolean().optional(),
  tasks: z
    .array(
      z.object({
        title: z.string().min(1).max(200),
        description: z.string().max(1000).nullish().transform((v) => v || null),
        icon: z.string().max(40).nullish().transform((v) => v || 'target'),
        frequency: z.enum(['daily', 'weekly', 'monthly', 'once']).default('daily'),
        measurementType: z.enum(['boolean', 'count', 'numeric']).optional(),
        targetValue: z.number().positive().nullable().optional(),
        targetUnit: z.string().max(40).nullish().transform((v) => v || null),
        binding: goalBindingSchema.nullish(),
      }).strict()
    )
    .min(1)
    .max(20)
    .optional(),
}).strict();

const normalizeQuestTaskForCreate = (task: any, index: number) => {
  const hasExplicitMeasurement =
    task.measurementType === 'count' ||
    task.measurementType === 'numeric' ||
    task.measurementType === 'boolean';
  const hasExplicitTarget =
    typeof task.targetValue === 'number' &&
    Number.isFinite(task.targetValue) &&
    task.targetValue > 0;

  let measurementType: 'boolean' | 'count' | 'numeric' = hasExplicitMeasurement
    ? task.measurementType
    : getTaskMeasurementType(task);
  let targetValue: number | null = hasExplicitTarget ? roundDynamicValue(task.targetValue) : null;
  let targetUnit: string | null = task.targetUnit?.trim() || null;
  let frequency: string = task.frequency || 'daily';

  // Auto-infer measurement if neither explicit measurementType nor targetValue was provided
  if (!hasExplicitMeasurement && !hasExplicitTarget) {
    const inferred = inferGoalMeasurement(task.title, task.description);
    if (inferred) {
      measurementType = inferred.measurementType;
      targetValue = inferred.targetValue;
      targetUnit = inferred.targetUnit;
      if (frequency === 'daily' && inferred.cadence !== 'daily') {
        frequency = inferred.cadence;
      }
    }
  }

  if (measurementType === 'boolean') {
    targetValue = null;
    targetUnit = null;
  } else if (measurementType === 'count') {
    targetValue = Math.max(1, Math.round(targetValue ?? 1));
    targetUnit = targetUnit || 'veces';
  } else {
    targetValue = roundDynamicValue(targetValue ?? 1);
  }

  const binding = validateGoalBindingForTask({
    binding:
      task.binding ??
      (measurementType === 'boolean'
        ? { version: 1 as const, kind: 'manual' as const, comparison: 'gte' as const }
        : bindingFromLegacyFields({
            title: task.title,
            description: task.description,
            targetUnit,
            metricSource: task.metricSource,
            sportFilter: task.sportFilter,
            completionOperator: task.completionOperator,
          })),
    measurementType,
  });

  return {
    templateTaskId: task.id,
    title: task.title,
    description: task.description,
    icon: task.icon,
    order: task.order ?? index,
    frequency,
    measurementType,
    targetValue,
    targetUnit,
    binding,
  };
};

const createRun = async (
  tx: any,
  sideQuest: any,
  runNumber: number,
  customTasks?: any[]
) => {
  const templateTasks = customTasks ?? sideQuest.template?.tasks ?? [];
  return tx.sideQuestRun.create({
    data: {
      sideQuestId: sideQuest.id,
      runNumber,
      tasks: {
        create: templateTasks.map((task: any, index: number) =>
          normalizeQuestTaskForCreate(task, index)
        ),
      },
    },
    include: taskInclude,
  });
};

export const addQuest = async (req: ControllerRequest, res: ControllerResponse) => {
  try {
    const prisma = getCorePrisma();
    const userId = req.user!.id;
    const { title, description, icon, difficulty, durationDays, isPrivate, tasks } =
      addQuestSchema.parse(req.body);
    const trimmedTitle = title.trim();

    const template = tasks
      ? null
      : await prisma.sideQuestTemplate.findUnique({
          where: { title: trimmedTitle },
          include: { tasks: { orderBy: { order: 'asc' } } },
        });
    if (!template && !tasks) {
      return res
        .status(400)
        .json({ error: 'Custom side quests require at least one task' });
    }

    const { quest, created } = await prisma.$transaction(async (tx) => {
      if (typeof (tx as any).$executeRaw === 'function') {
        const lockKey = `side_quest:${userId}:${normalizeQuestTitle(trimmedTitle)}`;
        await (tx as any).$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;
      }

      const existing = await tx.sideQuest.findFirst({
        where: {
          userId,
          title: { equals: trimmedTitle, mode: 'insensitive' },
        },
        orderBy: { startedAt: 'desc' },
        include: questInclude,
      });

      if (existing) {
        return { quest: existing, created: false };
      }

      const currentTier = await getUserPlanTier(userId);
      const maxActive = getPlanLimit(currentTier, 'maxActiveSideQuests');
      if (Number.isFinite(maxActive)) {
        const activeCount = await tx.sideQuest.count({
          where: { userId, completed: false },
        });
        if (activeCount >= maxActive) {
          const nextTier = currentTier === 'basico' ? 'pro' : 'elite';
          const err = new Error(
            `El plan ${PLAN_LABELS[currentTier]} permite hasta ${maxActive} misiones secundarias activas. Cambiá a ${PLAN_LABELS[nextTier]} para sumar más.`
          ) as Error & { status?: number; payload?: unknown };
          err.status = 403;
          err.payload = buildPlanRequiredPayload({
            code: 'PLAN_LIMIT_REACHED',
            limitKey: 'maxActiveSideQuests',
            currentTier,
            requiredTier: nextTier,
            used: activeCount,
            limit: maxActive,
            message: err.message,
          });
          throw err;
        }
      }

      const createdQuest = await tx.sideQuest.create({
        data: {
          userId,
          templateId: template?.id,
          title: trimmedTitle,
          description,
          icon,
          difficulty,
          durationDays,
          isPrivate: Boolean(isPrivate),
        },
        include: { template: { include: { tasks: { orderBy: { order: 'asc' } } } } },
      });
      await createRun(tx, createdQuest, 1, template ? undefined : tasks!);
      const hydrated = await tx.sideQuest.findUnique({
        where: { id: createdQuest.id },
        include: questInclude,
      });
      return { quest: hydrated, created: true };
    });
    await notifySquadUpdate(req.user!.id, 'quest_updated');
    return res.status(created ? 201 : 200).json(serializeQuest(quest));
  } catch (error: any) {
    if (error?.status === 403 && error?.payload) {
      return res.status(403).json(error.payload);
    }
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: error.issues });
    }
    reportServerError(error, {
      source: 'questController.addQuest',
      requestId: req.headers?.['x-request-id'],
      userId: req.user?.id,
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const getOwnedQuest = async (id: string, userId: string) => {
  const prisma = getCorePrisma();
  return prisma.sideQuest.findFirst({ where: { id, userId }, include: questInclude });
};

const toggleTaskBodySchema = z
  .object({
    action: z.enum(['toggle', 'increment', 'decrement', 'set']).optional().default('toggle'),
    delta: z.number().positive().optional(),
    value: z.number().min(0).optional(),
    timezoneOffset: z.number().optional(),
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date format. Use YYYY-MM-DD')
      .optional(),
    rule: z
      .object({
        measurementType: z.enum(['boolean', 'count', 'numeric']).optional(),
        cadence: z.enum(['daily', 'weekly', 'monthly', 'once']).optional(),
        targetValue: z.number().finite().positive().max(1_000_000).optional(),
        targetUnit: z.string().max(40).nullable().optional(),
        binding: goalBindingSchema.nullable().optional(),
      })
      .strict()
      .optional(),
  })
  .strict()
  .optional();

export const toggleQuestTask = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const prisma = getCorePrisma();
    const parsedBody = toggleTaskBodySchema.parse(req.body ?? {}) ?? {
      action: 'toggle' as const,
      delta: undefined,
      value: undefined,
      timezoneOffset: undefined,
      date: undefined,
    };
    const rawTzOffset =
      parsedBody.timezoneOffset ??
      req.query?.timezoneOffset ??
      req.headers?.['x-timezone-offset'];
    const tzOffset = await resolveUserTimezoneOffset(req.user!.id, rawTzOffset);
    const todayStr = localChallengeDate(tzOffset);
    const targetDateStr = parsedBody.date ?? todayStr;

    if (targetDateStr > todayStr) {
      return res
        .status(400)
        .json({ error: 'Cannot modify side quest tasks for future dates' });
    }

    const quest = await getOwnedQuest(req.params.id as string, req.user!.id);
    if (!quest?.runs[0]) {
      return res.status(404).json({ error: 'Active side quest run not found' });
    }

    if (!quest.completed) {
      const currentTier = await getUserPlanTier(req.user!.id);
      const maxActive = getPlanLimit(currentTier, 'maxActiveSideQuests');
      if (Number.isFinite(maxActive)) {
        const activeQuests = await prisma.sideQuest.findMany({
          where: { userId: req.user!.id, completed: false },
          orderBy: { startedAt: 'asc' },
          select: { id: true },
        });
        const idx = activeQuests.findIndex((q) => q.id === quest.id);
        if (idx >= maxActive) {
          const nextTier = currentTier === 'basico' ? 'pro' : 'elite';
          return res.status(403).json(
            buildPlanRequiredPayload({
              code: 'PLAN_LIMIT_REACHED',
              limitKey: 'maxActiveSideQuests',
              currentTier,
              requiredTier: nextTier,
              used: activeQuests.length,
              limit: maxActive,
              message: `Esta misión excede el cupo de ${maxActive} misiones activas de tu plan ${PLAN_LABELS[currentTier]}. Cambiá a ${PLAN_LABELS[nextTier]} para reactivarla.`,
            })
          );
        }
      }
    }
    const run = quest.runs[0];
    const task = run.tasks.find((item: any) => item.id === req.params.taskId);
    if (!task) {
      return res.status(404).json({ error: 'Side quest task not found' });
    }

    // Cambio de regla confirmado por el usuario: actualiza solo la definición
    // de la tarea; no toca días cerrados ni otros logs de período.
    if (parsedBody.rule) {
      const rule = parsedBody.rule;
      const nextMeasurement: 'boolean' | 'count' | 'numeric' =
        (rule.measurementType ??
          task.measurementType ??
          'boolean') as 'boolean' | 'count' | 'numeric';
      const nextCadence = rule.cadence ?? task.frequency ?? 'daily';
      const nextTargetValue =
        rule.targetValue !== undefined ? rule.targetValue : task.targetValue;
      const nextTargetUnit =
        rule.targetUnit !== undefined ? rule.targetUnit : task.targetUnit;
      const nextBinding: ReturnType<typeof goalBindingSchema.parse> | null | undefined =
        rule.binding !== undefined
          ? rule.binding
          : (() => {
              const parsed = goalBindingSchema.safeParse(task.binding ?? null);
              return parsed.success ? parsed.data : undefined;
            })();

      if (nextBinding) {
        validateGoalBindingForTask({
          binding: nextBinding,
          measurementType: nextMeasurement,
        });
      }

      await prisma.sideQuestTask.update({
        where: { id: task.id },
        data: {
          measurementType: nextMeasurement,
          frequency: nextCadence,
          targetValue:
            nextMeasurement === 'boolean' ? 1 : nextTargetValue ?? 1,
          targetUnit: nextMeasurement === 'boolean' ? null : nextTargetUnit ?? null,
          binding: nextBinding as any,
        },
      });

      // Un cambio de frecuencia invalida las claves de período anteriores.
      if (nextCadence !== task.frequency) {
        await prisma.sideQuestTaskLog.deleteMany({ where: { taskId: task.id } });
      }

      const refreshed = await getOwnedQuest(quest.id, req.user!.id);
      await notifySquadUpdate(req.user!.id, 'quest_updated');
      return res.json(serializeQuest(refreshed, rawTzOffset));
    }

    const { runStartDateStr, currentWeek, currentMonth } = getRunCurrentWeekAndDay(
      run.startedAt,
      targetDateStr,
      quest.durationDays,
      tzOffset
    );
    if (targetDateStr < runStartDateStr) {
      return res
        .status(400)
        .json({ error: 'Date is before the start of this side quest run' });
    }
    const periodKey = getTaskPeriodKey(task.frequency, targetDateStr, currentWeek, currentMonth);
    const periodTarget = getTaskPeriodTarget(task);
    const isDynamic = isDynamicSideQuestTask(task);
    const existingLogs = task.logs ?? [];
    const currentLog = existingLogs.find((l: any) => l.periodKey === periodKey);
    const currentValue = currentLog ? roundDynamicValue(Math.max(0, currentLog.value)) : 0;

    const step = parsedBody.delta ?? 1;
    let nextValue = currentValue;
    if (parsedBody.action === 'set' && typeof parsedBody.value === 'number') {
      nextValue = roundDynamicValue(Math.max(0, parsedBody.value));
    } else if (isDynamic) {
      if (parsedBody.action === 'decrement') {
        nextValue = roundDynamicValue(Math.max(0, currentValue - step));
      } else if (parsedBody.action === 'increment') {
        nextValue = roundDynamicValue(currentValue + step);
      } else {
        // toggle on a dynamic task completes it or resets to 0
        nextValue = currentValue >= periodTarget ? 0 : periodTarget;
      }
    } else {
      if (parsedBody.action === 'decrement') {
        nextValue = 0;
      } else if (parsedBody.action === 'increment') {
        nextValue = 1;
      } else {
        nextValue = currentValue >= 1 ? 0 : 1;
      }
    }

    const now = new Date();
    const updatedLogsForTask =
      nextValue > 0
        ? [
            ...existingLogs.filter((l: any) => l.periodKey !== periodKey),
            { periodKey, value: nextValue, completedAt: now },
          ]
        : existingLogs.filter((l: any) => l.periodKey !== periodKey);

    const tasksWithUpdatedLogs = run.tasks.map((item: any) =>
      item.id === task.id
        ? {
            ...item,
            logs: updatedLogsForTask,
          }
        : item
    );

    const prevEvaluated = evaluateSideQuestRun({
      durationDays: quest.durationDays,
      run,
      todayStr: targetDateStr,
      timezoneOffset: tzOffset,
    });
    const wasTargetDayDone = prevEvaluated.todayCompleted;

    const evaluated = evaluateSideQuestRun({
      durationDays: quest.durationDays,
      run: { ...run, tasks: tasksWithUpdatedLogs },
      todayStr,
      timezoneOffset: tzOffset,
    });
    const targetDayEvaluated =
      targetDateStr === todayStr
        ? evaluated
        : evaluateSideQuestRun({
            durationDays: quest.durationDays,
            run: { ...run, tasks: tasksWithUpdatedLogs },
            todayStr: targetDateStr,
            timezoneOffset: tzOffset,
          });
    const isTargetDayDone = targetDayEvaluated.todayCompleted;

    const todayTaskState = evaluated.taskStates.get(task.id);
    const todayTaskCompleted = todayTaskState?.completed ?? false;
    const updatedTasks = tasksWithUpdatedLogs.map((item: any) =>
      item.id === task.id
        ? {
            ...item,
            completed: todayTaskCompleted,
            completedAt: todayTaskCompleted ? todayTaskState?.completedAt ?? now : null,
          }
        : item
    );
    const runCompleted = evaluated.runCompleted;
    const wasCompleted = Boolean(run.completed);
    const nextCompletionCount =
      runCompleted && !wasCompleted
        ? quest.completionCount + 1
        : !runCompleted && wasCompleted
          ? Math.max(0, quest.completionCount - 1)
          : quest.completionCount;

    const txOps: any[] = [
      nextValue > 0
        ? prisma.sideQuestTaskLog.upsert({
            where: { taskId_periodKey: { taskId: task.id, periodKey } },
            update: { value: nextValue, completedAt: now },
            create: { taskId: task.id, periodKey, value: nextValue, completedAt: now },
          })
        : prisma.sideQuestTaskLog.deleteMany({
            where: { taskId: task.id, periodKey },
          }),
      prisma.sideQuestTask.update({
        where: { id: task.id },
        data: {
          completed: todayTaskCompleted,
          completedAt: todayTaskCompleted ? now : null,
        },
      }),
      prisma.sideQuestRun.update({
        where: { id: run.id },
        data: {
          completed: runCompleted,
          completedAt: runCompleted ? run.completedAt ?? now : null,
        },
      }),
      prisma.sideQuest.update({
        where: { id: quest.id },
        data: {
          completed: runCompleted,
          progress: evaluated.progress,
          completionCount: nextCompletionCount,
        },
      }),
    ];

    await prisma.$transaction(txOps);

    let xpAward: XpAwardFeedback | null = null;
    if (!wasTargetDayDone && isTargetDayDone) {
      xpAward = await safeAwardXpEvent({
        userId: req.user!.id,
        source: 'side_quest_day',
        sourceKey: `side_quest_day:${quest.id}:${run.id}:${periodKey}`,
        baseAmount: SIDE_QUEST_DAY_XP,
        allowCrit: true,
        streak: quest.progress,
      });
    } else if (wasTargetDayDone && !isTargetDayDone) {
      await safeRevokeXpEvent({
        userId: req.user!.id,
        sourceKey: `side_quest_day:${quest.id}:${run.id}:${periodKey}`,
      });
    }

    if (!wasCompleted && runCompleted) {
      const runAward = await safeAwardXpEvent({
        userId: req.user!.id,
        source: 'side_quest_run',
        sourceKey: `side_quest_run:${quest.id}:${run.id}`,
        baseAmount: calculateSideQuestRunXp(quest.difficulty),
        allowCrit: true,
        streak: quest.progress,
      });
      if (runAward?.awarded) {
        xpAward = runAward;
      }
    } else if (wasCompleted && !runCompleted) {
      await safeRevokeXpEvent({
        userId: req.user!.id,
        sourceKey: `side_quest_run:${quest.id}:${run.id}`,
      });
    }

    let goalSync = null;
    try {
      const dayBonusDelta =
        !wasTargetDayDone && isTargetDayDone
          ? SIDE_QUEST_DAY_BONUS_POINTS
          : wasTargetDayDone && !isTargetDayDone
            ? -SIDE_QUEST_DAY_BONUS_POINTS
            : 0;
      const runBonusDelta =
        !wasCompleted && runCompleted
          ? SIDE_QUEST_RUN_BONUS_POINTS
          : wasCompleted && !runCompleted
            ? -SIDE_QUEST_RUN_BONUS_POINTS
            : 0;

      goalSync = await syncSideQuestActionToChallenge({
        userId: req.user!.id,
        date: targetDateStr,
        todayStr,
        dayBonusDelta,
        runBonusDelta,
        task: {
          title: task.title,
          description: task.description,
          targetUnit: task.targetUnit,
          binding: task.binding,
          value: nextValue,
          completed: Boolean(targetDayEvaluated.taskStates.get(task.id)?.completed),
        },
      });
    } catch (syncError) {
      logWarn('questController.toggleQuestTask.challengeSync_skipped', {
        requestId: req.headers?.['x-request-id'],
        userId: req.user?.id,
        error: syncError,
      });
    }

    // Bidirectional sync: if a daily steps side quest task was updated, mirror to universal DailySteps
    let stepsSync: {
      date: string;
      stepGoal: number;
      manualSteps: number;
      workoutSteps: number;
      effectiveSteps: number;
      extraStepCalories: number;
    } | null = null;
    try {
      if ((task.frequency ?? 'daily') === 'daily' && getTaskMeasurementType(task) !== 'boolean') {
        const inferredMetric = detectMetricSource(task.title, task.description, task.targetUnit);
        const parsedBinding = task.binding ? goalBindingSchema.safeParse(task.binding) : null;
        const metricSource = parsedBinding?.success
          ? parsedBinding.data.kind === 'metric'
            ? parsedBinding.data.source
            : 'manual'
          : inferredMetric.metricSource;
        const sportFilter =
          parsedBinding?.success && parsedBinding.data.kind === 'metric'
            ? parsedBinding.data.filters?.sport ?? null
            : inferredMetric.sportFilter;
        if (metricSource === 'workout_steps' && !sportFilter) {
          const healthPrisma = getHealthPrisma();
          if (healthPrisma.dailySteps?.upsert) {
            const clampedSteps = Math.max(0, Math.min(MAX_DAILY_STEPS, Math.round(nextValue)));
            const [profile, dayWorkouts] = await Promise.all([
              healthPrisma.userHealthProfile.findUnique({
                where: { userId: req.user!.id },
                select: { dailyStepGoal: true, weightKg: true, heightCm: true },
              }),
              healthPrisma.workoutEntry?.findMany
                ? healthPrisma.workoutEntry.findMany({
                    where: { userId: req.user!.id, date: targetDateStr },
                    select: { sport: true, durationMin: true, distanceKm: true },
                  })
                : Promise.resolve([]),
            ]);
            const caloriesBurned = estimateCaloriesFromSteps(
              clampedSteps,
              profile?.weightKg ?? 70,
              profile?.heightCm ?? 170
            );
            await healthPrisma.dailySteps.upsert({
              where: { userId_date: { userId: req.user!.id, date: targetDateStr } },
              update: { steps: clampedSteps, source: 'manual', caloriesBurned },
              create: {
                userId: req.user!.id,
                date: targetDateStr,
                steps: clampedSteps,
                source: 'manual',
                caloriesBurned,
              },
            });
            const summary = computeEffectiveDaySteps({
              manualSteps: clampedSteps,
              workouts: dayWorkouts,
              weightKg: profile?.weightKg,
              heightCm: profile?.heightCm,
            });
            stepsSync = {
              date: targetDateStr,
              stepGoal: profile?.dailyStepGoal ?? DEFAULT_DAILY_STEP_GOAL,
              manualSteps: summary.manualSteps,
              workoutSteps: summary.workoutSteps,
              effectiveSteps: summary.effectiveSteps,
              extraStepCalories: summary.extraStepCalories,
            };
          }
        }
      }
    } catch (stepSyncErr) {
      logWarn('questController.toggleQuestTask.universalStepsSync_skipped', {
        requestId: req.headers?.['x-request-id'],
        userId: req.user?.id,
        error: stepSyncErr,
      });
    }

    const updatedQuest = {
      ...quest,
      progress: evaluated.progress,
      completed: runCompleted,
      completionCount: nextCompletionCount,
      runs: [
        {
          ...run,
          completed: runCompleted,
          completedAt: runCompleted ? now : null,
          tasks: updatedTasks,
        },
      ],
    };
    await notifySquadUpdate(req.user!.id, 'quest_updated');
    return res.json({
      ...serializeQuest(updatedQuest, tzOffset),
      goalSync,
      ...(stepsSync ? { stepsSync } : {}),
      ...(xpAward?.awarded ? { xpAward } : {}),
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: error.issues });
    }
    reportServerError(error, {
      source: 'questController.toggleQuestTask',
      requestId: req.headers?.['x-request-id'],
      userId: req.user?.id,
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
};

export const restartQuest = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const prisma = getCorePrisma();
    const quest = await prisma.sideQuest.findFirst({
      where: { id: req.params.id as string, userId: req.user!.id },
      include: {
        template: { include: { tasks: { orderBy: { order: 'asc' } } } },
        runs: {
          include: { tasks: { orderBy: { order: 'asc' } } },
          orderBy: { runNumber: 'desc' },
          take: 1,
        },
      },
    });
    if (!quest) return res.status(404).json({ error: 'Side quest not found' });
    const updated = await prisma.$transaction(async (tx) => {
      await createRun(
        tx,
        quest,
        (quest.runs[0]?.runNumber ?? 0) + 1,
        quest.template ? undefined : quest.runs[0]?.tasks
      );
      return tx.sideQuest.update({
        where: { id: quest.id },
        data: { completed: false, progress: 0 },
        include: questInclude,
      });
    });
    await notifySquadUpdate(req.user!.id, 'quest_updated');
    return res.json(serializeQuest(updated));
  } catch (error) {
    reportServerError(error, {
      source: 'questController.restartQuest',
      requestId: req.headers?.['x-request-id'],
      userId: req.user?.id,
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
};

export const progressQuest = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  const quest = await getOwnedQuest(req.params.id as string, req.user!.id);
  const task = quest?.runs[0]?.tasks[0];
  if (!task) return res.status(404).json({ error: 'Side quest task not found' });
  req.params.taskId = task.id;
  return toggleQuestTask(req, res);
};

const privacyPatchSchema = z.object({
  isPrivate: z.boolean(),
}).strict();

export const updateQuestPrivacy = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const prisma = getCorePrisma();
    const userId = req.user!.id;
    const questId = (req.params.id ?? req.params.questId) as string;
    const { isPrivate } = privacyPatchSchema.parse(req.body);

    const quest = await prisma.sideQuest.findFirst({
      where: { id: questId, userId },
      select: { id: true },
    });
    if (!quest) {
      return res.status(404).json({ error: 'Side quest not found' });
    }

    const updated = await prisma.sideQuest.update({
      where: { id: quest.id },
      data: { isPrivate },
      include: questInclude,
    });

    await notifySquadUpdate(userId, 'quest_updated');
    return res.json(serializeQuest(updated));
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: error.issues });
    }
    reportServerError(error, {
      source: 'questController.updateQuestPrivacy',
      requestId: req.headers?.['x-request-id'],
      userId: req.user?.id,
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
};
