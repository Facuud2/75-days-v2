import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { getCorePrisma, getHealthPrisma } from '../../db';
import { ControllerRequest, ControllerResponse } from '../../http';
import { notifySquadUpdate } from '../../utils/squadRealtime';
import {
  localChallengeDate,
  resolveUserTimezoneOffset,
  updateUserTimezoneOffset,
} from '../../utils/challengeDate';
import { safeImageUrlSchema } from '../../utils/validation';
import {
  buildUserProgression,
  claimProgressionReward,
  ProgressionClaimError,
} from '../../utils/xpEngine';
import {
  normalizeProfileThemeConfig,
  resolveEffectiveCosmetics,
} from '../../../utils/cosmeticsCatalog';
import { computeUnlockedCosmetics } from '../../../constants/achievementsCatalog';
import { evaluateAndSyncUserAchievements } from '../../utils/achievementEngine';
import { getUserAiDailyUsage } from '../../rateLimit';
import {
  getEntitlements,
  getUserPlanTier,
  invalidateUserPlanTierCache,
  normalizePlanTier,
} from '../../utils/planTier';

export async function buildUserProfilePayload(userId: string, todayStr?: string) {
  const prisma: any = getCorePrisma();
  const [user, squadMembershipsCount, squadWinsCount] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      include: {
        challenges: {
          include: {
            dailyLogs: {
              select: {
                date: true,
                status: true,
                weight: true,
              },
            },
            periodGoals: {
              where: { status: 'success' },
              select: { id: true },
            },
          },
        },
        sideQuests: true,
        achievements: true,
      },
    }),
    typeof prisma.squadMember?.count === 'function'
      ? prisma.squadMember.count({ where: { userId } })
      : Promise.resolve(0),
    typeof prisma.squadDailySnapshot?.count === 'function'
      ? prisma.squadDailySnapshot.count({
          where: { userId, rank: 1, score: { gt: 0 } },
        })
      : Promise.resolve(0),
  ]);

  if (!user) {
    return null;
  }

  let totalChallengesCompleted = 0;
  let hardChallengesCompleted = 0;
  let totalDaysCompleted = 0;
  let maxStreak = 0;
  let weightLogsCount = 0;
  let periodGoalsCompletedCount = 0;

  let bestWeight = user.weight || 0;
  const initialWeight = user.weight || 0;
  const loggedWeightsByDate = new Map<string, number>();

  for (const challenge of user.challenges) {
    totalChallengesCompleted += challenge.challengesCompleted;
    if (
      challenge.challengesCompleted > 0 &&
      String(challenge.difficulty || '').trim().toLowerCase() === 'hard'
    ) {
      hardChallengesCompleted += challenge.challengesCompleted;
    }
    if (challenge.streak > maxStreak) {
      maxStreak = challenge.streak;
    }

    periodGoalsCompletedCount += Array.isArray(challenge.periodGoals)
      ? challenge.periodGoals.length
      : 0;

    const successfulLogs = challenge.dailyLogs.filter((log: any) => log.status === 'success');
    totalDaysCompleted += successfulLogs.length;

    for (const log of challenge.dailyLogs) {
      if (typeof log.weight === 'number' && log.weight > 0) {
        weightLogsCount++;
        if (bestWeight === 0 || log.weight < bestWeight) {
          bestWeight = log.weight;
        }
        loggedWeightsByDate.set(log.date, log.weight);
      }
    }
  }

  const sortedWeightDates = Array.from(loggedWeightsByDate.keys()).sort((a, b) =>
    a.localeCompare(b)
  );
  const weightHistory: Array<{ date: string; weight: number }> = [];
  if (initialWeight > 0) {
    weightHistory.push({ date: 'Inicio', weight: initialWeight });
  }
  for (const isoDate of sortedWeightDates) {
    const w = loggedWeightsByDate.get(isoDate);
    if (w !== undefined) {
      weightHistory.push({
        date: isoDate.substring(5).replace('-', '/'),
        weight: w,
      });
    }
  }

  const latestLoggedWeight =
    sortedWeightDates.length > 0
      ? loggedWeightsByDate.get(sortedWeightDates[sortedWeightDates.length - 1]) ?? null
      : null;
  const currentWeight = latestLoggedWeight ?? initialWeight;
  const totalWeightLost =
    initialWeight > 0 && currentWeight > 0
      ? Number((initialWeight - currentWeight).toFixed(1))
      : 0;

  const completedSideQuestsCount = (user.sideQuests || []).reduce((acc: number, sq: any) => {
    const count =
      typeof sq.completionCount === 'number' && sq.completionCount > 0
        ? sq.completionCount
        : sq.completed
          ? 1
          : 0;
    return acc + count;
  }, 0);

  const { achievements: updatedAchievements, newlyUnlocked } =
    await evaluateAndSyncUserAchievements({
      userId,
      coreSignals: {
        totalDaysCompleted,
        maxStreak,
        totalChallengesCompleted,
        hardChallengesCompleted,
        periodGoalsCompletedCount,
        weightLogsCount,
        completedSideQuestsCount,
        squadMembershipsCount: Number(squadMembershipsCount ?? 0) || 0,
        squadWinsCount: Number(squadWinsCount ?? 0) || 0,
      },
      existingAchievements: user.achievements || [],
    });

  const resolvedTodayStr = todayStr || localChallengeDate(0);
  let progression = null;
  try {
    progression = await buildUserProgression(userId, resolvedTodayStr);
  } catch (err) {
    console.warn('[userController.buildUserProfilePayload] progression skipped:', err);
  }

  const effectiveLevel = progression?.level ?? user.level ?? 1;
  const resolvedPlanTier = normalizePlanTier((user as { planTier?: string | null }).planTier);
  const unlockedAchievementCodes = updatedAchievements
    .filter((a) => a.unlocked)
    .map((a) => a.code);
  const unlockedAchievementTitles = new Set(
    updatedAchievements.filter((a) => a.unlocked).map((a) => a.title)
  );
  const unlockedCosmetics = computeUnlockedCosmetics(
    effectiveLevel,
    unlockedAchievementCodes
  );

  let ownedCosmeticIds = new Set<string>();
  try {
    if (typeof prisma.userCosmetic?.findMany === 'function') {
      const ownedRows = await prisma.userCosmetic.findMany({
        where: { userId },
        select: { cosmeticId: true },
      });
      ownedCosmeticIds = new Set((ownedRows || []).map((r: { cosmeticId: string }) => r.cosmeticId));
    }
  } catch {
    // Fallback seguro en mocks parciales
  }

  const effectiveEquipped = resolveEffectiveCosmetics(
    {
      avatarFrame: user.equippedAvatarFrame ?? 'none',
      cardFinish: user.equippedCardFinish ?? 'matte',
      banner: user.equippedBanner ?? 'none',
      globalTheme: user.equippedTheme ?? null,
      title: user.equippedTitle ?? null,
      profileTheme: (user.equippedProfileTheme as any) ?? 'none',
      profileThemeConfig: normalizeProfileThemeConfig(user.profileThemeConfig),
      pinnedAchievementCodes: Array.isArray(user.pinnedAchievementCodes)
        ? user.pinnedAchievementCodes
        : [],
    },
    {
      level: effectiveLevel,
      planTier: resolvedPlanTier,
      ownedIds: ownedCosmeticIds,
      unlockedAchievementTitles,
      unlockedAchievementCodes: new Set(unlockedAchievementCodes),
    }
  );

  const resolvedCosmeticPoints =
    progression?.cosmeticPoints ?? (user as { cosmeticPoints?: number }).cosmeticPoints ?? 0;

  return {
    user: {
      id: user.id,
      name: user.name,
      avatarUrl: user.avatarUrl,
      bannerUrl: user.bannerUrl,
      profileQuote: user.profileQuote,
      email: user.email,
      registeredAt: user.registeredAt,
      planTier: resolvedPlanTier,
      cosmeticPoints: resolvedCosmeticPoints,
      isGoogleUser: Boolean(user.googleId),
      hasPassword: Boolean(user.passwordHash),
      initialWeight,
      currentWeight,
      targetWeight: user.targetWeight || 0,
      height: user.height || 0,
      weightHistory,
      sideQuests: user.sideQuests.map((quest: any) => ({
        id: quest.id,
        title: quest.title,
        completionCount: quest.completionCount,
        completed: quest.completed,
      })),
    },
    stats: {
      totalChallengesCompleted,
      totalDaysCompleted,
      totalWeightLost,
    },
    achievements: updatedAchievements,
    ...(newlyUnlocked.length > 0 ? { newlyUnlockedAchievements: newlyUnlocked } : {}),
    cosmetics: {
      equipped: effectiveEquipped,
      unlocked: unlockedCosmetics,
      ownedIds: Array.from(ownedCosmeticIds),
      cosmeticPoints: resolvedCosmeticPoints,
    },
    publicProfile: {
      enabled: Boolean(user.isPublicProfile),
      handle: user.publicHandle ?? null,
      showChallenge: user.publicShowChallenge ?? true,
    },
    ...(progression ? { progression } : {}),
  };
}

export const getProfile = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const userId = req.user!.id;
    const tzOffset = await resolveUserTimezoneOffset(
      userId,
      req.query?.timezoneOffset ?? req.headers?.['x-timezone-offset']
    );
    const todayStr = localChallengeDate(tzOffset);
    const payload = await buildUserProfilePayload(userId, todayStr);
    if (!payload) {
      return res.status(404).json({ message: 'User not found' });
    }
    return res.json(payload);
  } catch (error) {
    console.error('[userController.getProfile]', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const updatePlanSchema = z
  .object({
    planTier: z.enum(['basico', 'pro', 'elite']),
  })
  .strict();

export const getUserPlan = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const userId = req.user!.id;
    const planTier = await getUserPlanTier(userId);
    const entitlements = getEntitlements(planTier);
    const aiUsage = await getUserAiDailyUsage(userId, planTier);
    return res.json({ planTier, entitlements, aiUsage });
  } catch (error) {
    console.error('[userController.getUserPlan]', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

export const updateUserPlan = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    if (process.env.NODE_ENV === 'production') {
      return res.status(403).json({ error: 'Plan upgrades require billing verification' });
    }

    const prisma = getCorePrisma();
    const userId = req.user!.id;
    const { planTier } = updatePlanSchema.parse(req.body);

    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        planTier,
        planUpdatedAt: new Date(),
      },
      select: { planTier: true, planUpdatedAt: true },
    });

    invalidateUserPlanTierCache(userId);
    const resolvedTier = normalizePlanTier(updated.planTier);
    const entitlements = getEntitlements(resolvedTier);
    const aiUsage = await getUserAiDailyUsage(userId, resolvedTier);

    return res.json({
      planTier: resolvedTier,
      planUpdatedAt: updated.planUpdatedAt,
      entitlements,
      aiUsage,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Plan inválido', details: error.issues });
    }
    console.error('[userController.updateUserPlan]', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const claimProgressionSchema = z
  .object({
    kind: z.enum(['daily_roll', 'weekly_chest']),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .strict();

export const claimProgressionRewardHandler = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const userId = req.user!.id;
    const parsed = claimProgressionSchema.parse(req.body ?? {});
    const tzOffset = await resolveUserTimezoneOffset(
      userId,
      req.query?.timezoneOffset ?? req.headers?.['x-timezone-offset']
    );
    const serverDateStr = localChallengeDate(tzOffset);
    let todayStr = serverDateStr;
    if (parsed.date) {
      const parsedMs = Date.parse(`${parsed.date}T00:00:00Z`);
      const serverMs = Date.parse(`${serverDateStr}T00:00:00Z`);
      const isCanonicalDate =
        Number.isFinite(parsedMs) &&
        new Date(parsedMs).toISOString().slice(0, 10) === parsed.date;
      const diffDays = isCanonicalDate ? Math.abs((parsedMs - serverMs) / 86_400_000) : Infinity;
      if (!isCanonicalDate || diffDays > 1) {
        return res.status(400).json({
          error: 'La fecha del reclamo debe estar dentro de ±1 día calendario respecto a hoy.',
        });
      }
      todayStr = parsed.date;
    }

    const result = await claimProgressionReward(userId, parsed.kind, todayStr);
    return res.json(result);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Datos inválidos', details: error.issues });
    }
    if (error instanceof ProgressionClaimError) {
      return res.status(error.status).json({ error: error.message });
    }
    console.error('[userController.claimProgressionRewardHandler]', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  avatarUrl: safeImageUrlSchema.nullable().optional(),
  bannerUrl: safeImageUrlSchema.nullable().optional(),
  profileQuote: z.string().max(120).nullable().optional(),
  email: z.string().email().optional(),
  age: z.number().int().positive().optional(),
  weight: z.number().positive().optional(),
  targetWeight: z.number().positive().optional(),
  height: z.number().positive().optional(),
}).strict();

export const updateProfile = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const prisma = getCorePrisma();
    const userId = req.user!.id;
    const data = updateProfileSchema.parse(req.body);
    const normalizedEmail = data.email ? data.email.toLowerCase().trim() : undefined;

    if (normalizedEmail) {
      const existing = await prisma.user.findFirst({
        where: { email: normalizedEmail, NOT: { id: userId } },
      });
      if (existing) {
        return res.status(400).json({ error: 'El email ya está en uso.' });
      }
    }

    const user = await prisma.user.update({
      where: { id: userId },
      data: {
        ...(data.name !== undefined && { name: data.name }),
        ...(data.avatarUrl !== undefined && { avatarUrl: data.avatarUrl }),
        ...(data.bannerUrl !== undefined && { bannerUrl: data.bannerUrl }),
        ...(data.profileQuote !== undefined && { profileQuote: data.profileQuote }),
        ...(normalizedEmail !== undefined && { email: normalizedEmail }),
        ...(data.age !== undefined && { age: data.age }),
        ...(data.weight !== undefined && { weight: data.weight }),
        ...(data.targetWeight !== undefined && { targetWeight: data.targetWeight }),
        ...(data.height !== undefined && { height: data.height }),
      },
      select: {
        id: true,
        name: true,
        email: true,
        avatarUrl: true,
        bannerUrl: true,
        profileQuote: true,
        age: true,
        weight: true,
        targetWeight: true,
        height: true,
        registeredAt: true,
        onboardingCompleted: true,
        googleId: true,
        passwordHash: true,
      },
    });

    await notifySquadUpdate(userId, 'profile_updated');

    return res.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        avatarUrl: user.avatarUrl,
        bannerUrl: user.bannerUrl,
        profileQuote: user.profileQuote,
        age: user.age,
        weight: user.weight,
        targetWeight: user.targetWeight,
        height: user.height,
        registeredAt: user.registeredAt,
        onboardingCompleted: user.onboardingCompleted,
        isGoogleUser: Boolean(user.googleId),
        hasPassword: Boolean(user.passwordHash),
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Datos inválidos', details: error.issues });
    }
    console.error('[userController.updateProfile]', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const updatePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Ingresá tu contraseña actual.'),
  newPassword: z
    .string()
    .min(6, 'La nueva contraseña debe tener al menos 6 caracteres.')
    .max(128, 'La nueva contraseña no puede superar los 128 caracteres.'),
}).strict();

export const updatePassword = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const prisma = getCorePrisma();
    const userId = req.user!.id;
    const { currentPassword, newPassword } = updatePasswordSchema.parse(req.body);

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) return res.status(404).json({ error: 'User not found' });

    if (user.googleId || !user.passwordHash) {
      return res
        .status(400)
        .json({ error: 'Las cuentas de Google no permiten cambiar la contraseña.' });
    }

    const isMatch = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isMatch) {
      return res.status(400).json({ error: 'La contraseña actual es incorrecta.' });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash,
        tokenVersion: { increment: 1 },
      },
    });

    return res.json({ message: 'Contraseña actualizada correctamente.' });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        error: error.issues[0]?.message || 'Revisá los datos ingresados.',
      });
    }
    console.error('[userController.updatePassword]', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

export const exportUserData = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const corePrisma = getCorePrisma();
    const healthPrisma = getHealthPrisma();
    const userId = req.user!.id;

    const [
      user,
      healthProfile,
      meals,
      mealRoutines,
      workouts,
      customFoods,
      workoutRoutines,
      trainingPlans,
      customExercises,
      fastingSessions,
      dailySteps,
      hydrationLogs,
    ] = await Promise.all([
      corePrisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          name: true,
          email: true,
          profileQuote: true,
          age: true,
          weight: true,
          targetWeight: true,
          height: true,
          registeredAt: true,
          onboardingCompleted: true,
          totalXp: true,
          level: true,
          challenges: {
            include: {
              customGoalsTemplate: true,
              dailyLogs: { include: { goals: true }, orderBy: { date: 'desc' } },
              periodGoals: true,
            },
          },
          sideQuests: {
            include: {
              runs: { include: { tasks: true }, orderBy: { runNumber: 'desc' } },
            },
          },
          achievements: true,
          xpEvents: { orderBy: { createdAt: 'desc' } },
          cosmetics: { orderBy: { unlockedAt: 'desc' } },
          squadMemberships: {
            include: {
              squad: {
                select: {
                  id: true,
                  name: true,
                  status: true,
                  maxMembers: true,
                  createdAt: true,
                },
              },
            },
            orderBy: { joinedAt: 'desc' },
          },
        },
      }),
      healthPrisma.userHealthProfile.findUnique({
        where: { userId },
        select: {
          id: true,
          userId: true,
          dailyCalorieGoal: true,
          proteinGoalG: true,
          carbGoalG: true,
          fatGoalG: true,
          dailyStepGoal: true,
          dailyWaterGoalMl: true,
          weightKg: true,
          heightCm: true,
          stravaAthleteId: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      healthPrisma.mealEntry.findMany({
        where: { userId },
        include: { foodItems: true },
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      }),
      healthPrisma.mealRoutine.findMany({
        where: { userId },
        include: { items: { orderBy: { order: 'asc' } } },
        orderBy: { updatedAt: 'desc' },
      }),
      healthPrisma.workoutEntry.findMany({
        where: { userId },
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
        include: {
          exercises: {
            orderBy: { order: 'asc' },
            include: { sets: { orderBy: { setNumber: 'asc' } } },
          },
        },
      }),
      healthPrisma.customFood.findMany({
        where: { userId },
        include: { ingredients: { include: { ingredient: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      healthPrisma.workoutRoutine.findMany({
        where: { userId },
        include: { exercises: { orderBy: { order: 'asc' } } },
        orderBy: { updatedAt: 'desc' },
      }),
      healthPrisma.trainingPlan.findMany({
        where: { userId },
        include: { slots: { orderBy: { order: 'asc' } } },
        orderBy: { updatedAt: 'desc' },
      }),
      healthPrisma.customExercise.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
      }),
      healthPrisma.fastingSession.findMany({
        where: { userId },
        orderBy: { startedAt: 'desc' },
      }),
      healthPrisma.dailySteps.findMany({
        where: { userId },
        orderBy: { date: 'desc' },
      }),
      healthPrisma.hydrationLog.findMany({
        where: { userId },
        orderBy: [{ date: 'desc' }, { loggedAt: 'desc' }],
      }),
    ]);

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.setHeader(
      'Content-Disposition',
      'attachment; filename="75days-mis-datos.json"'
    );
    return res.json({
      exportedAt: new Date().toISOString(),
      schemaVersion: '1.3',
      account: {
        id: user.id,
        name: user.name,
        email: user.email,
        profileQuote: user.profileQuote,
        age: user.age,
        weight: user.weight,
        targetWeight: user.targetWeight,
        height: user.height,
        registeredAt: user.registeredAt,
        onboardingCompleted: user.onboardingCompleted,
      },
      core: {
        challenges: user.challenges,
        sideQuests: user.sideQuests,
        achievements: user.achievements,
        xpEvents: user.xpEvents,
        cosmetics: user.cosmetics,
        squadMemberships: user.squadMemberships,
      },
      health: {
        profile: healthProfile,
        meals,
        mealRoutines,
        workouts,
        customFoods,
        workoutRoutines,
        trainingPlans,
        customExercises,
        fastingSessions,
        dailySteps,
        hydrationLogs,
      },
    });
  } catch (error) {
    console.error('[userController.exportUserData]', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

export const deleteAccount = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const prisma = getCorePrisma();
    const healthPrisma = getHealthPrisma();
    const userId = req.user!.id;

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Purge health DB first so no orphaned meals/workouts/routines/plans/Strava tokens remain
    await healthPrisma.$transaction(async (htx) => {
      await htx.customFoodIngredient.deleteMany({
        where: { customFood: { userId } },
      });
      await htx.customFood.deleteMany({ where: { userId } });
      await htx.mealRoutineItem.deleteMany({
        where: { routine: { userId } },
      });
      await htx.mealRoutine.deleteMany({ where: { userId } });
      await htx.mealEntry.deleteMany({ where: { userId } });
      await htx.workoutSet.deleteMany({
        where: { workoutExercise: { workout: { userId } } },
      });
      await htx.workoutExercise.deleteMany({
        where: { workout: { userId } },
      });
      await htx.workoutEntry.deleteMany({ where: { userId } });
      await htx.trainingPlanSlot.deleteMany({
        where: { plan: { userId } },
      });
      await htx.trainingPlan.deleteMany({ where: { userId } });
      await htx.routineExercise.deleteMany({
        where: { routine: { userId } },
      });
      await htx.workoutRoutine.deleteMany({ where: { userId } });
      await htx.customExercise.deleteMany({ where: { userId } });
      await htx.fastingSession.deleteMany({ where: { userId } });
      await htx.dailySteps.deleteMany({ where: { userId } });
      await htx.hydrationLog.deleteMany({ where: { userId } });
      await htx.userHealthProfile.deleteMany({ where: { userId } });
    });

    await prisma.$transaction(async (tx) => {
      await tx.dailyGoal.deleteMany({
        where: { dailyLog: { challenge: { userId } } },
      });
      await tx.dailyLog.deleteMany({
        where: { challenge: { userId } },
      });
      await tx.periodGoalProgress.deleteMany({
        where: { challenge: { userId } },
      });
      await tx.goalTemplate.deleteMany({
        where: { challenge: { userId } },
      });
      await tx.challenge.deleteMany({
        where: { userId },
      });
      await tx.sideQuest.deleteMany({
        where: { userId },
      });
      await tx.achievement.deleteMany({
        where: { userId },
      });
      await tx.user.delete({
        where: { id: userId },
      });
    });

    return res.json({ message: 'Cuenta eliminada y desvinculada correctamente.' });
  } catch (error) {
    console.error('[userController.deleteAccount]', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const updateTimezoneSchema = z
  .object({
    timezoneOffset: z.number().int().min(-840).max(720),
  })
  .strict();

export const updateTimezone = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const userId = req.user!.id;
    const { timezoneOffset } = updateTimezoneSchema.parse(req.body ?? {});
    const result = await updateUserTimezoneOffset(userId, timezoneOffset);

    if (!result.updated && result.cooldownRemainingMs > 0) {
      return res.status(429).json({
        error: 'Solo podés cambiar tu huso horario una vez cada 24 horas.',
        ...result,
      });
    }

    return res.json({
      ...result,
      serverNow: new Date().toISOString(),
      serverToday: localChallengeDate(result.timezoneOffset),
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'timezoneOffset inválido' });
    }
    console.error('[userController.updateTimezone]', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};
