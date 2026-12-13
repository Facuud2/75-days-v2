import { describe, expect, it } from 'vitest';
import {
  canPurchaseCosmetic,
  COSMETICS_CATALOG,
  getCosmeticById,
  getTitleDisplayLabel,
  isCosmeticUnlocked,
  normalizeProfileThemeConfig,
  resolveEffectiveCosmetics,
} from '@/lib/utils/cosmeticsCatalog';
import { EXCLUSIVE_PALETTES } from '@/store/useThemeStore';

describe('cosmeticsCatalog', () => {
  it('desbloquea los ítems por defecto en cualquier nivel o tier', () => {
    const noneFrame = getCosmeticById('none', 'avatarFrame')!;
    const neonRing = getCosmeticById('neon-ring', 'avatarFrame')!;
    const matte = getCosmeticById('matte', 'cardFinish')!;

    const ctx = {
      level: 1,
      planTier: 'basico' as const,
      ownedIds: new Set<string>(),
      unlockedAchievementTitles: new Set<string>(),
    };

    expect(isCosmeticUnlocked(noneFrame, ctx)).toBe(true);
    expect(isCosmeticUnlocked(neonRing, ctx)).toBe(true);
    expect(isCosmeticUnlocked(matte, ctx)).toBe(true);
  });

  it('respeta los desbloqueos por nivel, logro y propiedad comprada', () => {
    const goldCrest = getCosmeticById('gold-crest', 'avatarFrame')!;
    const laurel75 = getCosmeticById('laurel-75', 'avatarFrame')!;
    const trackSunset = getCosmeticById('track-sunset', 'globalTheme')!;

    const baseCtx = {
      level: 1,
      planTier: 'basico' as const,
      ownedIds: new Set<string>(),
      unlockedAchievementTitles: new Set<string>(),
    };

    expect(isCosmeticUnlocked(goldCrest, baseCtx)).toBe(false);
    expect(isCosmeticUnlocked(goldCrest, { ...baseCtx, level: 5 })).toBe(true);

    expect(isCosmeticUnlocked(laurel75, baseCtx)).toBe(false);
    expect(
      isCosmeticUnlocked(laurel75, {
        ...baseCtx,
        unlockedAchievementTitles: new Set(['Disciplina']),
      })
    ).toBe(true);

    expect(isCosmeticUnlocked(trackSunset, baseCtx)).toBe(false);
    expect(
      isCosmeticUnlocked(trackSunset, {
        ...baseCtx,
        ownedIds: new Set(['track-sunset']),
      })
    ).toBe(true);
  });

  it('aplica la Opción 1 Híbrida para membresías Pro y Elite', () => {
    const proPulse = getCosmeticById('pro-pulse', 'avatarFrame')!;
    const aurora = getCosmeticById('aurora', 'globalTheme')!;
    const eliteCrown = getCosmeticById('elite-crown', 'avatarFrame')!;
    const obsidianGold = getCosmeticById('obsidian-gold', 'globalTheme')!;

    const basicoCtx = {
      level: 20,
      planTier: 'basico' as const,
      ownedIds: new Set<string>(),
      unlockedAchievementTitles: new Set<string>(),
    };
    const proCtx = { ...basicoCtx, planTier: 'pro' as const };
    const eliteCtx = { ...basicoCtx, planTier: 'elite' as const };

    expect(isCosmeticUnlocked(proPulse, basicoCtx)).toBe(false);
    expect(isCosmeticUnlocked(proPulse, proCtx)).toBe(true);
    expect(isCosmeticUnlocked(aurora, proCtx)).toBe(true);
    expect(isCosmeticUnlocked(eliteCrown, proCtx)).toBe(false);
    expect(isCosmeticUnlocked(eliteCrown, eliteCtx)).toBe(true);
    expect(isCosmeticUnlocked(obsidianGold, eliteCtx)).toBe(true);
  });

  it('valida compra con puntos y nivel sin permitir compras duplicadas', () => {
    const trackSunset = getCosmeticById('track-sunset', 'globalTheme')!;

    expect(
      canPurchaseCosmetic(trackSunset, {
        level: 2,
        planTier: 'basico',
        ownedIds: new Set(),
        unlockedAchievementTitles: new Set(),
        cosmeticPoints: 500,
      }).ok
    ).toBe(false);

    expect(
      canPurchaseCosmetic(trackSunset, {
        level: 4,
        planTier: 'basico',
        ownedIds: new Set(),
        unlockedAchievementTitles: new Set(),
        cosmeticPoints: 100,
      }).ok
    ).toBe(false);

    expect(
      canPurchaseCosmetic(trackSunset, {
        level: 4,
        planTier: 'basico',
        ownedIds: new Set(),
        unlockedAchievementTitles: new Set(),
        cosmeticPoints: 260,
      }).ok
    ).toBe(true);

    expect(
      canPurchaseCosmetic(trackSunset, {
        level: 4,
        planTier: 'basico',
        ownedIds: new Set(['track-sunset']),
        unlockedAchievementTitles: new Set(),
        cosmeticPoints: 500,
      }).ok
    ).toBe(false);
  });

  it('degrada visualmente cosméticos exclusivos si el usuario baja de plan en Postgres', () => {
    const effective = resolveEffectiveCosmetics(
      {
        avatarFrame: 'elite-crown',
        cardFinish: 'prismatic',
        banner: 'elite-obsidian',
        globalTheme: 'obsidian-gold',
        title: 'title-elite-vanguard',
        pinnedAchievementCodes: ['Primer Paso', 'NoDesbloqueado'],
      },
      {
        level: 3,
        planTier: 'basico',
        ownedIds: new Set(),
        unlockedAchievementTitles: new Set(['Primer Paso']),
      }
    );

    expect(effective).toEqual({
      avatarFrame: 'none',
      cardFinish: 'matte',
      banner: 'none',
      globalTheme: null,
      title: null,
      pinnedAchievementCodes: ['Primer Paso'],
      profileTheme: 'none',
      profileThemeConfig: null,
      paletteMode: 'palette',
    });
  });

  it('normaliza paletteMode: solo "theme" habilita el modo estricto', () => {
    const ctx = {
      level: 99,
      planTier: 'elite' as const,
      ownedIds: new Set<string>(),
      unlockedAchievementTitles: new Set<string>(),
    };

    const strict = resolveEffectiveCosmetics(
      { paletteMode: 'theme', globalTheme: 'track-sunset' },
      ctx
    );
    expect(strict.paletteMode).toBe('theme');

    const fallback = resolveEffectiveCosmetics(
      { paletteMode: 'garbage' as never },
      ctx
    );
    expect(fallback.paletteMode).toBe('palette');
  });

  it('desbloquea cosméticos por requiredAchievementCode y acepta pines por código o título hasta 3', () => {
    const goldCrest = getCosmeticById('gold-crest', 'avatarFrame')!;
    const conicAura = getCosmeticById('conic-aura', 'avatarFrame')!;
    const obsidianFoil = getCosmeticById('obsidian-foil', 'cardFinish')!;
    const titleInquebrantable = getCosmeticById('title-inquebrantable', 'title')!;

    const ctx = {
      level: 2,
      planTier: 'basico' as const,
      ownedIds: new Set<string>(),
      unlockedAchievementTitles: new Set<string>(['Constancia']),
      unlockedAchievementCodes: new Set<string>([
        'streak_14',
        'challenge_75_hard',
        'workout_minutes_1000',
        'streak_30',
      ]),
    };

    expect(isCosmeticUnlocked(goldCrest, ctx)).toBe(true);
    expect(isCosmeticUnlocked(conicAura, ctx)).toBe(true);
    expect(isCosmeticUnlocked(obsidianFoil, ctx)).toBe(true);
    expect(isCosmeticUnlocked(titleInquebrantable, ctx)).toBe(true);

    const effective = resolveEffectiveCosmetics(
      {
        avatarFrame: 'conic-aura',
        cardFinish: 'obsidian-foil',
        title: 'title-inquebrantable',
        pinnedAchievementCodes: [
          'streak_14',
          'Constancia',
          'streak_30',
          'challenge_75_hard',
          'locked_code',
        ],
      },
      ctx
    );

    expect(effective.avatarFrame).toBe('conic-aura');
    expect(effective.cardFinish).toBe('obsidian-foil');
    expect(effective.title).toBe('title-inquebrantable');
    expect(effective.pinnedAchievementCodes).toEqual([
      'streak_14',
      'Constancia',
      'streak_30',
    ]);
  });

  it('mantiene integridad del catálogo, precios no negativos y sincronía con EXCLUSIVE_PALETTES', () => {
    expect(COSMETICS_CATALOG.length).toBeGreaterThanOrEqual(30);

    const seenByCategory = new Set<string>();
    for (const item of COSMETICS_CATALOG) {
      const key = `${item.category}:${item.id}`;
      expect(seenByCategory.has(key)).toBe(false);
      seenByCategory.add(key);
      expect(item.price).toBeGreaterThanOrEqual(0);
    }

    const globalThemes = COSMETICS_CATALOG.filter((item) => item.category === 'globalTheme');
    for (const theme of globalThemes) {
      expect(EXCLUSIVE_PALETTES[theme.id as keyof typeof EXCLUSIVE_PALETTES]).toBeDefined();
    }
    expect(Object.keys(EXCLUSIVE_PALETTES).sort()).toEqual(
      globalThemes.map((t) => t.id).sort()
    );
  });

  it('resuelve getTitleDisplayLabel y mantiene compatibilidad de challenge_75 (Disciplina 75 y legacy Disciplina)', () => {
    expect(getTitleDisplayLabel('title-constancia')).toBe('Constancia Pura');
    expect(getTitleDisplayLabel('Título Libre')).toBe('Título Libre');
    expect(getTitleDisplayLabel(null)).toBeNull();
    expect(getTitleDisplayLabel(undefined)).toBeNull();

    const laurel = getCosmeticById('laurel-75', 'avatarFrame')!;
    const leyenda = getCosmeticById('title-leyenda', 'title')!;

    expect(laurel.requiredAchievementTitle).toBe('Disciplina 75');
    expect(leyenda.requiredAchievementTitle).toBe('Disciplina 75');

    const withNewTitle = {
      level: 1,
      planTier: 'basico' as const,
      ownedIds: new Set<string>(),
      unlockedAchievementTitles: new Set(['Disciplina 75']),
    };
    const withLegacyTitle = {
      level: 1,
      planTier: 'basico' as const,
      ownedIds: new Set<string>(),
      unlockedAchievementTitles: new Set(['Disciplina']),
    };
    const withCode = {
      level: 1,
      planTier: 'basico' as const,
      ownedIds: new Set<string>(),
      unlockedAchievementTitles: new Set<string>(),
      unlockedAchievementCodes: new Set(['challenge_75']),
    };

    expect(isCosmeticUnlocked(laurel, withNewTitle)).toBe(true);
    expect(isCosmeticUnlocked(leyenda, withNewTitle)).toBe(true);
    expect(isCosmeticUnlocked(laurel, withLegacyTitle)).toBe(true);
    expect(isCosmeticUnlocked(leyenda, withLegacyTitle)).toBe(true);
    expect(isCosmeticUnlocked(laurel, withCode)).toBe(true);
    expect(isCosmeticUnlocked(leyenda, withCode)).toBe(true);
  });

  it('valida catálogo profileTheme, desbloqueos y normalización de profileThemeConfig', () => {
    const classic = getCosmeticById('none', 'profileTheme')!;
    const synthwave = getCosmeticById('synthwave-grid', 'profileTheme')!;
    const chromatic = getCosmeticById('chromatic-glitch', 'profileTheme')!;

    expect(classic.isDefault).toBe(true);
    expect(synthwave.price).toBe(550);
    expect(synthwave.requiredLevel).toBe(8);
    expect(chromatic.includedInTier).toBe('elite');

    const ctx = {
      level: 8,
      planTier: 'basico' as const,
      ownedIds: new Set<string>(),
      unlockedAchievementTitles: new Set<string>(),
    };

    expect(isCosmeticUnlocked(classic, ctx)).toBe(true);
    expect(isCosmeticUnlocked(synthwave, ctx)).toBe(false);
    expect(
      canPurchaseCosmetic(synthwave, { ...ctx, cosmeticPoints: 550 }).ok
    ).toBe(true);
    expect(
      isCosmeticUnlocked(chromatic, { ...ctx, planTier: 'elite' })
    ).toBe(true);

    expect(
      normalizeProfileThemeConfig({
        cardDepth: 140,
        atmosphere: -15,
        glow: 68.6,
        toneShift: 50,
        ornaments: false,
      })
    ).toEqual({
      cardDepth: 100,
      atmosphere: 0,
      glow: 69,
      toneShift: 50,
      ornaments: false,
    });

    const effective = resolveEffectiveCosmetics(
      {
        profileTheme: 'synthwave-grid',
        profileThemeConfig: {
          cardDepth: 120,
          atmosphere: 80,
          glow: 70,
          toneShift: 55,
          ornaments: true,
        },
      },
      { ...ctx, ownedIds: new Set(['synthwave-grid']) }
    );
    expect(effective.profileTheme).toBe('synthwave-grid');
    expect(effective.profileThemeConfig).toEqual({
      cardDepth: 100,
      atmosphere: 80,
      glow: 70,
      toneShift: 55,
      ornaments: true,
    });
  });

  it('cada profileTheme usa su propia paleta sin desbloquear temas globales ajenos', () => {
    const trackSunset = getCosmeticById('track-sunset', 'globalTheme')!;
    const obsidianGold = getCosmeticById('obsidian-gold', 'globalTheme')!;
    const cyberPulse = getCosmeticById('cyber-pulse', 'globalTheme')!;

    const ctx = {
      level: 10,
      planTier: 'basico' as const,
      ownedIds: new Set(['vice-sunset', 'obsidian-tribal']),
      unlockedAchievementTitles: new Set<string>(),
      cosmeticPoints: 1000,
    };

    expect(isCosmeticUnlocked(trackSunset, ctx)).toBe(false);
    expect(isCosmeticUnlocked(obsidianGold, ctx)).toBe(false);
    expect(isCosmeticUnlocked(cyberPulse, ctx)).toBe(false);
    expect(canPurchaseCosmetic(trackSunset, ctx).ok).toBe(true);

    const effective = resolveEffectiveCosmetics(
      { profileTheme: 'vice-sunset', globalTheme: 'vice-sunset', paletteMode: 'palette' },
      ctx
    );
    expect(effective.profileTheme).toBe('vice-sunset');
    expect(effective.globalTheme).toBe('vice-sunset');
  });
});
