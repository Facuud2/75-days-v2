import {
  ACHIEVEMENT_TIER_XP,
  getUnlockedCosmetics,
  type RewardRarity,
} from '../utils/progression';
import type { ProfileAvatarFrame, ProfileCardFinish } from '../utils/shareCardData';

export type AchievementCategory = 'challenge' | 'fitness' | 'health' | 'quests' | 'squad';
export type AchievementTier = 'bronze' | 'silver' | 'gold' | 'platinum';

export type AchievementCosmeticReward =
  | { type: 'avatarFrame'; id: ProfileAvatarFrame; label: string }
  | { type: 'cardFinish'; id: ProfileCardFinish; label: string }
  | { type: 'title'; id: string; label: string };

export interface AchievementDefinition {
  code: string;
  legacyTitle?: string;
  title: string;
  description: string;
  category: AchievementCategory;
  tier: AchievementTier;
  icon: string;
  unit: string;
  total: number;
  xpReward: number;
  rewardCosmetic?: AchievementCosmeticReward;
}

export interface UnlockedCosmeticsSummary {
  avatarFrames: ProfileAvatarFrame[];
  cardFinishes: ProfileCardFinish[];
  titles: Array<{ id: string; label: string }>;
}

export const ACHIEVEMENT_CATALOG: readonly AchievementDefinition[] = [
  // Reto y constancia (challenge)
  {
    code: 'first_day',
    legacyTitle: 'Primer Paso',
    title: 'Primer Paso',
    description: 'Completar tu primer día de reto con todas las metas cumplidas.',
    category: 'challenge',
    tier: 'bronze',
    icon: 'footprints',
    unit: 'días',
    total: 1,
    xpReward: ACHIEVEMENT_TIER_XP.bronze,
  },
  {
    code: 'streak_7',
    legacyTitle: 'Constancia',
    title: 'Constancia',
    description: 'Alcanzar una racha de 7 días consecutivos.',
    category: 'challenge',
    tier: 'silver',
    icon: 'flame',
    unit: 'días',
    total: 7,
    xpReward: ACHIEVEMENT_TIER_XP.silver,
    rewardCosmetic: { type: 'title', id: 'title-constancia', label: 'Constante' },
  },
  {
    code: 'streak_14',
    title: 'Pulso Firme',
    description: 'Sostener una racha de 14 días consecutivos.',
    category: 'challenge',
    tier: 'silver',
    icon: 'flame',
    unit: 'días',
    total: 14,
    xpReward: ACHIEVEMENT_TIER_XP.silver,
    rewardCosmetic: { type: 'avatarFrame', id: 'gold-crest', label: 'Marco Dorado' },
  },
  {
    code: 'streak_30',
    title: 'Inquebrantable',
    description: 'Alcanzar una racha de 30 días consecutivos.',
    category: 'challenge',
    tier: 'gold',
    icon: 'flame',
    unit: 'días',
    total: 30,
    xpReward: ACHIEVEMENT_TIER_XP.gold,
    rewardCosmetic: { type: 'title', id: 'title-inquebrantable', label: 'Inquebrantable' },
  },
  {
    code: 'period_goals_4',
    title: 'Ritmo Sostenido',
    description: 'Cumplir 4 metas periódicas semanales o mensuales.',
    category: 'challenge',
    tier: 'silver',
    icon: 'calendar-check',
    unit: 'metas',
    total: 4,
    xpReward: ACHIEVEMENT_TIER_XP.silver,
  },
  {
    code: 'challenge_75',
    legacyTitle: 'Disciplina',
    title: 'Disciplina 75',
    description: 'Completar un reto completo de 75 días.',
    category: 'challenge',
    tier: 'platinum',
    icon: 'trophy',
    unit: 'retos',
    total: 1,
    xpReward: ACHIEVEMENT_TIER_XP.platinum,
    rewardCosmetic: { type: 'cardFinish', id: 'prismatic', label: 'Acabado Prismático' },
  },
  {
    code: 'challenge_75_hard',
    title: 'Veterano Hard',
    description: 'Completar un reto de 75 días en dificultad Hard.',
    category: 'challenge',
    tier: 'platinum',
    icon: 'crown',
    unit: 'retos',
    total: 1,
    xpReward: ACHIEVEMENT_TIER_XP.platinum,
    rewardCosmetic: { type: 'avatarFrame', id: 'conic-aura', label: 'Aura Cónica' },
  },

  // Entrenamiento (fitness)
  {
    code: 'workout_1',
    title: 'Primera Sesión',
    description: 'Registrar tu primer entrenamiento.',
    category: 'fitness',
    tier: 'bronze',
    icon: 'dumbbell',
    unit: 'sesiones',
    total: 1,
    xpReward: ACHIEVEMENT_TIER_XP.bronze,
  },
  {
    code: 'workout_10',
    title: 'En Movimiento',
    description: 'Acumular 10 entrenamientos registrados.',
    category: 'fitness',
    tier: 'silver',
    icon: 'dumbbell',
    unit: 'sesiones',
    total: 10,
    xpReward: ACHIEVEMENT_TIER_XP.silver,
  },
  {
    code: 'workout_50',
    title: 'Atleta 75',
    description: 'Acumular 50 entrenamientos registrados.',
    category: 'fitness',
    tier: 'gold',
    icon: 'dumbbell',
    unit: 'sesiones',
    total: 50,
    xpReward: ACHIEVEMENT_TIER_XP.gold,
    rewardCosmetic: { type: 'title', id: 'title-atleta-75', label: 'Atleta 75' },
  },
  {
    code: 'workout_minutes_1000',
    title: 'Mil Minutos',
    description: 'Superar 1.000 minutos acumulados de entrenamiento.',
    category: 'fitness',
    tier: 'gold',
    icon: 'timer',
    unit: 'min',
    total: 1000,
    xpReward: ACHIEVEMENT_TIER_XP.gold,
    rewardCosmetic: { type: 'cardFinish', id: 'obsidian-foil', label: 'Foil Obsidiana' },
  },
  {
    code: 'workout_hybrid',
    title: 'Híbrido',
    description: 'Entrenar tanto bajo techo (casa/gimnasio) como al aire libre.',
    category: 'fitness',
    tier: 'bronze',
    icon: 'compass',
    unit: 'entornos',
    total: 2,
    xpReward: ACHIEVEMENT_TIER_XP.bronze,
  },
  {
    code: 'strava_connected',
    title: 'Sincronizado',
    description: 'Conectar Strava o sincronizar tu primera actividad.',
    category: 'fitness',
    tier: 'bronze',
    icon: 'activity',
    unit: 'conexión',
    total: 1,
    xpReward: ACHIEVEMENT_TIER_XP.bronze,
  },

  // Salud y hábitos (health) — inclusivo
  {
    code: 'weight_logs_10',
    legacyTitle: 'Fuerza de Voluntad',
    title: 'Fuerza de Voluntad',
    description: 'Registrar tu peso en 10 días distintos.',
    category: 'health',
    tier: 'silver',
    icon: 'scale',
    unit: 'registros',
    total: 10,
    xpReward: ACHIEVEMENT_TIER_XP.silver,
  },
  {
    code: 'steps_goal_7',
    title: 'Paso Constante',
    description: 'Cumplir tu meta diaria de pasos durante 7 días.',
    category: 'health',
    tier: 'silver',
    icon: 'footprints',
    unit: 'días',
    total: 7,
    xpReward: ACHIEVEMENT_TIER_XP.silver,
  },
  {
    code: 'steps_total_50k',
    title: 'Caminante 50K',
    description: 'Acumular 50.000 pasos registrados.',
    category: 'health',
    tier: 'gold',
    icon: 'footprints',
    unit: 'pasos',
    total: 50000,
    xpReward: ACHIEVEMENT_TIER_XP.gold,
  },
  {
    code: 'fasting_1',
    title: 'Primer Ayuno',
    description: 'Completar tu primera sesión de ayuno.',
    category: 'health',
    tier: 'bronze',
    icon: 'clock',
    unit: 'ayunos',
    total: 1,
    xpReward: ACHIEVEMENT_TIER_XP.bronze,
  },
  {
    code: 'fasting_10',
    title: 'Mente Clara',
    description: 'Completar 10 sesiones de ayuno.',
    category: 'health',
    tier: 'silver',
    icon: 'clock',
    unit: 'ayunos',
    total: 10,
    xpReward: ACHIEVEMENT_TIER_XP.silver,
  },
  {
    code: 'hydration_days_7',
    title: 'Hidratación Real',
    description: 'Registrar tu hidratación durante 7 días distintos.',
    category: 'health',
    tier: 'bronze',
    icon: 'droplet',
    unit: 'días',
    total: 7,
    xpReward: ACHIEVEMENT_TIER_XP.bronze,
  },
  {
    code: 'meals_25',
    title: 'Nutrición Consciente',
    description: 'Registrar 25 comidas en tu diario nutricional.',
    category: 'health',
    tier: 'silver',
    icon: 'utensils',
    unit: 'comidas',
    total: 25,
    xpReward: ACHIEVEMENT_TIER_XP.silver,
  },

  // Misiones secundarias (quests)
  {
    code: 'side_quest_1',
    legacyTitle: 'Aventurero',
    title: 'Aventurero',
    description: 'Completar tu primera misión secundaria.',
    category: 'quests',
    tier: 'bronze',
    icon: 'compass',
    unit: 'misiones',
    total: 1,
    xpReward: ACHIEVEMENT_TIER_XP.bronze,
  },
  {
    code: 'side_quest_5',
    title: 'Explorador',
    description: 'Completar 5 misiones secundarias.',
    category: 'quests',
    tier: 'gold',
    icon: 'medal',
    unit: 'misiones',
    total: 5,
    xpReward: ACHIEVEMENT_TIER_XP.gold,
    rewardCosmetic: { type: 'title', id: 'title-explorador', label: 'Explorador' },
  },

  // Squad y comunidad (squad)
  {
    code: 'squad_member',
    title: 'En Equipo',
    description: 'Crear o unirte a un Squad.',
    category: 'squad',
    tier: 'bronze',
    icon: 'users',
    unit: 'squad',
    total: 1,
    xpReward: ACHIEVEMENT_TIER_XP.bronze,
  },
  {
    code: 'squad_win_1',
    title: 'Primer Podio',
    description: 'Ganar un día en tu Squad.',
    category: 'squad',
    tier: 'silver',
    icon: 'award',
    unit: 'victorias',
    total: 1,
    xpReward: ACHIEVEMENT_TIER_XP.silver,
  },
  {
    code: 'squad_win_10',
    title: 'Capitán de Squad',
    description: 'Ganar 10 días en tu Squad.',
    category: 'squad',
    tier: 'gold',
    icon: 'trophy',
    unit: 'victorias',
    total: 10,
    xpReward: ACHIEVEMENT_TIER_XP.gold,
    rewardCosmetic: { type: 'title', id: 'title-capitan-squad', label: 'Capitán de Squad' },
  },
];

export const ACHIEVEMENT_BY_CODE: ReadonlyMap<string, AchievementDefinition> = new Map(
  ACHIEVEMENT_CATALOG.map((def) => [def.code, def])
);

export function tierToRarity(tier: AchievementTier): RewardRarity {
  switch (tier) {
    case 'bronze':
      return 'common';
    case 'silver':
      return 'rare';
    case 'gold':
      return 'epic';
    case 'platinum':
      return 'legendary';
  }
}

export function tierColorClass(tier: AchievementTier): string {
  switch (tier) {
    case 'bronze':
      return 'bg-amber-500/15 text-amber-500';
    case 'silver':
      return 'bg-sky-500/15 text-sky-400';
    case 'gold':
      return 'bg-purple-500/15 text-purple-400';
    case 'platinum':
      return 'bg-rose-500/15 text-rose-400';
  }
}

export function computeUnlockedCosmetics(
  level: number,
  unlockedAchievementCodes: string[]
): UnlockedCosmeticsSummary {
  const base = getUnlockedCosmetics(level);
  const avatarFrames = new Set<ProfileAvatarFrame>(base.avatarFrames);
  const cardFinishes = new Set<ProfileCardFinish>(base.cardFinishes);
  const titlesMap = new Map<string, string>();

  for (const code of unlockedAchievementCodes) {
    const def = ACHIEVEMENT_BY_CODE.get(code);
    if (!def?.rewardCosmetic) continue;
    const reward = def.rewardCosmetic;
    if (reward.type === 'avatarFrame') {
      avatarFrames.add(reward.id);
    } else if (reward.type === 'cardFinish') {
      cardFinishes.add(reward.id);
    } else if (reward.type === 'title') {
      titlesMap.set(reward.id, reward.label);
    }
  }

  return {
    avatarFrames: Array.from(avatarFrames),
    cardFinishes: Array.from(cardFinishes),
    titles: Array.from(titlesMap.entries()).map(([id, label]) => ({ id, label })),
  };
}
