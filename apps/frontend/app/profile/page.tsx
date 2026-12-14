'use client';

import '@/styles/profile-themes-pack-a.css';
import '@/styles/profile-themes-pack-b.css';

import { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import {
  AlertCircle,
  ChevronRight,
  Crown,
  Lock,
  LogOut,
  Pencil,
  Trophy,
} from 'lucide-react';

import { useAuthStore } from '@/store/useAuthStore';
import { useChallengeStore } from '@/store/useChallengeStore';
import type { Goal } from '@/store/useChallengeStore';
import { useQuestStore } from '@/store/useQuestStore';
import type { SideQuest } from '@/store/useQuestStore';
import { useHealthStore } from '@/store/useHealthStore';
import { useUIStore } from '@/store/useUIStore';
import { useThemeStore, type ColorPalette } from '@/store/useThemeStore';
import { useThemePreviewStore } from '@/store/useThemePreviewStore';
import { healthService, Meal } from '@/lib/api/health';
import { getCachedCosmetics, userService, type UserCosmeticsResponse } from '@/lib/api/users';
import { apiClient } from '@/lib/api/client';
import type { CustomizeTab } from '@/components/profile/CustomizeProfileSheet';
import { syncCoreStores } from '@/lib/api/sync';
import { getLocalDateString } from '@/lib/utils/date';
import { computeLevelProgress, type UserProgression } from '@/lib/utils/progression';
import { getTitleDisplayLabel } from '@/lib/utils/cosmeticsCatalog';
import {
  formatDecimal,
  formatMemberSince,
  formatNumber,
  safeNumber,
} from '@/lib/utils/display';

import ProfileHeader from '@/components/profile/ProfileHeader';
import ProfileThemePreviewBar, {
  type ProfileThemePreviewState,
} from '@/components/profile/ProfileThemePreviewBar';
import ProfileThemeShell, { resolveProfileThemeState } from '@/components/profile/ProfileThemeShell';
import { getDefaultCustomForTheme, getProfileThemeById } from '@/lib/themes/profileThemes';
import { getIncludedGlobalThemeForProfileTheme } from '@/lib/utils/cosmeticsCatalog';
import ProfileVisualBoard, { type ProfileBoardSection } from '@/components/profile/ProfileVisualBoard';
import BottomSheet from '@/components/profile/BottomSheet';
import { membershipLabel } from '@/components/profile/MembershipSheet';
import { usePlan } from '@/hooks/usePlan';
import { useResolvedAppearance } from '@/hooks/useResolvedAppearance';
import ProfileChallenges from '@/components/profile/ProfileChallenges';
import ProfileHealth from '@/components/profile/ProfileHealth';
import ProfileAchievements from '@/components/profile/ProfileAchievements';
import ProfileEditMenu from '@/components/profile/ProfileEditMenu';
import ProfileSkeleton from '@/components/profile/ProfileSkeleton';
import { readDevDataset } from '@/components/dev/DevDatasetPicker';
import type { DevDataset } from '@/components/dev/DevDatasetPicker';
import { buildDevProfileData, DEV_PROFILE_NAME } from '@/components/dev/profileFixtures';

// Chrome de desarrollo: en producción el fragmento no se renderiza y el chunk
// del selector no se referencia en el HTML servido.
const DevDatasetPicker = dynamic(() => import('@/components/dev/DevDatasetPicker'), { ssr: false });

// Lazy-loaded modal & sheet components (vercel-react-best-practices: bundle-dynamic-imports)
const ActivitiesSheet = dynamic(() => import('@/components/profile/ActivitiesSheet'), { ssr: false });
const AchievementsSheet = dynamic(() => import('@/components/profile/AchievementsSheet'), { ssr: false });
const LogoutConfirmSheet = dynamic(() => import('@/components/profile/LogoutConfirmSheet'), { ssr: false });
const EditProfileSheet = dynamic(() => import('@/components/EditProfileSheet'), { ssr: false });
const LogMealModal = dynamic(() => import('@/components/LogMealModal'), { ssr: false });
const EditMealModal = dynamic(() => import('@/components/EditMealModal'), { ssr: false });
const LogWorkoutModal = dynamic(() => import('@/components/LogWorkoutModal'), { ssr: false });
const SideQuestDetailModal = dynamic(() => import('@/components/SideQuestDetailModal'), { ssr: false });
const SideQuestsModal = dynamic(() => import('@/components/SideQuestsModal'), { ssr: false });
const ShareProgressModal = dynamic(() => import('@/components/ShareProgressModal'), { ssr: false });
const ProgressionSheet = dynamic(() => import('@/components/profile/ProgressionSheet'), { ssr: false });
const CustomizeProfileSheet = dynamic(() => import('@/components/profile/CustomizeProfileSheet'), { ssr: false });
const PublicProfileSheet = dynamic(() => import('@/components/profile/PublicProfileSheet'), { ssr: false });
const ColorPaletteSection = dynamic(() => import('@/components/profile/ColorPaletteSection'), { ssr: false });

const IS_DEV_BUILD = process.env.NODE_ENV === 'development';
import type {
  AvailableQuestSummary,
  ChallengeSummary,
  HealthSummary,
  MealSummary,
  ProfileAchievement,
  QuestSummary,
  WorkoutSummary,
} from '@/components/profile/types';

import type { ProfileEditMode } from '@/components/EditProfileSheet';

function getBmiLabel(bmi: number | null): string {
  if (bmi === null || bmi <= 0) return 'Sin datos';
  if (bmi < 18.5) return 'Bajo peso';
  if (bmi < 25) return 'Normal';
  if (bmi < 30) return 'Sobrepeso';
  return 'Obesidad';
}

function toQuestSummary(quest: SideQuest): QuestSummary {
  return {
    id: quest.id,
    title: quest.title,
    description: quest.description,
    difficulty: quest.difficulty,
    durationDays: quest.durationDays,
    icon: quest.icon,
    progress: safeNumber(quest.progress) ?? 0,
    completed: quest.completed,
    completionCount: safeNumber(quest.completionCount) ?? 0,
  };
}

export default function Profile() {
  const router = useRouter();
  const { user, logout, updateProfile: updateAuthUser } = useAuthStore();
  const {
    isActive,
    difficulty,
    streak,
    currentDay,
    points,
    challengesCompleted,
    logs,
    customGoalsTemplate,
    fetchCurrentChallenge,
  } = useChallengeStore();
  const { openPlansModal, openLogWeightModal } = useUIStore();

  const {
    quests,
    availableQuests,
    fetchQuests,
    fetchAvailableQuests,
    subscribeToQuest,
  } = useQuestStore();

  const {
    profileData,
    dailyStatsByDate,
    recentWorkouts,
    isStravaConnected,
    hasLoadedProfile,
    hasLoadedStats,
    profileError,
    authBlocked,
    fetchProfileBundle,
    fetchCatalogIfNeeded,
    applyOptimisticProfilePatch,
    setStravaConnected,
  } = useHealthStore();

  const today = getLocalDateString();
  const dailyStats = dailyStatsByDate[today] ?? null;

  const [syncingStrava, setSyncingStrava] = useState(false);
  const [stravaError, setStravaError] = useState<string | null>(null);
  const [challengeReady, setChallengeReady] = useState(() =>
    Boolean(isActive || Object.keys(logs).length > 0 || hasLoadedProfile)
  );

  const [profileEditMode, setProfileEditMode] = useState<ProfileEditMode | null>(null);
  const [isEditMenuOpen, setIsEditMenuOpen] = useState(false);
  const [isActivitiesSheetOpen, setIsActivitiesSheetOpen] = useState(false);
  const [isAchievementsSheetOpen, setIsAchievementsSheetOpen] = useState(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);
  const [isSideQuestsModalOpen, setIsSideQuestsModalOpen] = useState(false);
  const [isShareProfileOpen, setIsShareProfileOpen] = useState(false);
  const [activeDetailSheet, setActiveDetailSheet] = useState<ProfileBoardSection | null>(null);
  const [isProgressionSheetOpen, setIsProgressionSheetOpen] = useState(false);
  const [isCustomizeSheetOpen, setIsCustomizeSheetOpen] = useState(false);
  const [isColorsSheetOpen, setIsColorsSheetOpen] = useState(false);
  const [isPublicProfileSheetOpen, setIsPublicProfileSheetOpen] = useState(false);
  const [customizeInitialTab, setCustomizeInitialTab] = useState<CustomizeTab>('avatarFrame');
  const [cosmeticsState, setCosmeticsState] = useState<UserCosmeticsResponse | null>(null);
  const [themePreviewBusy, setThemePreviewBusy] = useState(false);
  const { tier, hasFeature, openUpgrade } = usePlan();

  const previewProfileTheme = useThemePreviewStore((s) => s.previewProfileTheme);
  const previewProfileThemeConfig = useThemePreviewStore((s) => s.previewProfileThemeConfig);
  const setProfileThemePreview = useThemePreviewStore((s) => s.setProfileThemePreview);
  const clearProfileThemePreview = useThemePreviewStore((s) => s.clearProfileThemePreview);

  const themePreview = useMemo<ProfileThemePreviewState | null>(() => {
    if (!previewProfileTheme || previewProfileTheme === 'none') return null;
    return {
      themeId: previewProfileTheme,
      config: previewProfileThemeConfig ?? getDefaultCustomForTheme(previewProfileTheme),
    };
  }, [previewProfileTheme, previewProfileThemeConfig]);
  const isTelemetryUnlocked = hasFeature('advancedTelemetry');
  const appearance = useResolvedAppearance();

  const refreshCosmetics = useCallback((force = false) => {
    if (!user) return;
    getCachedCosmetics({ force })
      .then((res) => {
        if (res) setCosmeticsState(res);
      })
      .catch(() => {});
  }, [user]);

  const [isLogMealModalOpen, setIsLogMealModalOpen] = useState(false);
  const [isLogWorkoutModalOpen, setIsLogWorkoutModalOpen] = useState(false);
  const [editingMeal, setEditingMeal] = useState<Meal | null>(null);
  const [editingWorkout, setEditingWorkout] = useState<any | null>(null);
  const [selectedSideQuest, setSelectedSideQuest] = useState<SideQuest | null>(null);
  const [subscribingTo, setSubscribingTo] = useState<string | null>(null);
  const [devDataset, setDevDataset] = useState<DevDataset>(() => readDevDataset());

  const fetchProfile = useCallback(() => {
    if (!user) return;
    const currentDayKey = getLocalDateString();
    void Promise.allSettled([
      syncCoreStores({ includeProfile: true }).finally(() => setChallengeReady(true)),
      fetchProfileBundle(currentDayKey, { skipCoreProfile: true }),
    ]);
  }, [user, fetchProfileBundle]);

  useEffect(() => {
    // Patrón /api/sync: sincronización unificada de core y health en paralelo
    fetchProfile();
    refreshCosmetics();

    // Manejo de callbacks de Strava OAuth y acceso directo a personalización
    let cancelled = false;
    const urlParams = new URLSearchParams(window.location.search);
    const pendingTab = useThemePreviewStore.getState().consumePendingCustomizeTab();
    const customizeParam = (pendingTab ?? urlParams.get('customize')) as CustomizeTab | null;
    if (customizeParam) {
      queueMicrotask(() => {
        if (!cancelled) {
          if ((customizeParam as string) === 'globalTheme') {
            setIsColorsSheetOpen(true);
          } else {
            setCustomizeInitialTab(customizeParam);
            setIsCustomizeSheetOpen(true);
          }
          if (urlParams.has('customize')) {
            window.history.replaceState({}, document.title, window.location.pathname);
          }
        }
      });
    }
    if (urlParams.get('strava') === 'success') {
      setStravaConnected(true);
      window.history.replaceState({}, document.title, window.location.pathname);
    } else if (urlParams.get('strava') === 'error') {
      queueMicrotask(() => {
        if (!cancelled) {
          setStravaError('No pudimos conectar con Strava.');
          window.history.replaceState({}, document.title, window.location.pathname);
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [fetchProfile, refreshCosmetics, setStravaConnected]);

  const handleConnectStrava = async () => {
    try {
      const { url } = await healthService.getStravaAuthUrl();
      window.location.href = url;
    } catch (error) {
      console.error('Failed to get Strava auth URL', error);
      setStravaError('No pudimos iniciar la conexión con Strava.');
    }
  };

  const handleSyncStrava = async () => {
    if (syncingStrava) return;
    setSyncingStrava(true);
    setStravaError(null);
    try {
      const result = await healthService.syncStravaWorkouts();
      fetchProfile();
      toast.success(result.message);
    } catch (error) {
      console.error('Error syncing strava', error);
      toast.error('No pudimos sincronizar los entrenamientos.');
    } finally {
      setSyncingStrava(false);
    }
  };

  const handleSubscribe = (quest: AvailableQuestSummary) => {
    if (subscribingTo !== null) return;
    setSubscribingTo(quest.title);
    toast.success(`Te suscribiste a ${quest.title}.`);
    void subscribeToQuest(quest.title, quest.difficulty, quest.durationDays)
      .then(() => {
        const error = useQuestStore.getState().error;
        if (error) toast.error('No pudimos suscribirte a la actividad.');
      })
      .finally(() => {
        setSubscribingTo(null);
      });
  };

  const handleOpenQuest = (quest: QuestSummary) => {
    const fullQuest = quests.find((item) => item.id === quest.id);
    setActiveDetailSheet(null);
    setIsActivitiesSheetOpen(false);
    if (fullQuest) setSelectedSideQuest(fullQuest);
  };

  const handleCreateCustom = () => {
    setIsActivitiesSheetOpen(false);
    setIsSideQuestsModalOpen(true);
  };

  const handleEditSelect = (mode: ProfileEditMode) => {
    setIsEditMenuOpen(false);
    setProfileEditMode(mode);
  };

   const handleLogout = async () => {
     setIsLogoutConfirmOpen(false);
     try {
       await apiClient('/auth/logout', { method: 'POST' });
     } catch {
       // Proceed with client-side logout even if the server session is already invalid
     }
     logout();
     toast.success('Sesión cerrada correctamente.');
     router.replace('/login');
   };

  const progression: UserProgression | null = profileData?.progression ?? null;
  const level = progression?.level ?? computeLevelProgress(safeNumber(points) ?? 0).level;
  const memberSince = formatMemberSince(profileData?.user.registeredAt);

  const todayGoals: Goal[] =
    logs[today]?.goals ??
    customGoalsTemplate.map((goal, index) => ({
      ...goal,
      id: `template-${index}`,
      completed: false,
    }));

  const currentWeight =
    safeNumber(profileData?.user.currentWeight) ?? safeNumber(user?.weight) ?? null;
  const initialWeight = safeNumber(profileData?.user.initialWeight) ?? null;
  const goalWeight =
    safeNumber(profileData?.user.targetWeight) ?? safeNumber(user?.targetWeight) ?? null;
  // Negativo = el usuario subió de peso. `ProfileHealth` decide el tono y el
  // texto ("ganados") a partir del signo; clampear a 0 ocultaba la subida.
  const weightLost =
    safeNumber(profileData?.stats?.totalWeightLost) ??
    (initialWeight !== null && currentWeight !== null
      ? initialWeight - currentWeight
      : null);
  // Distancia a la meta en cualquier dirección: alguien por debajo de su meta
  // (p. ej. ganando masa muscular) también tiene kilómetros por recorrer.
  const toGoal =
    goalWeight !== null && currentWeight !== null
      ? Math.abs(currentWeight - goalWeight)
      : null;

  const heightMeters =
    (safeNumber(profileData?.user.height) ?? safeNumber(user?.height) ?? 0) / 100;
  const bmi =
    heightMeters > 0 && currentWeight !== null
      ? Number((currentWeight / (heightMeters * heightMeters)).toFixed(1))
      : null;

  const weightHistory = useMemo(
    () =>
      (profileData?.user.weightHistory || [])
        .map((point) => ({ date: point.date, weight: safeNumber(point.weight) }))
        .filter((point): point is { date: string; weight: number } => point.weight !== null),
    [profileData?.user.weightHistory],
  );
   // F-07: combinar iteraciones sobre quests en un solo pase + Set para O(1) lookup.
   const { activeQuests, completedQuests, activeTitles } = useMemo(() => {
     const active: typeof quests = [];
     const completed: typeof quests = [];
     (quests || []).forEach((q) => (q.completed ? completed : active).push(q));
     const titles = new Set(active.map((q) => q.title));
     return { activeQuests: active, completedQuests: completed, activeTitles: titles };
   }, [quests]);

   const availableToSubscribe = useMemo(
     () => (availableQuests || []).filter((q) => !activeTitles.has(q.title)),
     [availableQuests, activeTitles],
   );

  const achievements = (profileData?.achievements || []) as ProfileAchievement[];
  const unlockedAchievements = (achievements || []).filter((achievement) => achievement.unlocked).length;

  const challengeData: ChallengeSummary = {
    isActive,
    difficulty,
    currentDay: safeNumber(currentDay) ?? 0,
    streak: safeNumber(streak) ?? 0,
    challengesCompleted: safeNumber(challengesCompleted) ?? 0,
    todayGoals: todayGoals.map((goal) => ({
      id: goal.id,
      title: goal.title,
      completed: goal.completed,
      icon: goal.icon,
    })),
    activeQuests: activeQuests.map(toQuestSummary),
    completedQuestsCount: completedQuests.length,
  };

  const healthData: HealthSummary = {
    currentWeight,
    initialWeight,
    goalWeight,
    weightLost,
    toGoal,
    bmi,
    bmiLabel: getBmiLabel(bmi),
    weightHistory,
    nutrition: dailyStats
      ? {
          consumed: safeNumber(dailyStats.consumed) ?? 0,
          dailyGoal: safeNumber(dailyStats.dailyGoal) ?? 0,
          remainingToGoal: safeNumber(dailyStats.remainingToGoal) ?? 0,
          macros: {
            proteinG: safeNumber(dailyStats.macros?.proteinG) ?? 0,
            carbG: safeNumber(dailyStats.macros?.carbG) ?? 0,
            fatG: safeNumber(dailyStats.macros?.fatG) ?? 0,
            goals: dailyStats.macros?.goals
              ? {
                  proteinG: safeNumber(dailyStats.macros.goals.proteinG) ?? 0,
                  carbG: safeNumber(dailyStats.macros.goals.carbG) ?? 0,
                  fatG: safeNumber(dailyStats.macros.goals.fatG) ?? 0,
                }
              : undefined,
          },
          meals: (dailyStats.meals || []).map((meal) => ({
            id: meal.id,
            mealType: meal.mealType,
            name: meal.name,
            calories: safeNumber(meal.calories) ?? 0,
            proteinG: safeNumber(meal.proteinG) ?? 0,
            carbG: safeNumber(meal.carbG) ?? 0,
            fatG: safeNumber(meal.fatG) ?? 0,
          })),
        }
      : null,
    workouts: (recentWorkouts || []).map((workout) => ({
      id: workout.id,
      sport: workout.sport || 'Entrenamiento',
      notes: workout.notes ?? null,
      durationMin: safeNumber(workout.durationMin),
      caloriesBurned: safeNumber(workout.caloriesBurned),
      distanceKm: safeNumber(workout.distanceKm),
    })),
    isStravaConnected,
    todayWorkoutMinutes: safeNumber(dailyStats?.totalWorkoutMin),
  };

  // El fixture entra en el mismo punto donde se arma el dato: los componentes
  // de perfil reciben props de la misma forma, sin saber cuál está activo.
  // `challengeData` / `healthData` / `achievements` se recalculan en cada render
  // (dependen de la API y del store), así que no hay nada que memoizar aquí:
  // `buildDevProfileData` devuelve la misma referencia con `demo`.
  const devFixture = buildDevProfileData(devDataset, {
    challenge: challengeData,
    health: healthData,
    achievements,
  });
  const activeChallenge = IS_DEV_BUILD ? devFixture.challenge : challengeData;
  const activeHealth = IS_DEV_BUILD ? devFixture.health : healthData;
  const activeAchievements = IS_DEV_BUILD ? devFixture.achievements : achievements;
  const isDevDataset = IS_DEV_BUILD && devDataset !== 'demo';
  const unlockedCount = (activeAchievements || []).filter((achievement) => achievement.unlocked).length;
  const displayName = isDevDataset && devDataset === 'worst' ? DEV_PROFILE_NAME : user?.name ?? '';

  const handleEditMeal = (meal: MealSummary) => {
    setActiveDetailSheet(null);
    setEditingMeal(meal as Meal);
  };

  const handleEditWorkout = (workout: WorkoutSummary) => {
    setActiveDetailSheet(null);
    setEditingWorkout(workout);
    setIsLogWorkoutModalOpen(true);
  };

  const headerStats = {
    challengeValue: activeChallenge.isActive ? `${formatNumber(activeChallenge.currentDay)}/75` : '0/75',
    weightValue: activeHealth.currentWeight !== null ? `${formatDecimal(activeHealth.currentWeight)} kg` : '—',
    caloriesValue: dailyStats ? `${formatNumber(activeHealth.nutrition?.consumed ?? dailyStats.consumed)}` : '0',
  };

  const headerLoading = !hasLoadedProfile && !profileData;
  // Hydrate immediately from useAuthStore once user is available instead of blocking on secondary stats fetch
  const isInitialLoading = !user || authBlocked;

  if (isInitialLoading) return <ProfileSkeleton />;

  const effectiveCosmetics =
    cosmeticsState?.equipped ?? profileData?.cosmetics?.equipped ?? null;

  const pinnedKeys = effectiveCosmetics?.pinnedAchievementCodes ?? [];
  const pinnedAchievementsList = (() => {
    if (pinnedKeys.length === 0) return [];
    const unlockedList = activeAchievements.filter((a) => a.unlocked);
    const byCode = new Map(
      unlockedList.filter((a) => a.code).map((a) => [a.code as string, a])
    );
    const byTitle = new Map(unlockedList.map((a) => [a.title, a]));
    return pinnedKeys
      .map((key) => byCode.get(key) ?? byTitle.get(key))
      .filter((a): a is ProfileAchievement => Boolean(a))
      .map((a) => ({ code: a.code, title: a.title, icon: a.icon ?? '🏆', tier: a.tier }));
  })();

  const handleTogglePinAchievement = async (achievement: ProfileAchievement) => {
    if (!achievement.unlocked) return;
    const pinKey = achievement.code || achievement.title;
    const current = effectiveCosmetics?.pinnedAchievementCodes ?? [];
    const exists =
      current.includes(pinKey) ||
      (achievement.code ? current.includes(achievement.title) : false);
    if (!exists && current.length >= 3) {
      toast.error('Podés fijar hasta 3 insignias en tu vitrina.');
      return;
    }
    const nextPins = exists
      ? current.filter((k) => k !== pinKey && k !== achievement.title)
      : [...current, pinKey];
    try {
      const updated = await userService.equipCosmetics({
        pinnedAchievementCodes: nextPins,
      });
      setCosmeticsState(updated);
      useHealthStore.setState((state) => ({
        profileData: state.profileData
          ? {
              ...state.profileData,
              cosmetics: {
                ...state.profileData.cosmetics,
                equipped: updated.equipped,
                ownedIds: updated.ownedIds,
                cosmeticPoints: updated.cosmeticPoints,
              },
            }
          : state.profileData,
      }));
      toast.success(exists ? 'Insignia quitada de tu vitrina.' : 'Insignia fijada en tu perfil.');
    } catch (error: any) {
      toast.error(error?.message || 'No pudimos actualizar tu vitrina.');
    }
  };

  const activeProfileTheme =
    themePreview?.themeId ?? effectiveCosmetics?.profileTheme ?? 'none';
  const activeProfileThemeConfig =
    themePreview?.config ?? effectiveCosmetics?.profileThemeConfig ?? null;

  const { avatarOverlay: profileAvatarOverlay } = resolveProfileThemeState(
    activeProfileTheme,
    activeProfileThemeConfig,
    appearance,
  );

  const applyCosmeticsResponse = (next: UserCosmeticsResponse) => {
    setCosmeticsState(next);
    // Equipping a profile scene must repaint the whole app, not only /profile.
    // Every equip flow funnels through this function, so the global store stays
    // in sync with the server response without duplicating logic per action.
    const nextState = useThemeStore.getState();
    nextState.setProfileTheme(
      next.equipped?.profileTheme ?? 'none',
      next.equipped?.profileThemeConfig ?? null,
    );
    // The palette policy travels with the cosmetics, so hydrate it here too.
    const nextPaletteMode = next.equipped?.paletteMode === 'theme' ? 'theme' : 'palette';
    if (nextState.paletteMode !== nextPaletteMode) {
      nextState.setPaletteMode(nextPaletteMode);
    }
    // Adopting a theme palette equips its global theme; mirror it locally so
    // `data-palette` follows without waiting for the next Layout reconcile.
    const nextGlobalTheme = next.equipped?.globalTheme ?? null;
    if (nextGlobalTheme && nextState.colorPalette !== nextGlobalTheme) {
      nextState.setColorPalette(nextGlobalTheme as ColorPalette);
    }
    useHealthStore.setState((state) => ({
      profileData: state.profileData
        ? {
            ...state.profileData,
            cosmetics: {
              ...state.profileData.cosmetics,
              equipped: next.equipped,
              ownedIds: next.ownedIds,
              cosmeticPoints: next.cosmeticPoints,
            },
            progression: state.profileData.progression
              ? {
                  ...state.profileData.progression,
                  cosmeticPoints: next.cosmeticPoints,
                }
              : state.profileData.progression,
          }
        : state.profileData,
    }));
  };

  const handleEquipPreviewTheme = async (preview: ProfileThemePreviewState) => {
    if (themePreviewBusy) return;
    setThemePreviewBusy(true);
    try {
      const adoptedPalette = getIncludedGlobalThemeForProfileTheme(preview.themeId);
      const updated = await userService.equipCosmetics({
        profileTheme: preview.themeId,
        profileThemeConfig: preview.config,
        paletteMode: 'theme',
        ...(adoptedPalette ? { globalTheme: adoptedPalette } : {}),
      });
      applyCosmeticsResponse(updated);
      useThemeStore.getState().setPaletteMode('theme');
      if (adoptedPalette) {
        useThemeStore.getState().setColorPalette(adoptedPalette);
      }
      clearProfileThemePreview();
      const themeName = getProfileThemeById(preview.themeId)?.name ?? 'Tema';
      toast.success(
        adoptedPalette
          ? `${themeName} equipado con su paleta.`
          : `${themeName} equipado.`
      );
    } catch (error: any) {
      toast.error(error?.message || 'No pudimos equipar el tema.');
    } finally {
      setThemePreviewBusy(false);
    }
  };

  const handlePurchaseAndEquipPreviewTheme = async (
    preview: ProfileThemePreviewState,
  ) => {
    if (themePreviewBusy) return;
    setThemePreviewBusy(true);
    try {
      const adoptedPalette = getIncludedGlobalThemeForProfileTheme(preview.themeId);
      const purchased = await userService.purchaseCosmetic(preview.themeId);
      applyCosmeticsResponse(purchased);
      const updated = await userService.equipCosmetics({
        profileTheme: preview.themeId,
        profileThemeConfig: preview.config,
        paletteMode: 'theme',
        ...(adoptedPalette ? { globalTheme: adoptedPalette } : {}),
      });
      applyCosmeticsResponse(updated);
      useThemeStore.getState().setPaletteMode('theme');
      if (adoptedPalette) {
        useThemeStore.getState().setColorPalette(adoptedPalette);
      }
      clearProfileThemePreview();
      const themeName = getProfileThemeById(preview.themeId)?.name ?? 'Tema';
      toast.success(`¡Compraste ${themeName} y sus colores!`);
    } catch (error: any) {
      toast.error(error?.message || 'No pudimos completar la compra.');
    } finally {
      setThemePreviewBusy(false);
    }
  };

  return (
    <div className="pv2-page mx-auto w-full max-w-5xl pb-6">
      <h1 className="sr-only">Perfil</h1>
      {/*
        Both equipped and previewed scenes are applied globally by AppThemeSync.
        Passing themeId={null} here avoids painting a second inset backdrop
        on /profile during preview while keeping ProfileHeader's avatarOverlay
        working via activeProfileTheme.
      */}
      <ProfileThemeShell
        themeId={null}
        themeConfig={null}
        className="p-3 sm:p-5"
      >
        <div className="lg:grid lg:grid-cols-[360px_minmax(0,1fr)] lg:items-start lg:gap-8">
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <ProfileHeader
              name={displayName}
              avatarUrl={user.avatarUrl}
              bannerUrl={user.bannerUrl}
              level={level}
              progression={progression}
              cosmetics={effectiveCosmetics}
              avatarOverlay={profileAvatarOverlay}
              cosmeticPoints={
              cosmeticsState?.cosmeticPoints ??
              progression?.cosmeticPoints ??
              profileData?.user.cosmeticPoints
            }
            pinnedAchievements={pinnedAchievementsList}
            memberSince={memberSince}
            quote={user.profileQuote}
            tier={tier}
            stats={headerStats}
            onEdit={() => setIsEditMenuOpen(true)}
            onShare={() => setIsShareProfileOpen(true)}
            onAvatar={() => setProfileEditMode('avatar')}
            onBanner={() => setProfileEditMode('banner')}
            onOpenMembership={() => openUpgrade()}
            onOpenProgression={() => setIsProgressionSheetOpen(true)}
            onStatClick={(section) => setActiveDetailSheet(section)}
            loading={!user}
          />
        </aside>

        <div className="mt-5 space-y-5 lg:mt-0">
          {profileError && !profileData ? (
            <div className="pv2-card p-4" role="alert">
              <div className="flex items-start gap-3">
                <AlertCircle
                  size={18}
                  strokeWidth={1.5}
                  className="mt-0.5 shrink-0"
                  style={{ color: 'var(--status-danger)' }}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                    {profileError}
                  </p>
                  <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
                    Revisa tu conexión e inténtalo de nuevo.
                  </p>
                  <button type="button" onClick={fetchProfile} className="pv2-ghost mt-3">
                    Reintentar
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          {isTelemetryUnlocked ? (
            <ProfileVisualBoard
              challenge={activeChallenge}
              health={activeHealth}
              achievements={activeAchievements}
              loadingChallenge={!challengeReady}
              loadingHealth={headerLoading}
              loadingNutrition={!hasLoadedStats}
              locked={false}
              onOpenSection={(section) => setActiveDetailSheet(section)}
            />
          ) : (
            /*
              Locked telemetry used to render four tall skeleton cards with the
              upgrade CTA centred in the middle, so on mobile the CTA fell below
              the fold and the board looked like it never finished loading. A
              compact locked panel keeps the CTA immediately visible and removes
              the fake loading state.
            */
            <section aria-labelledby="visual-board-heading">
              <div className="mb-3 flex items-center justify-between gap-2 px-0.5">
                <h2
                  id="visual-board-heading"
                  className="text-base font-semibold tracking-tight"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Tablero de progreso
                </h2>
                <span
                  className="pv2-chip"
                  style={{ color: 'var(--accent-text)' }}
                >
                  Pro
                </span>
              </div>
              <div className="pv2-card flex flex-col items-start gap-3 p-4">
                <div
                  className="flex items-center gap-2 text-sm font-semibold"
                  style={{ color: 'var(--accent-text)' }}
                >
                  <Lock size={16} strokeWidth={2} aria-hidden="true" />
                  Telemetría avanzada
                </div>
                <p
                  className="text-sm leading-snug"
                  style={{ color: 'var(--text-muted)' }}
                >
                  El tablero visual con Reto 75, peso, nutrición y logros está
                  disponible a partir del plan Pro.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    openUpgrade(
                      'La telemetría avanzada del tablero visual requiere el plan Pro.',
                    )
                  }
                  className="pv2-button self-start"
                >
                  Disponible en Pro
                </button>
              </div>
            </section>
          )}

          <footer className="pt-1">
            <div className="pv2-card overflow-hidden">
              <button
                type="button"
                onClick={() => setActiveDetailSheet('logros')}
                className="pv2-row pv2-row--interactive border-b"
                style={{ borderColor: 'var(--divider)', color: 'var(--text-primary)' }}
              >
                <Trophy size={18} strokeWidth={1.5} className="shrink-0" style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
                <span className="min-w-0 flex-1 text-sm font-medium">Logros</span>
                <span className="pv2-chip mr-1">
                  {activeAchievements.filter((a) => a.unlocked).length}/{activeAchievements.length}
                </span>
                <ChevronRight size={16} strokeWidth={1.5} className="shrink-0" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => setIsEditMenuOpen(true)}
                className="pv2-row pv2-row--interactive border-b"
                style={{ borderColor: 'var(--divider)', color: 'var(--text-primary)' }}
              >
                <Pencil size={18} strokeWidth={1.5} className="shrink-0" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
                <span className="min-w-0 flex-1 text-sm font-medium">Editar perfil</span>
                <ChevronRight size={16} strokeWidth={1.5} className="shrink-0" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => openUpgrade()}
                className="pv2-row pv2-row--interactive border-b"
                style={{ borderColor: 'var(--divider)', color: 'var(--text-primary)' }}
              >
                <Crown size={18} strokeWidth={1.5} className="shrink-0" style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
                <span className="min-w-0 flex-1 text-sm font-medium">Membresía</span>
                <span className="pv2-chip mr-1">{membershipLabel(tier)}</span>
                <ChevronRight size={16} strokeWidth={1.5} className="shrink-0" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => setIsLogoutConfirmOpen(true)}
                className="pv2-row pv2-row--interactive"
                style={{ color: 'var(--status-danger)' }}
              >
                <LogOut size={18} strokeWidth={1.5} className="shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1 text-sm font-medium">Cerrar sesión</span>
              </button>
            </div>
          </footer>
        </div>
      </div>
      </ProfileThemeShell>

      {/* Hojas de detalle al tocar tarjetas del tablero */}
      <BottomSheet
        open={activeDetailSheet === 'retos'}
        onClose={() => setActiveDetailSheet(null)}
        title="Retos y actividades"
        description="Tu avance en el desafío de 75 días y misiones activas."
      >
        <ProfileChallenges
          data={activeChallenge}
          loading={!challengeReady}
          onContinue={() => {
            setActiveDetailSheet(null);
            router.push('/dashboard');
          }}
          onStartChallenge={() => {
            setActiveDetailSheet(null);
            openPlansModal();
          }}
          onDiscoverActivities={() => {
            setActiveDetailSheet(null);
            setIsActivitiesSheetOpen(true);
          }}
          onOpenQuest={handleOpenQuest}
        />
      </BottomSheet>

      <BottomSheet
        open={activeDetailSheet === 'salud'}
        onClose={() => setActiveDetailSheet(null)}
        title="Salud y nutrición"
        description="Evolución de peso, macronutrientes y entrenamientos."
      >
        <ProfileHealth
          data={activeHealth}
          loading={headerLoading}
          loadingNutrition={!hasLoadedStats}
          onLogWeight={() => {
            setActiveDetailSheet(null);
            openLogWeightModal();
          }}
          onLogMeal={() => {
            setActiveDetailSheet(null);
            setIsLogMealModalOpen(true);
          }}
          onEditMeal={handleEditMeal}
          onLogWorkout={() => {
            setActiveDetailSheet(null);
            setEditingWorkout(null);
            setIsLogWorkoutModalOpen(true);
          }}
          onEditWorkout={handleEditWorkout}
          onConnectStrava={handleConnectStrava}
          onSyncStrava={handleSyncStrava}
          syncingStrava={syncingStrava}
          stravaError={stravaError}
        />
      </BottomSheet>

      <BottomSheet
        open={activeDetailSheet === 'logros'}
        onClose={() => setActiveDetailSheet(null)}
        title="Logros"
        description="Hitos desbloqueados y próximo objetivo."
      >
        <ProfileAchievements
          achievements={activeAchievements}
          loading={headerLoading}
          onOpenAll={() => {
            setActiveDetailSheet(null);
            setIsAchievementsSheetOpen(true);
          }}
        />
      </BottomSheet>

      {/* break-ui · selector de datasets (sólo dev) */}
      {IS_DEV_BUILD && (
        <DevDatasetPicker
          selected={devDataset}
          onSelect={setDevDataset}
          positionClassName="bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-6"
          onProgressionUpdated={async () => {
            refreshCosmetics();
            await fetchProfile();
          }}
        />
      )}

      <ProfileEditMenu
        open={isEditMenuOpen}
        onClose={() => setIsEditMenuOpen(false)}
        onSelect={handleEditSelect}
        onOpenCustomize={(tab?: CustomizeTab) => {
          setCustomizeInitialTab(tab ?? 'avatarFrame');
          setIsCustomizeSheetOpen(true);
        }}
        onOpenColors={() => setIsColorsSheetOpen(true)}
        onOpenPublicProfile={() => setIsPublicProfileSheetOpen(true)}
      />

      <BottomSheet
        open={isColorsSheetOpen}
        onClose={() => setIsColorsSheetOpen(false)}
        title="Paleta de colores"
        description="Elegí los colores de la app."
      >
        <ColorPaletteSection
          cosmeticsState={cosmeticsState}
          onCosmeticsUpdated={applyCosmeticsResponse}
        />
      </BottomSheet>

      {isPublicProfileSheetOpen ? (
        <PublicProfileSheet
          open={isPublicProfileSheetOpen}
          onClose={() => setIsPublicProfileSheetOpen(false)}
          initialSettings={
            profileData?.publicProfile ?? {
              enabled: false,
              handle: null,
              showChallenge: true,
            }
          }
          suggestedName={displayName}
          onSaved={(nextPublic) => {
            useHealthStore.setState((state) => ({
              profileData: state.profileData
                ? { ...state.profileData, publicProfile: nextPublic }
                : state.profileData,
            }));
          }}
        />
      ) : null}

      {isCustomizeSheetOpen ? (
        <CustomizeProfileSheet
          open={isCustomizeSheetOpen}
          onClose={() => setIsCustomizeSheetOpen(false)}
          initialTab={customizeInitialTab}
          userName={displayName}
          avatarUrl={user.avatarUrl}
          bannerUrl={user.bannerUrl}
          cosmeticsState={cosmeticsState}
          onCosmeticsUpdated={applyCosmeticsResponse}
          onStartThemePreview={(preview) => {
            setProfileThemePreview(preview.themeId, preview.config);
            setIsCustomizeSheetOpen(false);
          }}
        />
      ) : null}

      {themePreview ? (
        <ProfileThemePreviewBar
          preview={themePreview}
          cosmeticsState={cosmeticsState}
          fallbackLevel={level}
          fallbackPlanTier={tier}
          fallbackPoints={
            cosmeticsState?.cosmeticPoints ??
            progression?.cosmeticPoints ??
            profileData?.user.cosmeticPoints ??
            0
          }
          busy={themePreviewBusy}
          onChangeConfig={(nextConfig) =>
            setProfileThemePreview(themePreview.themeId, nextConfig)
          }
          onEquip={handleEquipPreviewTheme}
          onPurchaseAndEquip={handlePurchaseAndEquipPreviewTheme}
          onOpenUpgrade={() => openUpgrade()}
          onOpenStore={() => {
            setCustomizeInitialTab('profileTheme');
            setIsCustomizeSheetOpen(true);
          }}
          onExit={() => {
            clearProfileThemePreview();
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('theme-preview:exit'));
            }
            setCustomizeInitialTab('profileTheme');
            setIsCustomizeSheetOpen(true);
          }}
        />
      ) : null}

      {isActivitiesSheetOpen && (
        <ActivitiesSheet
          open={isActivitiesSheetOpen}
          onClose={() => setIsActivitiesSheetOpen(false)}
          activeQuests={activeQuests.map(toQuestSummary)}
          completedQuests={completedQuests.map(toQuestSummary)}
          availableQuests={availableToSubscribe}
          onSubscribe={handleSubscribe}
          subscribingTo={subscribingTo}
          onOpenQuest={handleOpenQuest}
          onCreateCustom={handleCreateCustom}
        />
      )}

      {isAchievementsSheetOpen && (
        <AchievementsSheet
          open={isAchievementsSheetOpen}
          onClose={() => setIsAchievementsSheetOpen(false)}
          achievements={achievements}
          pinnedCodes={effectiveCosmetics?.pinnedAchievementCodes ?? []}
          onTogglePin={handleTogglePinAchievement}
        />
      )}

      {isLogoutConfirmOpen && (
        <LogoutConfirmSheet
          open={isLogoutConfirmOpen}
          onClose={() => setIsLogoutConfirmOpen(false)}
          onConfirm={handleLogout}
        />
      )}

      {profileEditMode ? (
        <EditProfileSheet
          mode={profileEditMode}
          onClose={() => setProfileEditMode(null)}
          onSaved={(updated) => {
            updateAuthUser({
              ...(updated.name !== undefined && { name: updated.name }),
              ...(updated.avatarUrl !== undefined && { avatarUrl: updated.avatarUrl }),
              ...(updated.bannerUrl !== undefined && { bannerUrl: updated.bannerUrl }),
              ...(updated.profileQuote !== undefined && { profileQuote: updated.profileQuote }),
              ...(updated.email !== undefined && { email: updated.email }),
              ...(updated.age !== undefined && { age: updated.age }),
              ...(updated.weight !== undefined && { weight: updated.weight }),
              ...(updated.targetWeight !== undefined && { targetWeight: updated.targetWeight }),
              ...(updated.height !== undefined && { height: updated.height }),
            });
            applyOptimisticProfilePatch(updated);
          }}
          initialValues={{
            name: user.name,
            avatarUrl: user.avatarUrl,
            bannerUrl: user.bannerUrl,
            profileQuote: user.profileQuote,
            level,
            registeredAt: profileData?.user.registeredAt ?? user.registeredAt,
          }}
        />
      ) : null}

      {isLogMealModalOpen && (
        <LogMealModal
          isOpen={isLogMealModalOpen}
          onClose={() => setIsLogMealModalOpen(false)}
          date={today}
          onSaved={() => {}}
        />
      )}

      {editingMeal && (
        <EditMealModal
          isOpen={!!editingMeal}
          meal={editingMeal}
          date={today}
          onClose={() => setEditingMeal(null)}
          onSaved={() => {
            setEditingMeal(null);
          }}
        />
      )}

      {isLogWorkoutModalOpen && (
        <LogWorkoutModal
          isOpen={isLogWorkoutModalOpen}
          onClose={() => {
            setIsLogWorkoutModalOpen(false);
            setEditingWorkout(null);
          }}
          date={today}
          initialData={editingWorkout}
          onDelete={() => {
            setEditingWorkout(null);
          }}
          onSaved={() => {
            setEditingWorkout(null);
          }}
        />
      )}

      {isSideQuestsModalOpen ? (
        <SideQuestsModal
          onClose={() => {
            setIsSideQuestsModalOpen(false);
          }}
        />
      ) : null}

      {selectedSideQuest ? (
        <SideQuestDetailModal quest={selectedSideQuest} onClose={() => setSelectedSideQuest(null)} />
      ) : null}

      {isProgressionSheetOpen ? (
        <ProgressionSheet
          open={isProgressionSheetOpen}
          onClose={() => setIsProgressionSheetOpen(false)}
          progression={progression}
          today={today}
          onProgressionUpdated={(nextProgression) => {
            useHealthStore.setState((state) => ({
              profileData: state.profileData
                ? { ...state.profileData, progression: nextProgression }
                : state.profileData,
            }));
          }}
        />
      ) : null}

      {isShareProfileOpen ? (
        <ShareProgressModal
          open={isShareProfileOpen}
          onClose={() => setIsShareProfileOpen(false)}
          initialKind="profile"
          profileSource={{
            name: displayName,
            avatarUrl: user.avatarUrl,
            bannerUrl: user.bannerUrl,
            quote: user.profileQuote,
            level,
            memberSince,
            challengesCompleted: activeChallenge.challengesCompleted,
            unlockedAchievements: unlockedCount,
            totalAchievements: activeAchievements.length,
            publicProfileUrl:
              profileData?.publicProfile?.enabled &&
              profileData.publicProfile.handle &&
              typeof window !== 'undefined'
                ? `${window.location.origin}/u/${profileData.publicProfile.handle}`
                : null,
            cosmetics: {
              avatarFrame: effectiveCosmetics?.avatarFrame ?? 'neon-ring',
              cardFinish: effectiveCosmetics?.cardFinish ?? 'matte',
              levelTitle:
                getTitleDisplayLabel(effectiveCosmetics?.title) ??
                progression?.rankTitle ??
                null,
            },
            featuredPins: (pinnedAchievementsList.length > 0
              ? pinnedAchievementsList
              : activeAchievements
                  .filter((a) => a.unlocked)
                  .slice(0, 3)
                  .map((a) => ({ title: a.title, tier: a.tier }))
            ).map((pin, idx) => ({
              label: pin.title,
              tone:
                pin.tier === 'platinum'
                  ? 'rose'
                  : pin.tier === 'gold'
                    ? 'amber'
                    : pin.tier === 'silver' || pin.tier === 'bronze'
                      ? 'emerald'
                      : idx === 0
                        ? 'emerald'
                        : idx === 1
                          ? 'amber'
                          : 'rose',
            })),
          }}
        />
      ) : null}
    </div>
  );
}
