export type ShareThemeMode = 'dark' | 'light';

export interface ShareThemeSpec {
  id: string;
  name: string;
  mode: ShareThemeMode;
  bgBase: string;
  bgGradientTop: string;
  bgGradientBottom: string;
  glowTop: string;
  glowBottom: string;
  cardBg: string;
  cardBgElevated: string;
  cardBorder: string;
  rowBg: string;
  rowCompletedBg: string;
  rowCompletedBorder: string;
  pillBg: string;
  pillBorder: string;
  track: string;
  primary: string;
  primarySoft: string;
  secondary: string;
  secondarySoft: string;
  accent: string;
  accentSoft: string;
  gradient: [string, string];
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  onPrimary: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  info: string;
  gridFuture: string;
  gridPending: string;
  gridFail: string;
  modalBg: string;
  modalToolbarBg: string;
  modalBorder: string;
}

export const SHARE_PALETTE_IDS = [
  'pink-neon',
  'fitness',
  'bamboo-green',
  'track-sunset',
  'cyber-pulse',
  'aurora',
  'obsidian-gold',
  'prism-holo',
  'vice-sunset',
  'synthwave-grid',
  'obsidian-tribal',
  'neotokyo-kitsune',
  'candlelit-occult',
  'chromatic-glitch',
] as const;

export type SharePaletteId = (typeof SHARE_PALETTE_IDS)[number];

const SHARE_PALETTE_SET = new Set<string>(SHARE_PALETTE_IDS);

type ThemeOverrides = Omit<
  ShareThemeSpec,
  | 'id'
  | 'name'
  | 'mode'
  | 'success'
  | 'successSoft'
  | 'warning'
  | 'warningSoft'
  | 'danger'
  | 'dangerSoft'
  | 'info'
  | 'gridFuture'
  | 'gridPending'
  | 'gridFail'
  | 'onPrimary'
  | 'textPrimary'
  | 'textSecondary'
  | 'textMuted'
  | 'rowBg'
  | 'rowCompletedBg'
  | 'rowCompletedBorder'
  | 'track'
  | 'modalBg'
  | 'modalToolbarBg'
  | 'modalBorder'
> &
  Partial<
    Pick<
      ShareThemeSpec,
      | 'success'
      | 'successSoft'
      | 'warning'
      | 'warningSoft'
      | 'danger'
      | 'dangerSoft'
      | 'info'
      | 'gridFuture'
      | 'gridPending'
      | 'gridFail'
      | 'onPrimary'
      | 'textPrimary'
      | 'textSecondary'
      | 'textMuted'
      | 'rowBg'
      | 'rowCompletedBg'
      | 'rowCompletedBorder'
      | 'track'
      | 'modalBg'
      | 'modalToolbarBg'
      | 'modalBorder'
    >
  >;

function buildDarkSpec(id: SharePaletteId, name: string, o: ThemeOverrides): ShareThemeSpec {
  return {
    id,
    name,
    mode: 'dark',
    onPrimary: '#ffffff',
    textPrimary: '#f4f4f5',
    textSecondary: '#d4d4d8',
    textMuted: '#a1a1aa',
    rowBg: 'rgba(255, 255, 255, 0.045)',
    rowCompletedBg: 'rgba(52, 211, 153, 0.11)',
    rowCompletedBorder: 'rgba(52, 211, 153, 0.28)',
    track: 'rgba(255, 255, 255, 0.11)',
    success: '#34d399',
    successSoft: 'rgba(52, 211, 153, 0.16)',
    warning: '#fbbf24',
    warningSoft: 'rgba(251, 191, 36, 0.16)',
    danger: '#f87171',
    dangerSoft: 'rgba(248, 113, 113, 0.16)',
    info: '#38bdf8',
    gridFuture: 'rgba(255, 255, 255, 0.08)',
    gridPending: 'rgba(255, 255, 255, 0.20)',
    gridFail: '#f87171',
    modalBg: '#0c0c10',
    modalToolbarBg: '#14141a',
    modalBorder: 'rgba(255, 255, 255, 0.12)',
    ...o,
  };
}

function buildLightSpec(id: SharePaletteId, name: string, o: ThemeOverrides): ShareThemeSpec {
  return {
    id,
    name,
    mode: 'light',
    onPrimary: '#ffffff',
    textPrimary: '#18181b',
    textSecondary: '#3f3f46',
    textMuted: '#57534e',
    rowBg: 'rgba(24, 24, 27, 0.035)',
    rowCompletedBg: 'rgba(4, 120, 87, 0.09)',
    rowCompletedBorder: 'rgba(4, 120, 87, 0.26)',
    track: '#e3e1db',
    success: '#047857',
    successSoft: 'rgba(4, 120, 87, 0.12)',
    warning: '#b45309',
    warningSoft: 'rgba(180, 83, 9, 0.12)',
    danger: '#b91c1c',
    dangerSoft: 'rgba(185, 28, 28, 0.12)',
    info: '#0369a1',
    gridFuture: 'rgba(24, 24, 27, 0.08)',
    gridPending: 'rgba(24, 24, 27, 0.20)',
    gridFail: '#b91c1c',
    modalBg: '#f6f5f3',
    modalToolbarBg: '#ffffff',
    modalBorder: '#e3e1db',
    ...o,
  };
}

const SHARE_THEME_REGISTRY: Record<SharePaletteId, { dark: ShareThemeSpec; light: ShareThemeSpec }> = {
  'pink-neon': {
    dark: buildDarkSpec('pink-neon', 'Pink Neon', {
      bgBase: '#09090b',
      bgGradientTop: '#160911',
      bgGradientBottom: '#09090b',
      glowTop: 'rgba(244, 63, 94, 0.24)',
      glowBottom: 'rgba(190, 18, 60, 0.14)',
      cardBg: '#121216',
      cardBgElevated: '#1a1a20',
      cardBorder: 'rgba(244, 63, 94, 0.24)',
      pillBg: 'rgba(244, 63, 94, 0.14)',
      pillBorder: 'rgba(244, 63, 94, 0.34)',
      primary: '#f43f5e',
      primarySoft: 'rgba(244, 63, 94, 0.16)',
      secondary: '#be123c',
      secondarySoft: 'rgba(190, 18, 60, 0.18)',
      accent: '#fb7185',
      accentSoft: 'rgba(251, 113, 133, 0.16)',
      gradient: ['#f43f5e', '#fb7185'],
    }),
    light: buildLightSpec('pink-neon', 'Pink Neon', {
      bgBase: '#f6f5f3',
      bgGradientTop: '#fff1f2',
      bgGradientBottom: '#f6f5f3',
      glowTop: 'rgba(225, 29, 72, 0.12)',
      glowBottom: 'rgba(251, 113, 133, 0.10)',
      cardBg: '#ffffff',
      cardBgElevated: '#fafafa',
      cardBorder: '#f0d2da',
      pillBg: 'rgba(225, 29, 72, 0.10)',
      pillBorder: 'rgba(225, 29, 72, 0.26)',
      primary: '#e11d48',
      primarySoft: 'rgba(225, 29, 72, 0.12)',
      secondary: '#be123c',
      secondarySoft: 'rgba(190, 18, 60, 0.12)',
      accent: '#f43f5e',
      accentSoft: 'rgba(244, 63, 94, 0.12)',
      gradient: ['#e11d48', '#fb7185'],
    }),
  },

  fitness: {
    dark: buildDarkSpec('fitness', 'Fitness', {
      bgBase: '#09090b',
      bgGradientTop: '#191006',
      bgGradientBottom: '#09090b',
      glowTop: 'rgba(255, 149, 0, 0.22)',
      glowBottom: 'rgba(52, 199, 89, 0.14)',
      cardBg: '#121215',
      cardBgElevated: '#1a1a1f',
      cardBorder: 'rgba(255, 149, 0, 0.24)',
      pillBg: 'rgba(255, 149, 0, 0.14)',
      pillBorder: 'rgba(255, 149, 0, 0.34)',
      primary: '#ff9500',
      primarySoft: 'rgba(255, 149, 0, 0.16)',
      secondary: '#34c759',
      secondarySoft: 'rgba(52, 199, 89, 0.16)',
      accent: '#30d158',
      accentSoft: 'rgba(48, 209, 88, 0.16)',
      gradient: ['#ff9500', '#34c759'],
      onPrimary: '#18181b',
    }),
    light: buildLightSpec('fitness', 'Fitness', {
      bgBase: '#f6f5f3',
      bgGradientTop: '#fff7ed',
      bgGradientBottom: '#f6f5f3',
      glowTop: 'rgba(242, 124, 0, 0.12)',
      glowBottom: 'rgba(52, 199, 89, 0.10)',
      cardBg: '#ffffff',
      cardBgElevated: '#fafafa',
      cardBorder: '#eed9c4',
      pillBg: 'rgba(217, 95, 0, 0.10)',
      pillBorder: 'rgba(217, 95, 0, 0.26)',
      primary: '#d95f00',
      primarySoft: 'rgba(217, 95, 0, 0.12)',
      secondary: '#15803d',
      secondarySoft: 'rgba(21, 128, 61, 0.12)',
      accent: '#22c55e',
      accentSoft: 'rgba(34, 197, 94, 0.12)',
      gradient: ['#f27c00', '#34c759'],
    }),
  },

  'bamboo-green': {
    dark: buildDarkSpec('bamboo-green', 'Bamboo Green', {
      bgBase: '#080c0a',
      bgGradientTop: '#0b1910',
      bgGradientBottom: '#080c0a',
      glowTop: 'rgba(34, 197, 94, 0.22)',
      glowBottom: 'rgba(21, 128, 61, 0.14)',
      cardBg: '#101613',
      cardBgElevated: '#161f1a',
      cardBorder: 'rgba(34, 197, 94, 0.24)',
      pillBg: 'rgba(34, 197, 94, 0.14)',
      pillBorder: 'rgba(34, 197, 94, 0.34)',
      primary: '#22c55e',
      primarySoft: 'rgba(34, 197, 94, 0.16)',
      secondary: '#15803d',
      secondarySoft: 'rgba(21, 128, 61, 0.18)',
      accent: '#4ade80',
      accentSoft: 'rgba(74, 222, 128, 0.16)',
      gradient: ['#22c55e', '#4ade80'],
      onPrimary: '#052e16',
    }),
    light: buildLightSpec('bamboo-green', 'Bamboo Green', {
      bgBase: '#f4f7f4',
      bgGradientTop: '#f0fdf4',
      bgGradientBottom: '#f4f7f4',
      glowTop: 'rgba(21, 128, 61, 0.11)',
      glowBottom: 'rgba(34, 197, 94, 0.09)',
      cardBg: '#ffffff',
      cardBgElevated: '#f8fbf9',
      cardBorder: '#cfe6d5',
      pillBg: 'rgba(21, 128, 61, 0.10)',
      pillBorder: 'rgba(21, 128, 61, 0.26)',
      primary: '#15803d',
      primarySoft: 'rgba(21, 128, 61, 0.12)',
      secondary: '#166534',
      secondarySoft: 'rgba(22, 101, 52, 0.12)',
      accent: '#22c55e',
      accentSoft: 'rgba(34, 197, 94, 0.12)',
      gradient: ['#15803d', '#22c55e'],
    }),
  },

  'track-sunset': {
    dark: buildDarkSpec('track-sunset', 'Atardecer de Pista', {
      bgBase: '#0b0908',
      bgGradientTop: '#1c0f08',
      bgGradientBottom: '#0b0908',
      glowTop: 'rgba(234, 88, 12, 0.24)',
      glowBottom: 'rgba(245, 158, 11, 0.16)',
      cardBg: '#14100e',
      cardBgElevated: '#1d1613',
      cardBorder: 'rgba(251, 146, 60, 0.26)',
      pillBg: 'rgba(234, 88, 12, 0.16)',
      pillBorder: 'rgba(251, 146, 60, 0.36)',
      primary: '#ea580c',
      primarySoft: 'rgba(234, 88, 12, 0.18)',
      secondary: '#b45309',
      secondarySoft: 'rgba(180, 83, 9, 0.18)',
      accent: '#fb923c',
      accentSoft: 'rgba(251, 146, 60, 0.16)',
      gradient: ['#ea580c', '#f59e0b'],
    }),
    light: buildLightSpec('track-sunset', 'Atardecer de Pista', {
      bgBase: '#faf6f2',
      bgGradientTop: '#fff7ed',
      bgGradientBottom: '#faf6f2',
      glowTop: 'rgba(194, 65, 12, 0.12)',
      glowBottom: 'rgba(245, 158, 11, 0.10)',
      cardBg: '#ffffff',
      cardBgElevated: '#fffbf7',
      cardBorder: '#f0d8c7',
      pillBg: 'rgba(194, 65, 12, 0.10)',
      pillBorder: 'rgba(194, 65, 12, 0.26)',
      primary: '#c2410c',
      primarySoft: 'rgba(194, 65, 12, 0.12)',
      secondary: '#9a3412',
      secondarySoft: 'rgba(154, 52, 18, 0.12)',
      accent: '#ea580c',
      accentSoft: 'rgba(234, 88, 12, 0.12)',
      gradient: ['#c2410c', '#ea580c'],
    }),
  },

  'cyber-pulse': {
    dark: buildDarkSpec('cyber-pulse', 'Ciber-Pulso', {
      bgBase: '#0a0812',
      bgGradientTop: '#170d29',
      bgGradientBottom: '#0a0812',
      glowTop: 'rgba(168, 85, 247, 0.26)',
      glowBottom: 'rgba(236, 72, 153, 0.16)',
      cardBg: '#120f1e',
      cardBgElevated: '#1a152b',
      cardBorder: 'rgba(168, 85, 247, 0.28)',
      pillBg: 'rgba(168, 85, 247, 0.16)',
      pillBorder: 'rgba(232, 121, 249, 0.36)',
      primary: '#a855f7',
      primarySoft: 'rgba(168, 85, 247, 0.18)',
      secondary: '#7e22ce',
      secondarySoft: 'rgba(126, 34, 206, 0.20)',
      accent: '#e879f9',
      accentSoft: 'rgba(232, 121, 249, 0.16)',
      gradient: ['#a855f7', '#ec4899'],
    }),
    light: buildLightSpec('cyber-pulse', 'Ciber-Pulso', {
      bgBase: '#f7f4fb',
      bgGradientTop: '#faf5ff',
      bgGradientBottom: '#f7f4fb',
      glowTop: 'rgba(126, 34, 206, 0.11)',
      glowBottom: 'rgba(219, 39, 119, 0.09)',
      cardBg: '#ffffff',
      cardBgElevated: '#fcf9ff',
      cardBorder: '#e2d4f3',
      pillBg: 'rgba(126, 34, 206, 0.10)',
      pillBorder: 'rgba(126, 34, 206, 0.26)',
      primary: '#7e22ce',
      primarySoft: 'rgba(126, 34, 206, 0.12)',
      secondary: '#9333ea',
      secondarySoft: 'rgba(147, 51, 234, 0.12)',
      accent: '#c026d3',
      accentSoft: 'rgba(192, 38, 211, 0.12)',
      gradient: ['#7e22ce', '#db2777'],
    }),
  },

  aurora: {
    dark: buildDarkSpec('aurora', 'Aurora Boreal', {
      bgBase: '#060d0c',
      bgGradientTop: '#071c19',
      bgGradientBottom: '#060d0c',
      glowTop: 'rgba(16, 185, 129, 0.24)',
      glowBottom: 'rgba(6, 182, 212, 0.18)',
      cardBg: '#0c1716',
      cardBgElevated: '#11211f',
      cardBorder: 'rgba(16, 185, 129, 0.26)',
      pillBg: 'rgba(16, 185, 129, 0.15)',
      pillBorder: 'rgba(34, 211, 238, 0.34)',
      primary: '#10b981',
      primarySoft: 'rgba(16, 185, 129, 0.16)',
      secondary: '#047857',
      secondarySoft: 'rgba(4, 120, 87, 0.18)',
      accent: '#22d3ee',
      accentSoft: 'rgba(34, 211, 238, 0.16)',
      gradient: ['#10b981', '#06b6d4'],
      onPrimary: '#052e16',
    }),
    light: buildLightSpec('aurora', 'Aurora Boreal', {
      bgBase: '#f3f8f7',
      bgGradientTop: '#ecfdf5',
      bgGradientBottom: '#f3f8f7',
      glowTop: 'rgba(4, 120, 87, 0.11)',
      glowBottom: 'rgba(8, 145, 178, 0.09)',
      cardBg: '#ffffff',
      cardBgElevated: '#f7fcfb',
      cardBorder: '#cbe7df',
      pillBg: 'rgba(4, 120, 87, 0.10)',
      pillBorder: 'rgba(4, 120, 87, 0.26)',
      primary: '#047857',
      primarySoft: 'rgba(4, 120, 87, 0.12)',
      secondary: '#059669',
      secondarySoft: 'rgba(5, 150, 105, 0.12)',
      accent: '#0891b2',
      accentSoft: 'rgba(8, 145, 178, 0.12)',
      gradient: ['#047857', '#0891b2'],
    }),
  },

  'obsidian-gold': {
    dark: buildDarkSpec('obsidian-gold', 'Obsidiana & Oro', {
      bgBase: '#0b0a09',
      bgGradientTop: '#19140a',
      bgGradientBottom: '#0b0a09',
      glowTop: 'rgba(245, 158, 11, 0.22)',
      glowBottom: 'rgba(253, 224, 71, 0.12)',
      cardBg: '#141210',
      cardBgElevated: '#1d1915',
      cardBorder: 'rgba(245, 158, 11, 0.26)',
      pillBg: 'rgba(245, 158, 11, 0.15)',
      pillBorder: 'rgba(253, 224, 71, 0.34)',
      primary: '#f59e0b',
      primarySoft: 'rgba(245, 158, 11, 0.16)',
      secondary: '#b45309',
      secondarySoft: 'rgba(180, 83, 9, 0.18)',
      accent: '#fde047',
      accentSoft: 'rgba(253, 224, 71, 0.16)',
      gradient: ['#f59e0b', '#fde047'],
      onPrimary: '#18181b',
    }),
    light: buildLightSpec('obsidian-gold', 'Obsidiana & Oro', {
      bgBase: '#f8f6f2',
      bgGradientTop: '#fefce8',
      bgGradientBottom: '#f8f6f2',
      glowTop: 'rgba(180, 83, 9, 0.11)',
      glowBottom: 'rgba(245, 158, 11, 0.10)',
      cardBg: '#ffffff',
      cardBgElevated: '#fdfbf6',
      cardBorder: '#e8dec6',
      pillBg: 'rgba(180, 83, 9, 0.10)',
      pillBorder: 'rgba(180, 83, 9, 0.26)',
      primary: '#b45309',
      primarySoft: 'rgba(180, 83, 9, 0.12)',
      secondary: '#d97706',
      secondarySoft: 'rgba(217, 119, 6, 0.12)',
      accent: '#a16207',
      accentSoft: 'rgba(161, 98, 7, 0.12)',
      gradient: ['#b45309', '#d97706'],
    }),
  },

  'prism-holo': {
    dark: buildDarkSpec('prism-holo', 'Prisma Holográfico', {
      bgBase: '#070b12',
      bgGradientTop: '#0d192b',
      bgGradientBottom: '#130b1c',
      glowTop: 'rgba(56, 189, 248, 0.24)',
      glowBottom: 'rgba(244, 114, 182, 0.18)',
      cardBg: '#0f1420',
      cardBgElevated: '#161d2e',
      cardBorder: 'rgba(56, 189, 248, 0.26)',
      pillBg: 'rgba(56, 189, 248, 0.15)',
      pillBorder: 'rgba(244, 114, 182, 0.34)',
      primary: '#38bdf8',
      primarySoft: 'rgba(56, 189, 248, 0.16)',
      secondary: '#7c3aed',
      secondarySoft: 'rgba(124, 58, 237, 0.18)',
      accent: '#f472b6',
      accentSoft: 'rgba(244, 114, 182, 0.16)',
      gradient: ['#38bdf8', '#f472b6'],
      onPrimary: '#082f49',
    }),
    light: buildLightSpec('prism-holo', 'Prisma Holográfico', {
      bgBase: '#f4f7fb',
      bgGradientTop: '#f0f9ff',
      bgGradientBottom: '#fdf2f8',
      glowTop: 'rgba(3, 105, 161, 0.11)',
      glowBottom: 'rgba(109, 40, 217, 0.09)',
      cardBg: '#ffffff',
      cardBgElevated: '#f9fbff',
      cardBorder: '#d2e1f2',
      pillBg: 'rgba(3, 105, 161, 0.10)',
      pillBorder: 'rgba(109, 40, 217, 0.24)',
      primary: '#0369a1',
      primarySoft: 'rgba(3, 105, 161, 0.12)',
      secondary: '#6d28d9',
      secondarySoft: 'rgba(109, 40, 217, 0.12)',
      accent: '#db2777',
      accentSoft: 'rgba(219, 39, 119, 0.12)',
      gradient: ['#0369a1', '#db2777'],
    }),
  },

  'vice-sunset': {
    dark: buildDarkSpec('vice-sunset', 'Vice Sunset', {
      bgBase: '#14091E',
      bgGradientTop: '#1F0E2E',
      bgGradientBottom: '#14091E',
      glowTop: 'rgba(236, 72, 153, 0.28)',
      glowBottom: 'rgba(251, 146, 60, 0.18)',
      cardBg: '#1F0E2E',
      cardBgElevated: '#241134',
      cardBorder: 'rgba(240, 171, 252, 0.30)',
      rowBg: 'rgba(253, 244, 255, 0.05)',
      pillBg: 'rgba(14, 116, 144, 0.34)',
      pillBorder: 'rgba(103, 232, 249, 0.52)',
      track: 'rgba(240, 171, 252, 0.16)',
      primary: '#EC4899',
      primarySoft: 'rgba(236, 72, 153, 0.18)',
      secondary: '#FB923C',
      secondarySoft: 'rgba(251, 146, 60, 0.18)',
      accent: '#67E8F9',
      accentSoft: 'rgba(103, 232, 249, 0.16)',
      gradient: ['#EC4899', '#FB923C'],
      textPrimary: '#fdf4ff',
      textSecondary: '#f0d9f8',
      textMuted: '#d8b4e8',
      modalBg: '#14091E',
      modalToolbarBg: '#1F0E2E',
      modalBorder: 'rgba(240, 171, 252, 0.26)',
    }),
    light: buildLightSpec('vice-sunset', 'Vice Sunset', {
      bgBase: '#FAF0FC',
      bgGradientTop: '#FFFBFE',
      bgGradientBottom: '#FAF0FC',
      glowTop: 'rgba(190, 24, 93, 0.12)',
      glowBottom: 'rgba(234, 88, 12, 0.10)',
      cardBg: '#FFFBFE',
      cardBgElevated: '#FAF0FC',
      cardBorder: 'rgba(190, 24, 93, 0.22)',
      rowBg: 'rgba(190, 24, 93, 0.045)',
      pillBg: 'rgba(190, 24, 93, 0.10)',
      pillBorder: 'rgba(14, 116, 144, 0.32)',
      track: '#ead9ef',
      primary: '#BE185D',
      primarySoft: 'rgba(190, 24, 93, 0.14)',
      secondary: '#EA580C',
      secondarySoft: 'rgba(234, 88, 12, 0.14)',
      accent: '#0E7490',
      accentSoft: 'rgba(14, 116, 144, 0.14)',
      gradient: ['#BE185D', '#EA580C'],
      textPrimary: '#2a0f2e',
      textSecondary: '#52255b',
      textMuted: '#7c4986',
      modalBg: '#FAF0FC',
      modalToolbarBg: '#FFFBFE',
      modalBorder: '#e9d2ee',
    }),
  },

  'synthwave-grid': {
    dark: buildDarkSpec('synthwave-grid', 'Synthwave Grid', {
      bgBase: '#0f071c',
      bgGradientTop: '#190a2d',
      bgGradientBottom: '#0f071c',
      glowTop: 'rgba(217, 70, 239, 0.26)',
      glowBottom: 'rgba(34, 211, 238, 0.18)',
      cardBg: '#170925',
      cardBgElevated: '#1f0d32',
      cardBorder: 'rgba(34, 211, 238, 0.32)',
      pillBg: 'rgba(15, 7, 28, 0.85)',
      pillBorder: 'rgba(132, 204, 22, 0.42)',
      track: 'rgba(15, 7, 28, 0.85)',
      primary: '#d946ef',
      primarySoft: 'rgba(217, 70, 239, 0.18)',
      secondary: '#22d3ee',
      secondarySoft: 'rgba(34, 211, 238, 0.16)',
      accent: '#10b981',
      accentSoft: 'rgba(16, 185, 129, 0.16)',
      gradient: ['#d946ef', '#22d3ee'],
      textPrimary: '#f8fafc',
      textSecondary: '#e2d9f3',
      textMuted: '#c4b5fd',
      modalBg: '#0f071c',
      modalToolbarBg: '#170925',
      modalBorder: 'rgba(236, 72, 153, 0.30)',
    }),
    light: buildLightSpec('synthwave-grid', 'Synthwave Grid', {
      bgBase: '#f8f3fc',
      bgGradientTop: '#fdf4ff',
      bgGradientBottom: '#f4f8fc',
      glowTop: 'rgba(162, 28, 175, 0.12)',
      glowBottom: 'rgba(14, 116, 144, 0.10)',
      cardBg: '#ffffff',
      cardBgElevated: '#faf5ff',
      cardBorder: '#e2cdf2',
      pillBg: 'rgba(162, 28, 175, 0.10)',
      pillBorder: 'rgba(14, 116, 144, 0.30)',
      primary: '#a21caf',
      primarySoft: 'rgba(162, 28, 175, 0.14)',
      secondary: '#0e7490',
      secondarySoft: 'rgba(14, 116, 144, 0.14)',
      accent: '#047857',
      accentSoft: 'rgba(4, 120, 87, 0.12)',
      gradient: ['#a21caf', '#0e7490'],
    }),
  },

  'obsidian-tribal': {
    dark: buildDarkSpec('obsidian-tribal', 'Obsidian Tribal', {
      bgBase: '#070709',
      bgGradientTop: '#14090c',
      bgGradientBottom: '#070709',
      glowTop: 'rgba(225, 29, 72, 0.22)',
      glowBottom: 'rgba(255, 255, 255, 0.08)',
      cardBg: '#0d0d11',
      cardBgElevated: '#15151a',
      cardBorder: 'rgba(255, 255, 255, 0.16)',
      pillBg: 'rgba(225, 29, 72, 0.14)',
      pillBorder: 'rgba(225, 29, 72, 0.42)',
      primary: '#e11d48',
      primarySoft: 'rgba(225, 29, 72, 0.16)',
      secondary: '#f4f4f5',
      secondarySoft: 'rgba(244, 244, 245, 0.12)',
      accent: '#fb7185',
      accentSoft: 'rgba(251, 113, 133, 0.16)',
      gradient: ['#e11d48', '#fb7185'],
      textPrimary: '#fafafa',
      textSecondary: '#d4d4d8',
      textMuted: '#a1a1aa',
      modalBg: '#070709',
      modalToolbarBg: '#101014',
      modalBorder: 'rgba(255, 255, 255, 0.14)',
    }),
    light: buildLightSpec('obsidian-tribal', 'Obsidian Tribal', {
      bgBase: '#f5f5f6',
      bgGradientTop: '#ffffff',
      bgGradientBottom: '#f2f2f4',
      glowTop: 'rgba(190, 18, 60, 0.10)',
      glowBottom: 'rgba(39, 39, 42, 0.06)',
      cardBg: '#ffffff',
      cardBgElevated: '#fafafa',
      cardBorder: '#d8d8dd',
      pillBg: 'rgba(190, 18, 60, 0.10)',
      pillBorder: 'rgba(190, 18, 60, 0.28)',
      primary: '#be123c',
      primarySoft: 'rgba(190, 18, 60, 0.14)',
      secondary: '#27272a',
      secondarySoft: 'rgba(39, 39, 42, 0.10)',
      accent: '#e11d48',
      accentSoft: 'rgba(225, 29, 72, 0.12)',
      gradient: ['#be123c', '#e11d48'],
    }),
  },

  'neotokyo-kitsune': {
    dark: buildDarkSpec('neotokyo-kitsune', 'Neo-Tokyo Kitsune', {
      bgBase: '#0e0b12',
      bgGradientTop: '#1a0e18',
      bgGradientBottom: '#0b111c',
      glowTop: 'rgba(244, 63, 94, 0.24)',
      glowBottom: 'rgba(34, 211, 238, 0.18)',
      cardBg: '#120d12',
      cardBgElevated: '#1a121a',
      cardBorder: 'rgba(34, 211, 238, 0.34)',
      pillBg: 'rgba(34, 211, 238, 0.12)',
      pillBorder: 'rgba(34, 211, 238, 0.42)',
      primary: '#f43f5e',
      primarySoft: 'rgba(244, 63, 94, 0.16)',
      secondary: '#22d3ee',
      secondarySoft: 'rgba(34, 211, 238, 0.16)',
      accent: '#e879f9',
      accentSoft: 'rgba(232, 121, 249, 0.16)',
      gradient: ['#f43f5e', '#22d3ee'],
      textPrimary: '#f8fafc',
      textSecondary: '#e2e8f0',
      textMuted: '#b6c2d1',
      modalBg: '#0e0b12',
      modalToolbarBg: '#141018',
      modalBorder: 'rgba(34, 211, 238, 0.26)',
    }),
    light: buildLightSpec('neotokyo-kitsune', 'Neo-Tokyo Kitsune', {
      bgBase: '#f6f4f9',
      bgGradientTop: '#fff1f2',
      bgGradientBottom: '#f0f9ff',
      glowTop: 'rgba(225, 29, 72, 0.11)',
      glowBottom: 'rgba(3, 105, 161, 0.10)',
      cardBg: '#ffffff',
      cardBgElevated: '#fcfafc',
      cardBorder: '#dfd6e6',
      pillBg: 'rgba(225, 29, 72, 0.10)',
      pillBorder: 'rgba(3, 105, 161, 0.28)',
      primary: '#e11d48',
      primarySoft: 'rgba(225, 29, 72, 0.14)',
      secondary: '#0369a1',
      secondarySoft: 'rgba(3, 105, 161, 0.12)',
      accent: '#a21caf',
      accentSoft: 'rgba(162, 28, 175, 0.12)',
      gradient: ['#e11d48', '#0369a1'],
    }),
  },

  'candlelit-occult': {
    dark: buildDarkSpec('candlelit-occult', 'Candlelit Occult', {
      bgBase: '#080709',
      bgGradientTop: '#1a0a0d',
      bgGradientBottom: '#080709',
      glowTop: 'rgba(153, 27, 27, 0.28)',
      glowBottom: 'rgba(214, 207, 194, 0.10)',
      cardBg: '#100c12',
      cardBgElevated: '#17111a',
      cardBorder: 'rgba(214, 207, 194, 0.24)',
      pillBg: 'rgba(127, 29, 29, 0.28)',
      pillBorder: 'rgba(252, 165, 165, 0.35)',
      primary: '#991b1b',
      primarySoft: 'rgba(153, 27, 27, 0.22)',
      secondary: '#d6cfc2',
      secondarySoft: 'rgba(214, 207, 194, 0.14)',
      accent: '#fca5a5',
      accentSoft: 'rgba(252, 165, 165, 0.16)',
      gradient: ['#991b1b', '#dc2626'],
      textPrimary: '#f3efe8',
      textSecondary: '#cdc3b4',
      textMuted: '#a89d8e',
      modalBg: '#080709',
      modalToolbarBg: '#120e14',
      modalBorder: 'rgba(214, 207, 194, 0.20)',
    }),
    light: buildLightSpec('candlelit-occult', 'Candlelit Occult', {
      bgBase: '#f7f3ee',
      bgGradientTop: '#fdfaf6',
      bgGradientBottom: '#f2ebe3',
      glowTop: 'rgba(153, 27, 27, 0.11)',
      glowBottom: 'rgba(120, 113, 108, 0.08)',
      cardBg: '#fffdf9',
      cardBgElevated: '#f5efe7',
      cardBorder: '#dfd5c7',
      pillBg: 'rgba(153, 27, 27, 0.10)',
      pillBorder: 'rgba(153, 27, 27, 0.26)',
      primary: '#991b1b',
      primarySoft: 'rgba(153, 27, 27, 0.14)',
      secondary: '#57534e',
      secondarySoft: 'rgba(87, 83, 78, 0.12)',
      accent: '#b91c1c',
      accentSoft: 'rgba(185, 28, 28, 0.12)',
      gradient: ['#991b1b', '#dc2626'],
    }),
  },

  'chromatic-glitch': {
    dark: buildDarkSpec('chromatic-glitch', 'Chromatic Glitch', {
      bgBase: '#0e0e12',
      bgGradientTop: '#121816',
      bgGradientBottom: '#160f16',
      glowTop: 'rgba(34, 197, 94, 0.22)',
      glowBottom: 'rgba(236, 72, 153, 0.20)',
      cardBg: '#16161a',
      cardBgElevated: '#1e1e24',
      cardBorder: 'rgba(228, 228, 231, 0.24)',
      pillBg: 'rgba(20, 83, 45, 0.34)',
      pillBorder: 'rgba(134, 239, 172, 0.42)',
      primary: '#22c55e',
      primarySoft: 'rgba(34, 197, 94, 0.16)',
      secondary: '#ec4899',
      secondarySoft: 'rgba(236, 72, 153, 0.16)',
      accent: '#86efac',
      accentSoft: 'rgba(134, 239, 172, 0.16)',
      gradient: ['#22c55e', '#ec4899'],
      textPrimary: '#f4f4f5',
      textSecondary: '#d4d4d8',
      textMuted: '#a1a1aa',
      onPrimary: '#052e16',
      modalBg: '#0e0e12',
      modalToolbarBg: '#16161a',
      modalBorder: 'rgba(228, 228, 231, 0.20)',
    }),
    light: buildLightSpec('chromatic-glitch', 'Chromatic Glitch', {
      bgBase: '#f4f6f5',
      bgGradientTop: '#f0fdf4',
      bgGradientBottom: '#fdf2f8',
      glowTop: 'rgba(21, 128, 61, 0.11)',
      glowBottom: 'rgba(190, 24, 93, 0.09)',
      cardBg: '#ffffff',
      cardBgElevated: '#f8faf9',
      cardBorder: '#d4ddd7',
      pillBg: 'rgba(21, 128, 61, 0.10)',
      pillBorder: 'rgba(21, 128, 61, 0.26)',
      primary: '#15803d',
      primarySoft: 'rgba(21, 128, 61, 0.14)',
      secondary: '#be185d',
      secondarySoft: 'rgba(190, 24, 93, 0.12)',
      accent: '#27272a',
      accentSoft: 'rgba(39, 39, 42, 0.10)',
      gradient: ['#15803d', '#ec4899'],
    }),
  },
};

export function resolveEffectiveSharePaletteId({
  colorPalette,
  paletteMode,
  profileTheme,
  preferProfileTheme,
}: {
  colorPalette: string;
  paletteMode: 'palette' | 'theme';
  profileTheme?: string | null;
  preferProfileTheme?: boolean;
}): string {
  const hasProfileTheme = Boolean(profileTheme && profileTheme !== 'none');
  if ((paletteMode === 'theme' || preferProfileTheme) && hasProfileTheme && profileTheme) {
    return profileTheme;
  }
  return colorPalette || 'pink-neon';
}

export function resolveShareThemeSpec(
  paletteId: string | null | undefined,
  mode: ShareThemeMode,
  profileTheme?: string | null,
): ShareThemeSpec {
  let resolvedId: SharePaletteId = 'pink-neon';
  if (paletteId && SHARE_PALETTE_SET.has(paletteId)) {
    resolvedId = paletteId as SharePaletteId;
  } else if (profileTheme && profileTheme !== 'none' && SHARE_PALETTE_SET.has(profileTheme)) {
    resolvedId = profileTheme as SharePaletteId;
  }

  return SHARE_THEME_REGISTRY[resolvedId][mode === 'light' ? 'light' : 'dark'];
}
