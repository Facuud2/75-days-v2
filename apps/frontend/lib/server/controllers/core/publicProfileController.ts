import { z } from 'zod';
import { getCorePrisma } from '../../db';
import { ControllerRequest, ControllerResponse } from '../../http';
import { reportServerError } from '../../logger';
import { normalizePlanTier } from '../../utils/planTier';
import { computeLevelProgress } from '../../../utils/progression';
import { ACHIEVEMENT_CATALOG } from '../../../constants/achievementsCatalog';
import {
  getTitleDisplayLabel,
  normalizeProfileThemeConfig,
  resolveEffectiveCosmetics,
  type ProfileAvatarFrame,
  type ProfileBannerId,
  type ProfileCardFinish,
  type ProfileThemeConfig,
  type ProfileThemeId,
} from '../../../utils/cosmeticsCatalog';
import {
  normalizePublicHandle,
  validatePublicHandle,
} from '../../../utils/publicHandle';

export interface PublicProfileAchievementItem {
  id: string;
  code: string | null;
  category: string;
  tier: string;
  xpReward: number;
  title: string;
  description: string;
  icon: string;
  unlockedAt: string | null;
}

export interface PublicProfilePayload {
  handle: string;
  name: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
  quote: string | null;
  memberSince: string;
  level: number;
  totalXp: number;
  rankTitle: string;
  progressPercent: number;
  currentLevelXp: number;
  nextLevelXp: number;
  planTier: string;
  cosmetics: {
    avatarFrame: ProfileAvatarFrame;
    cardFinish: ProfileCardFinish;
    banner: ProfileBannerId;
    title: string | null;
    titleLabel: string | null;
    pinnedAchievementCodes: string[];
    profileTheme: ProfileThemeId;
    profileThemeConfig: ProfileThemeConfig | null;
  };
  pinnedAchievements: Array<{
    code?: string | null;
    title: string;
    icon: string;
    tier?: string;
  }>;
  achievements: {
    unlockedCount: number;
    totalCount: number;
    items: PublicProfileAchievementItem[];
  };
  stats: {
    maxStreak: number;
    challengesCompleted: number;
    totalDaysCompleted: number;
    activeChallenge: {
      difficulty: string;
      currentDay: number;
      streak: number;
    } | null;
  };
}

export async function buildPublicProfileByHandle(
  rawHandle: string
): Promise<PublicProfilePayload | null> {
  const handle = normalizePublicHandle(rawHandle);
  if (!handle || !validatePublicHandle(handle).ok) {
    return null;
  }

  const prisma: any = getCorePrisma();
  const user = await prisma.user.findUnique({
    where: { publicHandle: handle },
    select: {
      id: true,
      name: true,
      avatarUrl: true,
      bannerUrl: true,
      profileQuote: true,
      registeredAt: true,
      totalXp: true,
      level: true,
      planTier: true,
      equippedAvatarFrame: true,
      equippedCardFinish: true,
      equippedBanner: true,
      equippedTitle: true,
      equippedProfileTheme: true,
      profileThemeConfig: true,
      pinnedAchievementCodes: true,
      publicHandle: true,
      isPublicProfile: true,
      publicShowChallenge: true,
      achievements: {
        where: { unlocked: true },
        orderBy: { unlockedAt: 'desc' },
        select: {
          id: true,
          code: true,
          category: true,
          tier: true,
          xpReward: true,
          title: true,
          description: true,
          icon: true,
          unlockedAt: true,
        },
      },
      challenges: {
        select: {
          isActive: true,
          difficulty: true,
          currentDay: true,
          streak: true,
          challengesCompleted: true,
          dailyLogs: {
            where: { status: 'success' },
            select: { id: true },
          },
        },
      },
      cosmetics: {
        select: { cosmeticId: true },
      },
    },
  });

  if (!user || !user.isPublicProfile || !user.publicHandle) {
    return null;
  }

  const totalXp = user.totalXp ?? 0;
  const levelProgress = computeLevelProgress(totalXp);
  const planTier = normalizePlanTier(user.planTier);
  const ownedIds = new Set<string>(
    Array.isArray(user.cosmetics)
      ? user.cosmetics.map((c: { cosmeticId: string }) => c.cosmeticId)
      : []
  );

  const unlockedList: PublicProfileAchievementItem[] = (user.achievements || []).map(
    (a: any) => ({
      id: a.id,
      code: a.code ?? null,
      category: a.category ?? 'challenge',
      tier: a.tier ?? 'bronze',
      xpReward: a.xpReward ?? 50,
      title: a.title,
      description: a.description ?? '',
      icon: a.icon ?? 'trophy',
      unlockedAt:
        a.unlockedAt instanceof Date
          ? a.unlockedAt.toISOString()
          : a.unlockedAt
            ? String(a.unlockedAt)
            : null,
    })
  );

  const unlockedAchievementTitles = new Set(unlockedList.map((a) => a.title));
  const unlockedAchievementCodes = new Set(
    unlockedList
      .map((a) => a.code)
      .filter((c): c is string => Boolean(c))
  );

  const effectiveEquipped = resolveEffectiveCosmetics(
    {
      avatarFrame: (user.equippedAvatarFrame as any) ?? 'none',
      cardFinish: (user.equippedCardFinish as any) ?? 'matte',
      banner: (user.equippedBanner as any) ?? 'none',
      globalTheme: null,
      title: user.equippedTitle ?? null,
      profileTheme: (user.equippedProfileTheme as any) ?? 'none',
      profileThemeConfig: normalizeProfileThemeConfig(user.profileThemeConfig),
      pinnedAchievementCodes: Array.isArray(user.pinnedAchievementCodes)
        ? user.pinnedAchievementCodes
        : [],
    },
    {
      level: levelProgress.level,
      planTier,
      ownedIds,
      unlockedAchievementTitles,
      unlockedAchievementCodes,
    }
  );

  const byCode = new Map(
    unlockedList.filter((a) => a.code).map((a) => [a.code as string, a])
  );
  const byTitle = new Map(unlockedList.map((a) => [a.title, a]));
  const pinnedAchievements = effectiveEquipped.pinnedAchievementCodes
    .map((key) => byCode.get(key) ?? byTitle.get(key))
    .filter((a): a is PublicProfileAchievementItem => Boolean(a))
    .slice(0, 3)
    .map((a) => ({
      code: a.code,
      title: a.title,
      icon: a.icon,
      tier: a.tier,
    }));

  let maxStreak = 0;
  let challengesCompleted = 0;
  let totalDaysCompleted = 0;
  let activeChallenge: { difficulty: string; currentDay: number; streak: number } | null =
    null;

  for (const ch of user.challenges || []) {
    if ((ch.streak ?? 0) > maxStreak) maxStreak = ch.streak ?? 0;
    challengesCompleted += ch.challengesCompleted ?? 0;
    totalDaysCompleted += Array.isArray(ch.dailyLogs) ? ch.dailyLogs.length : 0;
    if (ch.isActive) {
      activeChallenge = {
        difficulty: ch.difficulty,
        currentDay: ch.currentDay ?? 1,
        streak: ch.streak ?? 0,
      };
    }
  }

  return {
    handle: user.publicHandle,
    name: user.name,
    avatarUrl: user.avatarUrl ?? null,
    bannerUrl: user.bannerUrl ?? null,
    quote: user.profileQuote ?? null,
    memberSince:
      user.registeredAt instanceof Date
        ? user.registeredAt.toISOString()
        : String(user.registeredAt),
    level: levelProgress.level,
    totalXp: levelProgress.totalXp,
    rankTitle: levelProgress.rankTitle,
    progressPercent: levelProgress.progressPercent,
    currentLevelXp: levelProgress.currentLevelXp,
    nextLevelXp: levelProgress.nextLevelXp,
    planTier,
    cosmetics: {
      avatarFrame: effectiveEquipped.avatarFrame,
      cardFinish: effectiveEquipped.cardFinish,
      banner: effectiveEquipped.banner,
      title: effectiveEquipped.title,
      titleLabel: getTitleDisplayLabel(effectiveEquipped.title),
      pinnedAchievementCodes: effectiveEquipped.pinnedAchievementCodes,
      profileTheme: effectiveEquipped.profileTheme ?? 'none',
      profileThemeConfig: effectiveEquipped.profileThemeConfig ?? null,
    },
    pinnedAchievements,
    achievements: {
      unlockedCount: unlockedList.length,
      totalCount: ACHIEVEMENT_CATALOG.length,
      items: unlockedList,
    },
    stats: {
      maxStreak,
      challengesCompleted,
      totalDaysCompleted,
      activeChallenge: user.publicShowChallenge ? activeChallenge : null,
    },
  };
}

export const getPublicProfileHandler = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const rawHandle = req.params?.handle ?? '';
    const profile = await buildPublicProfileByHandle(rawHandle);
    if (!profile) {
      return res.status(404).json({ error: 'Perfil público no encontrado.' });
    }
    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    return res.json(profile);
  } catch (error) {
    reportServerError(error, {
      source: 'publicProfileController.getPublicProfileHandler',
      requestId: req.headers?.['x-request-id'],
      userId: req.user?.id,
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const updatePublicProfileSchema = z
  .object({
    enabled: z.boolean().optional(),
    handle: z.string().max(40).nullable().optional(),
    showChallenge: z.boolean().optional(),
  })
  .strict();

export const updatePublicProfileSettings = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const prisma: any = getCorePrisma();
    const userId = req.user!.id;
    const body = updatePublicProfileSchema.parse(req.body);

    const currentUser = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        publicHandle: true,
        isPublicProfile: true,
        publicShowChallenge: true,
      },
    });

    if (!currentUser) {
      return res.status(404).json({ error: 'Usuario no encontrado.' });
    }

    let nextHandle: string | null = currentUser.publicHandle ?? null;
    if (body.handle !== undefined) {
      if (body.handle === null || body.handle.trim() === '') {
        nextHandle = null;
      } else {
        const validation = validatePublicHandle(body.handle);
        if (!validation.ok) {
          return res.status(400).json({ error: validation.error });
        }
        const existingOwner = await prisma.user.findUnique({
          where: { publicHandle: validation.handle },
          select: { id: true },
        });
        if (existingOwner && existingOwner.id !== userId) {
          return res
            .status(409)
            .json({ error: 'Ese @handle ya está en uso por otra persona.' });
        }
        nextHandle = validation.handle;
      }
    }

    const nextEnabled =
      body.enabled !== undefined ? body.enabled : Boolean(currentUser.isPublicProfile);

    if (nextEnabled && !nextHandle) {
      return res.status(400).json({
        error: 'Elegí un @handle válido antes de activar tu perfil público.',
      });
    }

    const nextShowChallenge =
      body.showChallenge !== undefined
        ? body.showChallenge
        : currentUser.publicShowChallenge ?? true;

    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        publicHandle: nextHandle,
        isPublicProfile: nextEnabled,
        publicShowChallenge: nextShowChallenge,
      },
      select: {
        isPublicProfile: true,
        publicHandle: true,
        publicShowChallenge: true,
      },
    });

    return res.json({
      publicProfile: {
        enabled: Boolean(updated.isPublicProfile),
        handle: updated.publicHandle ?? null,
        showChallenge: updated.publicShowChallenge ?? true,
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Datos inválidos.' });
    }
    reportServerError(error, {
      source: 'publicProfileController.updatePublicProfileSettings',
      requestId: req.headers?.['x-request-id'],
      userId: req.user?.id,
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
};
