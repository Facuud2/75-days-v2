'use client';

import { useAuthStore } from '@/store/useAuthStore';
import {
  EXCLUSIVE_PALETTES,
  getEffectivePalette,
  PROFILE_THEME_PALETTES,
  useThemeStore,
  type ColorPalette,
} from '@/store/useThemeStore';
import { useThemePreviewStore } from '@/store/useThemePreviewStore';
import { getCachedCosmetics } from '@/lib/api/users';
import { useUIStore } from '@/store/useUIStore';
import { useChallengeStore } from '@/store/useChallengeStore';
import { useActiveWorkoutStore } from '@/store/useActiveWorkoutStore';
import { usePlan } from '@/hooks/usePlan';
import dynamic from 'next/dynamic';
import { Home, Calendar, User, Settings, LogOut, Moon, Sun, Flame, Plus, Dumbbell, Utensils, Swords } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { MotionConfig, motion } from 'motion/react';
import { startCircularReveal } from '@/lib/themeTransition';
import { getPageTransitionDirection, type PageTransitionDirection } from '@/lib/pageTransitions';
import { getLocalDateString } from '@/lib/utils/date';
import HeaderCountdownTimer from '@/components/HeaderCountdownTimer';
import { RouteContentSkeleton } from '@/components/auth/RouteBootSkeleton';
import GlobalThemePreviewBar from '@/components/profile/GlobalThemePreviewBar';

// Lazy-loaded theme sync & modal/sheet components to keep root bundle light
const AppThemeSync = dynamic(() => import('@/components/AppThemeSync'), { ssr: false });
const PlansModal = dynamic(() => import('@/components/PlansModal'), { ssr: false });
const LogMealModal = dynamic(() => import('@/components/LogMealModal'), { ssr: false });
const LogWorkoutModal = dynamic(() => import('@/components/LogWorkoutModal'), { ssr: false });
const LogWeightModal = dynamic(() => import('@/components/LogWeightModal'), { ssr: false });
const QuickActionsSheet = dynamic(() => import('@/components/QuickActionsSheet'), { ssr: false });
const LogWorkoutMenu = dynamic(() => import('@/components/LogWorkoutMenu'), { ssr: false });
const LogStepsSheet = dynamic(() => import('@/components/LogStepsSheet'), { ssr: false });
const LogoutConfirmSheet = dynamic(() => import('@/components/profile/LogoutConfirmSheet'), { ssr: false });
const MembershipSheet = dynamic(() => import('@/components/profile/MembershipSheet'), { ssr: false });
const LiveWorkoutOverlay = dynamic(() => import('@/components/fitness/LiveWorkoutOverlay'), { ssr: false });
const ActiveWorkoutBanner = dynamic(() => import('@/components/fitness/ActiveWorkoutBanner'), { ssr: false });
const FloatingAssistantButton = dynamic(() => import('@/components/ai/FloatingAssistantButton'), { ssr: false });
const FloatingAssistantSheet = dynamic(() => import('@/components/ai/FloatingAssistantSheet'), { ssr: false });

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const userId = useAuthStore((s) => s.user?.id ?? null);
  const logout = useAuthStore((s) => s.logout);
  const onboardingCompleted = useAuthStore((s) => Boolean(s.user?.onboardingCompleted));

  const appearance = useThemeStore((s) => s.appearance);
  const equippedPalette = useThemeStore((s) => s.colorPalette);
  const paletteMode = useThemeStore((s) => s.paletteMode);
  const profileTheme = useThemeStore((s) => s.profileTheme);
  const previewPalette = useThemePreviewStore((s) => s.previewPalette);
  const previewProfileTheme = useThemePreviewStore((s) => s.previewProfileTheme);
  const colorPalette = previewPalette ?? equippedPalette;
  const activeProfileTheme =
    previewProfileTheme !== null && previewProfileTheme !== 'none'
      ? previewProfileTheme
      : profileTheme;
  const hasActiveAppTheme =
    (Boolean(profileTheme) && profileTheme !== 'none') ||
    (previewProfileTheme !== null && previewProfileTheme !== 'none');
  // What actually paints the app. In strict mode the equipped theme's palette
  // wins; otherwise the user's chosen palette is the single source of colour.
  const effectivePalette = getEffectivePalette(
    colorPalette,
    paletteMode,
    activeProfileTheme,
  );
  const setAppearance = useThemeStore((s) => s.setAppearance);
  const resetTheme = useThemeStore((s) => s.resetTheme);

  const openPlansModal = useUIStore((s) => s.openPlansModal);
  const openLogMealModal = useUIStore((s) => s.openLogMealModal);
  const openLogWorkoutModal = useUIStore((s) => s.openLogWorkoutModal);
  const openLogWorkoutMenu = useUIStore((s) => s.openLogWorkoutMenu);
  const closeLogWorkoutMenu = useUIStore((s) => s.closeLogWorkoutMenu);
  const closeLogWeightModal = useUIStore((s) => s.closeLogWeightModal);
  const isPlansModalOpen = useUIStore((s) => s.isPlansModalOpen);
  const isLogMealModalOpen = useUIStore((s) => s.isLogMealModalOpen);
  const isLogWorkoutModalOpen = useUIStore((s) => s.isLogWorkoutModalOpen);
  const isLogWorkoutMenuOpen = useUIStore((s) => s.isLogWorkoutMenuOpen);
  const isQuickLogWorkout = useUIStore((s) => s.isQuickLogWorkout);
  const isLogWeightModalOpen = useUIStore((s) => s.isLogWeightModalOpen);
  const isLogStepsSheetOpen = useUIStore((s) => s.isLogStepsSheetOpen);
  const logStepsDate = useUIStore((s) => s.logStepsDate);
  const openLogStepsSheet = useUIStore((s) => s.openLogStepsSheet);
  const closeLogStepsSheet = useUIStore((s) => s.closeLogStepsSheet);
  const isQuickActionsOpen = useUIStore((s) => s.isQuickActionsOpen);
  const openQuickActions = useUIStore((s) => s.openQuickActions);
  const closeQuickActions = useUIStore((s) => s.closeQuickActions);
  const isMembershipSheetOpen = useUIStore((s) => s.isMembershipSheetOpen);
  const membershipSheetReason = useUIStore((s) => s.membershipSheetReason);
  const closeMembershipSheet = useUIStore((s) => s.closeMembershipSheet);
  const isAiAssistantOpen = useUIStore((s) => s.isAiAssistantOpen);

  const {
    tier: currentPlanTier,
    changePlanTier,
    isUpdatingPlan,
    refreshPlan,
  } = usePlan();
  const difficulty = useChallengeStore((s) => s.difficulty);
  const isActive = useChallengeStore((s) => s.isActive);
  const hasMinimizedWorkout = useActiveWorkoutStore((s) => s.isActive && s.isMinimized);
  const isWorkoutOverlayActive = useActiveWorkoutStore((s) => s.isActive || s.isPreStartPickerOpen);
  const [hasActivatedWorkout, setHasActivatedWorkout] = useState(false);
  const [hasOpenedAiAssistant, setHasOpenedAiAssistant] = useState(false);
  const [hasOpenedLogWorkoutMenu, setHasOpenedLogWorkoutMenu] = useState(false);

  if (isWorkoutOverlayActive && !hasActivatedWorkout) setHasActivatedWorkout(true);
  if (isAiAssistantOpen && !hasOpenedAiAssistant) setHasOpenedAiAssistant(true);
  if (isLogWorkoutMenuOpen && !hasOpenedLogWorkoutMenu) setHasOpenedLogWorkoutMenu(true);
  const pathname = usePathname();
  const router = useRouter();
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);
  const [navState, setNavState] = useState<{
    pendingHref: string | null;
    fromPathname: string | null;
    direction: PageTransitionDirection;
    hasNavigated: boolean;
  }>({
    pendingHref: null,
    fromPathname: null,
    direction: 'none',
    hasNavigated: false,
  });

  const isShowingPendingSkeleton =
    navState.pendingHref !== null &&
    navState.pendingHref !== pathname &&
    navState.fromPathname === pathname &&
    pathname !== '/login' &&
    pathname !== '/register' &&
    pathname !== '/onboarding';

  const activeHref = isShowingPendingSkeleton ? navState.pendingHref! : pathname;

  // ── Applies dark/light class + data-appearance synchronously on <html> ──────
  // This must run synchronously inside startViewTransition's callback so the API
  // can capture the before/after DOM snapshots and animate between them.
  const applyAppearanceToDom = useCallback((mode: typeof appearance) => {
    const root = document.documentElement;
    const isDark = mode === 'dark' || (mode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    isDark ? root.classList.add('dark') : root.classList.remove('dark');
    root.setAttribute('data-appearance', isDark ? 'dark' : 'light');
    root.style.colorScheme = isDark ? 'dark' : 'light';
    const themeColorValue = isDark ? '#09090b' : '#f6f5f3';
    const themeMetas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
    if (themeMetas.length > 0) {
      // Keep every theme-color meta (including the media-scoped ones declared in
      // app/layout.tsx) in sync with the in-app appearance, so the OS never
      // reads a stale colour after the user toggles light/dark.
      themeMetas.forEach((meta) => meta.setAttribute('content', themeColorValue));
    } else {
      const meta = document.createElement('meta');
      meta.name = 'theme-color';
      meta.setAttribute('content', themeColorValue);
      document.head.appendChild(meta);
    }
  }, []);

  // Apply appearance on store changes (covers page load & system changes)
  useEffect(() => {
    applyAppearanceToDom(appearance);
  }, [appearance, applyAppearanceToDom]);

  // The public auth screens always use the site's identity palette. A previous
  // user's custom palette must never leak into the next login session.
  useEffect(() => {
    if (!isAuthenticated && (pathname === '/login' || pathname === '/register')) {
      resetTheme();
    }
  }, [isAuthenticated, pathname, resetTheme]);

  // Apply colour palette: data-palette attr for presets & profile themes,
  // data-global-theme only for standalone exclusive global themes
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-palette', effectivePalette);
    if (effectivePalette in EXCLUSIVE_PALETTES) {
      root.setAttribute('data-global-theme', effectivePalette);
    } else {
      root.removeAttribute('data-global-theme');
    }
    for (const s of ['400', '500', '600', '700', '900', '950']) {
      root.style.removeProperty(`--color-rose-${s}`);
    }
  }, [effectivePalette]);

  // Reconcile the equipped cosmetics with the local store. The shop writes both
  // at once, but a fresh device (or cleared storage) only has the server copy.
  // The server NEVER overrides the user's palette: it only reports facts
  // (equipped theme, profile scene, palette policy) and the store decides.
  useEffect(() => {
    if (!isAuthenticated) return;

    getCachedCosmetics().then((res) => {
      if (!res) return;
      // The Steam-style profile scene is the app-wide design language. A new
      // device has no persisted copy, so reconcile it from the server before
      // any route paints its themed surfaces.
      const equippedProfileTheme = res.equipped?.profileTheme ?? 'none';
      const equippedProfileConfig = res.equipped?.profileThemeConfig ?? null;
      const equippedPaletteMode = res.equipped?.paletteMode === 'theme' ? 'theme' : 'palette';
      const themeState = useThemeStore.getState();
      if (
        themeState.profileTheme !== equippedProfileTheme ||
        JSON.stringify(themeState.profileThemeConfig) !== JSON.stringify(equippedProfileConfig)
      ) {
        themeState.setProfileTheme(equippedProfileTheme, equippedProfileConfig);
      }
      if (themeState.paletteMode !== equippedPaletteMode) {
        themeState.setPaletteMode(equippedPaletteMode);
      }
      // Adopt the equipped theme's palette only in strict mode. In `palette`
      // mode the user's choice stays untouched — unless it is an exclusive or
      // profile-theme palette that the active user does not own/unlock.
      const isSpecialPalette = (id: string) =>
        id in EXCLUSIVE_PALETTES || id in PROFILE_THEME_PALETTES;
      const equippedGlobal = res.equipped?.globalTheme ?? null;
      if (
        equippedPaletteMode === 'theme' &&
        equippedProfileTheme !== 'none' &&
        themeState.colorPalette !== equippedProfileTheme
      ) {
        themeState.setColorPalette(equippedProfileTheme as ColorPalette);
      } else if (
        equippedPaletteMode === 'theme' &&
        equippedGlobal &&
        isSpecialPalette(equippedGlobal) &&
        themeState.colorPalette !== equippedGlobal
      ) {
        themeState.setColorPalette(equippedGlobal as ColorPalette);
      } else if (
        isSpecialPalette(themeState.colorPalette) &&
        !(res.unlockedIds ?? []).includes(themeState.colorPalette)
      ) {
        themeState.setColorPalette('pink-neon');
      }
    });
  }, [isAuthenticated, userId]);

  // Safety valve so an aborted/failed navigation never traps the UI on a skeleton
  useEffect(() => {
    if (!isShowingPendingSkeleton) return;
    const timer = window.setTimeout(() => {
      setNavState((prev) => ({ ...prev, pendingHref: null, fromPathname: null }));
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [isShowingPendingSkeleton, navState.pendingHref]);

  // Prefetch primary navigation tabs for snappier mobile/tablet transitions (prod only)
  // Only prefetch adjacent routes in nav order to reduce bandwidth
  useEffect(() => {
    if (process.env.NODE_ENV === 'development') return;
    if (!isAuthenticated || !onboardingCompleted) return;

    const navOrder = ['/dashboard', '/calendar', '/nutrition', '/fitness', '/squad', '/profile', '/settings'];
    const currentIndex = navOrder.indexOf(pathname);
    if (currentIndex === -1) return;

    const toPrefetch = navOrder.slice(Math.max(0, currentIndex - 1), currentIndex + 2);
    toPrefetch.forEach((route) => {
      if (route !== pathname) router.prefetch(route);
    });
  }, [isAuthenticated, onboardingCompleted, pathname, router]);

  useEffect(() => {
    if (!isAuthenticated) return;
    void refreshPlan();
  }, [isAuthenticated, refreshPlan]);

  const navigateFromAppNav = useCallback((href: string) => {
    if (href === activeHref) return;

    const direction = getPageTransitionDirection(activeHref, href);

    if (href === pathname) {
      setNavState({ pendingHref: null, fromPathname: null, direction, hasNavigated: true });
      router.push(href);
      return;
    }

    setNavState({ pendingHref: href, fromPathname: pathname, direction, hasNavigated: true });
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
    router.push(href);
  }, [activeHref, pathname, router]);

  const appNavLinkProps = useCallback((href: string) => ({
    href,
    onClick: (event: React.MouseEvent<HTMLAnchorElement>) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) return;

      event.preventDefault();
      if (href !== activeHref) navigateFromAppNav(href);
    },
  }), [activeHref, navigateFromAppNav]);

  // Auth and public profile surfaces own the full viewport (safe areas, status bar, scroll)
  // and must not inherit the app header or the padded content shell.
  if (
    pathname === '/login' ||
    pathname === '/register' ||
    pathname.startsWith('/u/') ||
    (!isAuthenticated && pathname === '/')
  ) {
    return <>{children}</>;
  }

  if (!isAuthenticated && !['/login', '/register', '/onboarding'].includes(pathname)) {
    return <div className="min-h-dvh bg-zinc-950 text-white">{children}</div>;
  }

  const toggleTheme = (e: React.MouseEvent) => {
    const nextMode = appearance === 'dark' ? 'light' : 'dark';
    startCircularReveal(e, () => {
      applyAppearanceToDom(nextMode);
      setAppearance(nextMode);
    });
  };

  const contentInitial = !navState.hasNavigated
    ? false
    : navState.direction === 'forward'
      ? { opacity: 0, x: 12 }
      : navState.direction === 'backward'
        ? { opacity: 0, x: -12 }
        : { opacity: 0, x: 0 };

  return (
    <MotionConfig reducedMotion="user">
    {hasActiveAppTheme && (
      <AppThemeSync
        sceneScope={
          paletteMode === 'theme' ||
          (previewProfileTheme !== null && previewProfileTheme !== 'none')
            ? 'global'
            : 'profile'
        }
      />
    )}
    <div className="app-shell min-h-dvh flex flex-col overflow-x-clip">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-xl focus:bg-rose-500 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Saltar al contenido principal
      </a>
      {/* Header */}
      <header className="app-header sticky top-0 z-50 border-b px-4 md:px-6 py-2 md:py-4 flex items-center justify-between gap-2 min-w-0">
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <Flame size={18} className="text-rose-500 sm:h-6 sm:w-6" fill="currentColor" />
          <span className="font-bold text-xl tracking-wider hidden sm:inline">75 DAYS</span>
          <span className="text-rose-500 italic font-bold text-[17px] leading-tight sm:text-xl">
            {isAuthenticated
              ? onboardingCompleted
                ? difficulty?.toUpperCase() || 'ACTIVO'
                : 'BIENVENIDA'
              : 'APP'}
          </span>
        </div>

        <div className="flex items-center gap-2.5 md:gap-6">
          {/* Timer - Only visible once onboarding is completed */}
          {isAuthenticated && onboardingCompleted && <HeaderCountdownTimer />}

          {/* Nav - Desktop links (mobile uses bottom nav) + utility controls */}
          <nav className="app-nav flex items-center gap-1 md:gap-2">
            {isAuthenticated && onboardingCompleted && (
              <div data-tour="site-nav" className="hidden lg:flex items-center gap-1 md:gap-2">
                <Link data-tour="nav-home" {...appNavLinkProps('/dashboard')} className={`app-header-nav flex flex-col items-center p-2 transition-colors ${activeHref === '/dashboard' ? 'is-active' : ''}`}>
                  <Home size={20} strokeWidth={activeHref === '/dashboard' ? 2.4 : 1.8} />
                  <span className="text-[10px] mt-1 hidden sm:block">Hoy</span>
                </Link>
                <Link data-tour="nav-calendar" {...appNavLinkProps('/calendar')} className={`app-header-nav flex flex-col items-center p-2 transition-colors ${activeHref === '/calendar' ? 'is-active' : ''}`}>
                  <Calendar size={20} strokeWidth={activeHref === '/calendar' ? 2.4 : 1.8} />
                  <span className="text-[10px] mt-1 hidden sm:block">Calendario</span>
                </Link>
                <Link data-tour="nav-nutrition" {...appNavLinkProps('/nutrition')} className={`app-header-nav flex flex-col items-center p-2 transition-colors ${activeHref === '/nutrition' ? 'is-active' : ''}`}>
                  <Utensils size={20} strokeWidth={activeHref === '/nutrition' ? 2.4 : 1.8} />
                  <span className="text-[10px] mt-1 hidden sm:block">Nutrición</span>
                </Link>
                <button data-tour="quick-actions" aria-label="Abrir acciones rápidas" aria-expanded={isQuickActionsOpen} onClick={openQuickActions} className="app-header-nav flex flex-col items-center rounded-xl p-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400">
                  <Plus size={20} strokeWidth={2.2} />

                </button>
                <Link data-tour="nav-fitness" {...appNavLinkProps('/fitness')} className={`app-header-nav flex flex-col items-center p-2 transition-colors ${activeHref === '/fitness' ? 'is-active' : ''}`}>
                  <Dumbbell size={20} strokeWidth={activeHref === '/fitness' ? 2.4 : 1.8} />
                  <span className="text-[10px] mt-1 hidden sm:block">Fitness</span>
                </Link>
                <Link data-tour="nav-squad" {...appNavLinkProps('/squad')} className={`app-header-nav flex flex-col items-center p-2 transition-colors ${activeHref === '/squad' ? 'is-active' : ''}`}>
                  <Swords size={20} strokeWidth={activeHref === '/squad' ? 2.4 : 1.8} />
                  <span className="text-[10px] mt-1 hidden sm:block">Duelo</span>
                </Link>
                <Link data-tour="nav-profile" {...appNavLinkProps('/profile')} className={`app-header-nav flex flex-col items-center p-2 transition-colors ${activeHref === '/profile' ? 'is-active' : ''}`}>
                  <User size={20} strokeWidth={activeHref === '/profile' ? 2.4 : 1.8} />
                  <span className="text-[10px] mt-1 hidden sm:block">Perfil</span>
                </Link>
                <Link data-tour="nav-settings" {...appNavLinkProps('/settings')} className={`app-header-nav flex flex-col items-center p-2 transition-colors ${activeHref === '/settings' ? 'is-active' : ''}`}>
                  <Settings size={20} strokeWidth={activeHref === '/settings' ? 2.4 : 1.8} />
                  <span className="text-[10px] mt-1 hidden sm:block">Ajustes</span>
                </Link>
              </div>
            )}

            {/* Mobile Squad + Calendar + Settings shortcuts in header */}
            {isAuthenticated && onboardingCompleted && activeHref !== '/squad' && (
              <Link
                data-tour="nav-squad-mobile"
                {...appNavLinkProps('/squad')}
                aria-label="Abrir duelo"
                className="lg:hidden hit-44 inline-flex h-11 w-11 items-center justify-center app-header-control transition-colors rounded-full border active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
              >
                <Swords size={18} strokeWidth={1.8} />
              </Link>
            )}
            {isAuthenticated && onboardingCompleted && activeHref !== '/calendar' && (
              <Link
                data-tour="nav-calendar"
                {...appNavLinkProps('/calendar')}
                aria-label="Abrir calendario"
                className="lg:hidden hit-44 inline-flex h-11 w-11 items-center justify-center app-header-control transition-colors rounded-full border active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
              >
                <Calendar size={18} strokeWidth={1.8} />
              </Link>
            )}
            {/* Mobile Settings shortcut: only shown on the Profile screen */}
            {isAuthenticated && onboardingCompleted && activeHref === '/profile' && (
              <Link
                data-tour="nav-settings-mobile"
                {...appNavLinkProps('/settings')}
                aria-label="Abrir ajustes"
                className="lg:hidden hit-44 inline-flex h-11 w-11 items-center justify-center app-header-control transition-colors rounded-full border ml-1.5 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
              >
                <Settings size={18} strokeWidth={1.8} />
              </Link>
            )}

            {/* Always visible theme toggle */}
            <button data-tour="theme-toggle" aria-label={appearance === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'} onClick={(e) => toggleTheme(e)} className="app-header-control hit-44 inline-flex h-11 w-11 items-center justify-center transition-colors rounded-full border ml-1.5 relative overflow-hidden active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 bg-[var(--surface-inset)] hover:bg-[var(--surface-raised)]" title={appearance === 'dark' ? 'Cambiar a claro' : 'Cambiar a oscuro'}>
              <span className={`block transition-[transform,opacity] duration-200 motion-reduce:transition-none ${appearance === 'dark' ? 'rotate-0 scale-100 opacity-100' : 'rotate-90 scale-90 opacity-0 absolute pointer-events-none'}`}>
                <Sun size={18} strokeWidth={1.8} />
              </span>
              <span className={`block transition-[transform,opacity] duration-200 motion-reduce:transition-none ${appearance === 'dark' ? '-rotate-90 scale-90 opacity-0 absolute pointer-events-none' : 'rotate-0 scale-100 opacity-100'}`}>
                <Moon size={18} strokeWidth={1.8} />
              </span>
            </button>

            {/* Logout button: shown next to theme toggle only on Settings */}
            {isAuthenticated && pathname === '/settings' && (
              <button aria-label="Cerrar sesión" onClick={() => setIsLogoutConfirmOpen(true)} className="hit-44 inline-flex h-11 w-11 items-center justify-center app-header-control transition-colors rounded-full border ml-1.5 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400">
                <LogOut size={18} strokeWidth={1.8} />
              </button>
            )}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main id="main-content" className={`app-main flex-1 min-w-0 max-w-7xl w-full mx-auto px-4 pt-2.5 md:p-6 ${isAuthenticated && onboardingCompleted ? (hasMinimizedWorkout ? 'pb-[calc(9rem+env(safe-area-inset-bottom,0px))] lg:pb-24' : 'pb-[calc(5rem+env(safe-area-inset-bottom,0px))] md:pb-6') : 'app-main--no-nav pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] md:pb-6'} ${!isAuthenticated ? 'flex items-center justify-center' : ''}`}>
        <motion.div
          key={activeHref}
          initial={contentInitial}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          className="w-full min-w-0"
        >
          {isShowingPendingSkeleton ? (
            <RouteContentSkeleton pathname={activeHref} />
          ) : (
            children
          )}
        </motion.div>
      </main>

      {isAuthenticated && isPlansModalOpen && <PlansModal />}
      {isAuthenticated && isLogMealModalOpen && <LogMealModal isOpen={isLogMealModalOpen} onClose={() => { useUIStore.getState().closeLogMealModal(); }} date={getLocalDateString()} onSaved={() => { }} />}
      {isAuthenticated && isLogWorkoutModalOpen && <LogWorkoutModal isOpen={isLogWorkoutModalOpen} quickLog={isQuickLogWorkout} onClose={() => { useUIStore.getState().closeLogWorkoutModal(); }} date={getLocalDateString()} onSaved={() => { }} />}
      {isAuthenticated && isLogWeightModalOpen && <LogWeightModal isOpen={isLogWeightModalOpen} onClose={closeLogWeightModal} date={getLocalDateString()} />}
      {isAuthenticated && onboardingCompleted && previewPalette && (
        <GlobalThemePreviewBar palette={previewPalette} />
      )}

      {isAuthenticated && onboardingCompleted && (
        <>
          {(hasActivatedWorkout || isWorkoutOverlayActive) && <LiveWorkoutOverlay />}
          {hasMinimizedWorkout && <ActiveWorkoutBanner />}
          <FloatingAssistantButton />
          {(hasOpenedAiAssistant || isAiAssistantOpen) && <FloatingAssistantSheet />}
        </>
      )}
      {isAuthenticated && isQuickActionsOpen && (
        <QuickActionsSheet
          isOpen={isQuickActionsOpen}
          isActive={isActive}
          onClose={closeQuickActions}
          onMeal={openLogMealModal}
          onWorkout={openLogWorkoutMenu}
          onSteps={() => openLogStepsSheet()}
          onPlans={openPlansModal}
        />
      )}
      {isAuthenticated && isLogStepsSheetOpen && (
        <LogStepsSheet
          isOpen={isLogStepsSheetOpen}
          date={logStepsDate}
          onClose={closeLogStepsSheet}
        />
      )}
      {isAuthenticated && (hasOpenedLogWorkoutMenu || isLogWorkoutMenuOpen) && (
        <LogWorkoutMenu
          isOpen={isLogWorkoutMenuOpen}
          onClose={closeLogWorkoutMenu}
          onNewWorkout={() => {
            closeLogWorkoutMenu();
            const workoutStore = useActiveWorkoutStore.getState();
            if (workoutStore.isActive) {
              workoutStore.setMinimized(false);
            } else {
              workoutStore.openPreStartPicker();
            }
          }}
          onQuickLog={() => {
            closeLogWorkoutMenu();
            openLogWorkoutModal(true);
          }}
          onAiPlanner={() => {
            closeLogWorkoutMenu();
            router.push('/fitness?ai=1');
          }}
        />
      )}
      {isAuthenticated && isLogoutConfirmOpen && (
        <LogoutConfirmSheet
          open={isLogoutConfirmOpen}
          onClose={() => setIsLogoutConfirmOpen(false)}
          onConfirm={() => {
            setIsLogoutConfirmOpen(false);
            logout();
            router.replace('/login');
          }}
        />
      )}
      {isAuthenticated && isMembershipSheetOpen && (
        <MembershipSheet
          open={isMembershipSheetOpen}
          onClose={closeMembershipSheet}
          currentTier={currentPlanTier}
          onSelectTier={changePlanTier}
          reason={membershipSheetReason}
          isUpdating={isUpdatingPlan}
        />
      )}

      {/* Mobile Bottom Nav - Only visible if logged in */}
      {isAuthenticated && onboardingCompleted && (
        <nav data-tour="site-nav" aria-label="Navegación principal" className="mobile-bottom-nav lg:hidden fixed bottom-0 left-0 right-0 z-50 flex items-center justify-around gap-1 border-t border-[var(--divider)] px-1.5 pt-1">
          <Link data-tour="nav-home" {...appNavLinkProps('/dashboard')} aria-current={activeHref === '/dashboard' ? 'page' : undefined} className={`relative flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[10px] font-medium leading-none transition-colors active:scale-95 ${activeHref === '/dashboard' ? 'text-[var(--accent-text,var(--color-rose-500))]' : 'text-[var(--text-muted)]'}`}>
            <Home size={20} strokeWidth={activeHref === '/dashboard' ? 2.2 : 1.7} />
            <span>Hoy</span>
          </Link>
          <Link data-tour="nav-nutrition" {...appNavLinkProps('/nutrition')} aria-current={activeHref === '/nutrition' ? 'page' : undefined} className={`relative flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[10px] font-medium leading-none transition-colors active:scale-95 ${activeHref === '/nutrition' ? 'text-[var(--accent-text,var(--color-rose-500))]' : 'text-[var(--text-muted)]'}`}>
            <Utensils size={20} strokeWidth={activeHref === '/nutrition' ? 2.2 : 1.7} />
            <span>Nutrición</span>
          </Link>
          <button data-tour="quick-actions" aria-label="Abrir acciones rápidas" aria-expanded={isQuickActionsOpen} onClick={openQuickActions} className="mobile-action-button flex min-h-11 min-w-0 flex-1 items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent-fill,var(--color-rose-500))] text-[var(--on-accent,#ffffff)] transition-transform duration-100 active:scale-95">
              <Plus size={20} strokeWidth={2.4} />
            </span>
          </button>
          <Link data-tour="nav-fitness" {...appNavLinkProps('/fitness')} aria-current={activeHref === '/fitness' ? 'page' : undefined} className={`relative flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[10px] font-medium leading-none transition-colors active:scale-95 ${activeHref === '/fitness' ? 'text-[var(--accent-text,var(--color-rose-500))]' : 'text-[var(--text-muted)]'}`}>
            <Dumbbell size={20} strokeWidth={activeHref === '/fitness' ? 2.2 : 1.7} />
            <span>Fitness</span>
          </Link>
          <Link data-tour="nav-profile" {...appNavLinkProps('/profile')} aria-current={activeHref === '/profile' ? 'page' : undefined} className={`relative flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[10px] font-medium leading-none transition-colors active:scale-95 ${activeHref === '/profile' ? 'text-[var(--accent-text,var(--color-rose-500))]' : 'text-[var(--text-muted)]'}`}>
            <User size={20} strokeWidth={activeHref === '/profile' ? 2.2 : 1.7} />
            <span>Perfil</span>
          </Link>
        </nav>
      )}
    </div>
    </MotionConfig>
  );
}
