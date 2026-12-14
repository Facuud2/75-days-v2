'use client';

import React, { useEffect, useState } from 'react';
import { Check, Coins, Crown, Lock, Sparkles } from 'lucide-react';
import toast from 'react-hot-toast';
import { startCircularReveal } from '@/lib/themeTransition';
import { usePlan } from '@/hooks/usePlan';
import { userService, type UserCosmeticsResponse } from '@/lib/api/users';
import {
  canPurchaseCosmetic,
  COSMETICS_CATALOG,
  type CosmeticCatalogItem,
  type ExclusiveThemeId,
  type ProfileThemeId,
  type ProfileThemePaletteId,
} from '@/lib/utils/cosmeticsCatalog';
import {
  BASE_PALETTE_IDS,
  ColorPalette,
  EXCLUSIVE_PALETTES,
  getEffectivePalette,
  PALETTES,
  PaletteConfig,
  PROFILE_THEME_PALETTES,
  useThemeStore,
} from '@/store/useThemeStore';
import {
  getDefaultCustomForTheme,
  getProfileThemeById,
} from '@/lib/themes/profileThemes';
import { SettingsGroup } from '@/components/settings/SettingsGroup';
import BottomSheet from '@/components/profile/BottomSheet';

function applyPaletteVariables(palette: ColorPalette) {
  const root = document.documentElement;
  root.setAttribute('data-palette', palette);
  if (palette in EXCLUSIVE_PALETTES) {
    root.setAttribute('data-global-theme', palette);
  } else {
    root.removeAttribute('data-global-theme');
  }
  for (const s of ['400', '500', '600', '700', '900', '950']) {
    root.style.removeProperty(`--color-rose-${s}`);
  }
}

type PaletteSectionKind = 'base' | 'exclusive' | 'profileTheme';

interface PaletteTile {
  id: ColorPalette;
  kind: PaletteSectionKind;
  config: PaletteConfig;
  catalogItem: CosmeticCatalogItem | null;
  /** Badge mostrado bajo el nombre cuando la paleta está bloqueada. */
  badgeText: string | null;
  /** Tier de membresía requerido o incluido. */
  tierBadge: 'PRO' | 'ELITE' | null;
}

export interface ColorPaletteSectionProps {
  /** Estado de cosméticos actual para compras directas sin salir del selector. */
  cosmeticsState?: UserCosmeticsResponse | null;
  /** Callback al actualizar cosméticos tras comprar/equipar. */
  onCosmeticsUpdated?: (next: UserCosmeticsResponse) => void;
  /** Título opcional de la sección (omitir dentro de un BottomSheet que ya tiene título). */
  title?: string;
}

export default function ColorPaletteSection({
  cosmeticsState: externalCosmetics,
  onCosmeticsUpdated,
  title,
}: ColorPaletteSectionProps) {
  const {
    colorPalette,
    paletteMode,
    profileTheme,
    setColorPalette,
    setPaletteMode,
    setProfileTheme,
  } = useThemeStore();

  const [fetchedCosmetics, setFetchedCosmetics] = useState<UserCosmeticsResponse | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [lockedModalTile, setLockedModalTile] = useState<PaletteTile | null>(null);
  const { hasFeature, openUpgrade } = usePlan();
  const canUseCustomPalettes = hasFeature('customPalettes');
  const strictMode = paletteMode === 'theme';

  const cosmetics = externalCosmetics ?? fetchedCosmetics;
  const unlockedThemeIds = new Set(cosmetics?.unlockedIds ?? []);

  useEffect(() => {
    if (externalCosmetics) return;
    let active = true;
    userService
      .getCosmetics()
      .then((res) => {
        if (!active) return;
        setFetchedCosmetics(res);
      })
      .catch(() => {
        // Silencioso si no hay sesión o en preview
      });
    return () => {
      active = false;
    };
  }, [externalCosmetics]);

  const equippedThemeDef =
    profileTheme !== 'none' ? getProfileThemeById(profileTheme) : null;
  const equippedThemeName = equippedThemeDef?.name ?? 'tu tema';
  const hasEquippedTheme = profileTheme !== 'none';

  const handlePaletteModeChange = (mode: 'palette' | 'theme') => {
    if (mode === paletteMode) return;
    setPaletteMode(mode);
    if (mode === 'theme') {
      const effective = getEffectivePalette(colorPalette, 'theme', profileTheme);
      if (effective in EXCLUSIVE_PALETTES || effective in PROFILE_THEME_PALETTES) {
        applyPaletteVariables(effective);
      }
      toast.success(`${equippedThemeName} ahora se aplica en toda la app.`);
    } else {
      applyPaletteVariables(colorPalette);
      toast.success('Tu paleta vuelve a pintar toda la app.');
    }
    void userService.equipCosmetics({ paletteMode: mode }).catch(() => {});
  };

  // ── 1. Paletas base ────────────────────────────────────────────────────────
  const baseTiles: PaletteTile[] = BASE_PALETTE_IDS.map((id) => ({
    id,
    kind: 'base',
    config: PALETTES[id],
    catalogItem: null,
    badgeText: id === 'pink-neon' || canUseCustomPalettes ? null : 'Bloqueado',
    tierBadge: id === 'pink-neon' || canUseCustomPalettes ? null : 'PRO',
  }));

  // ── 2. Paletas exclusivas ──────────────────────────────────────────────────
  const exclusiveEntries = Object.entries(EXCLUSIVE_PALETTES) as [
    ExclusiveThemeId,
    PaletteConfig,
  ][];

  const exclusiveTiles: PaletteTile[] = exclusiveEntries.map(([id, config]) => {
    const catalogItem =
      COSMETICS_CATALOG.find(
        (item) => item.category === 'globalTheme' && item.id === id
      ) ?? null;
    const tierBadge = catalogItem?.requiredTier
      ? (catalogItem.requiredTier.toUpperCase() as 'PRO' | 'ELITE')
      : catalogItem?.includedInTier
        ? (catalogItem.includedInTier.toUpperCase() as 'PRO' | 'ELITE')
        : null;
    const badgeText = catalogItem?.price ? `${catalogItem.price} pts` : 'Bloqueado';
    return {
      id,
      kind: 'exclusive',
      config,
      catalogItem,
      badgeText,
      tierBadge,
    };
  });

  // ── 3. Paletas de temas (todas las 6 escenas de perfil) ────────────────────
  const profileThemeTiles: PaletteTile[] = (
    Object.entries(PROFILE_THEME_PALETTES) as [ProfileThemePaletteId, PaletteConfig][]
  ).map(([id, config]) => {
    const catalogItem =
      COSMETICS_CATALOG.find(
        (item) => item.category === 'profileTheme' && item.id === id
      ) ?? null;
    const tierBadge = catalogItem?.requiredTier
      ? (catalogItem.requiredTier.toUpperCase() as 'PRO' | 'ELITE')
      : catalogItem?.includedInTier
        ? (catalogItem.includedInTier.toUpperCase() as 'PRO' | 'ELITE')
        : null;
    const badgeText = catalogItem?.price ? `${catalogItem.price} pts` : 'Tema';
    return {
      id,
      kind: 'profileTheme',
      config,
      catalogItem,
      badgeText,
      tierBadge,
    };
  });

  const sections: Array<{
    id: PaletteSectionKind;
    title: string;
    subtitle: string;
    tiles: PaletteTile[];
  }> = [
    {
      id: 'base',
      title: 'Paletas base',
      subtitle: 'Colores principales de la app.',
      tiles: baseTiles,
    },
    {
      id: 'exclusive',
      title: 'Paletas exclusivas',
      subtitle: 'Desbloqueables con puntos o membresía.',
      tiles: exclusiveTiles,
    },
    {
      id: 'profileTheme',
      title: 'Paletas de temas',
      subtitle: 'Activan el tema completo y sus colores en toda la app.',
      tiles: profileThemeTiles,
    },
  ];

  const isTileLocked = (tile: PaletteTile) => {
    if (tile.id === 'pink-neon') return false;
    if (tile.kind === 'exclusive') return !unlockedThemeIds.has(tile.id);
    if (tile.kind === 'profileTheme') {
      return !unlockedThemeIds.has(tile.id) && tile.id !== profileTheme;
    }
    return !canUseCustomPalettes;
  };

  const getPurchaseCheck = (catalogItem: CosmeticCatalogItem | null) => {
    if (!catalogItem) return null;
    return canPurchaseCosmetic(catalogItem, {
      level: cosmetics?.level ?? 1,
      planTier: cosmetics?.planTier ?? 'basico',
      ownedIds: new Set(cosmetics?.ownedIds ?? []),
      unlockedAchievementTitles: new Set(
        (cosmetics?.unlockedAchievements ?? []).map((a) => a.title)
      ),
      unlockedAchievementCodes: new Set(
        (cosmetics?.unlockedAchievements ?? [])
          .map((a) => a.code)
          .filter((c): c is string => Boolean(c))
      ),
      cosmeticPoints: cosmetics?.cosmeticPoints ?? 0,
    });
  };

  const handleSelectTile = (
    tile: PaletteTile,
    e: React.MouseEvent<HTMLButtonElement>
  ) => {
    if (busyId) return;
    const locked = isTileLocked(tile);

    // Nunca comprar automáticamente al tocar una paleta bloqueada: abrir confirmación.
    if (locked) {
      setLockedModalTile(tile);
      return;
    }

    if (tile.kind === 'profileTheme') {
      const themeId = tile.id as ProfileThemeId;
      const defaultConfig = getDefaultCustomForTheme(themeId);
      startCircularReveal(e, () => {
        applyPaletteVariables(tile.id);
        setProfileTheme(themeId, defaultConfig);
        setPaletteMode('theme');
        setColorPalette(tile.id);
      });
      void userService
        .equipCosmetics({
          profileTheme: tile.id,
          profileThemeConfig: defaultConfig,
          paletteMode: 'theme',
          globalTheme: tile.id,
        })
        .then((res) => {
          setFetchedCosmetics(res);
          onCosmeticsUpdated?.(res);
        })
        .catch(() => {});
      return;
    }

    const isSpecialPalette = (id: ColorPalette) =>
      id in EXCLUSIVE_PALETTES || id in PROFILE_THEME_PALETTES;
    const wasSpecial = isSpecialPalette(colorPalette);
    startCircularReveal(e, () => {
      applyPaletteVariables(tile.id);
      setColorPalette(tile.id);
    });

    if (wasSpecial && !isSpecialPalette(tile.id)) {
      void userService
        .equipCosmetics({ globalTheme: null, paletteMode: 'palette' })
        .catch(() => {});
    } else if (isSpecialPalette(tile.id)) {
      void userService
        .equipCosmetics({ globalTheme: tile.id, paletteMode: 'palette' })
        .catch(() => {});
    } else if (strictMode) {
      void userService.equipCosmetics({ paletteMode: 'palette' }).catch(() => {});
    }

    if (strictMode) {
      setPaletteMode('palette');
    }
  };

  const handleConfirmPurchase = async (tile: PaletteTile) => {
    if (busyId || !tile.catalogItem) return;
    setBusyId(tile.id);
    try {
      const purchased = await userService.purchaseCosmetic(tile.catalogItem.id);
      if (tile.kind === 'profileTheme') {
        const themeId = tile.id as ProfileThemeId;
        const defaultConfig = getDefaultCustomForTheme(themeId);
        const equipped = await userService.equipCosmetics({
          profileTheme: tile.id,
          profileThemeConfig: defaultConfig,
          paletteMode: 'theme',
          globalTheme: tile.id,
        });
        setFetchedCosmetics(equipped);
        onCosmeticsUpdated?.(equipped ?? purchased);
        applyPaletteVariables(tile.id);
        setProfileTheme(themeId, defaultConfig);
        setPaletteMode('theme');
        setColorPalette(tile.id);
      } else {
        const equipped = await userService.equipCosmetics({
          globalTheme: tile.id as ExclusiveThemeId | ProfileThemePaletteId,
          paletteMode: 'palette',
        });
        setFetchedCosmetics(equipped);
        onCosmeticsUpdated?.(equipped ?? purchased);
        applyPaletteVariables(tile.id);
        setColorPalette(tile.id);
        if (strictMode) setPaletteMode('palette');
      }
      setLockedModalTile(null);
      toast.success(`¡Desbloqueaste y activaste ${tile.catalogItem.name}!`);
    } catch (err: any) {
      toast.error(err?.message || 'No pudimos desbloquear esta paleta.');
    } finally {
      setBusyId(null);
    }
  };

  const renderLockedSheetContent = (tile: PaletteTile) => {
    const catalogItem = tile.catalogItem;
    const purchaseCheck = getPurchaseCheck(catalogItem);
    const currentPoints = cosmetics?.cosmeticPoints ?? 0;
    const isPurchasing = busyId === tile.id;

    const isPlanOnlyGate =
      (tile.kind === 'base' && !canUseCustomPalettes) ||
      Boolean(catalogItem?.requiredTier && catalogItem.price <= 0);

    const canBuyWithPoints = Boolean(catalogItem && purchaseCheck?.ok);
    const includedInTierLabel = catalogItem?.includedInTier
      ? catalogItem.includedInTier.toUpperCase()
      : null;

    const categoryLabel =
      tile.kind === 'base'
        ? 'Paleta base'
        : tile.kind === 'exclusive'
          ? 'Paleta exclusiva'
          : 'Paleta de tema de perfil';

    const descriptionText =
      catalogItem?.description ??
      'Personalizá botones, acentos y badges en toda la app con esta combinación de colores.';

    const upgradeReason =
      tile.kind === 'base'
        ? 'Las paletas de color adicionales están disponibles en el plan Pro.'
        : catalogItem?.requiredTier
          ? `La paleta ${catalogItem.name} está incluida en el plan ${catalogItem.requiredTier.toUpperCase()}.`
          : includedInTierLabel
            ? `${catalogItem?.name ?? tile.config.label} está incluida gratis con el plan ${includedInTierLabel}.`
            : 'Desbloqueá más paletas y cosméticos con una membresía.';

    return (
      <div className="space-y-4">
        {/* Preview de colores */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {tile.config.preview.map((color, i) => (
                <span
                  key={i}
                  className="h-7 w-7 rounded-full border border-[var(--border-subtle)] shadow-xs"
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
              <Lock className="h-3 w-3" aria-hidden="true" />
              {categoryLabel}
            </span>
          </div>

          <div
            className="mt-3 h-2 w-full rounded-full"
            style={{
              background: `linear-gradient(90deg, ${tile.config.preview.join(', ')})`,
            }}
          />

          <p className="mt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
            {descriptionText}
          </p>
        </div>

        {/* Estado y requisitos */}
        {canBuyWithPoints && catalogItem ? (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--text-muted)]">Precio</span>
              <span className="inline-flex items-center gap-1 font-bold text-[var(--text-primary)]">
                <Coins className="h-3.5 w-3.5 text-[var(--status-warning)]" aria-hidden="true" />
                {catalogItem.price} pts
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--text-muted)]">Tus puntos disponibles</span>
              <span className="font-semibold text-[var(--text-secondary)]">
                {currentPoints} pts
              </span>
            </div>
            {tile.kind === 'profileTheme' ? (
              <p className="pt-1 text-[11px] leading-snug text-[var(--text-muted)]">
                Al desbloquear <strong>{catalogItem.name}</strong> obtenés el tema de perfil y su paleta para toda la app.
              </p>
            ) : null}
          </div>
        ) : isPlanOnlyGate ? (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] p-3.5">
            <p className="flex items-start gap-2 text-xs leading-relaxed text-[var(--text-secondary)]">
              <Crown className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-warning)]" aria-hidden="true" />
              <span>{upgradeReason}</span>
            </p>
          </div>
        ) : (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] p-3.5 space-y-2">
            <p className="flex items-start gap-2 text-xs font-medium leading-relaxed text-[var(--text-primary)]">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
              <span>
                {purchaseCheck?.reason ||
                  'Aún no cumplís los requisitos para desbloquear esta paleta.'}
              </span>
            </p>
            {catalogItem ? (
              <div className="flex flex-wrap gap-2 pt-0.5 text-[11px] text-[var(--text-muted)]">
                {catalogItem.requiredLevel ? (
                  <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-2 py-0.5 font-medium">
                    Nivel {catalogItem.requiredLevel} requerido
                  </span>
                ) : null}
                {catalogItem.price > 0 ? (
                  <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-2 py-0.5 font-medium">
                    {catalogItem.price} pts (tenés {currentPoints})
                  </span>
                ) : null}
                {tile.kind === 'profileTheme' ? (
                  <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-2 py-0.5 font-medium">
                    Requiere tema {catalogItem.name}
                  </span>
                ) : null}
              </div>
            ) : null}
            {includedInTierLabel ? (
              <p className="pt-1 text-[11px] leading-snug text-[var(--text-muted)]">
                También incluida gratis con el plan <strong>{includedInTierLabel}</strong>.
              </p>
            ) : null}
          </div>
        )}

        {/* Acciones */}
        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
          {canBuyWithPoints && catalogItem ? (
            <>
              <button
                type="button"
                disabled={isPurchasing}
                onClick={() => setLockedModalTile(null)}
                className="min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-4 py-2 text-sm font-semibold text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-raised)] disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isPurchasing}
                onClick={() => void handleConfirmPurchase(tile)}
                className="min-h-[44px] rounded-xl bg-[var(--accent-fill)] px-5 py-2 text-sm font-semibold text-[var(--on-accent)] shadow-sm transition-colors hover:bg-[var(--accent-fill-hover)] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                {isPurchasing
                  ? 'Desbloqueando…'
                  : `Desbloquear por ${catalogItem.price} pts`}
              </button>
            </>
          ) : isPlanOnlyGate ? (
            <>
              <button
                type="button"
                onClick={() => setLockedModalTile(null)}
                className="min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-4 py-2 text-sm font-semibold text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-raised)]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  setLockedModalTile(null);
                  openUpgrade(upgradeReason);
                }}
                className="min-h-[44px] rounded-xl bg-[var(--accent-fill)] px-5 py-2 text-sm font-semibold text-[var(--on-accent)] shadow-sm transition-colors hover:bg-[var(--accent-fill-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                Ver planes
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setLockedModalTile(null)}
                className="min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-4 py-2 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-raised)]"
              >
                Cerrar
              </button>
              {includedInTierLabel ? (
                <button
                  type="button"
                  onClick={() => {
                    setLockedModalTile(null);
                    openUpgrade(upgradeReason);
                  }}
                  className="min-h-[44px] rounded-xl bg-[var(--accent-fill)] px-5 py-2 text-sm font-semibold text-[var(--on-accent)] shadow-sm transition-colors hover:bg-[var(--accent-fill-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                >
                  Ver planes
                </button>
              ) : null}
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <SettingsGroup
        title={title}
        footer="Elegí el color principal de botones, acentos y badges en toda la app."
      >
        <div className="space-y-4 p-3.5">
          {hasEquippedTheme || strictMode ? (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] p-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  Aplicar {equippedThemeName} en toda la app
                </p>
                <p className="mt-0.5 text-[11px] leading-snug text-[var(--text-muted)]">
                  {strictMode
                    ? 'El fondo y los colores del tema se aplican en toda la app.'
                    : 'El tema solo decora tu perfil; tu paleta pinta el resto.'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={strictMode}
                aria-label={`Aplicar ${equippedThemeName} en toda la app`}
                onClick={() => handlePaletteModeChange(strictMode ? 'palette' : 'theme')}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                  strictMode ? 'bg-[var(--accent-fill)]' : 'bg-[var(--progress-track)]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-[#ffffff] shadow transition-transform ${
                    strictMode ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          ) : null}

          <div className="space-y-4">
            {sections.map((section, sectionIdx) => (
              <section
                key={section.id}
                aria-label={section.title}
                className={
                  sectionIdx > 0
                    ? 'border-t border-[var(--divider)] pt-3.5'
                    : undefined
                }
              >
                <div className="mb-2 flex items-baseline justify-between gap-2">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    {section.title}
                  </h3>
                  <span className="truncate text-[10px] text-[var(--text-muted)]">
                    {section.subtitle}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {section.tiles.map((tile) => {
                    const active =
                      tile.kind === 'profileTheme'
                        ? strictMode && profileTheme === tile.id
                        : !strictMode && colorPalette === tile.id;
                    const locked = isTileLocked(tile);
                    const isBusy = busyId === tile.id;

                    return (
                      <button
                        key={tile.id}
                        type="button"
                        disabled={busyId !== null && !isBusy}
                        onClick={(e) => handleSelectTile(tile, e)}
                        aria-pressed={active}
                        data-locked={locked ? 'true' : 'false'}
                        className={`relative flex min-h-[86px] flex-col items-start justify-between rounded-xl border p-3 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                          locked
                            ? 'border-dashed border-[var(--border-subtle)] bg-[var(--surface-raised)]/65 hover:border-[var(--border-control)] hover:bg-[var(--surface-raised)]'
                            : active
                              ? 'border-[var(--accent-fill)] bg-[var(--accent-soft)] shadow-sm'
                              : 'border-[var(--border-subtle)] bg-[var(--surface-inset)] hover:bg-[var(--surface-raised)]'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <div className="flex gap-1">
                            {tile.config.preview.map((color, i) => (
                              <span
                                key={i}
                                className="h-3.5 w-3.5 rounded-full border border-[var(--border-subtle)] shadow-2xs"
                                style={{ backgroundColor: color }}
                              />
                            ))}
                          </div>
                          {locked ? (
                            <span
                              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-inset)] text-[var(--text-muted)]"
                              aria-hidden="true"
                            >
                              <Lock className="h-2.5 w-2.5" strokeWidth={2.5} />
                            </span>
                          ) : active ? (
                            <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--accent-fill)] text-[var(--on-accent)]">
                              <Check className="h-2.5 w-2.5" strokeWidth={3} />
                            </span>
                          ) : null}
                        </div>

                        <div className="mt-2 w-full">
                          <p
                            className={`truncate text-xs font-semibold ${
                              locked
                                ? 'text-[var(--text-muted)]'
                                : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {isBusy ? 'Desbloqueando…' : tile.config.label}
                          </p>
                          {locked ? (
                            <div className="mt-1 flex flex-wrap items-center gap-1">
                              {tile.kind === 'profileTheme' ? (
                                <span className="rounded border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-1.5 py-px text-[9px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                                  Tema
                                </span>
                              ) : null}
                              {tile.tierBadge ? (
                                <span
                                  className={`rounded px-1.5 py-px text-[9px] font-bold uppercase tracking-wide ${
                                    tile.tierBadge === 'ELITE'
                                      ? 'bg-[color-mix(in_srgb,var(--status-warning)_16%,transparent)] text-[var(--status-warning)]'
                                      : 'bg-[color-mix(in_srgb,var(--status-info)_16%,transparent)] text-[var(--status-info)]'
                                  }`}
                                >
                                  {tile.tierBadge}
                                </span>
                              ) : null}
                              {tile.badgeText ? (
                                <span className="rounded border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-1.5 py-px text-[9px] font-semibold text-[var(--text-muted)]">
                                  {tile.badgeText}
                                </span>
                              ) : null}
                            </div>
                          ) : tile.tierBadge ? (
                            <p className="mt-0.5 flex items-center gap-1 text-[10px] font-medium text-[var(--text-secondary)]">
                              <span
                                className={`rounded px-1 py-px text-[9px] font-bold uppercase tracking-wide ${
                                  tile.tierBadge === 'ELITE'
                                    ? 'bg-[color-mix(in_srgb,var(--status-warning)_18%,transparent)] text-[var(--status-warning)]'
                                    : 'bg-[color-mix(in_srgb,var(--status-info)_18%,transparent)] text-[var(--status-info)]'
                                }`}
                              >
                                {tile.tierBadge}
                              </span>
                            </p>
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        </div>
      </SettingsGroup>

      <BottomSheet
        open={lockedModalTile !== null}
        onClose={() => {
          if (!busyId) setLockedModalTile(null);
        }}
        title={lockedModalTile?.config.label ?? 'Paleta bloqueada'}
        description={
          lockedModalTile?.kind === 'profileTheme'
            ? 'Esta paleta pertenece a un tema de perfil.'
            : 'Esta paleta está bloqueada.'
        }
      >
        {lockedModalTile ? renderLockedSheetContent(lockedModalTile) : null}
      </BottomSheet>
    </>
  );
}
