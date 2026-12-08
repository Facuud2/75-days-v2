'use client';

import { useAuthStore } from '@/store/useAuthStore';
import { useThemeStore } from '@/store/useThemeStore';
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

// Lazy-loaded modal/sheet components to keep root bundle light (vercel-react-best-practices: bundle-dynamic-imports)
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

/**
 * Custom palettes can pick an arbitrarily bright accent. In dark appearance the
 * accent fill is used raw, so pick the text colour that keeps WCAG AA contrast
 * instead of assuming white.
 */
function relativeLuminance(color: string): number | null {
  const match = /^#([0-9a-f]{6})$/i.exec(color.trim());
  if (!match) return null;
  const value = Number.parseInt(match[1], 16);
  const channels = [(value >> 16) & 255, (value >> 8) & 255, value & 255].map((channel) => {
    const normalized = channel / 255;
    return normalized <= 0.03928
      ? normalized / 12.92
      : Math.pow((normalized + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function pickOnAccent(accentFill: string): string {
  const luminance = relativeLuminance(accentFill);
  if (luminance === null) return '#ffffff';
  const contrastWithWhite = 1.05 / (luminance + 0.05);
  return contrastWithWhite >= 4.5 ? '#ffffff' : '#111111';
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const logout = useAuthStore((s) => s.logout);
  const onboardingCompleted = useAuthStore((s) => Boolean(s.user?.onboardingCompleted));

  const appearance = useThemeStore((s) => s.appearance);
  const colorPalette = useThemeStore((s) => s.colorPalette);
  const customPalette = useThemeStore((s) => s.customPalette);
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

  const {
    tier: currentPlanTier,
    changePlanTier,
    isUpdatingPlan,
    refreshPlan,
  } = usePlan();
  const difficulty = useChallengeStore((s) => s.difficulty);
  const isActive = useChallengeStore((s) => s.isActive);
  const hasMinimizedWorkout = useActiveWorkoutStore((s) => s.isActive && s.isMinimized);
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

  // Apply colour palette: data-palette attr for presets, direct CSS vars for custom
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-palette', colorPalette);
    const roseShades = ['400', '500', '600', '700', '900', '950'];
    if (colorPalette === 'custom') {
      root.style.setProperty('--color-rose-400', customPalette.accent);
      root.style.setProperty('--color-rose-500', customPalette.primary);
      root.style.setProperty('--color-rose-600', customPalette.secondary);
      root.style.setProperty('--color-rose-700', customPalette.secondary);
      root.style.setProperty('--color-rose-900', customPalette.secondary);
      root.style.setProperty('--color-rose-950', customPalette.secondary);
    } else {
      roseShades.forEach((s) => root.style.removeProperty(`--color-rose-${s}`));
    }
  }, [colorPalette, customPalette]);

  // Custom palettes bypass the static --on-accent overrides, so derive the
  // readable label colour for the resolved appearance at runtime.
  useEffect(() => {
    const root = document.documentElement;
    const isDark = root.getAttribute('data-appearance') === 'dark';
    if (colorPalette === 'custom' && isDark) {
      root.style.setProperty('--on-accent', pickOnAccent(customPalette.secondary));
    } else {
      root.style.removeProperty('--on-accent');
    }
  }, [appearance, colorPalette, customPalette]);

  // Safety valve so an aborted/failed navigation never traps the UI on a skeleton
  useEffect(() => {
    if (!isShowingPendingSkeleton) return;
    const timer = window.setTimeout(() => {
      setNavState((prev) => ({ ...prev, pendingHref: null, fromPathname: null }));
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [isShowingPendingSkeleton, navState.pendingHref]);

  // Prefetch primary navigation tabs for snappier mobile/tablet transitions (prod only)
  useEffect(() => {
    if (process.env.NODE_ENV === 'development') return;
    if (!isAuthenticated || !onboardingCompleted) return;
    ['/dashboard', '/nutrition', '/fitness', '/profile'].forEach((route) => {
      router.prefetch(route);
    });
  }, [isAuthenticated, onboardingCompleted, router]);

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
      {isAuthenticated && onboardingCompleted && (
        <>
          <LiveWorkoutOverlay />
          <ActiveWorkoutBanner />
          <FloatingAssistantButton />
          <FloatingAssistantSheet />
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
      {isAuthenticated && (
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
