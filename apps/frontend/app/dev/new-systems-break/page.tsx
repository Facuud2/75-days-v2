'use client';

import React, { Suspense, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import PublicProfileView from '@/components/profile/PublicProfileView';
import ProfileAchievements from '@/components/profile/ProfileAchievements';
import AvatarFrame from '@/components/profile/AvatarFrame';
import ProfileBannerArt from '@/components/profile/ProfileBannerArt';
import HydrationSheet from '@/components/nutrition/HydrationSheet';
import { FeatureGate } from '@/components/plans/FeatureGate';
import { AiQuotaPill } from '@/components/plans/AiQuotaPill';
import { getInitial } from '@/lib/utils/display';
import type { PublicProfilePayload } from '@/lib/server/controllers/core/publicProfileController';
import type { ProfileAchievement } from '@/components/profile/types';
import type { HydrationDaySummary } from '@/lib/api/hydration';
import type { ProfileAvatarFrame, ProfileBannerId } from '@/lib/utils/cosmeticsCatalog';

type DatasetMode = 'demo' | 'worst' | 'empty' | 'one' | 'huge';
type SectionFilter = 'all' | 'public-profile' | 'achievements' | 'hydration' | 'plans' | 'cosmetics';

const MODES: { id: DatasetMode; label: string }[] = [
  { id: 'demo', label: 'Demo' },
  { id: 'worst', label: 'Worst case' },
  { id: 'empty', label: 'Empty' },
  { id: 'one', label: 'One' },
  { id: 'huge', label: 'Huge' },
];

const SECTIONS: { id: SectionFilter; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'public-profile', label: 'Perfil Público' },
  { id: 'achievements', label: 'Logros' },
  { id: 'hydration', label: 'Hidratación' },
  { id: 'plans', label: 'Planes & IA' },
  { id: 'cosmetics', label: 'Cosméticos' },
];

function buildPublicProfileFixture(mode: DatasetMode): PublicProfilePayload {
  if (mode === 'empty') {
    return {
      handle: 'ana',
      name: '',
      avatarUrl: null,
      bannerUrl: null,
      quote: null,
      memberSince: '2026-12-05T00:00:00.000Z',
      level: 1,
      totalXp: 0,
      rankTitle: 'Iniciado',
      progressPercent: 0,
      currentLevelXp: 0,
      nextLevelXp: 100,
      planTier: 'basico',
      cosmetics: {
        avatarFrame: 'none',
        cardFinish: 'matte',
        banner: 'none',
        title: null,
        titleLabel: null,
        pinnedAchievementCodes: [],
        profileTheme: 'none',
        profileThemeConfig: null,
      },
      pinnedAchievements: [],
      achievements: {
        unlockedCount: 0,
        totalCount: 0,
        items: [],
      },
      stats: {
        maxStreak: 0,
        challengesCompleted: 0,
        totalDaysCompleted: 0,
        activeChallenge: null,
      },
    };
  }

  if (mode === 'one') {
    return {
      handle: 'j-1',
      name: 'Jo',
      avatarUrl: null,
      bannerUrl: null,
      quote: 'Un paso a la vez.',
      memberSince: '2026-12-04T12:00:00.000Z',
      level: 1,
      totalXp: 1,
      rankTitle: 'Iniciado',
      progressPercent: 1,
      currentLevelXp: 1,
      nextLevelXp: 100,
      planTier: 'pro',
      cosmetics: {
        avatarFrame: 'neon-ring',
        cardFinish: 'matte',
        banner: 'topo-mesh',
        title: 'disciplined',
        titleLabel: 'Disciplinado',
        pinnedAchievementCodes: ['first-day'],
        profileTheme: 'none',
        profileThemeConfig: null,
      },
      pinnedAchievements: [
        { code: 'first-day', title: 'Primer Día', icon: 'flame', tier: 'bronze' },
      ],
      achievements: {
        unlockedCount: 1,
        totalCount: 1,
        items: [
          {
            id: 'ach-1',
            code: 'first-day',
            category: 'challenge',
            tier: 'bronze',
            xpReward: 50,
            title: 'Primer Día',
            description: 'Completaste tu primer día del reto.',
            icon: 'flame',
            unlockedAt: '2026-12-04T20:00:00.000Z',
          },
        ],
      },
      stats: {
        maxStreak: 1,
        challengesCompleted: 1,
        totalDaysCompleted: 1,
        activeChallenge: {
          difficulty: 'normal',
          currentDay: 1,
          streak: 1,
        },
      },
    };
  }

  if (mode === 'worst') {
    return {
      handle: 'thisisaverylongusernamethat',
      name: 'Aleksandra Wiśniewska-Kowalczyk · Đặng Thị Ngọc Hân',
      avatarUrl: 'https://example.com/nonexistent-avatar-404.png',
      bannerUrl: null,
      quote:
        '<script>alert(1)</script> &amp; **bold** — Senior Product Design Engineer, Platform Infrastructure. ' +
        'Benachrichtigungseinstellungen & Paramètres de confidentialité et de sécurité. ' +
        'نور الهدى عبد الرحمن · 👩🏽‍💻 Priya · 🦊 Fox.',
      memberSince: '1970-01-01T00:00:00.000Z',
      level: 99,
      totalXp: 1284500,
      rankTitle: 'Gran Maestro de Infraestructura Inquebrantable',
      progressPercent: 142,
      currentLevelXp: 1284,
      nextLevelXp: 1000,
      planTier: 'elite',
      cosmetics: {
        avatarFrame: 'elite-crown',
        cardFinish: 'prismatic',
        banner: 'pro-wave',
        title: 'unstoppable',
        titleLabel: 'Benachrichtigungseinstellungen',
        pinnedAchievementCodes: ['a1', 'a2', 'a3', 'a4'],
        profileTheme: 'none',
        profileThemeConfig: null,
      },
      pinnedAchievements: [
        { code: 'a1', title: 'Racha Legendaria de Invierno y Verano Continuos', icon: 'flame', tier: 'platinum' },
        { code: 'a2', title: '<b>XSS</b> &amp; **Markdown**', icon: 'trophy', tier: 'gold' },
        { code: 'a3', title: 'Đặng Thị Ngọc Hân', icon: 'shield', tier: 'silver' },
      ],
      achievements: {
        unlockedCount: 1,
        totalCount: 1284,
        items: [
          {
            id: 'w-1',
            code: 'a1',
            category: 'challenge',
            tier: 'platinum',
            xpReward: 1000000,
            title: 'Senior Product Design Engineer, Platform Infrastructure — Benachrichtigungseinstellungen',
            description: 'Paramètres de confidentialité et de sécurité · <script>alert(1)</script>',
            icon: 'flame',
            unlockedAt: '2025-12-31T23:30:00-08:00',
          },
          {
            id: 'w-2',
            code: 'a2',
            category: 'nutrition',
            tier: 'gold',
            xpReward: 1284,
            title: 'bartholomew.fitzgerald@northwind-industries-holdings.example.com',
            description: 'Line one\nLine two — نور الهدى عبد الرحمن',
            icon: 'trophy',
            unlockedAt: null,
          },
        ],
      },
      stats: {
        maxStreak: 1284,
        challengesCompleted: 1,
        totalDaysCompleted: 1000000,
        activeChallenge: {
          difficulty: 'hardcore-custom-extended',
          currentDay: 1284,
          streak: 1,
        },
      },
    };
  }

  if (mode === 'huge') {
    const items = Array.from({ length: 60 }, (_, idx) => ({
      id: `h-${idx}`,
      code: `ach-${idx}`,
      category: idx % 2 === 0 ? 'challenge' : 'fitness',
      tier: (['bronze', 'silver', 'gold', 'platinum'] as const)[idx % 4],
      xpReward: (idx + 1) * 50,
      title: `Logro #${idx + 1}: Constancia Extendida`,
      description: `Completaste el hito número ${idx + 1} con disciplina sostenida.`,
      icon: 'trophy',
      unlockedAt: '2026-11-20T18:00:00.000Z',
    }));
    return {
      handle: 'constancia-1000',
      name: 'Christopher Alexander Montgomery III',
      avatarUrl: null,
      bannerUrl: null,
      quote: 'Disciplina compuesta día tras día.',
      memberSince: '2024-01-15T10:00:00.000Z',
      level: 42,
      totalXp: 42850,
      rankTitle: 'Centurión',
      progressPercent: 78,
      currentLevelXp: 780,
      nextLevelXp: 1000,
      planTier: 'elite',
      cosmetics: {
        avatarFrame: 'gold-crest',
        cardFinish: 'obsidian-foil',
        banner: 'elite-obsidian',
        title: 'centurion',
        titleLabel: 'Centurión',
        pinnedAchievementCodes: ['ach-0', 'ach-1', 'ach-2'],
        profileTheme: 'none',
        profileThemeConfig: null,
      },
      pinnedAchievements: items.slice(0, 3).map((i) => ({
        code: i.code,
        title: i.title,
        icon: i.icon,
        tier: i.tier,
      })),
      achievements: {
        unlockedCount: 60,
        totalCount: 60,
        items,
      },
      stats: {
        maxStreak: 365,
        challengesCompleted: 5,
        totalDaysCompleted: 412,
        activeChallenge: {
          difficulty: 'hard',
          currentDay: 68,
          streak: 68,
        },
      },
    };
  }

  // demo
  return {
    handle: 'lucia-75',
    name: 'Lucía Fernández',
    avatarUrl: null,
    bannerUrl: null,
    quote: 'Cada mañana cuenta. Enfoque y constancia.',
    memberSince: '2026-08-10T10:00:00.000Z',
    level: 7,
    totalXp: 1450,
    rankTitle: 'Disciplinado',
    progressPercent: 64,
    currentLevelXp: 320,
    nextLevelXp: 500,
    planTier: 'pro',
    cosmetics: {
      avatarFrame: 'neon-ring',
      cardFinish: 'matte',
      banner: 'topo-mesh',
      title: 'constante',
      titleLabel: 'Constante',
      pinnedAchievementCodes: ['streak-7', 'hydration-pro'],
      profileTheme: 'none',
      profileThemeConfig: null,
    },
    pinnedAchievements: [
      { code: 'streak-7', title: 'Semana Perfecta', icon: 'flame', tier: 'silver' },
      { code: 'hydration-pro', title: 'Hidratación Pro', icon: 'droplet', tier: 'bronze' },
    ],
    achievements: {
      unlockedCount: 4,
      totalCount: 12,
      items: [
        {
          id: 'd-1',
          code: 'streak-7',
          category: 'challenge',
          tier: 'silver',
          xpReward: 150,
          title: 'Semana Perfecta',
          description: '7 días seguidos completando todas las metas.',
          icon: 'flame',
          unlockedAt: '2026-12-01T21:00:00.000Z',
        },
        {
          id: 'd-2',
          code: 'hydration-pro',
          category: 'nutrition',
          tier: 'bronze',
          xpReward: 75,
          title: 'Hidratación Pro',
          description: 'Alcanzaste tu meta diaria de agua.',
          icon: 'trophy',
          unlockedAt: '2026-12-02T19:30:00.000Z',
        },
      ],
    },
    stats: {
      maxStreak: 21,
      challengesCompleted: 1,
      totalDaysCompleted: 48,
      activeChallenge: {
        difficulty: 'normal',
        currentDay: 21,
        streak: 21,
      },
    },
  };
}

function buildAchievementsFixture(mode: DatasetMode): ProfileAchievement[] {
  if (mode === 'empty') return [];
  if (mode === 'one') {
    return [
      {
        id: 'one-1',
        code: 'first-day',
        title: 'Primer Día',
        description: 'Falta 1 día para el siguiente hito.',
        unlocked: false,
        unlockedAt: null,
        progress: 0,
        total: 1,
        unit: 'días',
      },
    ];
  }
  if (mode === 'worst') {
    return [
      {
        id: 'w-a1',
        code: 'w-1',
        title: 'Aleksandra Wiśniewska-Kowalczyk — Benachrichtigungseinstellungen',
        description: '<script>alert(1)</script> &amp; **bold** — Paramètres de confidentialité et de sécurité',
        unlocked: true,
        unlockedAt: '2025-12-31T23:30:00-08:00',
        progress: 1284,
        total: 1284,
        unit: 'días',
      },
      {
        id: 'w-a2',
        code: 'w-2',
        title: 'Próximo logro con exactamente 1 unidad restante',
        description: 'Progreso 999 / 1000 para probar pluralización singular.',
        unlocked: false,
        unlockedAt: null,
        progress: 999,
        total: 1000,
        unit: 'días',
      },
      {
        id: 'w-a3',
        code: 'w-3',
        title: '',
        description: 'Logro sin título y progreso > 100%',
        unlocked: false,
        unlockedAt: null,
        progress: 142,
        total: 100,
        unit: 'pasos',
      },
    ];
  }
  if (mode === 'huge') {
    return Array.from({ length: 80 }, (_, idx) => ({
      id: `hg-${idx}`,
      code: `hg-${idx}`,
      title: `Hito de Resistencia #${idx + 1}`,
      description: `Descripción del hito ${idx + 1} para evaluar renderizado masivo.`,
      unlocked: idx < 45,
      unlockedAt: idx < 45 ? '2026-11-15T12:00:00.000Z' : null,
      progress: idx < 45 ? 100 : idx,
      total: 100,
      unit: 'días',
    }));
  }
  return [
    {
      id: 'dm-1',
      code: 'dm-1',
      title: 'Racha de 7 días',
      description: 'Completaste una semana completa.',
      unlocked: true,
      unlockedAt: '2026-12-01T21:00:00.000Z',
      progress: 7,
      total: 7,
      unit: 'días',
    },
    {
      id: 'dm-2',
      code: 'dm-2',
      title: 'Fuerza de Voluntad',
      description: 'Mantené tu racha activa.',
      unlocked: false,
      unlockedAt: null,
      progress: 4,
      total: 10,
      unit: 'días',
    },
  ];
}

function buildHydrationFixture(mode: DatasetMode): HydrationDaySummary {
  const date = '2026-12-05';
  if (mode === 'empty') {
    return { date, totalMl: 0, goalMl: 2500, progressPct: 0, entriesCount: 0, entries: [] };
  }
  if (mode === 'one') {
    return {
      date,
      totalMl: 250,
      goalMl: 2500,
      progressPct: 10,
      entriesCount: 1,
      entries: [
        {
          id: 'h-one-1',
          date,
          amountMl: 250,
          drinkType: 'water',
          loggedAt: '2026-12-05T09:15:00.000Z',
          notes: 'Primer vaso',
        },
      ],
    };
  }
  if (mode === 'worst') {
    const longNote =
      '<script>alert(1)</script> &amp; **bold** · ' +
      'Benachrichtigungseinstellungen Paramètres de confidentialité '.repeat(12);
    return {
      date,
      totalMl: 12840,
      goalMl: 2500,
      progressPct: 142,
      entriesCount: 3,
      entries: [
        {
          id: 'hw-1',
          date,
          amountMl: 5000,
          drinkType: 'electrolyte',
          loggedAt: '2025-12-31T23:30:00-08:00',
          notes: longNote,
        },
        {
          id: 'hw-2',
          date,
          amountMl: 1,
          drinkType: 'unknown-type',
          loggedAt: 'invalid-date',
          notes: 'Line one\nLine two · نور الهدى عبد الرحمن',
        },
        {
          id: 'hw-3',
          date,
          amountMl: 7839,
          drinkType: 'coffee',
          loggedAt: '1970-01-01T00:00:00.000Z',
          notes: null,
        },
      ],
    };
  }
  if (mode === 'huge') {
    const entries = Array.from({ length: 120 }, (_, i) => ({
      id: `hh-${i}`,
      date,
      amountMl: 250,
      drinkType: i % 3 === 0 ? 'mate' : 'water',
      loggedAt: new Date(Date.UTC(2026, 11, 5, 6 + (i % 16), (i * 7) % 60)).toISOString(),
      notes: i % 5 === 0 ? `Registro #${i + 1}` : null,
    }));
    return {
      date,
      totalMl: 30000,
      goalMl: 2500,
      progressPct: 1200,
      entriesCount: entries.length,
      entries,
    };
  }
  return {
    date,
    totalMl: 1500,
    goalMl: 2500,
    progressPct: 60,
    entriesCount: 3,
    entries: [
      { id: 'hd-1', date, amountMl: 500, drinkType: 'water', loggedAt: '2026-12-05T08:00:00.000Z', notes: 'En ayunas' },
      { id: 'hd-2', date, amountMl: 250, drinkType: 'mate', loggedAt: '2026-12-05T10:30:00.000Z', notes: null },
      { id: 'hd-3', date, amountMl: 750, drinkType: 'electrolyte', loggedAt: '2026-12-05T15:15:00.000Z', notes: 'Post entreno' },
    ],
  };
}

function CosmeticAvatarThumb({ name, img }: { name: string; img?: string | null }) {
  const [failed, setFailed] = useState(false);
  if (img && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={img}
        alt={name}
        className="h-full w-full rounded-full object-cover"
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <div className="h-full w-full rounded-full flex items-center justify-center font-bold bg-[var(--surface-inset)] text-[var(--text-primary)]">
      {getInitial(name)}
    </div>
  );
}

function BreakUIContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawMode = searchParams.get('data') as DatasetMode | null;
  const mode: DatasetMode =
    rawMode && MODES.some((m) => m.id === rawMode) ? rawMode : 'demo';

  const [section, setSection] = useState<SectionFilter>('all');
  const [hydrationSheetOpen, setHydrationSheetOpen] = useState(false);

  const profileFixture = useMemo(() => buildPublicProfileFixture(mode), [mode]);
  const achievementsFixture = useMemo(() => buildAchievementsFixture(mode), [mode]);
  const [hydrationSummary, setHydrationSummary] = useState<HydrationDaySummary>(() =>
    buildHydrationFixture(mode)
  );

  React.useEffect(() => {
    setHydrationSummary(buildHydrationFixture(mode));
  }, [mode]);

  const setMode = (next: DatasetMode) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('data', next);
    router.replace(`/dev/new-systems-break?${params.toString()}`, { scroll: false });
  };

  if (process.env.NODE_ENV !== 'development') {
    return (
      <div className="p-8 text-center text-sm text-[var(--text-muted)]">
        Ruta disponible únicamente en entorno de desarrollo.
      </div>
    );
  }

  const cosmeticSamples: Array<{ name: string; frame: ProfileAvatarFrame; banner: ProfileBannerId; img?: string | null }> =
    mode === 'worst'
      ? [
          { name: '🦊 Fox', frame: 'neon-ring', banner: 'pro-wave', img: 'https://example.com/404.png' },
          { name: '👩🏽‍💻 Priya', frame: 'elite-crown', banner: 'heat-wave', img: null },
          { name: 'J', frame: 'gold-crest', banner: 'topo-mesh', img: null },
          { name: 'نور الهدى عبد الرحمن', frame: 'ember-pulse', banner: 'elite-obsidian', img: null },
        ]
      : mode === 'empty'
      ? [{ name: '', frame: 'none', banner: 'none', img: null }]
      : [
          { name: 'Lucía Fernández', frame: 'neon-ring', banner: 'topo-mesh', img: null },
          { name: 'Mateo Ruiz', frame: 'gold-crest', banner: 'heat-wave', img: null },
        ];

  return (
    <div className="min-h-dvh pb-24" style={{ backgroundColor: 'var(--surface-page)' }}>
      {/* Top section filter bar */}
      <div
        className="sticky top-0 z-30 border-b px-4 py-2.5 flex flex-wrap items-center gap-2"
        style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)' }}
      >
        <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mr-2">
          Break-UI · Nuevos Sistemas ({mode})
        </span>
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setSection(s.id)}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
              section === s.id
                ? 'bg-[var(--accent-fill)] text-[var(--accent-on)] border-transparent'
                : 'bg-[var(--surface-inset)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="max-w-5xl mx-auto p-4 space-y-8">
        {(section === 'all' || section === 'cosmetics') && (
          <section className="space-y-3" data-break-section="cosmetics">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-muted)]">
              1. Cosméticos (AvatarFrame + ProfileBannerArt)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {cosmeticSamples.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border overflow-hidden"
                  style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="h-24 w-full">
                    <ProfileBannerArt banner={item.banner} />
                  </div>
                  <div className="p-4 flex items-center gap-3">
                    <AvatarFrame frame={item.frame} size="md">
                      <CosmeticAvatarThumb name={item.name} img={item.img} />
                    </AvatarFrame>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                        {item.name || 'Sin nombre'}
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {item.frame} · {item.banner}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {(section === 'all' || section === 'plans') && (
          <section className="space-y-3" data-break-section="plans">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-muted)]">
              2. Planes & Cuota IA (FeatureGate + AiQuotaPill)
            </h2>
            <div className="flex flex-wrap items-center gap-3">
              <AiQuotaPill />
              <FeatureGate feature="detailedHydration" mode="badge">
                {mode === 'worst'
                  ? 'Benachrichtigungseinstellungen — Hidratación con horarios avanzados'
                  : 'Hidratación con horarios'}
              </FeatureGate>
            </div>
            <FeatureGate feature="intermittentFasting" mode="lock">
              <div
                className="rounded-2xl border p-4"
                style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)' }}
              >
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  {mode === 'worst'
                    ? 'Paramètres de confidentialité et de sécurité — Ayuno Intermitente 16:8'
                    : 'Ayuno Intermitente 16:8'}
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  Contenido bloqueado en vista previa de plan Básico.
                </p>
              </div>
            </FeatureGate>
          </section>
        )}

        {(section === 'all' || section === 'hydration') && (
          <section className="space-y-3" data-break-section="hydration">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-muted)]">
              3. Hidratación Detallada (HydrationSheet)
            </h2>
            <div
              className="rounded-2xl border p-4 flex items-center justify-between gap-3"
              style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  {hydrationSummary.totalMl} ml / {hydrationSummary.goalMl} ml ({hydrationSummary.progressPct}%)
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  {hydrationSummary.entriesCount} registros cargados en fixture
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHydrationSheetOpen(true)}
                className="shrink-0 rounded-xl px-3 py-2 text-xs font-semibold bg-[var(--accent-fill)] text-[var(--accent-on)]"
              >
                Abrir HydrationSheet
              </button>
            </div>
            <HydrationSheet
              open={hydrationSheetOpen}
              onClose={() => setHydrationSheetOpen(false)}
              selectedDate="2026-12-05"
              summary={hydrationSummary}
              onSummaryChange={setHydrationSummary}
            />
          </section>
        )}

        {(section === 'all' || section === 'achievements') && (
          <section
            className="rounded-2xl border p-4 space-y-3"
            style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)' }}
            data-break-section="achievements"
          >
            <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-muted)]">
              4. Progresión y Logros (ProfileAchievements)
            </h2>
            <ProfileAchievements
              achievements={achievementsFixture}
              onOpenAll={() => {}}
            />
          </section>
        )}

        {(section === 'all' || section === 'public-profile') && (
          <section className="space-y-3" data-break-section="public-profile">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-muted)]">
              5. Perfil Público (PublicProfileView)
            </h2>
            <div className="rounded-2xl border overflow-hidden" style={{ borderColor: 'var(--border-subtle)' }}>
              <PublicProfileView profile={profileFixture} />
            </div>
          </section>
        )}
      </div>

      {/* Fixed neutral bottom-center Break-UI toggle */}
      <div
        className="fixed bottom-20 lg:bottom-4 left-1/2 -translate-x-1/2 z-[60] max-w-[calc(100vw-1.5rem)] flex-wrap justify-center rounded-full border border-neutral-300 bg-neutral-100/95 p-1 shadow-lg backdrop-blur-sm flex items-center gap-0.5 font-sans"
        role="group"
        aria-label="Selector de datos de prueba Break-UI"
      >
        {MODES.map((m) => {
          const active = mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap ${
                active
                  ? 'bg-white text-neutral-900 shadow-sm'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              {m.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function NewSystemsBreakPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm">Cargando Break-UI...</div>}>
      <BreakUIContent />
    </Suspense>
  );
}
