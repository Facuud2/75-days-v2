'use client';

import { useMemo } from 'react';
import {
  Check,
  Coins,
  Crown,
  Eye,
  Lock,
  Store,
  X,
} from 'lucide-react';
import {
  canPurchaseCosmetic,
  COSMETICS_CATALOG,
  isCosmeticUnlocked,
  type CosmeticUnlockContext,
  type ProfileThemeConfig,
  type ProfileThemeId,
} from '@/lib/utils/cosmeticsCatalog';
import { getProfileThemeById } from '@/lib/themes/profileThemes';
import { isTierAtLeast, type PlanTier } from '@/lib/plans/entitlements';
import type { UserCosmeticsResponse } from '@/lib/api/users';

export interface ProfileThemePreviewState {
  themeId: Exclude<ProfileThemeId, 'none'>;
  config: ProfileThemeConfig;
}

interface ProfileThemePreviewBarProps {
  preview: ProfileThemePreviewState;
  cosmeticsState: UserCosmeticsResponse | null;
  fallbackLevel: number;
  fallbackPlanTier: PlanTier;
  fallbackPoints: number;
  busy?: boolean;
  onChangeConfig?: (next: ProfileThemeConfig) => void;
  onEquip: (preview: ProfileThemePreviewState) => Promise<void> | void;
  onPurchaseAndEquip: (preview: ProfileThemePreviewState) => Promise<void> | void;
  onOpenUpgrade: (requiredTier?: PlanTier) => void;
  onOpenStore: () => void;
  onExit: () => void;
}

export default function ProfileThemePreviewBar({
  preview,
  cosmeticsState,
  fallbackLevel,
  fallbackPlanTier,
  fallbackPoints,
  busy = false,
  onEquip,
  onPurchaseAndEquip,
  onOpenUpgrade,
  onOpenStore,
  onExit,
}: ProfileThemePreviewBarProps) {
  const themeDef = useMemo(
    () => getProfileThemeById(preview.themeId),
    [preview.themeId],
  );

  const catalogItem = useMemo(
    () =>
      COSMETICS_CATALOG.find(
        (item) =>
          item.category === 'profileTheme' && item.id === preview.themeId,
      ) ?? null,
    [preview.themeId],
  );

  const unlockCtx = useMemo<CosmeticUnlockContext & { cosmeticPoints: number }>(
    () => ({
      level: cosmeticsState?.level ?? fallbackLevel,
      planTier: cosmeticsState?.planTier ?? fallbackPlanTier,
      ownedIds: new Set(cosmeticsState?.ownedIds ?? []),
      unlockedAchievementTitles: new Set(
        (cosmeticsState?.unlockedAchievements ?? []).map((a) => a.title),
      ),
      unlockedAchievementCodes: new Set(
        (cosmeticsState?.unlockedAchievements ?? [])
          .map((a) => a.code)
          .filter((c): c is string => Boolean(c)),
      ),
      cosmeticPoints: cosmeticsState?.cosmeticPoints ?? fallbackPoints,
    }),
    [cosmeticsState, fallbackLevel, fallbackPlanTier, fallbackPoints],
  );

  const unlocked = catalogItem
    ? isCosmeticUnlocked(catalogItem, unlockCtx)
    : false;
  const purchaseCheck = catalogItem
    ? canPurchaseCosmetic(catalogItem, unlockCtx)
    : { ok: false, reason: 'No disponible.' };

  const tierGated =
    Boolean(catalogItem?.requiredTier) &&
    !isTierAtLeast(unlockCtx.planTier, catalogItem!.requiredTier!);

  const displayName = themeDef?.name ?? catalogItem?.name ?? preview.themeId;

  return (
    <div
      className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] left-1/2 z-[60] w-[min(calc(100vw-1rem),700px)] -translate-x-1/2 sm:w-[min(calc(100vw-1.5rem),700px)] lg:bottom-6"
      role="region"
      aria-label={`Vista previa de tema ${displayName}`}
    >
      {/* Barra flotante principal */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 shadow-2xl backdrop-blur-md sm:flex-nowrap sm:gap-2.5 sm:px-4"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--surface-card) 92%, transparent)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-primary)',
        }}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-inset)] text-[var(--text-primary)]">
            <Eye size={16} strokeWidth={1.9} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-[var(--text-primary)] sm:text-sm">
              Vista previa: {displayName}
            </p>
            <p className="truncate text-[11px] text-[var(--text-muted)]">Solo vos podés verlo</p>
          </div>
        </div>

        <div className="ml-auto flex shrink-0 flex-wrap items-center justify-end gap-1.5">
          {unlocked ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => onEquip(preview)}
              className="inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[var(--accent-fill)] px-3 py-1.5 text-xs font-semibold text-[var(--on-accent)] transition-transform hover:bg-[var(--accent-fill-hover)] active:scale-95 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <Check size={14} strokeWidth={2.25} aria-hidden="true" />
              <span>{busy ? 'Equipando...' : 'Equipar'}</span>
            </button>
          ) : purchaseCheck.ok && catalogItem ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => onPurchaseAndEquip(preview)}
              className="inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[var(--accent-fill)] px-3 py-1.5 text-xs font-semibold text-[var(--on-accent)] transition-transform hover:bg-[var(--accent-fill-hover)] active:scale-95 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <Coins size={13} strokeWidth={2} aria-hidden="true" />
              <span className="pv2-num">
                {busy ? 'Comprando...' : `Comprar · ${catalogItem.price} pts`}
              </span>
            </button>
          ) : tierGated && catalogItem?.requiredTier ? (
            <button
              type="button"
              onClick={() => onOpenUpgrade(catalogItem.requiredTier)}
              className="inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-xl border border-amber-500/40 bg-amber-300 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition-transform hover:bg-amber-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <Crown size={13} strokeWidth={2.2} aria-hidden="true" />
              <span>
                Ver plan {catalogItem.requiredTier.toUpperCase()}
              </span>
            </button>
          ) : (
            <span className="inline-flex min-h-9 max-w-[165px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] sm:max-w-none">
              <Lock size={12} strokeWidth={2} className="shrink-0" aria-hidden="true" />
              <span className="truncate">{purchaseCheck.reason ?? 'Bloqueado'}</span>
            </span>
          )}

          <button
            type="button"
            onClick={onOpenStore}
            className="inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-control)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            aria-label="Abrir tienda de temas"
          >
            <Store size={13} strokeWidth={2} aria-hidden="true" />
            <span className="hidden sm:inline">Tienda</span>
          </button>

          <button
            type="button"
            onClick={onExit}
            className="inline-flex min-h-9 items-center gap-1 whitespace-nowrap rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-control)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            aria-label="Salir de la vista previa"
          >
            <X size={14} strokeWidth={2} aria-hidden="true" />
            <span className="hidden sm:inline">Salir</span>
          </button>
        </div>
      </div>
    </div>
  );
}
