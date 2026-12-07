'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Check,
  Coins,
  Crown,
  Eye,
  Frame,
  Image as ImageIcon,
  Layers,
  Lock,
  Palette,
  Pin,
  RotateCcw,
  Save,
  Sparkles,
  Tag,
} from 'lucide-react';
import toast from 'react-hot-toast';
import BottomSheet from './BottomSheet';
import AvatarFrame from './AvatarFrame';
import ProfileBannerArt from './ProfileBannerArt';
import { getAchievementIcon } from './AchievementIcon';
import { userService, type UserCosmeticsResponse } from '@/lib/api/users';
import {
  canPurchaseCosmetic,
  COSMETICS_CATALOG,
  getTitleDisplayLabel,
  isCosmeticUnlocked,
  type CosmeticCatalogItem,
  type CosmeticCategory,
  type EquippedCosmeticsState,
  type ProfileAvatarFrame,
  type ProfileBannerId,
  type ProfileCardFinish,
  type ProfileThemeConfig,
  type ProfileThemeId,
} from '@/lib/utils/cosmeticsCatalog';
import {
  getDefaultCustomForTheme,
  getProfileThemeById,
} from '@/lib/themes/profileThemes';
import { getInitial } from '@/lib/utils/display';
import { isTierAtLeast } from '@/lib/plans/entitlements';
import { usePlan } from '@/hooks/usePlan';
import { useResolvedAppearance } from '@/hooks/useResolvedAppearance';
import { useThemeStore } from '@/store/useThemeStore';
import type { ProfileThemePreviewState } from './ProfileThemePreviewBar';
import '@/styles/profile-themes-pack-a.css';
import '@/styles/profile-themes-pack-b.css';

export type CustomizeTab = CosmeticCategory | 'pins';

interface CustomizeProfileSheetProps {
  open: boolean;
  onClose: () => void;
  initialTab?: CustomizeTab;
  userName: string;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  cosmeticsState: UserCosmeticsResponse | null;
  onCosmeticsUpdated: (next: UserCosmeticsResponse) => void;
  onStartThemePreview?: (preview: ProfileThemePreviewState) => void;
}

const TABS: Array<{ id: CustomizeTab; label: string; icon: typeof Frame }> = [
  { id: 'avatarFrame', label: 'Marcos', icon: Frame },
  { id: 'profileTheme', label: 'Escenas', icon: Layers },
  { id: 'globalTheme', label: 'Temas', icon: Palette },
  { id: 'cardFinish', label: 'Acabados', icon: Sparkles },
  { id: 'banner', label: 'Portadas', icon: ImageIcon },
  { id: 'title', label: 'Títulos', icon: Tag },
  { id: 'pins', label: 'Vitrina', icon: Pin },
];

const RARITY_STYLES: Record<string, { label: string; className: string }> = {
  common: { label: 'Común', className: 'text-[var(--text-muted)]' },
  rare: { label: 'Raro', className: 'text-sky-700 dark:text-sky-400' },
  epic: { label: 'Épico', className: 'text-purple-700 dark:text-purple-300' },
  legendary: { label: 'Legendario', className: 'text-amber-700 dark:text-amber-400' },
};

export default function CustomizeProfileSheet({
  open,
  onClose,
  initialTab = 'avatarFrame',
  userName,
  avatarUrl,
  bannerUrl,
  cosmeticsState,
  onCosmeticsUpdated,
  onStartThemePreview,
}: CustomizeProfileSheetProps) {
  const [activeTab, setActiveTab] = useState<CustomizeTab>(initialTab);
  const [previewItem, setPreviewItem] = useState<CosmeticCatalogItem | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const listScrollRef = useRef<HTMLDivElement>(null);
  const { openUpgrade } = usePlan();
  const appearance = useResolvedAppearance();
  const setColorPalette = useThemeStore((s) => s.setColorPalette);

  const equipped = useMemo<EquippedCosmeticsState>(
    () =>
      cosmeticsState?.equipped ?? {
        avatarFrame: 'none',
        cardFinish: 'matte',
        banner: 'none',
        globalTheme: null,
        title: null,
        profileTheme: 'none',
        profileThemeConfig: null,
        pinnedAchievementCodes: [],
      },
    [cosmeticsState?.equipped]
  );

  const equippedThemeDef = useMemo(
    () => getProfileThemeById(equipped.profileTheme),
    [equipped.profileTheme]
  );

  const [draftConfig, setDraftConfig] = useState<ProfileThemeConfig>(() => {
    if (equipped.profileThemeConfig) return { ...equipped.profileThemeConfig };
    return getDefaultCustomForTheme(
      equipped.profileTheme === 'none' ? 'default-flat' : equipped.profileTheme
    );
  });

  useEffect(() => {
    if (equipped.profileTheme === 'none') return;
    if (equipped.profileThemeConfig) {
      setDraftConfig({ ...equipped.profileThemeConfig });
    } else {
      setDraftConfig(getDefaultCustomForTheme(equipped.profileTheme));
    }
  }, [equipped.profileTheme, equipped.profileThemeConfig]);

  const unlockCtx = useMemo(
    () => ({
      level: cosmeticsState?.level ?? 1,
      planTier: cosmeticsState?.planTier ?? 'basico',
      ownedIds: new Set(cosmeticsState?.ownedIds ?? []),
      unlockedAchievementTitles: new Set(
        (cosmeticsState?.unlockedAchievements ?? []).map((a) => a.title)
      ),
      unlockedAchievementCodes: new Set(
        (cosmeticsState?.unlockedAchievements ?? [])
          .map((a) => a.code)
          .filter((c): c is string => Boolean(c))
      ),
    }),
    [cosmeticsState]
  );

  const previewEquipped = useMemo<EquippedCosmeticsState>(() => {
    if (!previewItem) return equipped;
    return {
      ...equipped,
      ...(previewItem.category === 'avatarFrame'
        ? { avatarFrame: previewItem.id as ProfileAvatarFrame }
        : {}),
      ...(previewItem.category === 'cardFinish'
        ? { cardFinish: previewItem.id as ProfileCardFinish }
        : {}),
      ...(previewItem.category === 'banner'
        ? { banner: previewItem.id as ProfileBannerId }
        : {}),
      ...(previewItem.category === 'profileTheme'
        ? { profileTheme: previewItem.id as ProfileThemeId }
        : {}),
      ...(previewItem.category === 'title' ? { title: previewItem.id } : {}),
    };
  }, [equipped, previewItem]);

  const previewThemeDef = useMemo(
    () => getProfileThemeById(previewEquipped.profileTheme),
    [previewEquipped.profileTheme]
  );

  const activeCustomThemeId: ProfileThemeId =
    previewItem?.category === 'profileTheme'
      ? (previewItem.id as ProfileThemeId)
      : equipped.profileTheme;

  const activeCustomThemeDef = useMemo(
    () => getProfileThemeById(activeCustomThemeId),
    [activeCustomThemeId]
  );

  const previewThemeConfig = useMemo<ProfileThemeConfig | null>(() => {
    if (!previewThemeDef) return null;
    if (previewThemeDef.id === activeCustomThemeId) {
      return draftConfig;
    }
    return { ...previewThemeDef.defaultCustom };
  }, [previewThemeDef, activeCustomThemeId, draftConfig]);

  const handleSelectItem = (item: CosmeticCatalogItem) => {
    setPreviewItem(item);
    if (item.category === 'profileTheme' && item.id !== 'none') {
      const themeId = item.id as ProfileThemeId;
      if (themeId === equipped.profileTheme && equipped.profileThemeConfig) {
        setDraftConfig({ ...equipped.profileThemeConfig });
      } else {
        setDraftConfig(getDefaultCustomForTheme(themeId));
      }
    }
  };

  const categoryItems = useMemo(() => {
    if (activeTab === 'pins') return [];
    return COSMETICS_CATALOG.filter((item) => item.category === activeTab);
  }, [activeTab]);

  const handleEquip = async (item: CosmeticCatalogItem) => {
    if (busyId) return;
    setBusyId(item.id);
    try {
      const payload =
        item.category === 'avatarFrame'
          ? { avatarFrame: item.id }
          : item.category === 'cardFinish'
            ? { cardFinish: item.id }
            : item.category === 'banner'
              ? { banner: item.id }
              : item.category === 'globalTheme'
                ? { globalTheme: item.id }
                : item.category === 'profileTheme'
                  ? {
                      profileTheme: item.id,
                      ...(item.id !== 'none'
                        ? {
                            profileThemeConfig: getDefaultCustomForTheme(
                              item.id as ProfileThemeId
                            ),
                          }
                        : {}),
                    }
                  : { title: equipped.title === item.id ? null : item.id };

      const updated = await userService.equipCosmetics(payload);
      onCosmeticsUpdated(updated);
      setPreviewItem(null);

      if (item.category === 'globalTheme') {
        const nextTheme = item.id as any;
        setColorPalette(nextTheme);
        if (typeof document !== 'undefined') {
          document.documentElement.setAttribute('data-palette', nextTheme);
          ['400', '500', '600', '700', '900', '950'].forEach((s) =>
            document.documentElement.style.removeProperty(`--color-rose-${s}`)
          );
        }
      }
      toast.success(
        item.category === 'title' && equipped.title === item.id
          ? 'Título desequipado.'
          : `${item.name} equipado.`
      );
    } catch (error: any) {
      toast.error(error?.message || 'No pudimos equipar este cosmético.');
    } finally {
      setBusyId(null);
    }
  };

  const handleResetTheme = async () => {
    if (busyId) return;
    setBusyId('reset-theme');
    try {
      const updated = await userService.equipCosmetics({ globalTheme: null });
      onCosmeticsUpdated(updated);
      setColorPalette('pink-neon');
      if (typeof document !== 'undefined') {
        document.documentElement.setAttribute('data-palette', 'pink-neon');
      }
      toast.success('Volviste a la paleta base.');
    } catch (error: any) {
      toast.error(error?.message || 'No pudimos restaurar el tema.');
    } finally {
      setBusyId(null);
    }
  };

  const handlePurchase = async (item: CosmeticCatalogItem) => {
    if (busyId) return;
    setBusyId(item.id);
    try {
      const purchased = await userService.purchaseCosmetic(item.id);
      onCosmeticsUpdated(purchased);
      toast.success(`¡Compraste ${item.name}!`);
      // Auto-equipar tras comprar para gratificación inmediata
      const equipPayload =
        item.category === 'avatarFrame'
          ? { avatarFrame: item.id }
          : item.category === 'cardFinish'
            ? { cardFinish: item.id }
            : item.category === 'banner'
              ? { banner: item.id }
              : item.category === 'globalTheme'
                ? { globalTheme: item.id }
                : item.category === 'profileTheme'
                  ? {
                      profileTheme: item.id,
                      ...(item.id !== 'none'
                        ? {
                            profileThemeConfig: getDefaultCustomForTheme(
                              item.id as ProfileThemeId
                            ),
                          }
                        : {}),
                    }
                  : { title: item.id };
      const equippedRes = await userService.equipCosmetics(equipPayload);
      onCosmeticsUpdated(equippedRes);
      if (item.category === 'globalTheme') {
        setColorPalette(item.id as any);
        if (typeof document !== 'undefined') {
          document.documentElement.setAttribute('data-palette', item.id);
        }
      }
      setPreviewItem(null);
    } catch (error: any) {
      toast.error(error?.message || 'No pudimos completar la compra.');
    } finally {
      setBusyId(null);
    }
  };

  const handleTogglePin = async (pinKey: string, achTitle: string) => {
    if (busyId) return;
    const current = equipped.pinnedAchievementCodes || [];
    const exists = current.includes(pinKey) || current.includes(achTitle);
    if (!exists && current.length >= 3) {
      toast.error('Podés fijar hasta 3 insignias en tu vitrina.');
      return;
    }
    const nextPins = exists
      ? current.filter((t) => t !== pinKey && t !== achTitle)
      : [...current, pinKey];

    setBusyId(pinKey);
    try {
      const updated = await userService.equipCosmetics({
        pinnedAchievementCodes: nextPins,
      });
      onCosmeticsUpdated(updated);
    } catch (error: any) {
      toast.error(error?.message || 'No pudimos actualizar tu vitrina.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveThemeConfig = async () => {
    if (busyId || equipped.profileTheme === 'none') return;
    setBusyId('save-theme-config');
    try {
      const updated = await userService.equipCosmetics({
        profileTheme: equipped.profileTheme,
        profileThemeConfig: draftConfig,
      });
      onCosmeticsUpdated(updated);
      toast.success('Ajustes del tema guardados.');
    } catch (error: any) {
      toast.error(error?.message || 'No pudimos guardar los ajustes del tema.');
    } finally {
      setBusyId(null);
    }
  };

  const handleResetThemeConfig = () => {
    if (!activeCustomThemeDef) return;
    setDraftConfig({ ...activeCustomThemeDef.defaultCustom });
  };

  const finishClass =
    previewEquipped.cardFinish !== 'matte'
      ? `pv2-finish-${previewEquipped.cardFinish}`
      : '';
  const previewTitleLabel = getTitleDisplayLabel(previewEquipped.title);

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Personalizar perfil y Tienda"
      description="Usá tus Puntos de Constancia sin perder tu nivel."
      disableBodyScroll
    >
      <div className="flex min-h-0 flex-1 flex-col">
        {/* Sección fija superior: saldo, preview en vivo y tabs */}
        <div
          className="shrink-0 space-y-2.5 border-b pb-2.5"
          style={{ borderColor: 'var(--divider)' }}
        >
          {/* Barra de saldo y nivel */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3 py-2" style={{ backgroundColor: 'var(--surface-inset)', borderColor: 'var(--border-subtle)' }}>
          <div className="flex items-center gap-2">
            <Coins size={16} style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
            <span className="pv2-num text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
              {(cosmeticsState?.cosmeticPoints ?? 0).toLocaleString('es-AR')} pts
            </span>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              disponibles
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="pv2-chip">Nivel {cosmeticsState?.level ?? 1}</span>
            <span className="pv2-chip uppercase">{cosmeticsState?.planTier ?? 'basico'}</span>
          </div>
        </div>

        {/* Preview en vivo */}
        <div
          className={`relative overflow-hidden rounded-2xl border transition-all ${finishClass} ${previewThemeDef ? previewThemeDef.className : ''}`}
          style={{
            backgroundColor: 'var(--surface-card)',
            borderColor: 'var(--border-subtle)',
            ...(previewThemeDef && previewThemeConfig
              ? (previewThemeDef.buildCssVars(previewThemeConfig) as React.CSSProperties)
              : {}),
          }}
        >
          {previewThemeDef && previewThemeConfig
            ? previewThemeDef.renderBackdrop(previewThemeConfig, appearance)
            : null}
          <div className="relative z-10 h-14 w-full overflow-hidden sm:h-20">
            {previewEquipped.banner !== 'none' ? (
              <ProfileBannerArt banner={previewEquipped.banner} />
            ) : bannerUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={bannerUrl} alt="" className="h-full w-full object-cover" />
            ) : previewThemeDef ? (
              <div className="h-full w-full" />
            ) : (
              <div
                className="h-full w-full"
                style={{
                  backgroundColor: 'var(--surface-inset)',
                  backgroundImage:
                    'radial-gradient(circle at 28% 28%, color-mix(in srgb, var(--accent-fill) 28%, transparent), transparent 62%)',
                }}
              />
            )}
          </div>
          <div
            className="ptheme-sheet relative z-10 -mt-6 flex flex-col items-center rounded-t-2xl border-t px-3.5 pb-3 text-center sm:-mt-7 sm:px-4 sm:pb-4"
            style={{
              backgroundColor: 'var(--surface-card)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="ptheme-avatar-wrap relative -mt-4">
              {previewThemeDef && previewThemeConfig
                ? previewThemeDef.renderAvatarOverlay?.(previewThemeConfig, appearance)
                : null}
              <AvatarFrame frame={previewEquipped.avatarFrame} size="md">
                {avatarUrl && failedAvatarUrl !== avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatarUrl}
                    alt=""
                    onError={() => setFailedAvatarUrl(avatarUrl)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div
                    className="flex h-full w-full items-center justify-center text-base font-semibold uppercase"
                    style={{ backgroundColor: 'var(--surface-inset)', color: 'var(--accent-text)' }}
                  >
                    {getInitial(userName)}
                  </div>
                )}
              </AvatarFrame>
            </div>
            <p className="mt-2 text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              {userName || 'Tu perfil'}
            </p>
            {previewTitleLabel ? (
              <span
                className="mt-0.5 text-[11px] font-semibold tracking-wide"
                style={{ color: 'var(--accent-text)' }}
              >
                {previewTitleLabel}
              </span>
            ) : null}
          </div>
        </div>

        {/* Tabs de categorías */}
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setPreviewItem(null);
                  if (listScrollRef.current) {
                    listScrollRef.current.scrollTop = 0;
                  }
                }}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors"
                style={{
                  backgroundColor: active ? 'var(--accent-fill)' : 'var(--surface-inset)',
                  borderColor: active ? 'var(--accent-fill)' : 'var(--border-subtle)',
                  color: active ? 'var(--on-accent)' : 'var(--text-secondary)',
                }}
              >
                <Icon size={13} aria-hidden="true" />
                {tab.label}
              </button>
            );
          })}
        </div>
        </div>

        {/* Contenido scrollable de la pestaña */}
        <div
          ref={listScrollRef}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain pt-3 pb-5"
        >
        {activeTab === 'pins' ? (
          <div className="space-y-2.5">
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Elegí hasta 3 logros desbloqueados para lucir en tu perfil y al compartir ({equipped.pinnedAchievementCodes.length}/3).
            </p>
            {(cosmeticsState?.unlockedAchievements ?? []).length === 0 ? (
              <div className="pv2-inset p-4 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                Todavía no desbloqueaste logros. ¡Completá metas del reto para sumarlos acá!
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(cosmeticsState?.unlockedAchievements ?? []).map((ach) => {
                  const pinKey = ach.code || ach.title;
                  const pinned =
                    equipped.pinnedAchievementCodes.includes(pinKey) ||
                    equipped.pinnedAchievementCodes.includes(ach.title);
                  const AchIcon = getAchievementIcon(ach.code || '', ach.title);
                  return (
                    <button
                      key={pinKey}
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => handleTogglePin(pinKey, ach.title)}
                      className="flex items-center justify-between gap-2 rounded-xl border p-3 text-left transition-colors"
                      style={{
                        backgroundColor: pinned ? 'var(--surface-inset)' : 'var(--surface-card)',
                        borderColor: pinned ? 'var(--accent-fill)' : 'var(--border-subtle)',
                      }}
                    >
                      <span className="flex min-w-0 items-center gap-2 text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                        <AchIcon size={14} strokeWidth={1.75} style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
                        <span className="truncate">{ach.title}</span>
                      </span>
                      {pinned ? (
                        <span
                          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
                          style={{ backgroundColor: 'var(--accent-fill)', color: 'var(--on-accent)' }}
                        >
                          <Check size={12} strokeWidth={2.5} />
                        </span>
                      ) : (
                        <Pin size={13} style={{ color: 'var(--text-muted)' }} />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            {activeTab === 'globalTheme' && equipped.globalTheme ? (
              <button
                type="button"
                disabled={busyId !== null}
                onClick={handleResetTheme}
                className="w-full rounded-xl border px-3 py-2 text-xs font-medium transition-colors"
                style={{
                  backgroundColor: 'var(--surface-inset)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                Usar paleta base de Ajustes (desequipar tema exclusivo)
              </button>
            ) : null}

            {activeTab === 'profileTheme' &&
            activeCustomThemeId !== 'none' &&
            activeCustomThemeDef ? (
              <div
                className="space-y-3 rounded-2xl border p-3.5"
                style={{
                  backgroundColor: 'var(--surface-inset)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p
                      className="text-xs font-semibold uppercase tracking-wider"
                      style={{ color: 'var(--accent-text)' }}
                    >
                      Ajustes del tema
                    </p>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {activeCustomThemeDef.name}
                      {activeCustomThemeId !== equipped.profileTheme
                        ? ' · Vista previa local — solo vos podés verlo'
                        : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={handleResetThemeConfig}
                      className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors hover:opacity-90 disabled:opacity-50"
                      style={{
                        backgroundColor: 'var(--surface-card)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <RotateCcw size={12} aria-hidden="true" />
                      Restaurar
                    </button>
                    {activeCustomThemeId !== equipped.profileTheme ? (
                      onStartThemePreview ? (
                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() =>
                            onStartThemePreview({
                              themeId: activeCustomThemeId as Exclude<ProfileThemeId, 'none'>,
                              config: draftConfig,
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-transform active:scale-95 disabled:opacity-50"
                          style={{
                            backgroundColor: 'var(--accent-fill)',
                            color: 'var(--on-accent)',
                          }}
                        >
                          <Eye size={13} aria-hidden="true" />
                          Probar en mi perfil
                        </button>
                      ) : null
                    ) : (
                      <button
                        type="button"
                        disabled={busyId !== null}
                        onClick={() => void handleSaveThemeConfig()}
                        className="inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition-transform active:scale-95 disabled:opacity-50"
                        style={{
                          backgroundColor: 'var(--accent-fill)',
                          color: 'var(--on-accent)',
                        }}
                      >
                        <Save size={12} aria-hidden="true" />
                        {busyId === 'save-theme-config' ? 'Guardando...' : 'Guardar ajustes'}
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {(
                    [
                      ['cardDepth', activeCustomThemeDef.customLabels.cardDepth],
                      ['atmosphere', activeCustomThemeDef.customLabels.atmosphere],
                      ['glow', activeCustomThemeDef.customLabels.glow],
                      ['toneShift', activeCustomThemeDef.customLabels.toneShift],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="block space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span style={{ color: 'var(--text-secondary)' }}>{label}</span>
                        <span
                          className="pv2-num font-semibold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {draftConfig[key]}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={draftConfig[key]}
                        onChange={(e) =>
                          setDraftConfig((prev) => ({
                            ...prev,
                            [key]: Number(e.target.value),
                          }))
                        }
                        className="h-1.5 w-full cursor-pointer accent-[var(--accent-fill)]"
                      />
                    </label>
                  ))}
                </div>

                <div className="flex items-center justify-between border-t pt-2.5" style={{ borderColor: 'var(--divider)' }}>
                  <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                    Ornamentos y marco de avatar
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={draftConfig.ornaments}
                    onClick={() =>
                      setDraftConfig((prev) => ({
                        ...prev,
                        ornaments: !prev.ornaments,
                      }))
                    }
                    className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors"
                    style={{
                      backgroundColor: draftConfig.ornaments
                        ? 'var(--accent-fill)'
                        : 'var(--surface-card)',
                      borderColor: draftConfig.ornaments
                        ? 'var(--accent-fill)'
                        : 'var(--border-subtle)',
                      color: draftConfig.ornaments
                        ? 'var(--on-accent)'
                        : 'var(--text-muted)',
                    }}
                  >
                    {draftConfig.ornaments ? 'Activados' : 'Desactivados'}
                  </button>
                </div>
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {categoryItems.map((item) => {
                const unlocked = isCosmeticUnlocked(item, unlockCtx);
                const isEquipped =
                  (item.category === 'avatarFrame' && equipped.avatarFrame === item.id) ||
                  (item.category === 'cardFinish' && equipped.cardFinish === item.id) ||
                  (item.category === 'banner' && equipped.banner === item.id) ||
                  (item.category === 'globalTheme' && equipped.globalTheme === item.id) ||
                  (item.category === 'profileTheme' && equipped.profileTheme === item.id) ||
                  (item.category === 'title' && equipped.title === item.id);

                const isPreviewing = previewItem?.id === item.id && previewItem?.category === item.category;
                const purchaseCheck = canPurchaseCosmetic(item, {
                  ...unlockCtx,
                  cosmeticPoints: cosmeticsState?.cosmeticPoints ?? 0,
                });
                const tierBlocked =
                  item.requiredTier && !isTierAtLeast(unlockCtx.planTier, item.requiredTier);
                const rarity = RARITY_STYLES[item.rarity] ?? RARITY_STYLES.common;

                return (
                  <div
                    key={`${item.category}-${item.id}`}
                    onClick={() => handleSelectItem(item)}
                    className="flex cursor-pointer flex-col justify-between rounded-2xl border p-3.5 transition-colors"
                    style={{
                      backgroundColor: isEquipped || isPreviewing ? 'var(--surface-inset)' : 'var(--surface-card)',
                      borderColor: isEquipped
                        ? 'var(--accent-fill)'
                        : isPreviewing
                          ? 'var(--border-control)'
                          : 'var(--border-subtle)',
                    }}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            {item.previewColors?.length ? (
                              <span className="flex gap-0.5">
                                {item.previewColors.slice(0, 4).map((hex, i) => (
                                  <span
                                    key={i}
                                    className="h-2.5 w-2.5 rounded-full border border-[var(--border-subtle)]"
                                    style={{ backgroundColor: hex }}
                                  />
                                ))}
                              </span>
                            ) : null}
                            <span className="truncate text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                              {item.name}
                            </span>
                          </div>
                          <p className="mt-1 text-xs leading-snug" style={{ color: 'var(--text-muted)' }}>
                            {item.description}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 text-[10px] font-bold uppercase tracking-wider ${rarity.className}`}
                        >
                          {rarity.label}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 border-t pt-2.5" style={{ borderColor: 'var(--divider)' }}>
                      <div className="flex flex-wrap items-center gap-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {item.includedInTier ? (
                          <span className="inline-flex items-center gap-1 font-semibold" style={{ color: 'var(--accent-text)' }}>
                            <Crown size={11} aria-hidden="true" />
                            {item.includedInTier.toUpperCase()}
                          </span>
                        ) : item.requiredAchievementTitle ? (
                          <span className="inline-flex items-center gap-1">
                            <Award size={11} aria-hidden="true" />
                            {item.requiredAchievementTitle}
                          </span>
                        ) : item.autoUnlockLevel ? (
                          <span>Nivel {item.autoUnlockLevel}</span>
                        ) : item.requiredLevel ? (
                          <span>Req. Nivel {item.requiredLevel}</span>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {item.category === 'profileTheme' &&
                        item.id !== 'none' &&
                        onStartThemePreview ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              const themeId = item.id as Exclude<ProfileThemeId, 'none'>;
                              const targetConfig =
                                themeId === equipped.profileTheme && equipped.profileThemeConfig
                                  ? { ...equipped.profileThemeConfig }
                                  : themeId === activeCustomThemeId
                                    ? draftConfig
                                    : getDefaultCustomForTheme(themeId);
                              onStartThemePreview({ themeId, config: targetConfig });
                            }}
                            title="Probar escena en tu perfil"
                            className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors hover:opacity-90"
                            style={{
                              backgroundColor: 'var(--surface-inset)',
                              borderColor: 'var(--border-subtle)',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            <Eye size={12} aria-hidden="true" />
                            Probar
                          </button>
                        ) : null}

                        {unlocked ? (
                          <button
                            type="button"
                            disabled={busyId !== null || (isEquipped && item.category !== 'title')}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleEquip(item);
                            }}
                            className="rounded-xl px-3 py-1.5 text-xs font-semibold transition-transform active:scale-95 disabled:opacity-65"
                            style={{
                              backgroundColor: isEquipped ? 'var(--surface-card)' : 'var(--accent-fill)',
                              color: isEquipped ? 'var(--accent-text)' : 'var(--on-accent)',
                              border: isEquipped ? '1px solid var(--accent-fill)' : 'none',
                            }}
                          >
                            {isEquipped
                              ? item.category === 'title'
                                ? 'Quitar'
                                : 'Equipado'
                              : 'Equipar'}
                          </button>
                        ) : tierBlocked && item.price === 0 ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openUpgrade(
                                `${item.name} es exclusivo del plan ${item.requiredTier?.toUpperCase()}.`
                              );
                            }}
                            className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold"
                            style={{
                              borderColor: 'var(--accent-fill)',
                              color: 'var(--accent-text)',
                            }}
                          >
                            <Crown size={12} aria-hidden="true" />
                            Plan {item.requiredTier?.toUpperCase()}
                          </button>
                        ) : item.price > 0 ? (
                          <button
                            type="button"
                            disabled={busyId !== null || !purchaseCheck.ok}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handlePurchase(item);
                            }}
                            title={purchaseCheck.reason}
                            className="inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition-transform active:scale-95 disabled:opacity-50"
                            style={{
                              backgroundColor: purchaseCheck.ok ? 'var(--accent-fill)' : 'var(--surface-inset)',
                              color: purchaseCheck.ok ? 'var(--on-accent)' : 'var(--text-muted)',
                            }}
                          >
                            {!purchaseCheck.ok ? <Lock size={11} aria-hidden="true" /> : <Coins size={11} aria-hidden="true" />}
                            {item.price} pts
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                            <Lock size={11} aria-hidden="true" />
                            Bloqueado
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        </div>
      </div>
    </BottomSheet>
  );
}
