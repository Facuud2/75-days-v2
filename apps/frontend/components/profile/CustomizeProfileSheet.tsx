'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Award,
  Check,
  Coins,
  Crown,
  ChevronDown,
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
import ProfileThemeIntensityPicker from './ProfileThemeIntensityPicker';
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
import {
  getProfileThemePalettePreview,
  PROFILE_THEME_PALETTE,
} from '@/lib/themes/profileThemePalette';
import { getInitial } from '@/lib/utils/display';
import { isTierAtLeast } from '@/lib/plans/entitlements';
import { usePlan } from '@/hooks/usePlan';
import { useResolvedAppearance } from '@/hooks/useResolvedAppearance';
import { useThemeStore } from '@/store/useThemeStore';
import { useThemePreviewStore } from '@/store/useThemePreviewStore';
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
  { id: 'profileTheme', label: 'Temas', icon: Layers },
  { id: 'globalTheme', label: 'Colores', icon: Palette },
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
  // The sheet stays mounted between opens, so a deep link such as
  // `/profile?customize=profileTheme` must reset the tab instead of keeping the
  // one from the previous visit.
  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setCategoryMenuOpen(false);
    }
  }, [open, initialTab]);
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);
  const [previewItem, setPreviewItem] = useState<CosmeticCatalogItem | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const listScrollRef = useRef<HTMLDivElement>(null);
  const categoryMenuRef = useRef<HTMLDivElement>(null);
  const categoryListRef = useRef<HTMLDivElement>(null);
  const categoryTriggerRef = useRef<HTMLButtonElement>(null);
  const categoryListId = useId();
  const { openUpgrade } = usePlan();
  const appearance = useResolvedAppearance();
  const setColorPalette = useThemeStore((s) => s.setColorPalette);
  const setPaletteMode = useThemeStore((s) => s.setPaletteMode);
  const startGlobalThemePreview = useThemePreviewStore((s) => s.startPreview);
  const setProfileThemePreview = useThemePreviewStore((s) => s.setProfileThemePreview);
  const clearProfileThemePreview = useThemePreviewStore((s) => s.clearProfileThemePreview);
  // When equipping a scene we first ask whether the user wants to adopt its
  // colours or keep the current palette (the sheet keeps the pending theme).
  const [pendingTheme, setPendingTheme] = useState<CosmeticCatalogItem | null>(null);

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
        paletteMode: 'palette',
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

  // El ajuste fino arranca cerrado: la decisión principal es el nivel.
  const [fineTuningOpen, setFineTuningOpen] = useState(false);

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

  // The global preview bar lives outside this sheet, so exiting from it must
  // also drop the local selection; otherwise the card stays highlighted and
  // tapping it again would be a no-op.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleExit = () => setPreviewItem(null);
    window.addEventListener('theme-preview:exit', handleExit);
    return () => window.removeEventListener('theme-preview:exit', handleExit);
  }, []);

  // Cierra el dropdown al hacer clic fuera del disparador o de la lista. Se usa
  // captura y stopPropagation para que el clic no active la tarjeta subyacente.
  useEffect(() => {
    if (!categoryMenuOpen) return;

    const handleDocumentClick = (event: MouseEvent) => {
      const menu = categoryMenuRef.current;
      if (!menu || !(event.target instanceof Node)) return;
      if (menu.contains(event.target)) return;

      event.preventDefault();
      event.stopPropagation();
      setCategoryMenuOpen(false);
    };

    document.addEventListener('click', handleDocumentClick, true);
    return () => document.removeEventListener('click', handleDocumentClick, true);
  }, [categoryMenuOpen]);

  // Escape cierra solo el dropdown (no la hoja completa). El listener en fase
  // de captura evita que BottomSheet reciba el mismo Escape.
  useEffect(() => {
    if (!categoryMenuOpen) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      setCategoryMenuOpen(false);
      categoryTriggerRef.current?.focus();
    };

    document.addEventListener('keydown', handleEscape, true);
    return () => document.removeEventListener('keydown', handleEscape, true);
  }, [categoryMenuOpen]);

  // Al abrir, lleva el foco a la opción activa y la deja visible dentro del
  // listado si este tuviera scroll.
  useEffect(() => {
    if (!categoryMenuOpen) return;
    const list = categoryListRef.current;
    if (!list) return;

    const frame = requestAnimationFrame(() => {
      const options = Array.from(list.querySelectorAll<HTMLButtonElement>('[role="option"]'));
      const selected =
        options.find((option) => option.getAttribute('aria-selected') === 'true') ?? options[0];
      selected?.focus({ preventScroll: true });
      selected?.scrollIntoView({ block: 'nearest' });
    });

    return () => cancelAnimationFrame(frame);
  }, [categoryMenuOpen]);

  const handleSelectCategory = (tabId: CustomizeTab) => {
    setActiveTab(tabId);
    setCategoryMenuOpen(false);
    setPreviewItem(null);
    if (listScrollRef.current) {
      listScrollRef.current.scrollTop = 0;
    }
    requestAnimationFrame(() => categoryTriggerRef.current?.focus());
  };

  const handleCategoryListKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const list = categoryListRef.current;
    if (!list) return;

    const options = Array.from(list.querySelectorAll<HTMLButtonElement>('[role="option"]'));
    if (options.length === 0) return;

    const currentIndex = options.findIndex((option) => option === document.activeElement);

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      const nextIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % options.length;
      options[nextIndex]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      const nextIndex =
        currentIndex < 0 ? options.length - 1 : (currentIndex - 1 + options.length) % options.length;
      options[nextIndex]?.focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      options[0]?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      options[options.length - 1]?.focus();
    } else if (event.key === 'Tab') {
      setCategoryMenuOpen(false);
    }
  };

  const handleSelectItem = (item: CosmeticCatalogItem) => {
    setPreviewItem(item);
    if (item.category === 'globalTheme') {
      startGlobalThemePreview(item.id as any);
    }
    if (item.category === 'profileTheme') {
      if (item.id === 'none') {
        clearProfileThemePreview();
        return;
      }
      const themeId = item.id as Exclude<ProfileThemeId, 'none'>;
      const targetConfig =
        themeId === equipped.profileTheme && equipped.profileThemeConfig
          ? { ...equipped.profileThemeConfig }
          : getDefaultCustomForTheme(themeId);
      setDraftConfig(targetConfig);
      setProfileThemePreview(themeId, targetConfig);
    }
  };

  const categoryItems = useMemo(() => {
    if (activeTab === 'pins') return [];
    return COSMETICS_CATALOG.filter((item) => item.category === activeTab);
  }, [activeTab]);

  const handleEquip = async (item: CosmeticCatalogItem) => {
    if (busyId) return;
    // Equipping a scene asks which palette should paint the app before we
    // persist anything, so the user never gets a silent colour change.
    if (item.category === 'profileTheme' && item.id !== 'none') {
      setPendingTheme(item);
      return;
    }
    await equipItem(item, 'keep');
  };

  const equipItem = async (item: CosmeticCatalogItem, paletteChoice: 'adopt' | 'keep') => {
    if (busyId) return;
    setBusyId(item.id);
    try {
      const adoptedPalette =
        paletteChoice === 'adopt' && item.category === 'profileTheme' && item.id !== 'none'
          ? PROFILE_THEME_PALETTE[item.id as Exclude<ProfileThemeId, 'none'>] ?? null
          : null;
      const payload =
        item.category === 'avatarFrame'
          ? { avatarFrame: item.id }
          : item.category === 'cardFinish'
            ? { cardFinish: item.id }
            : item.category === 'banner'
              ? { banner: item.id }
              : item.category === 'globalTheme'
                ? { globalTheme: item.id, paletteMode: 'palette' as const }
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
                      // The scene never paints colours on its own: the palette
                      // always decides. Adopting the scene colours also equips
                      // the closest exclusive global theme so the shop and
                      // `data-palette` stay consistent.
                      paletteMode: 'palette' as const,
                      ...(adoptedPalette ? { globalTheme: adoptedPalette } : {}),
                    }
                  : { title: equipped.title === item.id ? null : item.id };

      const updated = await userService.equipCosmetics(payload);
      onCosmeticsUpdated(updated);
      setPreviewItem(null);
      setPendingTheme(null);

      if (item.category === 'globalTheme') {
        useThemePreviewStore.getState().clearPreview();
        setPaletteMode('palette');
        setColorPalette(item.id as any);
      }
      if (item.category === 'profileTheme') {
        clearProfileThemePreview();
      }
      if (adoptedPalette) {
        setPaletteMode('palette');
        setColorPalette(adoptedPalette);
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
      const updated = await userService.equipCosmetics({
        globalTheme: null,
        paletteMode: 'palette',
      });
      onCosmeticsUpdated(updated);
      useThemePreviewStore.getState().clearPreview();
      setPaletteMode('palette');
      setColorPalette('pink-neon');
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
                ? { globalTheme: item.id, paletteMode: 'palette' as const }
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
        useThemePreviewStore.getState().clearPreview();
        setPaletteMode('palette');
        setColorPalette(item.id as any);
      }
      if (item.category === 'profileTheme' && item.id !== 'none') {
        // A freshly bought scene behaves like equipping one: ask about colours.
        clearProfileThemePreview();
        setPreviewItem(null);
        setPendingTheme(item);
      } else {
        setPreviewItem(null);
      }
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
    <>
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

        {/* Selector de categorías: dropdown en lista de una sola columna */}
        <div ref={categoryMenuRef} className="relative">
          {(() => {
            const activeCategory = TABS.find((tab) => tab.id === activeTab) ?? TABS[0];
            const ActiveIcon = activeCategory.icon;
            return (
              <>
                <button
                  ref={categoryTriggerRef}
                  type="button"
                  aria-haspopup="listbox"
                  aria-expanded={categoryMenuOpen}
                  aria-controls={categoryMenuOpen ? categoryListId : undefined}
                  onClick={() => setCategoryMenuOpen((open) => !open)}
                  className="flex min-h-11 w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-fill)]"
                  style={{
                    backgroundColor: 'var(--surface-inset)',
                    borderColor: categoryMenuOpen ? 'var(--accent-fill)' : 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
                      style={{ backgroundColor: 'var(--accent-fill)', color: 'var(--on-accent)' }}
                    >
                      <ActiveIcon size={15} aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                        Sección de tienda
                      </span>
                      <span className="block truncate text-sm font-semibold">{activeCategory.label}</span>
                    </span>
                  </span>
                  <ChevronDown
                    size={17}
                    aria-hidden="true"
                    className={`shrink-0 transition-transform ${categoryMenuOpen ? 'rotate-180' : ''}`}
                    style={{ color: 'var(--text-muted)' }}
                  />
                </button>

                {categoryMenuOpen ? (
                  <div
                    ref={categoryListRef}
                    id={categoryListId}
                    role="listbox"
                    aria-label="Categorías de la tienda"
                    onKeyDown={handleCategoryListKeyDown}
                    className="absolute inset-x-0 top-full z-30 mt-2 flex max-h-[min(60vh,20rem)] flex-col gap-1 overflow-y-auto rounded-2xl border p-1.5 shadow-lg"
                    style={{
                      backgroundColor: 'var(--surface-card)',
                      borderColor: 'var(--border-control)',
                    }}
                  >
                    {TABS.map((tab) => {
                      const Icon = tab.icon;
                      const active = activeTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          role="option"
                          aria-selected={active}
                          tabIndex={-1}
                          onClick={() => handleSelectCategory(tab.id)}
                          className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition-colors hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-fill)]"
                          style={{
                            backgroundColor: active ? 'var(--accent-fill)' : 'var(--surface-inset)',
                            color: active ? 'var(--on-accent)' : 'var(--text-secondary)',
                          }}
                        >
                          <Icon size={15} aria-hidden="true" />
                          <span className="truncate">{tab.label}</span>
                          {active ? (
                            <Check
                              className="ml-auto shrink-0"
                              size={15}
                              strokeWidth={2.5}
                              aria-hidden="true"
                            />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </>
            );
          })()}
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
                Usar paleta base de Ajustes (desequipar paleta exclusiva)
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
                  <div className="min-w-0">
                    <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {activeCustomThemeDef.name}
                    </p>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {activeCustomThemeId !== equipped.profileTheme
                        ? 'Vista previa local — solo vos podés verlo'
                        : 'Tu tema equipado'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={handleResetThemeConfig}
                      aria-label="Restaurar el tema a su diseño original"
                      className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors hover:opacity-90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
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
                          className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-transform active:scale-95 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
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
                        className="inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition-transform active:scale-95 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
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

                <ProfileThemeIntensityPicker
                  baseConfig={activeCustomThemeDef.defaultCustom}
                  config={draftConfig}
                  labels={activeCustomThemeDef.customLabels}
                  onChange={setDraftConfig}
                  onReset={() => setDraftConfig({ ...activeCustomThemeDef.defaultCustom })}
                  disabled={busyId !== null}
                  fineTuningOpen={fineTuningOpen}
                  onToggleFineTuning={() => setFineTuningOpen((open) => !open)}
                />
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
                            title="Probar tema en tu perfil"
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

    {/* Palette decision after equipping a scene */}
    <BottomSheet
      open={pendingTheme !== null}
      onClose={() => setPendingTheme(null)}
      title="¿Qué paleta usamos?"
      description={
        pendingTheme
          ? `Vas a equipar ${pendingTheme.name}. Elegí si la app toma los colores del tema o mantiene tu paleta actual.`
          : undefined
      }
    >
      {pendingTheme ? (
        <div className="space-y-3 pb-2">
          <div
            className="flex items-center gap-3 rounded-xl border p-3"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-inset)' }}
          >
            <div className="flex gap-1.5" aria-hidden="true">
              {getProfileThemePalettePreview(pendingTheme.id).map((color, i) => (
                <span
                  key={i}
                  className="h-6 w-6 rounded-full border border-black/15 dark:border-white/15"
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                Paleta de {pendingTheme.name}
              </p>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Colores del tema
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={busyId !== null}
            onClick={() => void equipItem(pendingTheme, 'adopt')}
            className="flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors hover:opacity-90 disabled:opacity-50"
            style={{ borderColor: 'var(--accent-fill)', backgroundColor: 'var(--surface-card)' }}
          >
            <span>
              <span className="block text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                Usar la paleta del tema
              </span>
              <span className="block text-xs" style={{ color: 'var(--text-muted)' }}>
                La app toma los colores de {pendingTheme.name}
              </span>
            </span>
            <Check size={18} style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
          </button>

          <button
            type="button"
            disabled={busyId !== null}
            onClick={() => void equipItem(pendingTheme, 'keep')}
            className="flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors hover:opacity-90 disabled:opacity-50"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-card)' }}
          >
            <span>
              <span className="block text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                Mantener mi paleta
              </span>
              <span className="block text-xs" style={{ color: 'var(--text-muted)' }}>
                El tema aporta solo texturas y atmósfera
              </span>
            </span>
            <Palette size={18} style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </BottomSheet>
    </>
  );
}
