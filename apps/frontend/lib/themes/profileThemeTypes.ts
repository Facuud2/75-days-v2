import type { ReactNode } from 'react';
import type { RewardRarity } from '@/lib/utils/progression';
import type { PlanTier } from '@/lib/plans/entitlements';

export type ProfileThemeAppearance = 'light' | 'dark';

export type SteamProfileThemeId =
  | 'default-flat'
  | 'synthwave-grid'
  | 'obsidian-tribal'
  | 'neotokyo-kitsune'
  | 'candlelit-occult'
  | 'vice-sunset'
  | 'chromatic-glitch';

export interface ProfileThemeCustomState {
  cardDepth: number;
  atmosphere: number;
  glow: number;
  toneShift: number;
  ornaments: boolean;
}

export interface ProfileThemeDefinition {
  id: Exclude<SteamProfileThemeId, 'default-flat'>;
  name: string;
  subtitle: string;
  inspoLabel: string;
  description: string;
  whyBeyondFlatColor: string[];
  rarity: RewardRarity;
  price: number;
  requiredLevel: number;
  includedInTier?: PlanTier;
  previewSwatches: string[];
  className: string;
  defaultCustom: ProfileThemeCustomState;
  customLabels: {
    cardDepth: string;
    atmosphere: string;
    glow: string;
    toneShift: string;
  };
  buildCssVars: (custom: ProfileThemeCustomState) => Record<string, string>;
  renderBackdrop: (
    custom: ProfileThemeCustomState,
    mode?: ProfileThemeAppearance,
  ) => ReactNode;
  renderAvatarOverlay?: (
    custom: ProfileThemeCustomState,
    mode?: ProfileThemeAppearance,
  ) => ReactNode;
}
