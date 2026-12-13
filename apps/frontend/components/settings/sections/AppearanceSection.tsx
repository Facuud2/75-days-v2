'use client';

import React, { useEffect, useState } from 'react';
import { Check, Lock, Monitor, Moon, Sparkles, Sun } from 'lucide-react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { startCircularReveal } from '@/lib/themeTransition';
import { usePlan } from '@/hooks/usePlan';
import { userService } from '@/lib/api/users';
import { COSMETICS_CATALOG, type ExclusiveThemeId } from '@/lib/utils/cosmeticsCatalog';
import {
  AppearanceMode,
  BASE_PALETTE_IDS,
  ColorPalette,
  EXCLUSIVE_PALETTES,
  getEffectivePalette,
  PALETTES,
  PaletteConfig,
  useThemeStore,
} from '@/store/useThemeStore';
import { getProfileThemePaletteConfig } from '@/lib/themes/profileThemePalette';
import { SegmentedControl, SegmentedOption } from '../SegmentedControl';
import { SettingsGroup } from '../SettingsGroup';
import { SettingsRow } from '../SettingsRow';

const APPEARANCE_OPTIONS: SegmentedOption<AppearanceMode>[] = [
  { id: 'dark', label: 'Oscuro', icon: Moon },
  { id: 'light', label: 'Claro', icon: Sun },
  { id: 'system', label: 'Sistema', icon: Monitor },
];

function applyPaletteVariables(palette: ColorPalette) {
  const root = document.documentElement;
  root.setAttribute('data-palette', palette);
  for (const s of ['400', '500', '600', '700', '900', '950']) {
    root.style.removeProperty(`--color-rose-${s}`);
  }
}

interface PaletteTile {
  id: ColorPalette;
  config: PaletteConfig;
  /** Badge mostrado bajo el nombre cuando la paleta está bloqueada. */
  badgeText: string | null;
  /** Tier de membresía requerido (se muestra aunque la paleta esté incluida por otro motivo). */
  tierBadge: 'PRO' | 'ELITE' | null;
  /** Tier mínimo para poder usarla si no está desbloqueada. */
  lockedTier: 'basico' | 'pro' | 'elite';
}

export function AppearanceSection() {
  const {
    appearance,
    colorPalette,
    paletteMode,
    profileTheme,
    setAppearance,
    setColorPalette,
    setPaletteMode,
  } = useThemeStore();

  const [unlockedThemeIds, setUnlockedThemeIds] = useState<Set<string>>(() => new Set());
  const { hasFeature, openUpgrade } = usePlan();
  const router = useRouter();
  const canUseCustomPalettes = hasFeature('customPalettes');
  const strictMode = paletteMode === 'theme';

  // Fetch the unlocked themes once. Re-running this on every palette change
  // used to re-trigger the Layout reconciliation and steal the user's choice.
  useEffect(() => {
    let active = true;
    userService
      .getCosmetics()
      .then((res) => {
        if (!active) return;
        setUnlockedThemeIds(new Set(res.unlockedIds || []));
      })
      .catch(() => {
        // Silencioso si no hay sesión o en preview
      });
    return () => {
      active = false;
    };
  }, []);

  const switchAppearance = (
    mode: AppearanceMode,
    e: React.MouseEvent<HTMLButtonElement>
  ) => {
    const isDark =
      mode === 'dark' ||
      (mode === 'system' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches);
    startCircularReveal(e, () => {
      const root = document.documentElement;
      isDark ? root.classList.add('dark') : root.classList.remove('dark');
      root.setAttribute('data-appearance', isDark ? 'dark' : 'light');
      root.style.colorScheme = isDark ? 'dark' : 'light';
      setAppearance(mode);
    });
  };

  // ── Palette policy ────────────────────────────────────────────────────────
  const POLICY_OPTIONS: SegmentedOption<'palette' | 'theme'>[] = [
    { id: 'palette', label: 'Mi paleta', icon: Sparkles },
    { id: 'theme', label: 'Tema estricto', icon: Lock },
  ];

  const handlePaletteModeChange = (mode: 'palette' | 'theme') => {
    if (mode === paletteMode) return;
    setPaletteMode(mode);
    if (mode === 'theme') {
      // Strict mode locks the base palettes and paints the app with the
      // equipped theme, so adopt its palette right away if there is one.
      const effective = getEffectivePalette(colorPalette, 'theme', profileTheme);
      if (effective in EXCLUSIVE_PALETTES) {
        applyPaletteVariables(effective);
      }
      toast.success('El tema equipado ahora pinta toda la app.');
    } else {
      applyPaletteVariables(colorPalette);
      toast.success('Tu paleta vuelve a mandar en toda la app.');
    }
    void userService.equipCosmetics({ paletteMode: mode }).catch(() => {});
  };

  // ── Base palettes ──────────────────────────────────────────────────────────
  const baseTiles: PaletteTile[] = BASE_PALETTE_IDS.map((id) => ({
    id,
    config: PALETTES[id],
    badgeText: null,
    tierBadge: id === 'pink-neon' || canUseCustomPalettes ? null : 'PRO',
    lockedTier: id === 'pink-neon' ? 'basico' : 'pro',
  }));

  // ── Exclusive themes merged into the same grid ─────────────────────────────
  const exclusiveEntries = Object.entries(EXCLUSIVE_PALETTES) as [
    ExclusiveThemeId,
    PaletteConfig,
  ][];

  const exclusiveTiles: PaletteTile[] = exclusiveEntries.map(([id, config]) => {
    const catalogItem = COSMETICS_CATALOG.find(
      (item) => item.category === 'globalTheme' && item.id === id
    );
    const tierBadge = catalogItem?.requiredTier
      ? (catalogItem.requiredTier.toUpperCase() as 'PRO' | 'ELITE')
      : catalogItem?.includedInTier
        ? (catalogItem.includedInTier.toUpperCase() as 'PRO' | 'ELITE')
        : null;
    const badgeText = catalogItem?.price ? `${catalogItem.price} pts` : null;
    return {
      id,
      config,
      badgeText,
      tierBadge,
      lockedTier: catalogItem?.requiredTier ?? 'pro',
    };
  });

  const allTiles = [...baseTiles, ...exclusiveTiles];

  const isTileLocked = (tile: PaletteTile) => {
    // Strict mode paints the app with the equipped theme's palette only.
    if (strictMode) return true;
    if (tile.id === 'pink-neon') return false;
    if (tile.id in EXCLUSIVE_PALETTES) return !unlockedThemeIds.has(tile.id);
    return !canUseCustomPalettes;
  };

  const handleSelectTile = (
    tile: PaletteTile,
    e: React.MouseEvent<HTMLButtonElement>
  ) => {
    const locked = isTileLocked(tile);

    if (locked) {
      if (strictMode) {
        toast('Cambiá a "Mi paleta" para elegir otra paleta.');
        return;
      }
      if (tile.id in EXCLUSIVE_PALETTES) {
        const catalogItem = COSMETICS_CATALOG.find(
          (item) => item.category === 'globalTheme' && item.id === tile.id
        );
        if (catalogItem?.requiredTier && !catalogItem.price) {
          openUpgrade(
            `El tema ${catalogItem.name} está incluido en el plan ${catalogItem.requiredTier.toUpperCase()}.`
          );
        } else {
          toast('Desbloqueá este tema en tu Perfil → Personalizar y Tienda.');
          router.push('/profile?customize=globalTheme');
        }
        return;
      }
      openUpgrade('Las paletas de color adicionales están disponibles en el plan Pro.');
      return;
    }

    const wasExclusive = colorPalette in EXCLUSIVE_PALETTES;
    startCircularReveal(e, () => {
      applyPaletteVariables(tile.id);
      setColorPalette(tile.id);
    });

    // Switching palettes is always a palette-first action, so it clears strict
    // mode and keeps the equipped theme only as a backdrop.
    if (wasExclusive && !(tile.id in EXCLUSIVE_PALETTES)) {
      void userService
        .equipCosmetics({ globalTheme: null, paletteMode: 'palette' })
        .catch(() => {});
    } else if (tile.id in EXCLUSIVE_PALETTES) {
      void userService
        .equipCosmetics({ globalTheme: tile.id as ExclusiveThemeId, paletteMode: 'palette' })
        .catch(() => {});
    }
    if (strictMode) {
      setPaletteMode('palette');
    }
  };

  // In strict mode every base tile is locked, so surface the equipped theme's
  // colours in its own tile to explain what is painting the app.
  const equippedThemeConfig =
    profileTheme !== 'none'
      ? getProfileThemePaletteConfig(profileTheme)
      : colorPalette in EXCLUSIVE_PALETTES
        ? EXCLUSIVE_PALETTES[colorPalette as ExclusiveThemeId]
        : null;

  return (
    <div className="space-y-5">
      <SettingsGroup
        title="Apariencia"
        footer="El modo Sistema se sincroniza automáticamente con la configuración de tu dispositivo."
      >
        <div className="p-3.5">
          <SegmentedControl
            ariaLabel="Modo de apariencia"
            options={APPEARANCE_OPTIONS}
            value={appearance}
            onChange={switchAppearance}
          />
        </div>

        {/* Quick toggle row for easy access */}
        {(() => {
          const isEffectiveDark =
            appearance === 'dark' ||
            (appearance === 'system' &&
              typeof window !== 'undefined' &&
              window.matchMedia('(prefers-color-scheme: dark)').matches);
          return (
            <div className="px-3.5 pb-3.5">
              <SettingsRow
                icon={isEffectiveDark ? Sun : Moon}
                iconBgClass="bg-rose-500/15"
                iconColorClass="text-[var(--accent-text)]"
                title={isEffectiveDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                detail={appearance === 'system' ? 'Sincronizado con el sistema' : undefined}
                onClick={(e) => {
                  const next: AppearanceMode = isEffectiveDark ? 'light' : 'dark';
                  switchAppearance(next, e);
                }}
              />
            </div>
          );
        })()}
      </SettingsGroup>

      <SettingsGroup
        title="Paleta de colores"
        footer={
          strictMode
            ? 'Modo estricto: el tema equipado pinta toda la app y las paletas base quedan bloqueadas. Elegí "Mi paleta" para volver a pintar con tus colores.'
            : 'Los acentos, interruptores y badges de la app se adaptan al tema seleccionado. El tema de tu perfil aporta solo texturas y atmósfera; el color lo define esta paleta.'
        }
      >
        <div className="space-y-3 p-3.5">
          <SegmentedControl
            ariaLabel="Precedencia entre tema y paleta"
            options={POLICY_OPTIONS}
            value={paletteMode}
            onChange={(mode) => handlePaletteModeChange(mode)}
          />

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {allTiles.map((tile) => {
              const active = colorPalette === tile.id && !strictMode;
              const locked = isTileLocked(tile);

              return (
                <button
                  key={tile.id}
                  type="button"
                  onClick={(e) => handleSelectTile(tile, e)}
                  aria-pressed={active}
                  aria-disabled={locked}
                  className={`relative flex min-h-[82px] flex-col items-start justify-between rounded-xl border p-3 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                    locked
                      ? 'border-[var(--border-subtle)] bg-[var(--surface-inset)] grayscale opacity-60 hover:opacity-85'
                      : active
                        ? 'border-[var(--accent-fill)] bg-rose-500/10 shadow-sm'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-inset)] hover:bg-[var(--surface-raised)]'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <div className="flex gap-1">
                      {tile.config.preview.map((color, i) => (
                        <span
                          key={i}
                          className="h-3.5 w-3.5 rounded-full border border-black/15 dark:border-white/15"
                          style={{ backgroundColor: color }}
                        />
                      ))}
                    </div>
                    {locked ? (
                      <Lock className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                    ) : active ? (
                      <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--accent-fill)] text-[var(--on-accent)]">
                        <Check className="h-2.5 w-2.5" strokeWidth={3} />
                      </span>
                    ) : null}
                  </div>
                  <div className="w-full">
                    <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                      {tile.config.label}
                    </p>
                    {tile.tierBadge || (locked && tile.badgeText) ? (
                      <p className="mt-0.5 flex items-center gap-1 text-[10px] font-medium text-[var(--text-secondary)]">
                        {tile.tierBadge ? (
                          <span
                            className={`rounded px-1 py-px text-[9px] font-bold uppercase tracking-wide ${
                              tile.tierBadge === 'ELITE'
                                ? 'bg-amber-500/20 text-amber-500'
                                : 'bg-sky-500/20 text-sky-500'
                            }`}
                          >
                            {tile.tierBadge}
                          </span>
                        ) : null}
                        {locked && tile.badgeText ? <span>{tile.badgeText}</span> : null}
                      </p>
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>

          {strictMode ? (
            <button
              type="button"
              onClick={() => handlePaletteModeChange('palette')}
              className="flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors hover:bg-[var(--surface-raised)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              style={{ borderColor: 'var(--accent-fill)', backgroundColor: 'var(--surface-inset)' }}
            >
              <div className="flex gap-1">
                {(equippedThemeConfig?.preview ?? ['#f43f5e', '#be123c', '#fb7185']).map(
                  (color, i) => (
                    <span
                      key={i}
                      className="h-4 w-4 rounded-full border border-black/15 dark:border-white/15"
                      style={{ backgroundColor: color }}
                    />
                  )
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                  {equippedThemeConfig?.label ?? 'Pink Neon'}
                </p>
                <p className="mt-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                  Paleta del tema equipado · activa en modo estricto
                </p>
              </div>
              <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </SettingsGroup>
    </div>
  );
}
