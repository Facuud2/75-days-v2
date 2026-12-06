import { getCorePrisma } from '../db';
import {
  calculateDailySuccessXp,
  calculatePeriodGoalXp,
  calculateSideQuestRunXp,
  computeLevelProgress,
  getIsoWeekBounds,
  getIsoWeekKey,
  rollCriticalHit,
  rollDailyReward,
  rollWeeklyChest,
  SIDE_QUEST_DAY_XP,
  WEEKLY_CHEST_STREAK_UNLOCK,
  WEEKLY_CHEST_TARGET_DAYS,
  type GamblingKind,
  type GamblingRewardOutcome,
  type RewardRarity,
  type UserProgression,
  type XpAwardFeedback,
  type XpSource,
} from '../../utils/progression';

type PrismaLike = ReturnType<typeof getCorePrisma>;
type TxLike = Parameters<Parameters<PrismaLike['$transaction']>[0]>[0] | PrismaLike;

function hasXpSupport(client: any): boolean {
  return Boolean(
    client &&
      client.xpEvent &&
      typeof client.xpEvent.findUnique === 'function' &&
      typeof client.xpEvent.create === 'function' &&
      client.user &&
      typeof client.user.findUnique === 'function' &&
      typeof client.user.update === 'function'
  );
}

function isUniqueConstraintError(err: any): boolean {
  return Boolean(err && (err.code === 'P2002' || String(err.message || '').includes('P2002')));
}

export interface AwardXpParams {
  userId: string;
  source: XpSource;
  sourceKey: string;
  baseAmount: number;
  allowCrit?: boolean;
  streak?: number;
  rarity?: RewardRarity | null;
  meta?: Record<string, unknown> | null;
  tx?: TxLike;
  rng?: () => number;
}

export async function awardXpEvent(params: AwardXpParams): Promise<XpAwardFeedback> {
  const {
    userId,
    source,
    sourceKey,
    baseAmount,
    allowCrit = false,
    streak = 0,
    rarity = null,
    meta = null,
    tx,
    rng,
  } = params;

  const prisma = getCorePrisma();
  const client: any = tx ?? prisma;

  if (!hasXpSupport(client) || baseAmount <= 0) {
    return { awarded: false, amount: 0, isCrit: false };
  }

  const existing = await client.xpEvent.findUnique({
    where: { userId_sourceKey: { userId, sourceKey } },
    select: { id: true },
  });
  if (existing) {
    return { awarded: false, amount: 0, isCrit: false };
  }

  const rolled = allowCrit
    ? rollCriticalHit(baseAmount, streak, rng)
    : { amount: Math.max(0, Math.round(baseAmount)), isCrit: false };

  if (rolled.amount <= 0) {
    return { awarded: false, amount: 0, isCrit: false };
  }

  const runWrite = async (db: any): Promise<XpAwardFeedback> => {
    try {
      await db.xpEvent.create({
        data: {
          userId,
          source,
          sourceKey,
          amount: rolled.amount,
          isCrit: rolled.isCrit,
          rarity,
          meta: meta ?? undefined,
        },
      });
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        return { awarded: false, amount: 0, isCrit: false };
      }
      throw err;
    }

    const user = await db.user.findUnique({
      where: { id: userId },
      select: { totalXp: true, cosmeticPoints: true, level: true },
    });

    const prevXp = user?.totalXp ?? 0;
    const prevPoints = user?.cosmeticPoints ?? 0;
    const previousLevel = user?.level ?? computeLevelProgress(prevXp).level;
    const newTotalXp = Math.max(0, prevXp + rolled.amount);
    const newCosmeticPoints = Math.max(0, prevPoints + rolled.amount);
    const newLevel = computeLevelProgress(newTotalXp).level;

    await db.user.update({
      where: { id: userId },
      data: { totalXp: newTotalXp, cosmeticPoints: newCosmeticPoints, level: newLevel },
    });

    return {
      awarded: true,
      source,
      amount: rolled.amount,
      isCrit: rolled.isCrit,
      rarity,
      newTotalXp,
      newCosmeticPoints,
      newLevel,
      previousLevel,
      leveledUp: newLevel > previousLevel,
    };
  };

  if (tx || typeof prisma.$transaction !== 'function') {
    return runWrite(client);
  }
  return prisma.$transaction((innerTx) => runWrite(innerTx));
}

export async function safeAwardXpEvent(params: AwardXpParams): Promise<XpAwardFeedback | null> {
  try {
    return await awardXpEvent(params);
  } catch (error) {
    console.warn('[xpEngine.safeAwardXpEvent] skipped:', error);
    return null;
  }
}

export async function revokeXpEvent(params: {
  userId: string;
  sourceKey: string;
  tx?: TxLike;
}): Promise<{ revoked: boolean; amount: number }> {
  const { userId, sourceKey, tx } = params;
  // Gambling rewards are never revoked
  if (sourceKey.startsWith('daily_roll:') || sourceKey.startsWith('weekly_chest:')) {
    return { revoked: false, amount: 0 };
  }

  const prisma = getCorePrisma();
  const client: any = tx ?? prisma;

  if (!hasXpSupport(client)) {
    return { revoked: false, amount: 0 };
  }

  const runWrite = async (db: any) => {
    const existing = await db.xpEvent.findUnique({
      where: { userId_sourceKey: { userId, sourceKey } },
      select: { id: true, amount: true },
    });
    if (!existing) {
      return { revoked: false, amount: 0 };
    }

    await db.xpEvent.delete({ where: { id: existing.id } });

    const user = await db.user.findUnique({
      where: { id: userId },
      select: { totalXp: true, cosmeticPoints: true },
    });
    const newTotalXp = Math.max(0, (user?.totalXp ?? 0) - existing.amount);
    const newCosmeticPoints = Math.max(0, (user?.cosmeticPoints ?? 0) - existing.amount);
    const newLevel = computeLevelProgress(newTotalXp).level;

    await db.user.update({
      where: { id: userId },
      data: { totalXp: newTotalXp, cosmeticPoints: newCosmeticPoints, level: newLevel },
    });

    return { revoked: true, amount: existing.amount };
  };

  if (tx || typeof prisma.$transaction !== 'function') {
    return runWrite(client);
  }
  return prisma.$transaction((innerTx) => runWrite(innerTx));
}

export async function safeRevokeXpEvent(params: {
  userId: string;
  sourceKey: string;
  tx?: TxLike;
}): Promise<{ revoked: boolean; amount: number } | null> {
  try {
    return await revokeXpEvent(params);
  } catch (error) {
    console.warn('[xpEngine.safeRevokeXpEvent] skipped:', error);
    return null;
  }
}

export async function backfillUserXpIfNeeded(userId: string): Promise<void> {
  const prisma: any = getCorePrisma();
  if (!hasXpSupport(prisma) || typeof prisma.xpEvent.count !== 'function') {
    return;
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      totalXp: true,
      challenges: {
        select: {
          id: true,
          difficulty: true,
          challengesCompleted: true,
          dailyLogs: {
            where: { status: 'success' },
            select: { date: true },
          },
          periodGoals: {
            where: { status: 'success' },
            select: { id: true, cadence: true },
          },
        },
      },
      sideQuests: {
        select: {
          id: true,
          difficulty: true,
          completionCount: true,
          progress: true,
        },
      },
    },
  });

  if (!user || user.totalXp > 0) return;

  const existingCount = await prisma.xpEvent.count({ where: { userId } });
  if (existingCount > 0) return;

  const eventsToCreate: Array<{
    userId: string;
    source: string;
    sourceKey: string;
    amount: number;
    isCrit: boolean;
    meta?: Record<string, unknown>;
  }> = [];

  const seenKeys = new Set<string>();
  const pushEvent = (
    source: XpSource,
    sourceKey: string,
    amount: number,
    meta?: Record<string, unknown>
  ) => {
    if (amount <= 0 || seenKeys.has(sourceKey)) return;
    seenKeys.add(sourceKey);
    eventsToCreate.push({ userId, source, sourceKey, amount, isCrit: false, meta });
  };

  for (const ch of user.challenges || []) {
    for (const log of ch.dailyLogs || []) {
      pushEvent(
        'daily_success',
        `daily_success:${log.date}`,
        calculateDailySuccessXp(ch.difficulty, 0),
        { backfill: true, date: log.date }
      );
    }
    for (const pg of ch.periodGoals || []) {
      const cadence = pg.cadence === 'monthly' ? 'monthly' : 'weekly';
      pushEvent(
        'period_goal',
        `period_goal:${pg.id}`,
        calculatePeriodGoalXp(cadence),
        { backfill: true, cadence }
      );
    }
    if (ch.challengesCompleted > 0) {
      pushEvent('challenge_complete', `challenge_complete:${ch.id}`, 500, { backfill: true });
    }
  }

  for (const sq of user.sideQuests || []) {
    if (sq.progress > 0) {
      for (let i = 1; i <= sq.progress; i++) {
        pushEvent(
          'side_quest_day',
          `side_quest_day:backfill:${sq.id}:${i}`,
          SIDE_QUEST_DAY_XP,
          { backfill: true }
        );
      }
    }
    if (sq.completionCount > 0) {
      const runXp = calculateSideQuestRunXp(sq.difficulty);
      for (let r = 1; r <= sq.completionCount; r++) {
        pushEvent('side_quest_run', `side_quest_run:backfill:${sq.id}:${r}`, runXp, {
          backfill: true,
        });
      }
    }
  }

  if (eventsToCreate.length === 0) return;

  const totalBackfilled = eventsToCreate.reduce((acc, ev) => acc + ev.amount, 0);
  const newLevel = computeLevelProgress(totalBackfilled).level;

  await prisma.$transaction([
    prisma.xpEvent.createMany({
      data: eventsToCreate,
      skipDuplicates: true,
    }),
    prisma.user.update({
      where: { id: userId },
      data: { totalXp: totalBackfilled, cosmeticPoints: totalBackfilled, level: newLevel },
    }),
  ]);
}

export async function buildUserProgression(
  userId: string,
  todayStr: string
): Promise<UserProgression | null> {
  const prisma: any = getCorePrisma();
  if (!hasXpSupport(prisma) || typeof prisma.xpEvent.findMany !== 'function') {
    return null;
  }

  try {
    await backfillUserXpIfNeeded(userId);
  } catch (err) {
    console.warn('[xpEngine.buildUserProgression] backfill skipped:', err);
  }

  const weekKey = getIsoWeekKey(todayStr);
  const { startDate: weekStart, endDate: weekEnd } = getIsoWeekBounds(todayStr);
  const weekStartDate = new Date(`${weekStart}T00:00:00.000Z`);

  const [user, dailyRollEvent, weeklyChestEvent, recentEvents, weeklyXpAgg, challenges] =
    await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { totalXp: true, cosmeticPoints: true, level: true },
      }),
      prisma.xpEvent.findUnique({
        where: { userId_sourceKey: { userId, sourceKey: `daily_roll:${todayStr}` } },
      }),
      prisma.xpEvent.findUnique({
        where: { userId_sourceKey: { userId, sourceKey: `weekly_chest:${weekKey}` } },
      }),
      prisma.xpEvent.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 12,
      }),
      typeof prisma.xpEvent.aggregate === 'function'
        ? prisma.xpEvent.aggregate({
            where: { userId, createdAt: { gte: weekStartDate } },
            _sum: { amount: true },
          })
        : Promise.resolve({ _sum: { amount: 0 } }),
      prisma.challenge.findMany({
        where: { userId },
        select: {
          streak: true,
          dailyLogs: {
            where: {
              status: 'success',
              date: { gte: weekStart, lte: weekEnd },
            },
            select: { date: true },
          },
        },
      }),
    ]);

  const totalXp = user?.totalXp ?? 0;
  let cosmeticPoints = user?.cosmeticPoints ?? 0;

  // Backfill único para usuarios existentes con totalXp > 0 que aún no tienen cosmeticPoints ni compras
  if (
    cosmeticPoints === 0 &&
    totalXp > 0 &&
    typeof prisma.userCosmetic?.count === 'function'
  ) {
    try {
      const purchasedCount = await prisma.userCosmetic.count({ where: { userId } });
      if (purchasedCount === 0) {
        cosmeticPoints = totalXp;
        await prisma.user.update({
          where: { id: userId },
          data: { cosmeticPoints: totalXp },
        });
      }
    } catch {
      // Ignorar en entornos de test con mocks parciales
    }
  }

  const levelProgress = computeLevelProgress(totalXp);

  const successfulWeekDates = new Set<string>();
  let maxStreak = 0;
  let todayCompleted = false;

  for (const ch of challenges || []) {
    if ((ch.streak ?? 0) > maxStreak) maxStreak = ch.streak ?? 0;
    for (const log of ch.dailyLogs || []) {
      successfulWeekDates.add(log.date);
      if (log.date === todayStr) todayCompleted = true;
    }
  }

  const daysCompletedThisWeek = successfulWeekDates.size;
  const dailyClaimed = Boolean(dailyRollEvent);
  const weeklyClaimed = Boolean(weeklyChestEvent);
  const weeklyEligible =
    daysCompletedThisWeek >= WEEKLY_CHEST_TARGET_DAYS ||
    maxStreak >= WEEKLY_CHEST_STREAK_UNLOCK;

  return {
    ...levelProgress,
    cosmeticPoints,
    xpThisWeek: weeklyXpAgg?._sum?.amount ?? 0,
    dailyRoll: {
      date: todayStr,
      available: todayCompleted && !dailyClaimed,
      claimed: dailyClaimed,
      outcome: dailyRollEvent
        ? {
            rarity: dailyRollEvent.rarity ?? null,
            amount: dailyRollEvent.amount,
            label: (dailyRollEvent.meta as any)?.label ?? null,
          }
        : null,
    },
    weeklyChest: {
      weekKey,
      daysCompletedThisWeek,
      targetDays: WEEKLY_CHEST_TARGET_DAYS,
      maxStreak,
      available: weeklyEligible && !weeklyClaimed,
      claimed: weeklyClaimed,
      outcome: weeklyChestEvent
        ? {
            rarity: weeklyChestEvent.rarity ?? null,
            amount: weeklyChestEvent.amount,
            label: (weeklyChestEvent.meta as any)?.label ?? null,
          }
        : null,
    },
    recentEvents: (recentEvents || []).map((ev: any) => ({
      id: ev.id,
      source: ev.source,
      amount: ev.amount,
      isCrit: Boolean(ev.isCrit),
      rarity: ev.rarity ?? null,
      meta: (ev.meta as Record<string, unknown>) ?? null,
      createdAt:
        ev.createdAt instanceof Date
          ? ev.createdAt.toISOString()
          : String(ev.createdAt),
    })),
  };
}

export class ProgressionClaimError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export async function claimProgressionReward(
  userId: string,
  kind: GamblingKind,
  todayStr: string,
  rng?: () => number
): Promise<{
  reward: GamblingRewardOutcome;
  award: XpAwardFeedback;
  progression: UserProgression | null;
}> {
  const current = await buildUserProgression(userId, todayStr);
  if (!current) {
    throw new ProgressionClaimError('Sistema de progresión no disponible.', 503);
  }

  let sourceKey: string;
  let reward: GamblingRewardOutcome;

  if (kind === 'daily_roll') {
    if (current.dailyRoll.claimed) {
      throw new ProgressionClaimError('Ya reclamaste tu tirada diaria de hoy.', 400);
    }
    if (!current.dailyRoll.available) {
      throw new ProgressionClaimError(
        'Completá todas las metas de hoy para desbloquear la tirada diaria.',
        400
      );
    }
    sourceKey = `daily_roll:${todayStr}`;
    reward = rollDailyReward(rng);
  } else {
    if (current.weeklyChest.claimed) {
      throw new ProgressionClaimError('Ya abriste el cofre de esta semana.', 400);
    }
    if (!current.weeklyChest.available) {
      throw new ProgressionClaimError(
        `Necesitás ${WEEKLY_CHEST_TARGET_DAYS} días completados esta semana (o racha de ${WEEKLY_CHEST_STREAK_UNLOCK}) para abrir el cofre.`,
        400
      );
    }
    sourceKey = `weekly_chest:${current.weeklyChest.weekKey}`;
    reward = rollWeeklyChest(rng);
  }

  const award = await awardXpEvent({
    userId,
    source: kind,
    sourceKey,
    baseAmount: reward.xp,
    allowCrit: false,
    rarity: reward.rarity,
    meta: { label: reward.label, kind },
  });

  if (!award.awarded) {
    throw new ProgressionClaimError('Esta recompensa ya fue reclamada.', 400);
  }

  const progression = await buildUserProgression(userId, todayStr);
  return { reward, award, progression };
}
