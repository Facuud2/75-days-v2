import { isTierAtLeast, type PlanTier } from '@/lib/plans/entitlements';
import type { RewardRarity } from './progression';

export type CosmeticCategory =
  | 'avatarFrame'
  | 'globalTheme'
  | 'cardFinish'
  | 'banner'
  | 'title'
  | 'profileTheme';

export type ProfileAvatarFrame =
  | 'none'
  | 'neon-ring'
  | 'ember-pulse'
  | 'gold-crest'
  | 'conic-aura'
  | 'laurel-75'
  | 'pro-pulse'
  | 'elite-crown';

export type ProfileCardFinish =
  | 'matte'
  | 'brushed-gold'
  | 'obsidian-foil'
  | 'prismatic';

export type ExclusiveThemeId =
  | 'track-sunset'
  | 'cyber-pulse'
  | 'aurora'
  | 'obsidian-gold'
  | 'prism-holo';

export type ProfileBannerId =
  | 'none'
  | 'topo-mesh'
  | 'heat-wave'
  | 'pro-wave'
  | 'elite-obsidian';

export type ProfileThemeId =
  | 'none'
  | 'synthwave-grid'
  | 'obsidian-tribal'
  | 'neotokyo-kitsune'
  | 'candlelit-occult'
  | 'vice-sunset'
  | 'chromatic-glitch';

export type ProfileThemePaletteId = Exclude<ProfileThemeId, 'none'>;

export type EquippedGlobalPaletteId = ExclusiveThemeId | ProfileThemePaletteId;

/**
 * Precedencia entre la paleta elegida y el tema equipado. Se persiste con el
 * resto de cosméticos para que la elección viaje entre dispositivos.
 */
export type PaletteMode = 'palette' | 'theme';

export interface ProfileThemeConfig {
  cardDepth: number;
  atmosphere: number;
  glow: number;
  toneShift: number;
  ornaments: boolean;
}

function clampThemeValue(val: unknown, fallback = 75): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(0, Math.min(100, Math.round(val)));
}

export function normalizeProfileThemeConfig(raw: unknown): ProfileThemeConfig | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const rec = raw as Record<string, unknown>;
  return {
    cardDepth: clampThemeValue(rec.cardDepth, 75),
    atmosphere: clampThemeValue(rec.atmosphere, 80),
    glow: clampThemeValue(rec.glow, 70),
    toneShift: clampThemeValue(rec.toneShift, 50),
    ornaments: typeof rec.ornaments === 'boolean' ? rec.ornaments : true,
  };
}

export interface EquippedCosmeticsState {
  avatarFrame: ProfileAvatarFrame;
  cardFinish: ProfileCardFinish;
  banner: ProfileBannerId;
  globalTheme: EquippedGlobalPaletteId | null;
  title: string | null;
  pinnedAchievementCodes: string[];
  profileTheme: ProfileThemeId;
  profileThemeConfig: ProfileThemeConfig | null;
  paletteMode: PaletteMode;
}

export interface CosmeticCatalogItem {
  id: string;
  category: CosmeticCategory;
  name: string;
  description: string;
  rarity: RewardRarity;
  /** Precio en cosmeticPoints. 0 si no se compra directamente en tienda. */
  price: number;
  /** Si true, está disponible gratis para todos desde el inicio. */
  isDefault?: boolean;
  /** Nivel mínimo automático que lo desbloquea gratis (sin comprar), o nivel requerido para comprarlo. */
  autoUnlockLevel?: number;
  /** Nivel mínimo para poder comprarlo con puntos. */
  requiredLevel?: number;
  /** Título del logro que lo desbloquea gratis al completarse. */
  requiredAchievementTitle?: string;
  /** Código estable del logro que lo desbloquea gratis al completarse. */
  requiredAchievementCode?: string;
  /** Tier mínimo de membresía requerido para equiparlo/comprarlo. */
  requiredTier?: PlanTier;
  /** Tier de membresía que lo incluye automáticamente gratis mientras esté activo. */
  includedInTier?: PlanTier;
  /** Colores de vista previa (chips/gradientes). */
  previewColors?: string[];
  /** Para títulos: texto visible en el perfil. */
  displayLabel?: string;
}

export interface CosmeticUnlockContext {
  level: number;
  planTier: PlanTier;
  ownedIds: Set<string>;
  unlockedAchievementTitles: Set<string>;
  unlockedAchievementCodes?: Set<string>;
}

export const DEFAULT_EQUIPPED_COSMETICS: EquippedCosmeticsState = {
  avatarFrame: 'none',
  cardFinish: 'matte',
  banner: 'none',
  globalTheme: null,
  title: null,
  pinnedAchievementCodes: [],
  profileTheme: 'none',
  profileThemeConfig: null,
  paletteMode: 'palette',
};

export const COSMETICS_CATALOG: CosmeticCatalogItem[] = [
  // ── Marcos de Avatar ────────────────────────────────────────────────────────
  {
    id: 'none',
    category: 'avatarFrame',
    name: 'Sin marco',
    description: 'Avatar limpio y minimalista.',
    rarity: 'common',
    price: 0,
    isDefault: true,
    previewColors: ['#52525b'],
  },
  {
    id: 'neon-ring',
    category: 'avatarFrame',
    name: 'Anillo Neón',
    description: 'Borde luminoso adaptado a tu paleta activa.',
    rarity: 'common',
    price: 0,
    isDefault: true,
    previewColors: ['#f43f5e', '#fb7185'],
  },
  {
    id: 'ember-pulse',
    category: 'avatarFrame',
    name: 'Pulso Ardiente',
    description: 'Anillo cálido ámbar-carmesí para rachas encendidas.',
    rarity: 'rare',
    price: 120,
    requiredLevel: 3,
    previewColors: ['#f97316', '#ef4444'],
  },
  {
    id: 'gold-crest',
    category: 'avatarFrame',
    name: 'Cresta Dorada',
    description: 'Marco metálico dorado. Gratis en Nivel 5, con racha de 14 días o en tienda.',
    rarity: 'rare',
    price: 220,
    autoUnlockLevel: 5,
    requiredAchievementCode: 'streak_14',
    requiredAchievementTitle: 'Pulso Firme',
    previewColors: ['#fbbf24', '#d97706'],
  },
  {
    id: 'conic-aura',
    category: 'avatarFrame',
    name: 'Aura Cónica',
    description: 'Anillo giratorio de energía continua. Gratis en Nivel 12 o al completar 75 Hard.',
    rarity: 'epic',
    price: 420,
    autoUnlockLevel: 12,
    requiredAchievementCode: 'challenge_75_hard',
    requiredAchievementTitle: 'Veterano Hard',
    previewColors: ['#38bdf8', '#c084fc', '#f43f5e'],
  },
  {
    id: 'laurel-75',
    category: 'avatarFrame',
    name: 'Laurel 75',
    description: 'Exclusivo al completar tu primer desafío de 75 días.',
    rarity: 'legendary',
    price: 0,
    requiredAchievementCode: 'challenge_75',
    requiredAchievementTitle: 'Disciplina 75',
    previewColors: ['#10b981', '#fbbf24'],
  },
  {
    id: 'pro-pulse',
    category: 'avatarFrame',
    name: 'Pulso Pro',
    description: 'Marco exclusivo de membresía Pro con halo cian-violeta.',
    rarity: 'epic',
    price: 0,
    requiredTier: 'pro',
    includedInTier: 'pro',
    previewColors: ['#22d3ee', '#818cf8'],
  },
  {
    id: 'elite-crown',
    category: 'avatarFrame',
    name: 'Corona Elite',
    description: 'Marco exclusivo Elite con destello dorado prismático.',
    rarity: 'legendary',
    price: 0,
    requiredTier: 'elite',
    includedInTier: 'elite',
    previewColors: ['#fde047', '#f59e0b', '#e879f9'],
  },

  // ── Temas Globales Exclusivos ───────────────────────────────────────────────
  {
    id: 'track-sunset',
    category: 'globalTheme',
    name: 'Atardecer de Pista',
    description: 'Tema global terracota y ámbar para toda la app y tarjetas.',
    rarity: 'rare',
    price: 260,
    requiredLevel: 4,
    previewColors: ['#ea580c', '#f59e0b', '#fb7185'],
  },
  {
    id: 'cyber-pulse',
    category: 'globalTheme',
    name: 'Ciber-Pulso',
    description: 'Tema global violeta eléctrico y magenta en superficies grafito.',
    rarity: 'epic',
    price: 380,
    requiredLevel: 7,
    previewColors: ['#a855f7', '#ec4899', '#38bdf8'],
  },
  {
    id: 'aurora',
    category: 'globalTheme',
    name: 'Aurora Boreal',
    description: 'Tema global esmeralda y cian. Incluido en Pro o comprable en Nivel 10.',
    rarity: 'epic',
    price: 520,
    requiredLevel: 10,
    includedInTier: 'pro',
    previewColors: ['#10b981', '#06b6d4', '#34d399'],
  },
  {
    id: 'obsidian-gold',
    category: 'globalTheme',
    name: 'Obsidiana & Oro',
    description: 'Tema global exclusivo Elite con acentos oro cepillado y carbono.',
    rarity: 'legendary',
    price: 0,
    requiredTier: 'elite',
    includedInTier: 'elite',
    previewColors: ['#f59e0b', '#fde047', '#1c1917'],
  },
  {
    id: 'prism-holo',
    category: 'globalTheme',
    name: 'Prisma Holográfico',
    description: 'Tema global iridiscente. Incluido en Elite o comprable en Nivel 15.',
    rarity: 'legendary',
    price: 680,
    requiredLevel: 15,
    includedInTier: 'elite',
    previewColors: ['#38bdf8', '#c084fc', '#f472b6'],
  },

  // ── Acabados de Perfil y Tarjeta Compartible ────────────────────────────────
  {
    id: 'matte',
    category: 'cardFinish',
    name: 'Mate Editorial',
    description: 'Acabado limpio sin brillos adicionales.',
    rarity: 'common',
    price: 0,
    isDefault: true,
    previewColors: ['#27272a', '#3f3f46'],
  },
  {
    id: 'brushed-gold',
    category: 'cardFinish',
    name: 'Oro Cepillado',
    description: 'Borde metálico cálido en tu perfil y tarjetas compartibles.',
    rarity: 'rare',
    price: 240,
    requiredLevel: 6,
    previewColors: ['#fbbf24', '#92400e'],
  },
  {
    id: 'obsidian-foil',
    category: 'cardFinish',
    name: 'Foil Obsidiana',
    description: 'Reflejo metálico oscuro. Gratis en Nivel 8, con 1.000 min entrenados o con plan Pro.',
    rarity: 'epic',
    price: 360,
    autoUnlockLevel: 8,
    requiredAchievementCode: 'workout_minutes_1000',
    requiredAchievementTitle: 'Mil Minutos',
    includedInTier: 'pro',
    previewColors: ['#18181b', '#a1a1aa'],
  },
  {
    id: 'prismatic',
    category: 'cardFinish',
    name: 'Foil Prismático',
    description: 'Borde holográfico multicolor. Gratis en Nivel 15, al completar un reto de 75 días o con plan Elite.',
    rarity: 'legendary',
    price: 580,
    autoUnlockLevel: 15,
    requiredAchievementCode: 'challenge_75',
    requiredAchievementTitle: 'Disciplina 75',
    includedInTier: 'elite',
    previewColors: ['#38bdf8', '#f472b6', '#fde047'],
  },

  // ── Portadas Procedurales ───────────────────────────────────────────────────
  {
    id: 'none',
    category: 'banner',
    name: 'Portada clásica',
    description: 'Usa tu imagen subida o el degradado por defecto.',
    rarity: 'common',
    price: 0,
    isDefault: true,
    previewColors: ['#27272a'],
  },
  {
    id: 'topo-mesh',
    category: 'banner',
    name: 'Malla Topográfica',
    description: 'Curvas de nivel SVG sutiles sobre tu portada.',
    rarity: 'rare',
    price: 150,
    requiredLevel: 2,
    previewColors: ['#3f3f46', '#f43f5e'],
  },
  {
    id: 'heat-wave',
    category: 'banner',
    name: 'Onda Térmica',
    description: 'Gradiente energético con ondas dinámicas.',
    rarity: 'rare',
    price: 230,
    requiredLevel: 5,
    previewColors: ['#f97316', '#be123c'],
  },
  {
    id: 'pro-wave',
    category: 'banner',
    name: 'Onda Pro',
    description: 'Portada procedural exclusiva de membresía Pro.',
    rarity: 'epic',
    price: 0,
    requiredTier: 'pro',
    includedInTier: 'pro',
    previewColors: ['#0ea5e9', '#6366f1'],
  },
  {
    id: 'elite-obsidian',
    category: 'banner',
    name: 'Obsidiana Elite',
    description: 'Portada geométrica dorada exclusiva de membresía Elite.',
    rarity: 'legendary',
    price: 0,
    requiredTier: 'elite',
    includedInTier: 'elite',
    previewColors: ['#1c1917', '#f59e0b'],
  },

  // ── Títulos de Perfil ───────────────────────────────────────────────────────
  {
    id: 'title-disciplina-diaria',
    category: 'title',
    name: 'Disciplina Diaria',
    displayLabel: 'Disciplina Diaria',
    description: 'Para quienes no negocian sus metas de hoy.',
    rarity: 'common',
    price: 100,
    previewColors: ['#f43f5e'],
  },
  {
    id: 'title-constancia',
    category: 'title',
    name: 'Constancia Pura',
    displayLabel: 'Constancia Pura',
    description: 'Desbloqueable con el logro Constancia (racha 7 días) o en tienda.',
    rarity: 'rare',
    price: 180,
    requiredAchievementCode: 'streak_7',
    requiredAchievementTitle: 'Constancia',
    previewColors: ['#f97316'],
  },
  {
    id: 'title-aventurero',
    category: 'title',
    name: 'Aventurero 75',
    displayLabel: 'Aventurero 75',
    description: 'Exclusivo por completar tu primera misión secundaria.',
    rarity: 'rare',
    price: 0,
    requiredAchievementCode: 'side_quest_1',
    requiredAchievementTitle: 'Aventurero',
    previewColors: ['#22c55e'],
  },
  {
    id: 'title-inquebrantable',
    category: 'title',
    name: 'Inquebrantable',
    displayLabel: 'Inquebrantable',
    description: 'Exclusivo al alcanzar una racha de 30 días consecutivos.',
    rarity: 'epic',
    price: 0,
    requiredAchievementCode: 'streak_30',
    requiredAchievementTitle: 'Inquebrantable',
    previewColors: ['#c084fc'],
  },
  {
    id: 'title-atleta-75',
    category: 'title',
    name: 'Atleta 75',
    displayLabel: 'Atleta 75',
    description: 'Exclusivo al acumular 50 entrenamientos registrados.',
    rarity: 'epic',
    price: 0,
    requiredAchievementCode: 'workout_50',
    requiredAchievementTitle: 'Atleta 75',
    previewColors: ['#38bdf8'],
  },
  {
    id: 'title-explorador',
    category: 'title',
    name: 'Explorador',
    displayLabel: 'Explorador',
    description: 'Exclusivo al completar 5 misiones secundarias.',
    rarity: 'epic',
    price: 0,
    requiredAchievementCode: 'side_quest_5',
    requiredAchievementTitle: 'Explorador',
    previewColors: ['#10b981'],
  },
  {
    id: 'title-capitan-squad',
    category: 'title',
    name: 'Capitán de Squad',
    displayLabel: 'Capitán de Squad',
    description: 'Exclusivo al ganar 10 días en tu Squad.',
    rarity: 'epic',
    price: 0,
    requiredAchievementCode: 'squad_win_10',
    requiredAchievementTitle: 'Capitán de Squad',
    previewColors: ['#f59e0b'],
  },
  {
    id: 'title-leyenda',
    category: 'title',
    name: 'Leyenda 75',
    displayLabel: 'Leyenda 75',
    description: 'Gratis en Nivel 20 o al completar el reto de 75 días.',
    rarity: 'legendary',
    price: 0,
    autoUnlockLevel: 20,
    requiredAchievementCode: 'challenge_75',
    requiredAchievementTitle: 'Disciplina 75',
    previewColors: ['#fbbf24'],
  },
  {
    id: 'title-pro-athlete',
    category: 'title',
    name: 'Atleta Pro',
    displayLabel: 'Atleta Pro',
    description: 'Título exclusivo incluido en membresía Pro.',
    rarity: 'epic',
    price: 0,
    requiredTier: 'pro',
    includedInTier: 'pro',
    previewColors: ['#38bdf8'],
  },
  {
    id: 'title-elite-vanguard',
    category: 'title',
    name: 'Vanguardia Elite',
    displayLabel: 'Vanguardia Elite',
    description: 'Título exclusivo incluido en membresía Elite.',
    rarity: 'legendary',
    price: 0,
    requiredTier: 'elite',
    includedInTier: 'elite',
    previewColors: ['#f59e0b'],
  },

  // ── Escenas / Temas de Perfil (Estilo Steam) ───────────────────────────────
  {
    id: 'none',
    category: 'profileTheme',
    name: 'Clásico',
    description: 'Estilo limpio estándar sin escena ni cristal temático.',
    rarity: 'common',
    price: 0,
    isDefault: true,
    previewColors: ['#18181b', '#27272a', '#f43f5e'],
  },
  {
    id: 'vice-sunset',
    category: 'profileTheme',
    name: 'Vice Sunset',
    description: 'Crepúsculo tropical con siluetas de palmeras y cristal violeta halftone.',
    rarity: 'rare',
    price: 460,
    requiredLevel: 6,
    previewColors: ['#ec4899', '#fb923c', '#67e8f9'],
  },
  {
    id: 'synthwave-grid',
    category: 'profileTheme',
    name: 'Synthwave Grid',
    description: 'Horizonte cósmico con cordillera wireframe cian y cristal esmeralda-ciruela.',
    rarity: 'epic',
    price: 550,
    requiredLevel: 8,
    previewColors: ['#d946ef', '#22d3ee', '#10b981'],
  },
  {
    id: 'obsidian-tribal',
    category: 'profileTheme',
    name: 'Obsidian Tribal',
    description: 'Obsidiana negra con alas tribales simétricas y filo carmesí quirúrgico.',
    rarity: 'epic',
    price: 580,
    requiredLevel: 10,
    previewColors: ['#e11d48', '#f4f4f5', '#a1a1aa'],
  },
  {
    id: 'neotokyo-kitsune',
    category: 'profileTheme',
    name: 'Neo-Tokyo Kitsune',
    description: 'Pilares bokeh nocturnos con cristal ahumado y corchetes HUD cian.',
    rarity: 'epic',
    price: 620,
    requiredLevel: 11,
    previewColors: ['#f43f5e', '#22d3ee', '#e879f9'],
  },
  {
    id: 'candlelit-occult',
    category: 'profileTheme',
    name: 'Candlelit Occult',
    description: 'Vacío gótico aterciopelado con crestas hueso y brasa carmesí.',
    rarity: 'legendary',
    price: 740,
    requiredLevel: 14,
    previewColors: ['#991b1b', '#d6cfc2', '#dc2626'],
  },
  {
    id: 'chromatic-glitch',
    category: 'profileTheme',
    name: 'Chromatic Glitch',
    description: 'Niebla monocroma con bandas VHS RGB y cristal grafito con aberración cromática.',
    rarity: 'legendary',
    price: 780,
    requiredLevel: 15,
    includedInTier: 'elite',
    previewColors: ['#22c55e', '#ec4899', '#e4e4e7'],
  },
];

export function getCosmeticById(
  id: string | null | undefined,
  category?: CosmeticCategory
): CosmeticCatalogItem | undefined {
  if (!id) return undefined;
  return COSMETICS_CATALOG.find(
    (item) => item.id === id && (!category || item.category === category)
  );
}

export const PROFILE_THEME_INCLUDED_PALETTE: Record<
  ProfileThemePaletteId,
  ProfileThemePaletteId
> = {
  'synthwave-grid': 'synthwave-grid',
  'obsidian-tribal': 'obsidian-tribal',
  'neotokyo-kitsune': 'neotokyo-kitsune',
  'candlelit-occult': 'candlelit-occult',
  'vice-sunset': 'vice-sunset',
  'chromatic-glitch': 'chromatic-glitch',
};

export function getIncludedGlobalThemeForProfileTheme(
  profileThemeId: string | null | undefined
): ProfileThemePaletteId | null {
  if (!profileThemeId || profileThemeId === 'none') return null;
  return (
    PROFILE_THEME_INCLUDED_PALETTE[profileThemeId as ProfileThemePaletteId] ??
    null
  );
}

export function isCosmeticUnlocked(
  item: CosmeticCatalogItem,
  ctx: CosmeticUnlockContext
): boolean {
  if (item.isDefault) return true;
  if (ctx.ownedIds.has(item.id)) return true;
  if (item.requiredTier && !isTierAtLeast(ctx.planTier, item.requiredTier)) {
    return false;
  }
  if (item.includedInTier && isTierAtLeast(ctx.planTier, item.includedInTier)) {
    return true;
  }
  if (item.autoUnlockLevel !== undefined && ctx.level >= item.autoUnlockLevel) {
    return true;
  }
  if (
    item.requiredAchievementCode &&
    ctx.unlockedAchievementCodes?.has(item.requiredAchievementCode)
  ) {
    return true;
  }
  if (
    item.requiredAchievementTitle &&
    ctx.unlockedAchievementTitles.has(item.requiredAchievementTitle)
  ) {
    return true;
  }
  if (
    item.requiredAchievementCode === 'challenge_75' &&
    ctx.unlockedAchievementTitles.has('Disciplina')
  ) {
    return true;
  }
  return false;
}

export function canPurchaseCosmetic(
  item: CosmeticCatalogItem,
  ctx: CosmeticUnlockContext & { cosmeticPoints: number }
): { ok: boolean; reason?: string } {
  if (item.price <= 0) {
    return { ok: false, reason: 'Este cosmético no se compra con puntos.' };
  }
  if (isCosmeticUnlocked(item, ctx)) {
    return { ok: false, reason: 'Ya tenés este cosmético desbloqueado.' };
  }
  if (item.requiredTier && !isTierAtLeast(ctx.planTier, item.requiredTier)) {
    return { ok: false, reason: `Requiere plan ${item.requiredTier.toUpperCase()}.` };
  }
  if (item.requiredLevel && ctx.level < item.requiredLevel) {
    return { ok: false, reason: `Requiere Nivel ${item.requiredLevel}.` };
  }
  if (ctx.cosmeticPoints < item.price) {
    return {
      ok: false,
      reason: `Necesitás ${item.price} pts (tenés ${ctx.cosmeticPoints}).`,
    };
  }
  return { ok: true };
}

export function resolveEffectiveCosmetics(
  equipped: Partial<EquippedCosmeticsState> | null | undefined,
  ctx: CosmeticUnlockContext
): EquippedCosmeticsState {
  const frameItem = getCosmeticById(equipped?.avatarFrame, 'avatarFrame');
  const finishItem = getCosmeticById(equipped?.cardFinish, 'cardFinish');
  const bannerItem = getCosmeticById(equipped?.banner, 'banner');
  const themeItem =
    getCosmeticById(equipped?.globalTheme, 'globalTheme') ??
    (equipped?.globalTheme && (equipped.globalTheme as string) !== 'none'
      ? getCosmeticById(equipped.globalTheme, 'profileTheme')
      : undefined);
  const titleItem = getCosmeticById(equipped?.title, 'title');
  const profileThemeItem = getCosmeticById(equipped?.profileTheme, 'profileTheme');

  const validFrame =
    frameItem && isCosmeticUnlocked(frameItem, ctx)
      ? (frameItem.id as ProfileAvatarFrame)
      : 'none';

  const validFinish =
    finishItem && isCosmeticUnlocked(finishItem, ctx)
      ? (finishItem.id as ProfileCardFinish)
      : 'matte';

  const validBanner =
    bannerItem && isCosmeticUnlocked(bannerItem, ctx)
      ? (bannerItem.id as ProfileBannerId)
      : 'none';

  const validTheme =
    themeItem && isCosmeticUnlocked(themeItem, ctx)
      ? (themeItem.id as EquippedGlobalPaletteId)
      : null;

  const validTitle =
    titleItem && isCosmeticUnlocked(titleItem, ctx)
      ? titleItem.id
      : null;

  const validProfileTheme =
    profileThemeItem && isCosmeticUnlocked(profileThemeItem, ctx)
      ? (profileThemeItem.id as ProfileThemeId)
      : 'none';

  const validProfileThemeConfig =
    validProfileTheme !== 'none'
      ? normalizeProfileThemeConfig(equipped?.profileThemeConfig)
      : null;

  const validPaletteMode: PaletteMode = equipped?.paletteMode === 'theme' ? 'theme' : 'palette';

  const pinnedAchievementCodes = Array.isArray(equipped?.pinnedAchievementCodes)
    ? Array.from(
        new Set(
          equipped.pinnedAchievementCodes.filter(
            (pin) =>
              ctx.unlockedAchievementCodes?.has(pin) ||
              ctx.unlockedAchievementTitles.has(pin)
          )
        )
      ).slice(0, 3)
    : [];

  return {
    avatarFrame: validFrame,
    cardFinish: validFinish,
    banner: validBanner,
    globalTheme: validTheme,
    title: validTitle,
    pinnedAchievementCodes,
    profileTheme: validProfileTheme,
    profileThemeConfig: validProfileThemeConfig,
    paletteMode: validPaletteMode,
  };
}

export function getTitleDisplayLabel(titleIdOrText: string | null | undefined): string | null {
  if (!titleIdOrText) return null;
  const item = getCosmeticById(titleIdOrText, 'title');
  return item?.displayLabel ?? item?.name ?? titleIdOrText;
}
