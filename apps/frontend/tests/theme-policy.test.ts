import { beforeEach, describe, expect, it } from 'vitest';
import { getEffectivePalette } from '@/store/useThemeStore';
import { useThemePreviewStore } from '@/store/useThemePreviewStore';
import { getProfileThemePaletteConfig } from '@/lib/themes/profileThemePalette';

describe('getEffectivePalette', () => {
  it('returns the chosen colorPalette in palette mode even with a profileTheme equipped', () => {
    expect(getEffectivePalette('pink-neon', 'palette', 'vice-sunset')).toBe('pink-neon');
    expect(getEffectivePalette('bamboo-green', 'palette', 'synthwave-grid')).toBe('bamboo-green');
  });

  it('returns the profileTheme mapped palette in strict theme mode even when a base palette is selected', () => {
    expect(getEffectivePalette('pink-neon', 'theme', 'vice-sunset')).toBe('track-sunset');
    expect(getEffectivePalette('pink-neon', 'theme', 'synthwave-grid')).toBe('cyber-pulse');
    expect(getEffectivePalette('pink-neon', 'theme', 'chromatic-glitch')).toBe('prism-holo');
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
});

describe('useThemePreviewStore', () => {
  beforeEach(() => {
    useThemePreviewStore.getState().clearPreview();
  });

  it('persists profileTheme preview with its config and mapped palette until cleared', () => {
    const cfg = { cardDepth: 0.8, atmosphere: 0.7, glow: 0.6, toneShift: 0.5, ornaments: true };
    useThemePreviewStore.getState().setProfileThemePreview('vice-sunset', cfg);

    let state = useThemePreviewStore.getState();
    expect(state.previewProfileTheme).toBe('vice-sunset');
    expect(state.previewProfileThemeConfig).toEqual(cfg);
    expect(state.previewPalette).toBe('track-sunset');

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
