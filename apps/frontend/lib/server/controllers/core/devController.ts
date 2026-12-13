import {
  addDays,
  differenceInCalendarDays,
  format,
  parseISO,
  subDays,
} from 'date-fns';
import { z } from 'zod';
import { getCorePrisma } from '../../db';
import { ControllerRequest, ControllerResponse } from '../../http';
import { reportServerError } from '../../logger';
import { notifySquadUpdate } from '../../utils/squadRealtime';
import { localChallengeDate, parseTimezoneOffset } from '../../utils/challengeDate';
import { reconcileAndGetActiveChallenge } from '../../utils/dailyReset';
import { computeLevelProgress } from '../../../utils/progression';

const timeTravelSchema = z.object({
  days: z.number().int().min(-365).max(365),
  fillMode: z.enum(['success', 'fail', 'none']).optional().default('success'),
  timezoneOffset: z.number().optional(),
}).strict();

const completeChallengeSchema = z.object({
  timezoneOffset: z.number().optional(),
}).strict();

const resetAccountSchema = z.object({
  keepProfile: z.boolean().optional().default(true),
}).strict();

const simulateDaySchema = z.object({
  action: z.enum([
    'complete_today',
    'partial_today',
    'fail_today',
    'miss_yesterday',
    'resync_squad_yesterday',
  ]),
  timezoneOffset: z.number().optional(),
}).strict();

const adjustProgressionSchema = z.object({
  cosmeticPoints: z.number().int().min(-1_000_000).max(1_000_000).optional(),
  experience: z.number().int().min(-1_000_000).max(1_000_000).optional(),
  setCosmeticPoints: z.number().int().min(0).max(1_000_000).optional(),
  setExperience: z.number().int().min(0).max(1_000_000).optional(),
}).strict().refine(
  (value) =>
    value.cosmeticPoints !== undefined ||
    value.experience !== undefined ||
    value.setCosmeticPoints !== undefined ||
    value.setExperience !== undefined,
  { message: 'At least one progression value is required' },
);

function getLocalNow(rawTimezoneOffset?: unknown): {
  timezoneOffset: number | undefined;
  targetDate: Date;
  todayStr: string;
} {
  const timezoneOffset = parseTimezoneOffset(rawTimezoneOffset);
  const now = new Date();
  const targetDate =
    typeof timezoneOffset === 'number'
      ? new Date(now.getTime() - timezoneOffset * 60000)
      : now;
  return {
    timezoneOffset,
    targetDate,
    todayStr: localChallengeDate(timezoneOffset, now),
  };
}

export const timeTravel = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const prisma = getCorePrisma();
    const userId = req.user!.id;
    const { days, fillMode, timezoneOffset: rawTz } = timeTravelSchema.parse(
      req.body
    );

    if (days === 0) {
      const current = await reconcileAndGetActiveChallenge(userId, rawTz);
      if (!current) {
        return res.status(404).json({ error: 'No active challenge found' });
      }
      return res.json(current);
    }

    const challenge = await prisma.challenge.findFirst({
      where: { userId, isActive: true },
      include: {
        customGoalsTemplate: true,
        dailyLogs: { include: { goals: true }, orderBy: { date: 'asc' } },
      },
    });

    if (!challenge) {
      return res.status(404).json({ error: 'No active challenge found' });
    }

    const { timezoneOffset, targetDate, todayStr } = getLocalNow(rawTz);
    const now = new Date();

    await prisma.$transaction(async (tx) => {
      if (days > 0) {
        const newStartDate = subDays(new Date(challenge.startDate), days);

        for (const log of challenge.dailyLogs) {
          const shiftedDate = format(subDays(parseISO(log.date), days), 'yyyy-MM-dd');
          const shouldCompleteOldPending =
            fillMode === 'success' &&
            log.status === 'pending' &&
            shiftedDate < todayStr;
          const shouldFailOldPending =
            fillMode === 'fail' &&
            log.status === 'pending' &&
            shiftedDate < todayStr;

          if (shouldCompleteOldPending) {
            await tx.dailyGoal.updateMany({
              where: { dailyLogId: log.id },
              data: { completed: true },
            });
            await tx.dailyLog.update({
              where: { id: log.id },
              data: { date: shiftedDate, status: 'success' },
            });
          } else if (shouldFailOldPending) {
            await tx.dailyLog.update({
              where: { id: log.id },
              data: { date: shiftedDate, status: 'fail' },
            });
          } else {
            await tx.dailyLog.update({
              where: { id: log.id },
              data: { date: shiftedDate },
            });
          }
        }

        if (fillMode !== 'none') {
          const existingAfterShift = new Set(
            challenge.dailyLogs.map((l) =>
              format(subDays(parseISO(l.date), days), 'yyyy-MM-dd')
            )
          );

          const localStart =
            typeof timezoneOffset === 'number'
              ? new Date(newStartDate.getTime() - timezoneOffset * 60000)
              : newStartDate;
          const totalDaysElapsed = Math.max(
            1,
            differenceInCalendarDays(targetDate, localStart) + 1
          );

          for (let offset = totalDaysElapsed - 1; offset >= 1; offset--) {
            const dateStr = format(subDays(targetDate, offset), 'yyyy-MM-dd');
            if (existingAfterShift.has(dateStr)) continue;

            await tx.dailyLog.create({
              data: {
                challengeId: challenge.id,
                date: dateStr,
                status: fillMode === 'success' ? 'success' : 'fail',
                goals: {
                  create: challenge.customGoalsTemplate.map((g) => ({
                    title: g.title,
                    description: g.description,
                    icon: g.icon,
                    measurementType: g.measurementType,
                    targetValue: g.targetValue,
                    targetUnit: g.targetUnit,
                    currentValue: fillMode === 'success' ? g.targetValue : 0,
                    completed: fillMode === 'success',
                  })),
                },
              },
            });
          }
        }

        const updatedLogs = await tx.dailyLog.findMany({
          where: { challengeId: challenge.id },
          orderBy: { date: 'asc' },
        });

        let streak = 0;
        for (let i = updatedLogs.length - 1; i >= 0; i--) {
          const log = updatedLogs[i];
          if (log.date === todayStr && log.status === 'pending') continue;
          if (log.status === 'success') {
            streak++;
          } else {
            break;
          }
        }

        const successCount = updatedLogs.filter((l) => l.status === 'success').length;
        const localStart =
          typeof timezoneOffset === 'number'
            ? new Date(newStartDate.getTime() - timezoneOffset * 60000)
            : newStartDate;
        const newCurrentDay = Math.max(
          1,
          differenceInCalendarDays(targetDate, localStart) + 1
        );

        await tx.challenge.update({
          where: { id: challenge.id },
          data: {
            startDate: newStartDate,
            currentDay: newCurrentDay,
            streak,
            points: Math.max(challenge.points, successCount * 10),
          },
        });

        // Keep active Squad creation date aligned with simulated time-travel
        const squadMembership = await tx.squadMember.findFirst({
          where: { userId, squad: { status: 'active' } },
          include: { squad: { select: { id: true, createdAt: true } } },
        });
        if (squadMembership?.squad) {
          const shiftedSquadCreated = subDays(new Date(squadMembership.squad.createdAt), days);
          await tx.squad.update({
            where: { id: squadMembership.squad.id },
            data: { createdAt: shiftedSquadCreated },
          });
          const yesterdayStr = format(subDays(targetDate, 1), 'yyyy-MM-dd');
          await tx.squadDailySnapshot.deleteMany({
            where: {
              squadId: squadMembership.squad.id,
              date: { in: [yesterdayStr, todayStr] },
            },
          });
        }
      } else {
        const backDays = Math.abs(days);
        const candidateStart = addDays(new Date(challenge.startDate), backDays);
        const clampedStart = candidateStart > now ? now : candidateStart;

        const logsDesc = [...challenge.dailyLogs].reverse();
        for (const log of logsDesc) {
          const shiftedDate = format(addDays(parseISO(log.date), backDays), 'yyyy-MM-dd');
          if (shiftedDate > todayStr) {
            await tx.dailyGoal.deleteMany({ where: { dailyLogId: log.id } });
            await tx.dailyLog.delete({ where: { id: log.id } });
          } else {
            await tx.dailyLog.update({
              where: { id: log.id },
              data: { date: shiftedDate },
            });
          }
        }

        const remainingLogs = await tx.dailyLog.findMany({
          where: { challengeId: challenge.id },
          orderBy: { date: 'asc' },
        });

        let streak = 0;
        for (let i = remainingLogs.length - 1; i >= 0; i--) {
          const log = remainingLogs[i];
          if (log.date === todayStr && log.status === 'pending') continue;
          if (log.status === 'success') streak++;
          else break;
        }

        const localStart =
          typeof timezoneOffset === 'number'
            ? new Date(clampedStart.getTime() - timezoneOffset * 60000)
            : clampedStart;
        const newCurrentDay = Math.max(
          1,
          differenceInCalendarDays(targetDate, localStart) + 1
        );

        await tx.challenge.update({
          where: { id: challenge.id },
          data: {
            startDate: clampedStart,
            currentDay: newCurrentDay,
            streak,
          },
        });
      }
    });

    const updated = await reconcileAndGetActiveChallenge(userId, rawTz);
    await notifySquadUpdate(userId, 'dev_updated');
    return res.json(updated);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: error.issues });
    }
    reportServerError(error, {
      source: 'devController.timeTravel',
      requestId: req.headers?.['x-request-id'],
      userId: req.user?.id,
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
};

export const completeChallenge = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const prisma = getCorePrisma();
    const userId = req.user!.id;
    const { timezoneOffset: rawTz } = completeChallengeSchema.parse(req.body ?? {});

    const challenge = await prisma.challenge.findFirst({
      where: { userId, isActive: true },
      include: {
        customGoalsTemplate: true,
        dailyLogs: { include: { goals: true } },
      },
    });

    if (!challenge) {
      return res.status(404).json({ error: 'No active challenge found' });
    }

    const { targetDate } = getLocalNow(rawTz);
    const startDate75 = subDays(targetDate, 74);

    await prisma.$transaction(async (tx) => {
      const logIds = challenge.dailyLogs.map((l) => l.id);
      if (logIds.length > 0) {
        await tx.dailyGoal.deleteMany({ where: { dailyLogId: { in: logIds } } });
        await tx.dailyLog.deleteMany({ where: { id: { in: logIds } } });
      }

      const completedDates = Array.from({ length: 75 }, (_, index) =>
        format(subDays(targetDate, 74 - index), 'yyyy-MM-dd')
      );
      await tx.dailyLog.createMany({
        data: completedDates.map((date) => ({
          challengeId: challenge.id,
          date,
          status: 'success',
        })),
      });

      const completedLogs = await tx.dailyLog.findMany({
        where: { challengeId: challenge.id, date: { in: completedDates } },
        select: { id: true, date: true },
      });
      const goals = completedLogs.flatMap((log) =>
        challenge.customGoalsTemplate.map((template) => ({
          dailyLogId: log.id,
          title: template.title,
          description: template.description,
          icon: template.icon,
          completed: true,
        }))
      );
      if (goals.length > 0) {
        await tx.dailyGoal.createMany({ data: goals });
      }

      await tx.challenge.update({
        where: { id: challenge.id },
        data: {
          startDate: startDate75,
          currentDay: 75,
          streak: 75,
          points: Math.max(challenge.points, 750),
          challengesCompleted: Math.max(challenge.challengesCompleted, 1),
        },
      });

      const squadMembership = await tx.squadMember.findFirst({
        where: { userId, squad: { status: 'active' } },
        include: { squad: { select: { id: true } } },
      });
      if (squadMembership?.squad) {
        await tx.squad.update({
          where: { id: squadMembership.squad.id },
          data: { createdAt: startDate75 },
        });
        await tx.squadDailySnapshot.deleteMany({
          where: { squadId: squadMembership.squad.id },
        });
      }
    }, { timeout: 30_000 });

    const updated = await reconcileAndGetActiveChallenge(userId, rawTz);
    await notifySquadUpdate(userId, 'dev_updated');
    return res.json(updated);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: error.issues });
    }
    reportServerError(error, {
      source: 'devController.completeChallenge',
      requestId: req.headers?.['x-request-id'],
      userId: req.user?.id,
    });
    return res.status(500).json({
      error: 'Internal server error',
      ...(process.env.NODE_ENV !== 'production'
        ? { details: error instanceof Error ? error.message : String(error) }
        : {}),
    });
  }
};

export const adjustProgression = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const prisma = getCorePrisma();
    const userId = req.user!.id;
    const {
      cosmeticPoints = 0,
      experience = 0,
      setCosmeticPoints,
      setExperience,
    } = adjustProgressionSchema.parse(req.body ?? {});

    const updated = await prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { totalXp: true, cosmeticPoints: true },
      });
      if (!user) return null;

      const totalXp =
        setExperience !== undefined
          ? Math.max(0, setExperience)
          : Math.max(0, user.totalXp + experience);
      const nextCosmeticPoints =
        setCosmeticPoints !== undefined
          ? Math.max(0, setCosmeticPoints)
          : Math.max(0, user.cosmeticPoints + cosmeticPoints);
      const level = computeLevelProgress(totalXp).level;
      return tx.user.update({
        where: { id: userId },
        data: {
          totalXp,
          level,
          cosmeticPoints: nextCosmeticPoints,
        },
        select: { totalXp: true, level: true, cosmeticPoints: true },
      });
    });

    if (!updated) return res.status(404).json({ error: 'User not found' });
    return res.json(updated);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: error.issues });
    }
    reportServerError(error, {
      source: 'devController.adjustProgression',
      requestId: req.headers?.['x-request-id'],
      userId: req.user?.id,
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
};

export const resetAccount = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const prisma = getCorePrisma();
    const userId = req.user!.id;
    const { keepProfile } = resetAccountSchema.parse(req.body ?? {});

    await prisma.$transaction(async (tx) => {
      const challenges = await tx.challenge.findMany({
        where: { userId },
        select: { id: true },
      });
      const challengeIds = challenges.map((c) => c.id);

      if (challengeIds.length > 0) {
        const logs = await tx.dailyLog.findMany({
          where: { challengeId: { in: challengeIds } },
          select: { id: true },
        });
        const logIds = logs.map((l) => l.id);

        if (logIds.length > 0) {
          await tx.dailyGoal.deleteMany({ where: { dailyLogId: { in: logIds } } });
          await tx.dailyLog.deleteMany({ where: { id: { in: logIds } } });
        }

        await tx.goalTemplate.deleteMany({ where: { challengeId: { in: challengeIds } } });
        await tx.challenge.deleteMany({ where: { id: { in: challengeIds } } });
      }

      const activeMemberships = await tx.squadMember.findMany({
        where: { userId, squad: { status: 'active' } },
        select: { id: true, squadId: true },
      });
      if (activeMemberships.length > 0) {
        const squadIds = activeMemberships.map((membership) => membership.squadId);
        await tx.squadMember.deleteMany({ where: { id: { in: activeMemberships.map((membership) => membership.id) } } });
        await tx.squadDailySnapshot.deleteMany({ where: { squadId: { in: squadIds }, userId } });
        await tx.squad.updateMany({
          where: { id: { in: squadIds }, status: 'active' },
          data: { status: 'archived' },
        });
      }

      await tx.sideQuest.deleteMany({ where: { userId } });
      await tx.achievement.deleteMany({ where: { userId } });
      if ((tx as any).xpEvent) {
        await (tx as any).xpEvent.deleteMany({ where: { userId } });
      }

      await tx.user.update({
        where: { id: userId },
        data: {
          onboardingCompleted: false,
          totalXp: 0,
          level: 1,
          ...(keepProfile
            ? {}
            : {
                age: null,
                weight: null,
                targetWeight: null,
                height: null,
              }),
        },
      });
    });

    return res.json({ ok: true });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: error.issues });
    }
    reportServerError(error, {
      source: 'devController.resetAccount',
      requestId: req.headers?.['x-request-id'],
      userId: req.user?.id,
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
};

export const simulateDay = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const prisma = getCorePrisma();
    const userId = req.user!.id;
    const { action, timezoneOffset: rawTz } = simulateDaySchema.parse(req.body ?? {});
    const { targetDate, todayStr } = getLocalNow(rawTz);
    const yesterdayStr = format(subDays(targetDate, 1), 'yyyy-MM-dd');

    if (action === 'resync_squad_yesterday') {
      const membership = await prisma.squadMember.findFirst({
        where: { userId, squad: { status: 'active' } },
        include: { squad: { select: { id: true, createdAt: true } } },
      });
      if (!membership?.squad) {
        return res.status(404).json({ error: 'No active squad found' });
      }
      const twoDaysAgo = subDays(new Date(), 2);
      if (membership.squad.createdAt > twoDaysAgo) {
        await prisma.squad.update({
          where: { id: membership.squad.id },
          data: { createdAt: twoDaysAgo },
        });
      }
      await prisma.squadDailySnapshot.deleteMany({
        where: { squadId: membership.squad.id, date: yesterdayStr },
      });
      await prisma.xpEvent.deleteMany({
        where: {
          source: 'squad_daily_win',
          sourceKey: `squad_daily_win:${membership.squad.id}:${yesterdayStr}`,
        },
      });
      const current = await reconcileAndGetActiveChallenge(userId, rawTz);
      await notifySquadUpdate(userId, 'dev_updated', membership.squad.id);
      return res.json({ ok: true, challenge: current });
    }

    // Ensure today's log exists before mutating daily goals
    await reconcileAndGetActiveChallenge(userId, rawTz);

    const challenge = await prisma.challenge.findFirst({
      where: { userId, isActive: true },
      include: {
        customGoalsTemplate: { where: { isActive: true }, orderBy: { order: 'asc' } },
        dailyLogs: {
          where: { date: { in: [todayStr, yesterdayStr] } },
          include: { goals: { orderBy: { id: 'asc' } } },
        },
      },
    });

    if (!challenge) {
      return res.status(404).json({ error: 'No active challenge found' });
    }

    const todayLog = challenge.dailyLogs.find((l) => l.date === todayStr);
    const yesterdayLog = challenge.dailyLogs.find((l) => l.date === yesterdayStr);

    if (action === 'complete_today' || action === 'partial_today' || action === 'fail_today') {
      if (!todayLog) {
        return res.status(404).json({ error: 'Today log not found' });
      }
      const goals = todayLog.goals;
      const completeCount =
        action === 'complete_today'
          ? goals.length
          : action === 'partial_today'
            ? Math.max(1, Math.floor(goals.length / 2))
            : 0;

      await prisma.$transaction(async (tx) => {
        for (let i = 0; i < goals.length; i++) {
          const g = goals[i];
          const done = i < completeCount;
          await tx.dailyGoal.update({
            where: { id: g.id },
            data: {
              completed: done,
              currentValue: done ? (g.targetValue > 0 ? g.targetValue : 1) : 0,
            },
          });
        }

        const nextStatus =
          action === 'complete_today'
            ? 'success'
            : action === 'fail_today'
              ? 'fail'
              : 'pending';

        await tx.dailyLog.update({
          where: { id: todayLog.id },
          data: { status: nextStatus },
        });

        if (action === 'fail_today') {
          await tx.challenge.update({
            where: { id: challenge.id },
            data: { streak: 0 },
          });
        } else if (action === 'complete_today') {
          const allLogs = await tx.dailyLog.findMany({
            where: { challengeId: challenge.id },
            orderBy: { date: 'asc' },
          });
          let streak = 0;
          for (let i = allLogs.length - 1; i >= 0; i--) {
            const l = allLogs[i];
            if (l.status === 'success') streak++;
            else break;
          }
          await tx.challenge.update({
            where: { id: challenge.id },
            data: {
              streak,
              points: Math.max(challenge.points, streak * 10),
            },
          });
        }
      });
    } else if (action === 'miss_yesterday') {
      await prisma.$transaction(async (tx) => {
        const oneDayAgo = subDays(new Date(), 1);
        if (challenge.startDate > oneDayAgo) {
          await tx.challenge.update({
            where: { id: challenge.id },
            data: { startDate: oneDayAgo },
          });
        }

        if (yesterdayLog) {
          await tx.dailyGoal.updateMany({
            where: { dailyLogId: yesterdayLog.id },
            data: { completed: false, currentValue: 0 },
          });
          await tx.dailyLog.update({
            where: { id: yesterdayLog.id },
            data: { status: 'fail' },
          });
        } else {
          await tx.dailyLog.create({
            data: {
              challengeId: challenge.id,
              date: yesterdayStr,
              status: 'fail',
              goals: {
                create: challenge.customGoalsTemplate.map((g) => ({
                  title: g.title,
                  description: g.description,
                  icon: g.icon,
                  measurementType: g.measurementType,
                  targetValue: g.targetValue,
                  targetUnit: g.targetUnit,
                  currentValue: 0,
                  completed: false,
                })),
              },
            },
          });
        }

        await tx.challenge.update({
          where: { id: challenge.id },
          data: { streak: 0 },
        });
      });
    }

    const updated = await reconcileAndGetActiveChallenge(userId, rawTz);
    await notifySquadUpdate(userId, 'dev_updated');
    return res.json({ ok: true, challenge: updated });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: error.issues });
    }
    reportServerError(error, {
      source: 'devController.simulateDay',
      requestId: req.headers?.['x-request-id'],
      userId: req.user?.id,
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
};
