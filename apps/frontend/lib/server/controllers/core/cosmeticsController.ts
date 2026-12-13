import { z } from 'zod';
import { getCorePrisma } from '../../db';
import { ControllerRequest, ControllerResponse } from '../../http';
import { reportServerError } from '../../logger';
import { normalizePlanTier } from '../../utils/planTier';
import { computeLevelProgress } from '../../../utils/progression';
import {
  canPurchaseCosmetic,
  COSMETICS_CATALOG,
  getCosmeticById,
  isCosmeticUnlocked,
  normalizeProfileThemeConfig,
  resolveEffectiveCosmetics,
  type CosmeticUnlockContext,
  type EquippedCosmeticsState,
} from '../../../utils/cosmeticsCatalog';

class CosmeticsError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

async function loadUserCosmeticContext(prisma: any, userId: string) {
  const [user, ownedRows, achievements] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        totalXp: true,
        cosmeticPoints: true,
        level: true,
        planTier: true,
        equippedAvatarFrame: true,
        equippedCardFinish: true,
        equippedBanner: true,
        equippedTheme: true,
        equippedTitle: true,
        equippedProfileTheme: true,
        profileThemeConfig: true,
        paletteMode: true,
        pinnedAchievementCodes: true,
      },
    }),
    typeof prisma.userCosmetic?.findMany === 'function'
      ? prisma.userCosmetic.findMany({
          where: { userId },
          select: { cosmeticId: true },
        })
      : Promise.resolve([]),
    prisma.achievement.findMany({
      where: { userId, unlocked: true },
      select: { code: true, title: true, icon: true, tier: true, category: true },
    }),
  ]);

  if (!user) {
    throw new CosmeticsError('Usuario no encontrado.', 404);
  }

  const totalXp = user.totalXp ?? 0;
  let cosmeticPoints = user.cosmeticPoints ?? 0;
  const ownedIds = new Set<string>(
    (ownedRows || []).map((row: { cosmeticId: string }) => row.cosmeticId)
  );

  // Backfill único para usuarios existentes con XP previa
  if (cosmeticPoints === 0 && totalXp > 0 && ownedIds.size === 0) {
    cosmeticPoints = totalXp;
    await prisma.user.update({
      where: { id: userId },
      data: { cosmeticPoints: totalXp },
    });
  }

  const level = user.level ?? computeLevelProgress(totalXp).level;
  const planTier = normalizePlanTier(user.planTier);
  const unlockedAchievementTitles = new Set<string>(
    (achievements || []).map((a: { title: string }) => a.title)
  );
  const unlockedAchievementCodes = new Set<string>(
    (achievements || [])
      .map((a: { code?: string | null }) => a.code)
      .filter((c: string | null | undefined): c is string => Boolean(c))
  );

  const ctx: CosmeticUnlockContext = {
    level,
    planTier,
    ownedIds,
    unlockedAchievementTitles,
    unlockedAchievementCodes,
  };

  const equipped: Partial<EquippedCosmeticsState> = {
    avatarFrame: (user.equippedAvatarFrame as any) ?? 'none',
    cardFinish: (user.equippedCardFinish as any) ?? 'matte',
    banner: (user.equippedBanner as any) ?? 'none',
    globalTheme: (user.equippedTheme as any) ?? null,
    title: user.equippedTitle ?? null,
    profileTheme: (user.equippedProfileTheme as any) ?? 'none',
    profileThemeConfig: normalizeProfileThemeConfig(user.profileThemeConfig),
    paletteMode: user.paletteMode === 'theme' ? 'theme' : 'palette',
    pinnedAchievementCodes: Array.isArray(user.pinnedAchievementCodes)
      ? user.pinnedAchievementCodes
      : [],
  };

  const effectiveEquipped = resolveEffectiveCosmetics(equipped, ctx);
  const unlockedIds = COSMETICS_CATALOG.filter((item) =>
    isCosmeticUnlocked(item, ctx)
  ).map((item) => item.id);

  return {
    user,
    totalXp,
    cosmeticPoints,
    level,
    planTier,
    ownedIds,
    unlockedIds,
    unlockedAchievements: achievements || [],
    equipped: effectiveEquipped,
    ctx,
  };
}

export const getUserCosmetics = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const prisma: any = getCorePrisma();
    const userId = req.user!.id;
    const data = await loadUserCosmeticContext(prisma, userId);

    return res.json({
      cosmeticPoints: data.cosmeticPoints,
      totalXp: data.totalXp,
      level: data.level,
      planTier: data.planTier,
      ownedIds: Array.from(data.ownedIds),
      unlockedIds: data.unlockedIds,
      equipped: data.equipped,
      unlockedAchievements: data.unlockedAchievements,
    });
  } catch (error) {
    if (error instanceof CosmeticsError) {
      return res.status(error.status).json({ error: error.message });
    }
    reportServerError(error, {
      source: 'cosmeticsController.getUserCosmetics',
      requestId: req.headers?.['x-request-id'],
      userId: req.user?.id,
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const purchaseSchema = z
  .object({
    cosmeticId: z.string().min(1).max(80),
  })
  .strict();

export const purchaseCosmetic = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const prisma: any = getCorePrisma();
    const userId = req.user!.id;
    const { cosmeticId } = purchaseSchema.parse(req.body);

    const item = getCosmeticById(cosmeticId);
    if (!item) {
      return res.status(404).json({ error: 'Cosmético no encontrado.' });
    }

    await prisma.$transaction(async (tx: any) => {
      const state = await loadUserCosmeticContext(tx, userId);
      const check = canPurchaseCosmetic(item, {
        ...state.ctx,
        cosmeticPoints: state.cosmeticPoints,
      });

      if (!check.ok) {
        throw new CosmeticsError(check.reason || 'No podés comprar este cosmético.', 400);
      }

      if (typeof tx.user.updateMany === 'function') {
        const deducted = await tx.user.updateMany({
          where: { id: userId, cosmeticPoints: { gte: item.price } },
          data: {
            cosmeticPoints: { decrement: item.price },
          },
        });
        if (deducted.count === 0) {
          throw new CosmeticsError('No tenés suficientes puntos.', 400);
        }
      } else {
        await tx.user.update({
          where: { id: userId },
          data: {
            cosmeticPoints: Math.max(0, state.cosmeticPoints - item.price),
          },
        });
      }

      await tx.userCosmetic.create({
        data: {
          userId,
          cosmeticId: item.id,
          source: 'purchase',
        },
      });
    });

    const updated = await loadUserCosmeticContext(prisma, userId);
    return res.json({
      purchasedId: item.id,
      cosmeticPoints: updated.cosmeticPoints,
      totalXp: updated.totalXp,
      level: updated.level,
      planTier: updated.planTier,
      ownedIds: Array.from(updated.ownedIds),
      unlockedIds: updated.unlockedIds,
      equipped: updated.equipped,
      unlockedAchievements: updated.unlockedAchievements,
    });
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Datos inválidos.' });
    }
    if (error instanceof CosmeticsError) {
      return res.status(error.status).json({ error: error.message });
    }
    if (error?.code === 'P2002') {
      return res.status(400).json({ error: 'Ya tenés este cosmético.' });
    }
    reportServerError(error, {
      source: 'cosmeticsController.purchaseCosmetic',
      requestId: req.headers?.['x-request-id'],
      userId: req.user?.id,
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const clampedPercentSchema = z
  .number()
  .finite()
  .transform((val) => Math.max(0, Math.min(100, Math.round(val))));

const profileThemeConfigSchema = z
  .object({
    cardDepth: clampedPercentSchema,
    atmosphere: clampedPercentSchema,
    glow: clampedPercentSchema,
    toneShift: clampedPercentSchema,
    ornaments: z.boolean(),
  })
  .strict();

const equipSchema = z
  .object({
    avatarFrame: z.string().max(80).optional(),
    cardFinish: z.string().max(80).optional(),
    banner: z.string().max(80).nullable().optional(),
    globalTheme: z.string().max(80).nullable().optional(),
    title: z.string().max(80).nullable().optional(),
    profileTheme: z.string().max(80).nullable().optional(),
    profileThemeConfig: profileThemeConfigSchema.nullable().optional(),
    paletteMode: z.enum(['palette', 'theme']).optional(),
    pinnedAchievementCodes: z.array(z.string().max(120)).max(3).optional(),
  })
  .strict();

export const equipCosmetics = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const prisma: any = getCorePrisma();
    const userId = req.user!.id;
    const payload = equipSchema.parse(req.body);

    const state = await loadUserCosmeticContext(prisma, userId);
    const updateData: Record<string, unknown> = {};

    if (payload.avatarFrame !== undefined) {
      const item = getCosmeticById(payload.avatarFrame, 'avatarFrame');
      if (!item || !isCosmeticUnlocked(item, state.ctx)) {
        return res.status(403).json({ error: 'No tenés desbloqueado ese marco de avatar.' });
      }
      updateData.equippedAvatarFrame = item.id;
    }

    if (payload.cardFinish !== undefined) {
      const item = getCosmeticById(payload.cardFinish, 'cardFinish');
      if (!item || !isCosmeticUnlocked(item, state.ctx)) {
        return res.status(403).json({ error: 'No tenés desbloqueado ese acabado.' });
      }
      updateData.equippedCardFinish = item.id;
    }

    if (payload.banner !== undefined) {
      if (payload.banner === null || payload.banner === 'none') {
        updateData.equippedBanner = 'none';
      } else {
        const item = getCosmeticById(payload.banner, 'banner');
        if (!item || !isCosmeticUnlocked(item, state.ctx)) {
          return res.status(403).json({ error: 'No tenés desbloqueada esa portada.' });
        }
        updateData.equippedBanner = item.id;
      }
    }

    if (payload.globalTheme !== undefined) {
      if (payload.globalTheme === null) {
        updateData.equippedTheme = null;
      } else {
        const item =
          getCosmeticById(payload.globalTheme, 'globalTheme') ??
          (payload.globalTheme !== 'none'
            ? getCosmeticById(payload.globalTheme, 'profileTheme')
            : undefined);
        if (!item || !isCosmeticUnlocked(item, state.ctx)) {
          return res.status(403).json({ error: 'No tenés desbloqueado ese tema global.' });
        }
        updateData.equippedTheme = item.id;
      }
    }

    if (payload.title !== undefined) {
      if (payload.title === null) {
        updateData.equippedTitle = null;
      } else {
        const item = getCosmeticById(payload.title, 'title');
        if (!item || !isCosmeticUnlocked(item, state.ctx)) {
          return res.status(403).json({ error: 'No tenés desbloqueado ese título.' });
        }
        updateData.equippedTitle = item.id;
      }
    }

    if (payload.profileTheme !== undefined) {
      if (payload.profileTheme === null || payload.profileTheme === 'none') {
        updateData.equippedProfileTheme = 'none';
        updateData.profileThemeConfig = null;
      } else {
        const item = getCosmeticById(payload.profileTheme, 'profileTheme');
        if (!item || !isCosmeticUnlocked(item, state.ctx)) {
          return res.status(403).json({ error: 'No tenés desbloqueado ese tema de perfil.' });
        }
        updateData.equippedProfileTheme = item.id;
      }
    }

    if (payload.profileThemeConfig !== undefined) {
      if (payload.profileThemeConfig === null) {
        updateData.profileThemeConfig = null;
      } else if (updateData.equippedProfileTheme !== 'none') {
        updateData.profileThemeConfig = payload.profileThemeConfig;
      }
    }

    // Palette policy is independent from the equipped theme: it only decides
    // whether the theme palette paints the whole app (`theme`) or the user's
    // chosen palette does (`palette`).
    if (payload.paletteMode !== undefined) {
      updateData.paletteMode = payload.paletteMode;
    }

    if (payload.pinnedAchievementCodes !== undefined) {
      const codeByTitle = new Map<string, string>();
      for (const a of state.unlockedAchievements as Array<{ code?: string | null; title: string }>) {
        if (a.code) codeByTitle.set(a.title, a.code);
      }
      const normalizedPins: string[] = [];
      for (const rawPin of payload.pinnedAchievementCodes) {
        const isValidCode = state.ctx.unlockedAchievementCodes?.has(rawPin);
        const isValidTitle = state.ctx.unlockedAchievementTitles.has(rawPin);
        if (!isValidCode && !isValidTitle) {
          return res
            .status(403)
            .json({ error: 'Solo podés fijar logros que ya hayas desbloqueado.' });
        }
        normalizedPins.push(isValidCode ? rawPin : codeByTitle.get(rawPin) ?? rawPin);
      }
      updateData.pinnedAchievementCodes = Array.from(new Set(normalizedPins)).slice(0, 3);
    }

    if (Object.keys(updateData).length > 0) {
      await prisma.user.update({
        where: { id: userId },
        data: updateData,
      });
    }

    const updated = await loadUserCosmeticContext(prisma, userId);
    return res.json({
      cosmeticPoints: updated.cosmeticPoints,
      totalXp: updated.totalXp,
      level: updated.level,
      planTier: updated.planTier,
      ownedIds: Array.from(updated.ownedIds),
      unlockedIds: updated.unlockedIds,
      equipped: updated.equipped,
      unlockedAchievements: updated.unlockedAchievements,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Datos inválidos.' });
    }
    if (error instanceof CosmeticsError) {
      return res.status(error.status).json({ error: error.message });
    }
    reportServerError(error, {
      source: 'cosmeticsController.equipCosmetics',
      requestId: req.headers?.['x-request-id'],
      userId: req.user?.id,
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
};
