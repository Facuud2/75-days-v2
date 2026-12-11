import { addDays, differenceInCalendarDays, format, parseISO, subDays } from 'date-fns';
import { z } from 'zod';
import { getCorePrisma } from '../../db';
import { ControllerRequest, ControllerResponse } from '../../http';
import { reportServerError } from '../../logger';
import { localChallengeDate, parseTimezoneOffset } from '../../utils/challengeDate';
import { getBatchDailyHealthStats } from '../../utils/healthSummary';
import { isValidCalendarDate } from '../../utils/validation';
import { safeAwardXpEvent } from '../../utils/xpEngine';
import { notifySquadUpdate } from '../../utils/squadRealtime';
import { SQUAD_DAILY_WIN_XP } from '../../../utils/progression';
import {
  computeSquadDailyScore,
  generateSquadInviteCode,
  maskGoalForViewer,
  maskSideQuestForViewer,
  rankSquadMembers,
  type MaskedSquadGoal,
  type MaskedSquadSideQuest,
  type SquadMetric,
} from '../../../utils/squadScoring';

const createSquadSchema = z
  .object({
    name: z.string().trim().min(1).max(60).optional(),
  })
  .strict();

const joinSquadSchema = z
  .object({
    inviteCode: z.string().trim().min(4).max(16),
  })
  .strict();

const updatePrivacySchema = z
  .object({
    shareWeight: z.boolean().optional(),
    shareNutritionDetails: z.boolean().optional(),
    sharePhotos: z.boolean().optional(),
  })
  .strict();

const SQUAD_MEMBER_INCLUDE = {
  user: {
    select: {
      id: true,
      name: true,
      avatarUrl: true,
      profileQuote: true,
      totalXp: true,
      level: true,
    },
  },
} as const;

export interface MemberDayPayload {
  userId: string;
  name: string;
  avatarUrl: string | null;
  profileQuote: string | null;
  level: number;
  totalXp: number;
  role: string;
  joinedAt: string;
  isSelf: boolean;
  hasActiveChallenge: boolean;
  challengeDay: number;
  difficulty: string;
  streak: number;
  status: string;
  goalsCompleted: number;
  goalsTotal: number;
  completionPct: number;
  perfectDayBonus: number;
  sideQuestBonus: number;
  score: number;
  rank: number;
  sideQuestsAdvancedToday: number;
  steps: number;
  dailyStepGoal: number;
  workoutMin: number;
  workoutsLogged: number;
  dietCompliant: boolean;
  workoutCompliant: boolean;
  caloriesConsumed: number | null;
  dailyCalorieGoal: number | null;
  weight: number | null;
  photoUrl: string | null;
  privacy: {
    shareWeight: boolean;
    shareNutritionDetails: boolean;
    sharePhotos: boolean;
  };
  goals: MaskedSquadGoal[];
  sideQuests: MaskedSquadSideQuest[];
}

async function buildMembersSnapshotForDate(params: {
  prisma: ReturnType<typeof getCorePrisma>;
  members: Array<{
    userId: string;
    role: string;
    joinedAt: Date;
    shareWeight: boolean;
    shareNutritionDetails: boolean;
    sharePhotos: boolean;
    user: {
      id: string;
      name: string;
      avatarUrl: string | null;
      profileQuote: string | null;
      totalXp: number;
      level: number;
    };
  }>;
  viewerUserId: string;
  targetDate: string;
  today: string;
  metric: SquadMetric;
  squadStartDate: string;
}): Promise<MemberDayPayload[]> {
  const { prisma, members, viewerUserId, targetDate, today, metric, squadStartDate } = params;
  const squadDay = Math.max(0, Math.min(75, differenceInCalendarDays(parseISO(targetDate), parseISO(squadStartDate)) + 1));
  const memberIds = members.map((m) => m.userId);
  const isPastDate = targetDate < today;

  const [challenges, sideQuests, healthByUser] = await Promise.all([
    prisma.challenge.findMany({
      where: { userId: { in: memberIds }, isActive: true },
      include: {
        dailyLogs: {
          where: { date: targetDate },
          include: { goals: { orderBy: { id: 'asc' } } },
        },
      },
    }),
    prisma.sideQuest.findMany({
      where: { userId: { in: memberIds } },
      include: {
        runs: {
          orderBy: { runNumber: 'desc' },
          take: 1,
          include: {
            tasks: {
              orderBy: { order: 'asc' },
              include: {
                logs: {
                  where: { periodKey: targetDate },
                },
              },
            },
          },
        },
      },
      orderBy: { startedAt: 'desc' },
    }),
    getBatchDailyHealthStats(memberIds, targetDate),
  ]);

  const challengeByUser = new Map(challenges.map((c) => [c.userId, c]));
  const questsByUser = new Map<string, typeof sideQuests>();
  for (const q of sideQuests) {
    const list = questsByUser.get(q.userId) ?? [];
    list.push(q);
    questsByUser.set(q.userId, list);
  }

  const unranked: Array<Omit<MemberDayPayload, 'rank'>> = members.map((m) => {
    const isSelf = m.userId === viewerUserId;
    const challenge = challengeByUser.get(m.userId);
    const log = challenge?.dailyLogs?.[0] ?? null;
    const rawGoals = log?.goals ?? [];
    const goalsTotal = rawGoals.length;
    const goalsCompleted = rawGoals.filter((g) => g.completed).length;

    let status = log?.status ?? 'pending';
    if (isPastDate && status === 'pending') {
      status = 'fail';
    }

    const userQuests = questsByUser.get(m.userId) ?? [];
    let sideQuestsAdvancedToday = 0;
    const serializedQuests: MaskedSquadSideQuest[] = userQuests.map((q) => {
      const latestRun = q.runs?.[0];
      const tasks = latestRun?.tasks ?? [];
      const advancedToday = tasks.some((t) => (t.logs?.length ?? 0) > 0);
      if (advancedToday) {
        sideQuestsAdvancedToday += 1;
      }
      return maskSideQuestForViewer(
        {
          id: q.id,
          title: q.title,
          description: q.description,
          icon: q.icon,
          isPrivate: q.isPrivate,
          completed: q.completed,
          progress: q.progress,
          durationDays: q.durationDays,
          advancedToday,
        },
        isSelf
      );
    });

    const scoreBreakdown = computeSquadDailyScore({
      goalsCompleted,
      goalsTotal,
      status,
      sideQuestsAdvancedToday,
    });

    const health = healthByUser.get(m.userId);
    const maskedGoals = rawGoals.map((g) =>
      maskGoalForViewer(
        {
          id: g.id,
          title: g.title,
          description: g.description,
          icon: g.icon,
          isPrivate: g.isPrivate,
          completed: g.completed,
          measurementType: g.measurementType,
          currentValue: g.currentValue,
          targetValue: g.targetValue,
          targetUnit: g.targetUnit,
          binding: g.binding,
        },
        isSelf
      )
    );

    return {
      userId: m.userId,
      name: m.user.name,
      avatarUrl: m.user.avatarUrl,
      profileQuote: m.user.profileQuote,
      level: m.user.level ?? 1,
      totalXp: m.user.totalXp ?? 0,
      role: m.role,
      joinedAt: m.joinedAt.toISOString(),
      isSelf,
      hasActiveChallenge: Boolean(challenge),
      challengeDay: challenge ? squadDay : 0,
      difficulty: challenge ? challenge.difficulty : 'Sin reto',
      streak: challenge?.streak ?? 0,
      status,
      goalsCompleted,
      goalsTotal,
      completionPct: scoreBreakdown.completionPct,
      perfectDayBonus: scoreBreakdown.perfectDayBonus,
      sideQuestBonus: scoreBreakdown.sideQuestBonus,
      score: scoreBreakdown.totalScore,
      sideQuestsAdvancedToday,
      steps: health?.steps ?? 0,
      dailyStepGoal: health?.dailyStepGoal ?? 8000,
      workoutMin: health?.workoutMin ?? 0,
      workoutsLogged: health?.workoutsLogged ?? 0,
      dietCompliant: health?.dietCompliant ?? false,
      workoutCompliant: health?.workoutCompliant ?? false,
      caloriesConsumed: isSelf || m.shareNutritionDetails ? (health?.caloriesConsumed ?? 0) : null,
      dailyCalorieGoal: isSelf || m.shareNutritionDetails ? (health?.dailyCalorieGoal ?? 2000) : null,
      weight: isSelf || m.shareWeight ? (log?.weight ?? null) : null,
      photoUrl: isSelf || m.sharePhotos ? (log?.photoUrl ?? null) : null,
      privacy: {
        shareWeight: m.shareWeight,
        shareNutritionDetails: m.shareNutritionDetails,
        sharePhotos: m.sharePhotos,
      },
      goals: maskedGoals,
      sideQuests: serializedQuests,
    };
  });

  return rankSquadMembers(unranked, metric);
}

async function settleYesterdayIfNeeded(params: {
  prisma: ReturnType<typeof getCorePrisma>;
  squad: {
    id: string;
    createdAt: Date;
    members: Array<{
      userId: string;
      role: string;
      joinedAt: Date;
      shareWeight: boolean;
      shareNutritionDetails: boolean;
      sharePhotos: boolean;
      user: {
        id: string;
        name: string;
        avatarUrl: string | null;
        profileQuote: string | null;
        totalXp: number;
        level: number;
      };
    }>;
  };
  today: string;
  yesterday: string;
  tzOffset?: number;
}) {
  const { prisma, squad, today, yesterday, tzOffset } = params;
  const squadCreatedDate = localChallengeDate(tzOffset, squad.createdAt);
  if (squad.members.length < 2 || yesterday < squadCreatedDate) {
    return null;
  }

  const existingResult =
    typeof prisma.squadDailySnapshot?.findMany === 'function'
      ? await prisma.squadDailySnapshot.findMany({
          where: { squadId: squad.id, date: yesterday },
          orderBy: { rank: 'asc' },
        })
      : [];
  const existing = Array.isArray(existingResult) ? existingResult : [];

  if (existing.length >= squad.members.length) {
    return existing;
  }

  if (typeof prisma.squadDailySnapshot?.upsert !== 'function') {
    return null;
  }

  const settledMembers = await buildMembersSnapshotForDate({
    prisma,
    members: squad.members,
    viewerUserId: squad.members[0].userId,
    targetDate: yesterday,
    today,
    metric: 'score',
    squadStartDate: squadCreatedDate,
  });

  await Promise.all(
    settledMembers.map((m) =>
      prisma.squadDailySnapshot.upsert({
        where: {
          squadId_date_userId: {
            squadId: squad.id,
            date: yesterday,
            userId: m.userId,
          },
        },
        update: {},
        create: {
          squadId: squad.id,
          userId: m.userId,
          date: yesterday,
          challengeDay: m.challengeDay,
          difficulty: m.difficulty,
          status: m.status,
          goalsCompleted: m.goalsCompleted,
          goalsTotal: m.goalsTotal,
          completionPct: m.completionPct,
          sideQuestsCompleted: m.sideQuestsAdvancedToday,
          steps: m.steps,
          workoutMin: m.workoutMin,
          dietCompliant: m.dietCompliant,
          workoutCompliant: m.workoutCompliant,
          streak: m.streak,
          score: m.score,
          rank: m.rank,
        },
      })
    )
  );

  const winner = settledMembers[0];
  if (winner && winner.score > 0) {
    await safeAwardXpEvent({
      userId: winner.userId,
      source: 'squad_daily_win',
      sourceKey: `squad_daily_win:${squad.id}:${yesterday}`,
      baseAmount: SQUAD_DAILY_WIN_XP,
      meta: { squadId: squad.id, date: yesterday, score: winner.score },
    });
  }

  return prisma.squadDailySnapshot.findMany({
    where: { squadId: squad.id, date: yesterday },
    orderBy: { rank: 'asc' },
  });
}

export const getCurrentSquad = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const prisma = getCorePrisma();
    const userId = req.user!.id;

    const membership = await prisma.squadMember.findFirst({
      where: {
        userId,
        squad: { status: 'active' },
      },
      include: {
        squad: {
          include: {
            members: {
              include: SQUAD_MEMBER_INCLUDE,
              orderBy: { joinedAt: 'asc' },
            },
          },
        },
      },
    });

    if (!membership || !membership.squad) {
      return res.json({ squad: null });
    }

    const squad = membership.squad;
    const tzOffset = parseTimezoneOffset(req.query.timezoneOffset);
    const today = localChallengeDate(tzOffset);
    const yesterday = format(subDays(parseISO(today), 1), 'yyyy-MM-dd');

    const requestedDate = typeof req.query.date === 'string' ? req.query.date : today;
    if (!isValidCalendarDate(requestedDate)) {
      return res.status(400).json({ error: 'Invalid date format. Use YYYY-MM-DD' });
    }
    const selectedDate = requestedDate > today ? today : requestedDate;

    const rawMetric = req.query.metric;
    const metric: SquadMetric =
      rawMetric === 'steps' || rawMetric === 'workout' ? rawMetric : 'score';

    // 1. Lazy settlement of yesterday
    const yesterdaySnapshots = await settleYesterdayIfNeeded({
      prisma,
      squad,
      today,
      yesterday,
      tzOffset,
    });

    // 2. Build live or historical comparison for selectedDate
    const rankedMembers = await buildMembersSnapshotForDate({
      prisma,
      members: squad.members,
      viewerUserId: userId,
      targetDate: selectedDate,
      today,
      metric,
      squadStartDate: localChallengeDate(tzOffset, squad.createdAt),
    });

    // 3. Build the shared 14-day calendar strip from the squad challenge start.
    // This is intentionally anchored to the squad start, not to each member's
    // individual challenge start or to a rolling window ending today.
    const historyDates: string[] = [];
    const squadStartDate = localChallengeDate(tzOffset, squad.createdAt);
    const historyStart = parseISO(squadStartDate);
    for (let i = 0; i < 14; i++) {
      historyDates.push(format(addDays(historyStart, i), 'yyyy-MM-dd'));
    }

    const memberIds = squad.members.map((m) => m.userId);
    const activeChallenges = await prisma.challenge.findMany({
      where: { userId: { in: memberIds }, isActive: true },
      include: {
        dailyLogs: {
          where: { date: { in: historyDates } },
          include: { goals: { select: { completed: true } } },
        },
      },
    });

    const logsByUserDate = new Map<string, { status: string; completionPct: number }>();
    for (const ch of activeChallenges) {
      for (const log of ch.dailyLogs) {
        const total = log.goals.length;
        const done = log.goals.filter((g) => g.completed).length;
        const pct = total > 0 ? Math.round((done / total) * 100) : 0;
        const effectiveStatus =
          log.date < today && log.status === 'pending' ? 'fail' : log.status;
        logsByUserDate.set(`${ch.userId}:${log.date}`, {
          status: effectiveStatus,
          completionPct: pct,
        });
      }
    }

    const historyDays = historyDates.map((d) => ({
      date: d,
      members: squad.members.map((m) => {
        const entry = logsByUserDate.get(`${m.userId}:${d}`);
        return {
          userId: m.userId,
          status: entry?.status ?? (d < today ? 'none' : 'pending'),
          completionPct: entry?.completionPct ?? 0,
        };
      }),
    }));

    const memberNameById = new Map(squad.members.map((m) => [m.userId, m.user.name]));
    const yesterdayWinner = yesterdaySnapshots?.[0]
      ? {
          date: yesterday,
          winnerUserId: yesterdaySnapshots[0].userId,
          winnerName: memberNameById.get(yesterdaySnapshots[0].userId) ?? 'Compañero',
          winnerScore: yesterdaySnapshots[0].score,
          xpAwarded: yesterdaySnapshots[0].score > 0 ? SQUAD_DAILY_WIN_XP : 0,
        }
      : null;

    return res.json({
      squad: {
        id: squad.id,
        name: squad.name,
        inviteCode: squad.inviteCode,
        maxMembers: squad.maxMembers,
        status: squad.status,
        createdById: squad.createdById,
        createdAt: squad.createdAt.toISOString(),
        today,
        selectedDate,
        metric,
        myRole: membership.role,
        members: rankedMembers,
        historyDays,
        yesterdayWinner,
      },
    });
  } catch (error) {
    reportServerError(error, {
      source: 'squadController.getCurrentSquad',
      requestId: req.headers?.['x-request-id'],
      userId: req.user?.id,
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
};

export const createSquad = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const prisma = getCorePrisma();
    const userId = req.user!.id;
    const { name } = createSquadSchema.parse(req.body ?? {});

    const existingMembership = await prisma.squadMember.findFirst({
      where: { userId, squad: { status: 'active' } },
      select: { id: true },
    });
    if (existingMembership) {
      return res.status(409).json({
        error: 'Ya pertenecés a un duelo activo. Salí del actual antes de crear otro.',
      });
    }

    let createdSquad: any = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const inviteCode = generateSquadInviteCode();
      try {
        createdSquad = await prisma.squad.create({
          data: {
            name: name || 'Mi Duelo 75',
            inviteCode,
            maxMembers: 2,
            status: 'active',
            createdById: userId,
            members: {
              create: {
                userId,
                role: 'owner',
              },
            },
          },
          include: {
            members: { include: SQUAD_MEMBER_INCLUDE },
          },
        });
        break;
      } catch (err: any) {
        if (err?.code === 'P2002' && attempt < 4) {
          continue;
        }
        throw err;
      }
    }

    return res.status(201).json({ squad: createdSquad });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: error.issues });
    }
    reportServerError(error, {
      source: 'squadController.createSquad',
      requestId: req.headers?.['x-request-id'],
      userId: req.user?.id,
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
};

export const joinSquad = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const prisma = getCorePrisma();
    const userId = req.user!.id;
    const { inviteCode } = joinSquadSchema.parse(req.body ?? {});
    const normalizedCode = inviteCode.trim().toUpperCase();

    const result = await prisma.$transaction(async (tx) => {
      const squad = await tx.squad.findFirst({
        where: { inviteCode: normalizedCode, status: 'active' },
        include: { members: true },
      });

      if (!squad) {
        return { error: 'Código de invitación inválido o duelo archivado', status: 404 as const };
      }

      if (typeof (tx as any).$executeRaw === 'function') {
        await (tx as any).$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${squad.id}))`;
      }

      const currentMembers =
        typeof (tx as any).$executeRaw === 'function' &&
        typeof tx.squadMember?.findMany === 'function'
          ? await tx.squadMember.findMany({
              where: { squadId: squad.id },
              select: { userId: true },
            })
          : squad.members;

      if (currentMembers.some((m) => m.userId === userId)) {
        return { error: 'Ya sos parte de este duelo', status: 409 as const };
      }

      // Check if user has any other active membership (different squad).
      // Keep lightweight transaction doubles compatible when this optional lookup
      // is not provided; the real Prisma client always exposes findFirst.
      const otherMembership =
        typeof tx.squadMember?.findFirst === 'function'
          ? await tx.squadMember.findFirst({
              where: {
                userId,
                squad: { status: 'active' },
                NOT: { squadId: squad.id },
              },
              select: { id: true },
            })
          : null;
      if (otherMembership) {
        return {
          error: 'Ya pertenés a un duelo activo. Salí del actual para unirte a otro.',
          status: 409 as const,
        };
      }

      if (currentMembers.length >= squad.maxMembers) {
        return {
          error: 'Este duelo ya alcanzó el máximo de participantes (1v1).',
          status: 409 as const,
        };
      }

      await tx.squadMember.create({
        data: {
          squadId: squad.id,
          userId,
          role: 'member',
        },
      });

      const updated = await tx.squad.findUnique({
        where: { id: squad.id },
        include: { members: { include: SQUAD_MEMBER_INCLUDE } },
      });

      return { squad: updated, status: 200 as const };
    });

    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }

    await notifySquadUpdate(userId, 'member_joined', result.squad?.id);

    return res.json({ squad: result.squad });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: error.issues });
    }
    reportServerError(error, {
      source: 'squadController.joinSquad',
      requestId: req.headers?.['x-request-id'],
      userId: req.user?.id,
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
};

export const regenerateInviteCode = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const prisma = getCorePrisma();
    const userId = req.user!.id;

    const membership = await prisma.squadMember.findFirst({
      where: { userId, squad: { status: 'active' } },
      include: {
        squad: {
          include: { members: { select: { id: true } } },
        },
      },
    });

    if (!membership || !membership.squad) {
      return res.status(404).json({ error: 'No pertenecés a ningún duelo activo' });
    }
    if (membership.role !== 'owner') {
      return res.status(403).json({ error: 'Solo quien creó el duelo puede regenerar el código' });
    }
    if (membership.squad.members.length >= membership.squad.maxMembers) {
      return res.status(409).json({ error: 'El duelo ya está completo' });
    }

    const inviteCode = generateSquadInviteCode();
    const updated = await prisma.squad.update({
      where: { id: membership.squad.id },
      data: { inviteCode },
      select: { id: true, inviteCode: true },
    });

    await notifySquadUpdate(userId, 'invite_updated', updated.id);

    return res.json(updated);
  } catch (error) {
    reportServerError(error, {
      source: 'squadController.regenerateInviteCode',
      requestId: req.headers?.['x-request-id'],
      userId: req.user?.id,
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
};

export const updateMemberPrivacy = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const prisma = getCorePrisma();
    const userId = req.user!.id;
    const patch = updatePrivacySchema.parse(req.body ?? {});

    const membership = await prisma.squadMember.findFirst({
      where: { userId, squad: { status: 'active' } },
      select: { id: true },
    });
    if (!membership) {
      return res.status(404).json({ error: 'No pertenecés a ningún duelo activo' });
    }

    const updated = await prisma.squadMember.update({
      where: { id: membership.id },
      data: patch,
      select: {
        id: true,
        shareWeight: true,
        shareNutritionDetails: true,
        sharePhotos: true,
      },
    });

    await notifySquadUpdate(userId, 'privacy_updated');

    return res.json({ privacy: updated });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: error.issues });
    }
    reportServerError(error, {
      source: 'squadController.updateMemberPrivacy',
      requestId: req.headers?.['x-request-id'],
      userId: req.user?.id,
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
};

export const leaveSquad = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const prisma = getCorePrisma();
    const userId = req.user!.id;

    const membership = await prisma.squadMember.findFirst({
      where: { userId, squad: { status: 'active' } },
      include: {
        squad: {
          include: {
            members: { orderBy: { joinedAt: 'asc' } },
          },
        },
      },
    });

    if (!membership || !membership.squad) {
      return res.status(404).json({ error: 'No pertenecés a ningún duelo activo' });
    }

    const squad = membership.squad;
    const remainingMembers = squad.members.filter((m) => m.userId !== userId);

    await prisma.$transaction(async (tx) => {
      await tx.squadMember.delete({ where: { id: membership.id } });

      if (remainingMembers.length === 0) {
        await tx.squad.update({
          where: { id: squad.id },
          data: { status: 'archived' },
        });
      } else if (membership.role === 'owner') {
        await tx.squadMember.update({
          where: { id: remainingMembers[0].id },
          data: { role: 'owner' },
        });
      }
    });

    await notifySquadUpdate(userId, 'member_left', squad.id);

    return res.json({ left: true });
  } catch (error) {
    reportServerError(error, {
      source: 'squadController.leaveSquad',
      requestId: req.headers?.['x-request-id'],
      userId: req.user?.id,
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
};
