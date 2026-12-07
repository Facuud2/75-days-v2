import { PROFILE_THEME_PACK_A } from './profileThemePackA';
import { PROFILE_THEME_PACK_B } from './profileThemePackB';
import type {
  ProfileThemeCustomState,
  ProfileThemeDefinition,
  SteamProfileThemeId,
} from './profileThemeTypes';

export const PROFILE_THEMES: ProfileThemeDefinition[] = [
  ...PROFILE_THEME_PACK_A,
  ...PROFILE_THEME_PACK_B,
];

export const PROFILE_THEME_BY_ID: Record<
  Exclude<SteamProfileThemeId, 'default-flat'>,
  ProfileThemeDefinition
> = PROFILE_THEMES.reduce(
  (acc, theme) => {
    acc[theme.id] = theme;
    return acc;
  },
  {} as Record<Exclude<SteamProfileThemeId, 'default-flat'>, ProfileThemeDefinition>,
);

export interface BaselineThemeMeta {
  id: 'default-flat';
  name: string;
  subtitle: string;
  inspoLabel: string;
  description: string;
  whyBeyondFlatColor: string[];
  rarity: 'common';
  price: number;
  requiredLevel: number;
  previewSwatches: string[];
  defaultCustom: ProfileThemeCustomState;
  customLabels: {
    cardDepth: string;
    atmosphere: string;
    glow: string;
    toneShift: string;
  };
}

export const BASELINE_FLAT_THEME_META: BaselineThemeMeta = {
  id: 'default-flat',
  name: 'Color Plano Custom',
  subtitle: 'Baseline actual de la app',
  inspoLabel: 'Paleta uniforme estándar',
  description:
    'Tema base con fondo neutro #0d0e10, tarjetas planas #16171a y un único color de acento aplicado a bordes y pills.',
  whyBeyondFlatColor: [
    'Superficies sólidas sin profundidad cromática ni gradientes internos dentro de las tarjetas.',
    'Sin atmósfera de fondo ni ornamentos laterales en vista desktop.',
    'El usuario solo elige un color de acento plano; no hay composición de materiales ni capas.',
  ],
  rarity: 'common',
  price: 0,
  requiredLevel: 1,
  previewSwatches: ['#0d0e10', '#16171a', '#f43f5e'],
  defaultCustom: {
    cardDepth: 50,
    atmosphere: 0,
    glow: 0,
    toneShift: 50,
    ornaments: false,
  },
  customLabels: {
    cardDepth: 'Contraste de tarjeta',
    atmosphere: 'Atmósfera (no aplica)',
    glow: 'Brillo (no aplica)',
    toneShift: 'Balance de acento',
  },
};

export function getProfileThemeById(
  id: SteamProfileThemeId | string | null | undefined,
): ProfileThemeDefinition | null {
  if (!id || id === 'default-flat') return null;
  if (id in PROFILE_THEME_BY_ID) {
    return PROFILE_THEME_BY_ID[id as Exclude<SteamProfileThemeId, 'default-flat'>];
  }
  return null;
}

export function getDefaultCustomForTheme(
  id: SteamProfileThemeId | 'none',
): ProfileThemeCustomState {
  const theme = getProfileThemeById(id);
  if (!theme) {
    return { ...BASELINE_FLAT_THEME_META.defaultCustom };
  }
  return { ...theme.defaultCustom };
}
