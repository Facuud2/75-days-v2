import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { getEffectivePalette, PROFILE_THEME_PALETTES } from '@/store/useThemeStore';
import { useThemePreviewStore } from '@/store/useThemePreviewStore';
import {
  getProfileThemePaletteConfig,
  getProfileThemePalettePreview,
} from '@/lib/themes/profileThemePalette';
import { PROFILE_THEMES } from '@/lib/themes/profileThemes';
import { COSMETICS_CATALOG } from '@/lib/utils/cosmeticsCatalog';

describe('getEffectivePalette', () => {
  it('returns the chosen colorPalette in palette mode even with a profileTheme equipped', () => {
    expect(getEffectivePalette('pink-neon', 'palette', 'vice-sunset')).toBe('pink-neon');
    expect(getEffectivePalette('bamboo-green', 'palette', 'synthwave-grid')).toBe('bamboo-green');
  });

  it('returns the profileTheme own dedicated palette in strict theme mode even when a base palette is selected', () => {
    expect(getEffectivePalette('pink-neon', 'theme', 'vice-sunset')).toBe('vice-sunset');
    expect(getEffectivePalette('pink-neon', 'theme', 'synthwave-grid')).toBe('synthwave-grid');
    expect(getEffectivePalette('pink-neon', 'theme', 'obsidian-tribal')).toBe('obsidian-tribal');
    expect(getEffectivePalette('pink-neon', 'theme', 'neotokyo-kitsune')).toBe('neotokyo-kitsune');
    expect(getEffectivePalette('pink-neon', 'theme', 'candlelit-occult')).toBe('candlelit-occult');
    expect(getEffectivePalette('pink-neon', 'theme', 'chromatic-glitch')).toBe('chromatic-glitch');
  });

  it('returns an exclusive colorPalette in strict mode when no profileTheme is equipped', () => {
    expect(getEffectivePalette('aurora', 'theme', 'none')).toBe('aurora');
    expect(getEffectivePalette('pink-neon', 'theme', 'none')).toBe('pink-neon');
  });
});

describe('getProfileThemePaletteConfig', () => {
  it('returns the profile theme name and 3 accent swatches for strict mode display', () => {
    const config = getProfileThemePaletteConfig('vice-sunset');
    expect(config).not.toBeNull();
    expect(config?.label).toBe('Vice Sunset');
    expect(config?.preview).toHaveLength(3);
  });

  it('returns null for none', () => {
    expect(getProfileThemePaletteConfig('none')).toBeNull();
  });

  it('keeps every profileTheme to a 3-color palette matching its catalog previewColors', () => {
    for (const theme of PROFILE_THEMES) {
      expect(theme.previewSwatches).toHaveLength(3);
      expect(getProfileThemePalettePreview(theme.id)).toEqual(theme.previewSwatches);
      const catalogItem = COSMETICS_CATALOG.find(
        (item) => item.category === 'profileTheme' && item.id === theme.id,
      );
      expect(catalogItem?.previewColors).toEqual(theme.previewSwatches);
    }
  });
});

describe('useThemePreviewStore', () => {
  beforeEach(() => {
    useThemePreviewStore.getState().clearPreview();
  });

  it('persists profileTheme preview with its config and own palette until cleared', () => {
    const cfg = { cardDepth: 0.8, atmosphere: 0.7, glow: 0.6, toneShift: 0.5, ornaments: true };
    useThemePreviewStore.getState().setProfileThemePreview('vice-sunset', cfg);

    let state = useThemePreviewStore.getState();
    expect(state.previewProfileTheme).toBe('vice-sunset');
    expect(state.previewProfileThemeConfig).toEqual(cfg);
    expect(state.previewPalette).toBe('vice-sunset');

    useThemePreviewStore.getState().clearProfileThemePreview();
    state = useThemePreviewStore.getState();
    expect(state.previewProfileTheme).toBeNull();
    expect(state.previewProfileThemeConfig).toBeNull();
    expect(state.previewPalette).toBeNull();
  });

  it('clears profileTheme preview when starting a globalTheme preview', () => {
    useThemePreviewStore.getState().setProfileThemePreview('vice-sunset', null);
    useThemePreviewStore.getState().startPreview('cyber-pulse');

    const state = useThemePreviewStore.getState();
    expect(state.previewPalette).toBe('cyber-pulse');
    expect(state.previewProfileTheme).toBeNull();
    expect(state.previewProfileThemeConfig).toBeNull();
  });
});

describe('globals.css profile-theme palette rules', () => {
  it('declares explicit hex --accent-fill and --color-rose-500 for every profile-theme palette in dark and light modes', () => {
    const css = fs.readFileSync(
      path.resolve(__dirname, '../app/globals.css'),
      'utf8',
    );
    for (const [id, config] of Object.entries(PROFILE_THEME_PALETTES)) {
      const darkMatch = css.match(
        new RegExp(`html\\[data-palette="${id}"\\]\\s*\\{([\\s\\S]*?)\\}`),
      );
      expect(darkMatch, `Missing dark CSS block for data-palette="${id}"`).not.toBeNull();
      const darkBody = darkMatch![1];
      expect(darkBody).toContain(`--accent-fill: ${config.primary};`);
      expect(darkBody).toContain(`--color-rose-500: ${config.primary};`);
      expect(darkBody).not.toContain('color-mix(');

      const lightMatch = css.match(
        new RegExp(
          `html\\[data-appearance="light"\\]\\[data-palette="${id}"\\]\\s*\\{([\\s\\S]*?)\\}`,
        ),
      );
      expect(
        lightMatch,
        `Missing light CSS block for data-appearance="light" data-palette="${id}"`,
      ).not.toBeNull();
      expect(lightMatch![1]).toMatch(/--accent-fill:\s*#[0-9a-fA-F]{6};/);
      expect(lightMatch![1]).not.toContain('color-mix(');
    }
  });
});
