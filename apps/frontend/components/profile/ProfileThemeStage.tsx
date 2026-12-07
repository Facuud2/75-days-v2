'use client';

import type { CSSProperties } from 'react';
import { Flame, Sparkles, Trophy } from 'lucide-react';
import { useResolvedAppearance } from '@/hooks/useResolvedAppearance';
import ProfileHeader from '@/components/profile/ProfileHeader';
import ProfileVisualBoard from '@/components/profile/ProfileVisualBoard';
import type {
  ChallengeSummary,
  HealthSummary,
  ProfileAchievement,
} from '@/components/profile/types';
import type { UserProgression } from '@/lib/utils/progression';
import type { EquippedCosmeticsState } from '@/lib/utils/cosmeticsCatalog';
import type {
  ProfileThemeCustomState,
  ProfileThemeDefinition,
} from '@/lib/themes/profileThemeTypes';

export interface ProfileThemeStageProps {
  theme: ProfileThemeDefinition | null;
  custom: ProfileThemeCustomState;
  viewport: 'desktop' | 'mobile';
}

const DEMO_PROGRESSION: UserProgression = {
  totalXp: 4820,
  cosmeticPoints: 1240,
  level: 14,
  currentLevelXp: 420,
  nextLevelXp: 650,
  xpRemaining: 230,
  progressPercent: 65,
  rankTitle: 'Atleta Consistente',
  nextRankTitle: 'Titán 75',
  nextRankLevel: 15,
  unlockedCosmetics: {
    avatarFrames: ['none', 'neon-ring', 'ember-pulse'],
    cardFinishes: ['matte', 'obsidian-foil'],
  },
  xpThisWeek: 540,
  dailyRoll: {
    date: '2026-12-06',
    available: true,
    claimed: false,
    outcome: null,
  },
  weeklyChest: {
    weekKey: '2026-W49',
    daysCompletedThisWeek: 5,
    targetDays: 7,
    maxStreak: 28,
    available: false,
    claimed: false,
    outcome: null,
  },
  recentEvents: [],
};

const DEMO_COSMETICS: EquippedCosmeticsState = {
  avatarFrame: 'none',
  cardFinish: 'matte',
  banner: 'none',
  globalTheme: null,
  title: 'constancia-inquebrantable',
  pinnedAchievementCodes: ['streak_21', 'workouts_25', 'nutrition_14'],
  profileTheme: 'none',
  profileThemeConfig: null,
};

const DEMO_PINNED_ACHIEVEMENTS: Array<{
  code: string;
  title: string;
  tier: string;
}> = [
  { code: 'streak_21', title: 'Racha 21 días', tier: 'gold' },
  { code: 'workouts_25', title: '25 Entrenos', tier: 'silver' },
  { code: 'nutrition_14', title: 'Macros en punto', tier: 'platinum' },
];

const DEMO_CHALLENGE: ChallengeSummary = {
  isActive: true,
  difficulty: 'hard',
  currentDay: 28,
  streak: 28,
  challengesCompleted: 1,
  todayGoals: [
    { id: 'g1', title: 'Entreno 45 min', completed: true },
    { id: 'g2', title: '3.5L de agua', completed: true },
    { id: 'g3', title: '10 páginas lectura', completed: true },
    { id: 'g4', title: 'Macros dentro del objetivo', completed: true },
    { id: 'g5', title: 'Foto de progreso', completed: false },
  ],
  activeQuests: [],
  completedQuestsCount: 4,
};

const DEMO_HEALTH: HealthSummary = {
  currentWeight: 75.2,
  initialWeight: 79.4,
  goalWeight: 74.0,
  weightLost: 4.2,
  toGoal: 1.2,
  bmi: 23.4,
  bmiLabel: 'Saludable',
  weightHistory: [
    { date: '2026-11-08', weight: 79.4 },
    { date: '2026-11-12', weight: 78.6 },
    { date: '2026-11-16', weight: 77.9 },
    { date: '2026-11-20', weight: 77.3 },
    { date: '2026-11-24', weight: 76.8 },
    { date: '2026-11-28', weight: 76.1 },
    { date: '2026-12-02', weight: 75.6 },
    { date: '2026-12-06', weight: 75.2 },
  ],
  nutrition: {
    consumed: 2140,
    dailyGoal: 2350,
    remainingToGoal: 210,
    macros: {
      proteinG: 148,
      carbG: 195,
      fatG: 58,
      goals: {
        proteinG: 160,
        carbG: 220,
        fatG: 65,
      },
    },
    meals: [],
  },
  workouts: [],
  isStravaConnected: true,
  todayWorkoutMinutes: 52,
};

const DEMO_ACHIEVEMENTS: ProfileAchievement[] = [
  {
    id: 'a1',
    code: 'streak_21',
    title: 'Racha 21 días',
    description: 'Completa 21 días seguidos sin fallar.',
    tier: 'gold',
    unlocked: true,
    unlockedAt: '2026-11-29',
    progress: 21,
    total: 21,
  },
  {
    id: 'a2',
    code: 'workouts_25',
    title: '25 Entrenos',
    description: 'Registra 25 sesiones de entrenamiento.',
    tier: 'silver',
    unlocked: true,
    unlockedAt: '2026-12-03',
    progress: 25,
    total: 25,
  },
  {
    id: 'a3',
    code: 'streak_30',
    title: 'Mes de Hierro',
    description: 'Alcanza 30 días consecutivos en el reto.',
    tier: 'platinum',
    unlocked: false,
    unlockedAt: null,
    progress: 28,
    total: 30,
  },
  {
    id: 'a4',
    code: 'nutrition_14',
    title: 'Macros en punto',
    description: 'Cumple tus objetivos calóricos 14 días.',
    tier: 'platinum',
    unlocked: true,
    unlockedAt: '2026-12-01',
    progress: 14,
    total: 14,
  },
];

const NOOP = () => {};

/**
 * Escenario aislado que envuelve ProfileHeader + ProfileVisualBoard con el tema Steam activo.
 * Expone los hooks CSS (.ptheme-stage, .ptheme-sheet, .ptheme-stat-strip, .ptheme-board-card,
 * .ptheme-status-pill, .ptheme-avatar-wrap) para que Pack A y Pack B transformen el perfil.
 */
export default function ProfileThemeStage({
  theme,
  custom,
  viewport,
}: ProfileThemeStageProps) {
  const appearance = useResolvedAppearance();
  const themeVars = theme ? (theme.buildCssVars(custom) as CSSProperties) : undefined;
  const stageClass = theme ? theme.className : 'ptheme-default-flat';
  const isMobile = viewport === 'mobile';

  return (
    <div
      className={`ptheme-stage ${stageClass} relative overflow-hidden rounded-2xl border transition-all duration-300 ${
        isMobile ? 'mx-auto max-w-[390px] px-3 py-5' : 'w-full px-4 py-8 sm:px-8 sm:py-10'
      }`}
      style={{
        backgroundColor: 'var(--surface-page)',
        borderColor: 'var(--border-subtle)',
        ...themeVars,
      }}
    >
      {/* Atmósfera de fondo y ornamentos laterales del tema */}
      {theme ? (
        <div
          className="pointer-events-none absolute inset-0 overflow-hidden"
          aria-hidden="true"
        >
          {theme.renderBackdrop(custom, appearance)}
        </div>
      ) : null}

      {/* Columna principal del perfil */}
      <div
        className={`relative z-10 mx-auto flex flex-col gap-5 ${
          isMobile ? 'max-w-[366px]' : 'max-w-[540px]'
        }`}
      >
        {/* Tira superior de estado en vivo */}
        <div className="ptheme-stat-strip flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="ptheme-status-pill inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold">
              <Flame size={13} strokeWidth={2} aria-hidden="true" />
              Racha 28d
            </span>
            <span className="ptheme-status-pill inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold">
              <Trophy size={13} strokeWidth={2} aria-hidden="true" />
              75 Hard · Día 28/75
            </span>
          </div>
          <span
            className="inline-flex items-center gap-1 text-xs font-medium"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Sparkles size={12} strokeWidth={2} aria-hidden="true" />
            {theme ? theme.name : 'Color Plano'}
          </span>
        </div>

        {/* Cabecera real del perfil + overlay opcional de avatar */}
        <div className="relative">
          <div className="ptheme-avatar-wrap pointer-events-none absolute left-1/2 top-[116px] z-30 h-20 w-20 -translate-x-1/2 rounded-full sm:top-[136px]">
            {theme?.renderAvatarOverlay && custom.ornaments
              ? theme.renderAvatarOverlay(custom, appearance)
              : null}
          </div>

          <ProfileHeader
            name="Facundo D."
            avatarUrl={null}
            bannerUrl={null}
            level={14}
            progression={DEMO_PROGRESSION}
            cosmetics={DEMO_COSMETICS}
            pinnedAchievements={DEMO_PINNED_ACHIEVEMENTS}
            memberSince="marzo 2025"
            quote="La disciplina pesa gramos; el arrepentimiento pesa toneladas."
            tier="pro"
            stats={{
              challengeValue: 'Día 28/75',
              weightValue: '75.2 kg',
              caloriesValue: '2,140',
            }}
            onEdit={NOOP}
            onShare={NOOP}
            onAvatar={NOOP}
            onOpenMembership={NOOP}
            onOpenProgression={NOOP}
            onOpenCustomize={NOOP}
            onStatClick={NOOP}
          />
        </div>

        {/* Tablero visual real 2x2 */}
        <div>
          <ProfileVisualBoard
            challenge={DEMO_CHALLENGE}
            health={DEMO_HEALTH}
            achievements={DEMO_ACHIEVEMENTS}
            onOpenSection={NOOP}
          />
        </div>
      </div>
    </div>
  );
}
