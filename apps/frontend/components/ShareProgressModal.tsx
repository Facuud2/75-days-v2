'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Calendar,
  Check,
  ChevronDown,
  Copy,
  Download,
  Eye,
  EyeOff,
  History,
  Loader2,
  Moon,
  Share2,
  Smartphone,
  Square,
  Sun,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { format as formatDate, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import { useChallengeStore, type Difficulty, type Goal } from '@/store/useChallengeStore';
import { useAuthStore } from '@/store/useAuthStore';
import { useHealthStore } from '@/store/useHealthStore';
import { useThemeStore } from '@/store/useThemeStore';
import { userService } from '@/lib/api/users';
import { healthService, type DailyStats } from '@/lib/api/health';
import { challengeService, type ChallengeHistoryItem } from '@/lib/api/challenges';
import { computeLevelProgress } from '@/lib/utils/progression';
import {
  buildChallengeSharePayload,
  buildDailySharePayload,
  buildProfileSharePayload,
  buildWeeklySharePayload,
  type ProfileAchievementPin,
  type ProfileCosmeticsConfig,
  type ShareCardFormat,
  type ShareCardKind,
  type ShareCardTheme,
} from '@/lib/utils/shareCardData';
import {
  resolveEffectiveSharePaletteId,
  resolveShareThemeSpec,
} from '@/lib/utils/shareCardTheme';
import {
  getTitleDisplayLabel,
  type EquippedCosmeticsState,
  type ProfileAvatarFrame,
  type ProfileCardFinish,
} from '@/lib/utils/cosmeticsCatalog';
import {
  canCopyImageToClipboard,
  canvasToPngBlob,
  copyPngBlobToClipboard,
  downloadPngBlob,
  renderChallengeShareCard,
  renderDailyShareCard,
  renderProfileShareCard,
  renderWeeklyShareCard,
  sharePngBlob,
} from '@/lib/utils/shareCardRenderer';

export interface DailyShareSource {
  date: string;
  dayNumber: number;
  goals: Goal[];
}

export interface ProfileShareSource {
  name: string;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  quote?: string | null;
  level: number;
  totalXp?: number;
  xpProgressPercent?: number;
  rankTitle?: string | null;
  memberSince: string | null;
  challengesCompleted: number;
  unlockedAchievements: number;
  totalAchievements: number;
  featuredPins?: ProfileAchievementPin[];
  cosmetics?: Partial<ProfileCosmeticsConfig>;
  publicProfileUrl?: string | null;
}

interface ShareProgressModalProps {
  open: boolean;
  onClose: () => void;
  initialKind?: ShareCardKind;
  dailySource?: DailyShareSource;
  profileSource?: ProfileShareSource;
}

function resolveAppearanceMode(appearance: string): ShareCardTheme {
  if (appearance === 'light') return 'light';
  if (appearance === 'dark') return 'dark';
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  return 'dark';
}

function formatDifficultyLabel(difficulty: Difficulty | null | undefined): string {
  if (difficulty === 'Soft') return 'Suave';
  if (difficulty === 'Medium') return 'Medio';
  if (difficulty === 'Hard') return 'Duro';
  return 'Personalizado';
}

function formatHistoryChallengeLabel(item: ChallengeHistoryItem): string {
  const diffLabel = formatDifficultyLabel(item.difficulty);
  if (item.outcome === 'completed') {
    return `Completado · ${diffLabel} · ${item.completedDaysCount}/75`;
  }
  if (item.outcome === 'failed') {
    return `Fallido · ${diffLabel} · Día ${item.currentDay}/75`;
  }
  return `Actual · ${diffLabel} · Día ${item.currentDay}/75`;
}

export default function ShareProgressModal({
  open,
  onClose,
  initialKind = 'daily',
  dailySource,
  profileSource,
}: ShareProgressModalProps) {
  const isActive = useChallengeStore((s) => s.isActive);
  const difficulty = useChallengeStore((s) => s.difficulty);
  const currentDay = useChallengeStore((s) => s.currentDay);
  const streak = useChallengeStore((s) => s.streak);
  const startDate = useChallengeStore((s) => s.startDate);
  const logs = useChallengeStore((s) => s.logs);
  const points = useChallengeStore((s) => s.points);
  const periodGoals = useChallengeStore((s) => s.periodGoals);
  const achievements = useChallengeStore((s) => s.achievements);
  const challengesCompleted = useChallengeStore((s) => s.challengesCompleted);
  const authUser = useAuthStore((s) => s.user);
  const userName = authUser?.name;

  const dailyStatsByDate = useHealthStore((s) => s.dailyStatsByDate);
  const recentWorkouts = useHealthStore((s) => s.recentWorkouts);
  const fastingHistory = useHealthStore((s) => s.fastingHistory);
  const activeFasting = useHealthStore((s) => s.activeFasting);

  const colorPalette = useThemeStore((s) => s.colorPalette);
  const paletteMode = useThemeStore((s) => s.paletteMode);
  const profileTheme = useThemeStore((s) => s.profileTheme);
  const appearance = useThemeStore((s) => s.appearance);

  const [fetchedCosmetics, setFetchedCosmetics] = useState<EquippedCosmeticsState | null>(null);
  const [selectedKind, setSelectedKind] = useState<ShareCardKind | null>(null);
  const kind = open ? (selectedKind ?? initialKind) : initialKind;
  const setKind = (next: ShareCardKind) => {
    setSelectedKind(next);
    setWeekMenuOpen(false);
    setChallengeMenuOpen(false);
  };
  const [format, setFormat] = useState<ShareCardFormat>('story');
  const [theme, setTheme] = useState<ShareCardTheme>(() => resolveAppearanceMode(appearance));
  const [showGoalTitles, setShowGoalTitles] = useState(true);
  const [avatarFrameOverride, setAvatarFrameOverride] = useState<ProfileAvatarFrame | null>(null);
  const [cardFinishOverride, setCardFinishOverride] = useState<ProfileCardFinish | null>(null);
  const [showPins, setShowPins] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [copied, setCopied] = useState(false);

  // Weekly selector state (strictly current week backwards to Semana 1)
  const [selectedWeekNumber, setSelectedWeekNumber] = useState<number | null>(null);
  const [weekMenuOpen, setWeekMenuOpen] = useState(false);
  const [fetchedStatsByDate, setFetchedStatsByDate] = useState<Record<string, DailyStats>>({});
  const [isLoadingWeekStats, setIsLoadingWeekStats] = useState(false);
  const requestedDatesRef = useRef<Set<string>>(new Set());

  // Challenge history selector state (Actual + past completed/failed challenges)
  const [challengeHistory, setChallengeHistory] = useState<ChallengeHistoryItem[]>([]);
  const [hasLoadedHistory, setHasLoadedHistory] = useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [selectedChallengeId, setSelectedChallengeId] = useState<string | null>(null);
  const [challengeMenuOpen, setChallengeMenuOpen] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const prevOpenRef = useRef(false);
  const weekDropdownRef = useRef<HTMLDivElement | null>(null);
  const challengeDropdownRef = useRef<HTMLDivElement | null>(null);

  const hasEquippedProfileTheme = Boolean(profileTheme && profileTheme !== 'none');
  const preferProfileTheme =
    Boolean(profileSource) ||
    kind === 'profile' ||
    paletteMode === 'theme' ||
    (hasEquippedProfileTheme && colorPalette === 'pink-neon');

  const effectivePaletteId = useMemo(
    () =>
      resolveEffectiveSharePaletteId({
        colorPalette,
        paletteMode,
        profileTheme,
        preferProfileTheme,
      }),
    [colorPalette, paletteMode, profileTheme, preferProfileTheme]
  );

  const themeSpec = useMemo(
    () => resolveShareThemeSpec(effectivePaletteId, theme, profileTheme),
    [effectivePaletteId, theme, profileTheme]
  );

  useEffect(() => {
    if (open && !prevOpenRef.current) {
      setTheme(resolveAppearanceMode(appearance));
      setWeekMenuOpen(false);
      setChallengeMenuOpen(false);
    }
    prevOpenRef.current = open;
  }, [open, appearance]);

  useEffect(() => {
    if (!open || profileSource || fetchedCosmetics) return;
    let active = true;
    userService
      .getCosmetics()
      .then((res) => {
        if (active && res?.equipped) {
          setFetchedCosmetics(res.equipped);
        }
      })
      .catch(() => {
        // Silent fallback to progression defaults
      });
    return () => {
      active = false;
    };
  }, [open, profileSource, fetchedCosmetics]);

  useEffect(() => {
    if (!open || kind !== 'challenge' || hasLoadedHistory) return;
    let active = true;
    setIsLoadingHistory(true);
    challengeService
      .getChallengeHistory()
      .then((items) => {
        if (active && Array.isArray(items)) {
          setChallengeHistory(items);
          setHasLoadedHistory(true);
        }
      })
      .catch(() => {
        if (active) setHasLoadedHistory(true);
      })
      .finally(() => {
        if (active) setIsLoadingHistory(false);
      });
    return () => {
      active = false;
    };
  }, [open, kind, hasLoadedHistory]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (weekMenuOpen || challengeMenuOpen) {
          setWeekMenuOpen(false);
          setChallengeMenuOpen(false);
          return;
        }
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose, weekMenuOpen, challengeMenuOpen]);

  useEffect(() => {
    if (!weekMenuOpen && !challengeMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (
        weekMenuOpen &&
        weekDropdownRef.current &&
        target &&
        !weekDropdownRef.current.contains(target)
      ) {
        setWeekMenuOpen(false);
      }
      if (
        challengeMenuOpen &&
        challengeDropdownRef.current &&
        target &&
        !challengeDropdownRef.current.contains(target)
      ) {
        setChallengeMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [weekMenuOpen, challengeMenuOpen]);

  const levelProgress = useMemo(() => computeLevelProgress(points), [points]);

  const equippedAvatarFrame: ProfileAvatarFrame =
    avatarFrameOverride ??
    profileSource?.cosmetics?.avatarFrame ??
    fetchedCosmetics?.avatarFrame ??
    'neon-ring';

  const equippedCardFinish: ProfileCardFinish =
    cardFinishOverride ??
    profileSource?.cosmetics?.cardFinish ??
    fetchedCosmetics?.cardFinish ??
    'matte';

  const equippedTitleLabel = useMemo(
    () =>
      getTitleDisplayLabel(profileSource?.cosmetics?.levelTitle ?? fetchedCosmetics?.title) ??
      profileSource?.rankTitle ??
      levelProgress.rankTitle,
    [profileSource?.cosmetics?.levelTitle, profileSource?.rankTitle, fetchedCosmetics?.title, levelProgress.rankTitle]
  );

  const availablePins = useMemo<ProfileAchievementPin[]>(() => {
    const fromSource = profileSource?.cosmetics?.featuredPins ?? profileSource?.featuredPins;
    if (fromSource && fromSource.length > 0) return fromSource;
    const tones: Array<'emerald' | 'amber' | 'rose'> = ['emerald', 'amber', 'rose'];
    return achievements.slice(0, 3).map((title, idx) => ({
      label: title,
      tone: tones[idx % tones.length],
    }));
  }, [profileSource, achievements]);

  const effectiveProfileSource = useMemo<ProfileShareSource>(() => {
    if (profileSource) return profileSource;
    let memberSince: string | null = null;
    if (authUser?.registeredAt) {
      try {
        const parsed = parseISO(authUser.registeredAt);
        if (!Number.isNaN(parsed.getTime())) {
          memberSince = formatDate(parsed, 'MMM yyyy', { locale: es });
        }
      } catch {
        memberSince = null;
      }
    }
    return {
      name: authUser?.name || 'Atleta',
      avatarUrl: authUser?.avatarUrl ?? null,
      bannerUrl: authUser?.bannerUrl ?? null,
      quote: authUser?.profileQuote ?? null,
      level: levelProgress.level,
      totalXp: levelProgress.totalXp,
      xpProgressPercent: levelProgress.progressPercent,
      rankTitle: levelProgress.rankTitle,
      memberSince,
      challengesCompleted,
      unlockedAchievements: achievements.length,
      totalAchievements: Math.max(achievements.length, 12),
      featuredPins: availablePins,
      cosmetics: {
        avatarFrame: equippedAvatarFrame,
        cardFinish: equippedCardFinish,
        levelTitle: equippedTitleLabel,
        featuredPins: availablePins,
      },
    };
  }, [
    profileSource,
    authUser,
    levelProgress,
    challengesCompleted,
    achievements.length,
    availablePins,
    equippedAvatarFrame,
    equippedCardFinish,
    equippedTitleLabel,
  ]);

  const referenceDate = dailySource?.date ?? formatDate(new Date(), 'yyyy-MM-dd');

  const effectiveDailySource = useMemo<DailyShareSource>(() => {
    if (dailySource) return dailySource;
    const todayLog = logs[referenceDate];
    return {
      date: referenceDate,
      dayNumber: Math.max(1, currentDay),
      goals: todayLog?.goals ?? [],
    };
  }, [dailySource, logs, referenceDate, currentDay]);

  const gamificationMeta = useMemo(
    () => ({
      level: effectiveProfileSource.level,
      totalXp: effectiveProfileSource.totalXp ?? levelProgress.totalXp,
      xpProgressPercent: effectiveProfileSource.xpProgressPercent ?? levelProgress.progressPercent,
      rankTitle: effectiveProfileSource.rankTitle ?? levelProgress.rankTitle,
      avatarFrame: equippedAvatarFrame,
      cardFinish: equippedCardFinish,
      levelTitle: equippedTitleLabel,
      featuredPins: showPins ? availablePins : [],
      unlockedAchievements: effectiveProfileSource.unlockedAchievements,
      totalAchievements: effectiveProfileSource.totalAchievements,
    }),
    [
      effectiveProfileSource,
      levelProgress,
      equippedAvatarFrame,
      equippedCardFinish,
      equippedTitleLabel,
      showPins,
      availablePins,
    ]
  );

  const combinedFasting = useMemo(
    () => (activeFasting ? [activeFasting, ...fastingHistory] : fastingHistory),
    [activeFasting, fastingHistory]
  );

  const mergedDailyStatsByDate = useMemo(
    () => ({ ...dailyStatsByDate, ...fetchedStatsByDate }),
    [dailyStatsByDate, fetchedStatsByDate]
  );

  const dailyPayload = useMemo(() => {
    const dayStats = mergedDailyStatsByDate[effectiveDailySource.date] ?? null;
    return buildDailySharePayload({
      date: effectiveDailySource.date,
      dayNumber: effectiveDailySource.dayNumber,
      difficulty,
      goals: effectiveDailySource.goals,
      streak,
      logs,
      userName,
      dailyStats: dayStats,
      workouts: recentWorkouts,
      fastingSessions: combinedFasting,
      steps: dayStats?.steps ?? null,
      stepGoal: dayStats?.stepGoal ?? null,
      weightKg: logs[effectiveDailySource.date]?.weight ?? null,
      gamification: gamificationMeta,
    });
  }, [
    effectiveDailySource,
    difficulty,
    streak,
    logs,
    userName,
    mergedDailyStatsByDate,
    recentWorkouts,
    combinedFasting,
    gamificationMeta,
  ]);

  const weeklyPayload = useMemo(() => {
    return buildWeeklySharePayload({
      referenceDate,
      currentDay: effectiveDailySource.dayNumber,
      selectedWeekNumber: selectedWeekNumber ?? undefined,
      startDate,
      difficulty,
      streak,
      logs,
      periodGoals,
      dailyStatsByDate: mergedDailyStatsByDate,
      recentWorkouts,
      fastingHistory: combinedFasting,
      userName,
      gamification: gamificationMeta,
    });
  }, [
    referenceDate,
    effectiveDailySource.dayNumber,
    selectedWeekNumber,
    startDate,
    difficulty,
    streak,
    logs,
    periodGoals,
    mergedDailyStatsByDate,
    recentWorkouts,
    combinedFasting,
    userName,
    gamificationMeta,
  ]);

  // Fetch any missing DailyStats entries for the selected week's date keys
  useEffect(() => {
    if (!open || kind !== 'weekly') return;
    const missingKeys = weeklyPayload.weekDateKeys.filter(
      (dateKey) => !mergedDailyStatsByDate[dateKey] && !requestedDatesRef.current.has(dateKey)
    );
    if (missingKeys.length === 0) return;

    missingKeys.forEach((key) => requestedDatesRef.current.add(key));
    let active = true;
    setIsLoadingWeekStats(true);

    Promise.all(
      missingKeys.map(async (dateKey) => {
        try {
          const stats = await healthService.getDailyStats(dateKey);
          return [dateKey, stats] as const;
        } catch {
          return null;
        }
      })
    )
      .then((results) => {
        if (!active) return;
        const patch: Record<string, DailyStats> = {};
        for (const entry of results) {
          if (entry && entry[1]) {
            patch[entry[0]] = entry[1];
          }
        }
        if (Object.keys(patch).length > 0) {
          setFetchedStatsByDate((prev) => ({ ...prev, ...patch }));
        }
      })
      .finally(() => {
        if (active) setIsLoadingWeekStats(false);
      });

    return () => {
      active = false;
    };
  }, [open, kind, weeklyPayload.weekDateKeys, mergedDailyStatsByDate]);

  const pastChallenges = useMemo(
    () => challengeHistory.filter((item) => !item.isActive && item.outcome !== 'active'),
    [challengeHistory]
  );

  const selectedHistoryChallenge = useMemo(
    () =>
      selectedChallengeId
        ? pastChallenges.find((item) => item.id === selectedChallengeId) ?? null
        : null,
    [selectedChallengeId, pastChallenges]
  );

  const activeChallengePayload = useMemo(() => {
    return buildChallengeSharePayload({
      currentDay,
      difficulty,
      streak,
      startDate,
      logs,
      points,
      periodGoals,
      userName,
      dailyStatsByDate: mergedDailyStatsByDate,
      recentWorkouts,
      achievementsCount: effectiveProfileSource.unlockedAchievements,
      gamification: gamificationMeta,
      challengeOutcome: 'active',
    });
  }, [
    currentDay,
    difficulty,
    streak,
    startDate,
    logs,
    points,
    periodGoals,
    userName,
    mergedDailyStatsByDate,
    recentWorkouts,
    effectiveProfileSource.unlockedAchievements,
    gamificationMeta,
  ]);

  const challengePayload = useMemo(() => {
    if (!selectedHistoryChallenge) return activeChallengePayload;
    return buildChallengeSharePayload({
      currentDay: selectedHistoryChallenge.currentDay,
      difficulty: selectedHistoryChallenge.difficulty,
      streak: selectedHistoryChallenge.streak,
      startDate: selectedHistoryChallenge.startDate,
      logs: selectedHistoryChallenge.logs,
      points: selectedHistoryChallenge.points,
      periodGoals: selectedHistoryChallenge.periodGoals,
      userName,
      dailyStatsByDate: mergedDailyStatsByDate,
      recentWorkouts,
      achievementsCount: effectiveProfileSource.unlockedAchievements,
      gamification: gamificationMeta,
      challengeOutcome: selectedHistoryChallenge.outcome,
      challengeLabel: formatHistoryChallengeLabel(selectedHistoryChallenge),
    });
  }, [
    selectedHistoryChallenge,
    activeChallengePayload,
    userName,
    mergedDailyStatsByDate,
    recentWorkouts,
    effectiveProfileSource.unlockedAchievements,
    gamificationMeta,
  ]);

  const profilePayload = useMemo(() => {
    return buildProfileSharePayload({
      name: effectiveProfileSource.name,
      avatarUrl: effectiveProfileSource.avatarUrl,
      bannerUrl: effectiveProfileSource.bannerUrl,
      quote: effectiveProfileSource.quote,
      level: effectiveProfileSource.level,
      totalXp: effectiveProfileSource.totalXp ?? levelProgress.totalXp,
      xpProgressPercent: effectiveProfileSource.xpProgressPercent ?? levelProgress.progressPercent,
      rankTitle: effectiveProfileSource.rankTitle ?? levelProgress.rankTitle,
      memberSince: effectiveProfileSource.memberSince,
      streak,
      challengesCompleted: effectiveProfileSource.challengesCompleted,
      points,
      currentDay,
      isChallengeActive: isActive,
      difficulty,
      unlockedAchievements: effectiveProfileSource.unlockedAchievements,
      totalAchievements: effectiveProfileSource.totalAchievements,
      dayGrid: isActive ? activeChallengePayload.dayGrid : [],
      cosmetics: {
        avatarFrame: equippedAvatarFrame,
        cardFinish: equippedCardFinish,
        levelTitle: equippedTitleLabel,
        featuredPins: showPins ? availablePins : [],
      },
    });
  }, [
    effectiveProfileSource,
    levelProgress.totalXp,
    levelProgress.progressPercent,
    levelProgress.rankTitle,
    streak,
    points,
    currentDay,
    isActive,
    difficulty,
    activeChallengePayload.dayGrid,
    equippedAvatarFrame,
    equippedCardFinish,
    equippedTitleLabel,
    showPins,
    availablePins,
  ]);

  const detectedModules = useMemo(() => {
    const tags: string[] = [];
    if (kind === 'daily') {
      if (dailyPayload.totalCount > 0) tags.push('Hábitos');
      if (dailyPayload.workoutSummary) tags.push('Entreno');
      if (dailyPayload.stepsSummary) tags.push('Pasos');
      if (dailyPayload.nutritionSummary) tags.push('Nutrición');
      if (dailyPayload.fastingSummary) tags.push('Ayuno');
      if (dailyPayload.weightKg !== null) tags.push('Peso');
    } else if (kind === 'weekly') {
      if (weeklyPayload.workoutSummary) tags.push('Entreno');
      if (weeklyPayload.stepsSummary) tags.push('Pasos');
      if (weeklyPayload.weeklyGoals) tags.push('Metas');
      if (weeklyPayload.nutritionSummary || weeklyPayload.fastingSummary) tags.push('Salud');
    } else if (kind === 'challenge') {
      if (challengePayload.totalWorkoutMinutes > 0) tags.push('Entrenos');
      if (challengePayload.totalSteps > 0) tags.push('Pasos');
      if (challengePayload.weightDeltaKg !== null) tags.push('Peso');
      if (challengePayload.unlockedAchievementsCount) tags.push('Logros');
    } else {
      tags.push(`Nivel ${profilePayload.level}`);
      if (equippedCardFinish !== 'matte') tags.push('Acabado');
      if (showPins && availablePins.length > 0) tags.push(`${availablePins.length} Pines`);
    }
    return tags;
  }, [
    kind,
    dailyPayload,
    weeklyPayload,
    challengePayload,
    profilePayload.level,
    equippedCardFinish,
    showPins,
    availablePins.length,
  ]);

  useEffect(() => {
    if (!open || !canvasRef.current) return;
    let cancelled = false;
    const canvas = canvasRef.current;

    if (kind === 'profile') {
      void renderProfileShareCard(canvas, profilePayload, {
        format,
        theme,
        themeSpec,
        accentHex: themeSpec.primary,
        accentGradient: themeSpec.gradient,
        isCancelled: () => cancelled,
      });
    } else if (kind === 'daily') {
      renderDailyShareCard(canvas, dailyPayload, {
        format,
        theme,
        showGoalTitles,
        themeSpec,
        accentHex: themeSpec.primary,
      });
    } else if (kind === 'weekly') {
      renderWeeklyShareCard(canvas, weeklyPayload, {
        format,
        theme,
        themeSpec,
        accentHex: themeSpec.primary,
        accentGradient: themeSpec.gradient,
      });
    } else {
      renderChallengeShareCard(canvas, challengePayload, {
        format,
        theme,
        themeSpec,
        accentHex: themeSpec.primary,
        accentGradient: themeSpec.gradient,
      });
    }

    return () => {
      cancelled = true;
    };
  }, [
    open,
    kind,
    format,
    theme,
    showGoalTitles,
    themeSpec,
    dailyPayload,
    weeklyPayload,
    challengePayload,
    profilePayload,
  ]);

  const getFilename = useCallback(() => {
    if (kind === 'profile') {
      const slug = profilePayload.handle ? profilePayload.handle.replace(/^@/, '') : 'usuario';
      return `75-days-perfil-${slug}-${format}.png`;
    }
    if (kind === 'daily') {
      return `75-days-dia-${dailyPayload.dayNumber}-${format}.png`;
    }
    if (kind === 'weekly') {
      return `75-days-semana-${weeklyPayload.weekNumber}-${format}.png`;
    }
    return `75-days-progreso-${challengePayload.currentDay}-de-75-${format}.png`;
  }, [kind, format, dailyPayload.dayNumber, weeklyPayload.weekNumber, challengePayload.currentDay, profilePayload.handle]);

  const getShareText = useCallback(() => {
    if (kind === 'profile') {
      return `${profilePayload.name} · Nivel ${profilePayload.level} · Racha de ${profilePayload.streak} días en 75 Days Challenge`;
    }
    if (kind === 'daily') {
      return `Día ${dailyPayload.dayNumber}/75 · ${dailyPayload.progressPercent}% completado (${dailyPayload.completedCount}/${dailyPayload.totalCount} tareas)`;
    }
    if (kind === 'weekly') {
      return `Semana ${weeklyPayload.weekNumber} · ${weeklyPayload.completedDaysCount}/${weeklyPayload.elapsedDaysCount} días cumplidos (${weeklyPayload.consistencyPercent}%) en 75 Days Challenge`;
    }
    return `Día ${challengePayload.currentDay}/75 (${challengePayload.progressPercent}%) en 75 Days Challenge`;
  }, [kind, dailyPayload, weeklyPayload, challengePayload, profilePayload]);

  const handleShare = async () => {
    if (!canvasRef.current || isExporting) return;
    setIsExporting(true);
    try {
      const blob = await canvasToPngBlob(canvasRef.current);
      const result = await sharePngBlob(
        blob,
        getFilename(),
        '75 Days Challenge',
        getShareText()
      );
      if (result === 'downloaded') {
        toast.success('Imagen guardada (tu navegador no soporta el menú nativo aquí)');
      }
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        toast.error('No se pudo compartir la imagen');
      }
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownload = async () => {
    if (!canvasRef.current || isExporting) return;
    setIsExporting(true);
    try {
      const blob = await canvasToPngBlob(canvasRef.current);
      downloadPngBlob(blob, getFilename());
    } catch {
      toast.error('No se pudo descargar la imagen');
    } finally {
      setIsExporting(false);
    }
  };

  const handleCopy = async () => {
    if (!canvasRef.current || isExporting) return;
    setIsExporting(true);
    try {
      const blob = await canvasToPngBlob(canvasRef.current);
      await copyPngBlobToClipboard(blob);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('No se pudo copiar la imagen');
    } finally {
      setIsExporting(false);
    }
  };

  if (!open || typeof document === 'undefined') return null;

  const clipboardSupported = canCopyImageToClipboard();
  const maxWeekNumber = Math.max(1, weeklyPayload.maxWeekNumber);
  const weekOptions = Array.from({ length: maxWeekNumber }, (_, idx) => maxWeekNumber - idx);
  const primaryGradient = `linear-gradient(135deg, ${themeSpec.gradient[0]}, ${themeSpec.gradient[1]})`;
  const stageBackdrop =
    themeSpec.mode === 'dark'
      ? `radial-gradient(circle at 50% 0%, ${themeSpec.glowTop}, transparent 65%), ${themeSpec.bgBase}`
      : `radial-gradient(circle at 50% 0%, ${themeSpec.glowTop}, transparent 65%), ${themeSpec.bgGradientBottom}`;

  const activeChallengePillLabel = selectedHistoryChallenge
    ? selectedHistoryChallenge.outcome === 'completed'
      ? 'Matriz 75D · Completado'
      : 'Matriz 75D · Fallido'
    : 'Matriz 75D · Actual';

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border shadow-2xl sm:rounded-3xl"
        style={
          {
            backgroundColor: themeSpec.modalBg,
            borderColor: themeSpec.modalBorder,
            color: themeSpec.textPrimary,
            '--color-white': '#ffffff',
          } as React.CSSProperties
        }
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header + 4-Mode Switcher */}
        <div
          className="shrink-0 space-y-2.5 border-b px-4 py-3 sm:px-5"
          style={{ borderColor: themeSpec.modalBorder }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className="inline-block h-4 w-1 rounded-full"
                style={{ background: primaryGradient }}
                aria-hidden="true"
              />
              <h2
                id="share-modal-title"
                className="text-base font-bold tracking-tight"
                style={{ color: themeSpec.textPrimary }}
              >
                {kind === 'profile'
                  ? 'Compartir perfil'
                  : kind === 'weekly'
                    ? 'Compartir semana'
                    : kind === 'challenge'
                      ? 'Compartir reto completo'
                      : 'Compartir día'}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar modal de compartir"
              className="flex h-8 w-8 items-center justify-center rounded-full border transition-opacity hover:opacity-90"
              style={{
                backgroundColor: themeSpec.pillBg,
                borderColor: themeSpec.pillBorder,
                color: themeSpec.textSecondary,
              }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div
            role="tablist"
            aria-label="Tipo de tarjeta para compartir"
            className="grid grid-cols-4 gap-1 rounded-2xl border p-1"
            style={{
              backgroundColor: themeSpec.cardBg,
              borderColor: themeSpec.cardBorder,
            }}
          >
            {(
              [
                { id: 'daily', label: 'Día' },
                { id: 'weekly', label: 'Semana' },
                { id: 'challenge', label: 'Reto' },
                { id: 'profile', label: 'Perfil' },
              ] as const
            ).map((tab) => {
              const isSelected = kind === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setKind(tab.id)}
                  className="rounded-xl px-2 py-1.5 text-xs font-semibold transition-all"
                  style={
                    isSelected
                      ? {
                          background: primaryGradient,
                          color: themeSpec.onPrimary,
                          boxShadow: `0 4px 14px ${themeSpec.primarySoft}`,
                        }
                      : {
                          color: themeSpec.textSecondary,
                        }
                  }
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Preview Stage + Interactive Pills + Floating Inline Toolbar */}
        <div
          className="relative flex min-h-0 flex-1 flex-col items-center justify-between gap-2.5 overflow-y-auto px-3 py-3 sm:px-5 sm:py-4"
          style={{ background: stageBackdrop }}
        >
          {(kind === 'weekly' || kind === 'challenge' || detectedModules.length > 0) && (
            <div className="relative z-20 flex max-w-full flex-wrap items-center justify-center gap-1.5 text-[11px]">
              {kind === 'weekly' && (
                <div ref={weekDropdownRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setWeekMenuOpen((prev) => !prev)}
                    aria-haspopup="listbox"
                    aria-expanded={weekMenuOpen}
                    aria-label="Seleccionar semana"
                    className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-semibold transition-all hover:brightness-110"
                    style={{
                      backgroundColor: themeSpec.primarySoft,
                      borderColor: themeSpec.primary,
                      color: themeSpec.textPrimary,
                    }}
                  >
                    <Calendar className="h-3 w-3" style={{ color: themeSpec.primary }} aria-hidden="true" />
                    <span>
                      Semana {weeklyPayload.weekNumber}
                      {weeklyPayload.isCurrentWeek ? ' (Actual)' : ''}
                    </span>
                    {isLoadingWeekStats ? (
                      <Loader2 className="h-3 w-3 animate-spin" style={{ color: themeSpec.primary }} aria-hidden="true" />
                    ) : (
                      <ChevronDown
                        className={`h-3 w-3 transition-transform ${weekMenuOpen ? 'rotate-180' : ''}`}
                        style={{ color: themeSpec.primary }}
                        aria-hidden="true"
                      />
                    )}
                  </button>

                  {weekMenuOpen && (
                    <div
                      role="listbox"
                      aria-label="Semanas disponibles"
                      className="absolute left-1/2 top-full z-30 mt-1.5 max-h-56 w-52 -translate-x-1/2 overflow-y-auto rounded-2xl border p-1 shadow-2xl backdrop-blur-xl"
                      style={{
                        backgroundColor: themeSpec.cardBgElevated,
                        borderColor: themeSpec.cardBorder,
                        color: themeSpec.textPrimary,
                      }}
                    >
                      {weekOptions.map((weekNum) => {
                        const isCurrentOption = weekNum === maxWeekNumber;
                        const isActiveOption = weekNum === weeklyPayload.weekNumber;
                        return (
                          <button
                            key={weekNum}
                            type="button"
                            role="option"
                            aria-selected={isActiveOption}
                            onClick={() => {
                              setSelectedWeekNumber(isCurrentOption ? null : weekNum);
                              setWeekMenuOpen(false);
                            }}
                            className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs font-medium transition-colors"
                            style={
                              isActiveOption
                                ? {
                                    backgroundColor: themeSpec.primarySoft,
                                    color: themeSpec.textPrimary,
                                  }
                                : { color: themeSpec.textSecondary }
                            }
                          >
                            <span>
                              Semana {weekNum}
                              {isCurrentOption ? ' (Actual)' : ''}
                            </span>
                            {isActiveOption && (
                              <Check className="h-3.5 w-3.5" style={{ color: themeSpec.primary }} aria-hidden="true" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {kind === 'challenge' && (
                <div ref={challengeDropdownRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setChallengeMenuOpen((prev) => !prev)}
                    aria-haspopup="listbox"
                    aria-expanded={challengeMenuOpen}
                    aria-label="Seleccionar reto para la matriz 75D"
                    className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-semibold transition-all hover:brightness-110"
                    style={{
                      backgroundColor: themeSpec.primarySoft,
                      borderColor: themeSpec.primary,
                      color: themeSpec.textPrimary,
                    }}
                  >
                    <History className="h-3 w-3" style={{ color: themeSpec.primary }} aria-hidden="true" />
                    <span>{activeChallengePillLabel}</span>
                    {isLoadingHistory ? (
                      <Loader2 className="h-3 w-3 animate-spin" style={{ color: themeSpec.primary }} aria-hidden="true" />
                    ) : (
                      <ChevronDown
                        className={`h-3 w-3 transition-transform ${challengeMenuOpen ? 'rotate-180' : ''}`}
                        style={{ color: themeSpec.primary }}
                        aria-hidden="true"
                      />
                    )}
                  </button>

                  {challengeMenuOpen && (
                    <div
                      role="listbox"
                      aria-label="Historial de retos"
                      className="absolute left-1/2 top-full z-30 mt-1.5 max-h-60 w-64 -translate-x-1/2 overflow-y-auto rounded-2xl border p-1 shadow-2xl backdrop-blur-xl"
                      style={{
                        backgroundColor: themeSpec.cardBgElevated,
                        borderColor: themeSpec.cardBorder,
                        color: themeSpec.textPrimary,
                      }}
                    >
                      <button
                        type="button"
                        role="option"
                        aria-selected={selectedChallengeId === null}
                        onClick={() => {
                          setSelectedChallengeId(null);
                          setChallengeMenuOpen(false);
                        }}
                        className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs font-medium transition-colors"
                        style={
                          selectedChallengeId === null
                            ? {
                                backgroundColor: themeSpec.primarySoft,
                                color: themeSpec.textPrimary,
                              }
                            : { color: themeSpec.textSecondary }
                        }
                      >
                        <span>
                          Actual · {formatDifficultyLabel(difficulty)} · Día {currentDay}/75
                        </span>
                        {selectedChallengeId === null && (
                          <Check className="h-3.5 w-3.5" style={{ color: themeSpec.primary }} aria-hidden="true" />
                        )}
                      </button>

                      {pastChallenges.length > 0 ? (
                        pastChallenges.map((item) => {
                          const isSelectedItem = selectedChallengeId === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              role="option"
                              aria-selected={isSelectedItem}
                              onClick={() => {
                                setSelectedChallengeId(item.id);
                                setChallengeMenuOpen(false);
                              }}
                              className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs font-medium transition-colors"
                              style={
                                isSelectedItem
                                  ? {
                                      backgroundColor: themeSpec.primarySoft,
                                      color: themeSpec.textPrimary,
                                    }
                                  : { color: themeSpec.textSecondary }
                              }
                            >
                              <span className="truncate">{formatHistoryChallengeLabel(item)}</span>
                              {isSelectedItem && (
                                <Check
                                  className="ml-2 h-3.5 w-3.5 shrink-0"
                                  style={{ color: themeSpec.primary }}
                                  aria-hidden="true"
                                />
                              )}
                            </button>
                          );
                        })
                      ) : (
                        <div
                          className="px-2.5 py-1.5 text-[11px]"
                          style={{ color: themeSpec.textMuted }}
                        >
                          {isLoadingHistory ? 'Cargando historial…' : 'Sin retos anteriores'}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {detectedModules.map((mod) => (
                <span
                  key={mod}
                  className="rounded-full border px-2 py-0.5 text-[10px] font-medium"
                  style={{
                    backgroundColor: themeSpec.pillBg,
                    borderColor: themeSpec.pillBorder,
                    color: themeSpec.textSecondary,
                  }}
                >
                  {mod}
                </span>
              ))}
            </div>
          )}

          <div className="flex min-h-0 flex-1 items-center justify-center">
            <canvas
              ref={canvasRef}
              className="max-h-[45dvh] w-auto max-w-full rounded-2xl border shadow-2xl sm:max-h-[52vh]"
              style={{ borderColor: themeSpec.modalBorder }}
              aria-label="Vista previa de la imagen para compartir"
            />
          </div>

          {/* Sleek Compact Floating Toolbar */}
          <div
            className="flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-full border px-2 py-1.5 shadow-xl backdrop-blur-md"
            style={{
              backgroundColor: themeSpec.modalToolbarBg,
              borderColor: themeSpec.modalBorder,
              color: themeSpec.textPrimary,
            }}
          >
            <div
              className="inline-flex items-center rounded-full p-0.5"
              style={{ backgroundColor: themeSpec.pillBg }}
            >
              <button
                type="button"
                onClick={() => setFormat('story')}
                aria-label="Formato Story 9:16"
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors"
                style={
                  format === 'story'
                    ? { backgroundColor: themeSpec.primarySoft, color: themeSpec.textPrimary }
                    : { color: themeSpec.textSecondary }
                }
              >
                <Smartphone className="h-3 w-3" aria-hidden="true" />
                <span>9:16</span>
              </button>
              <button
                type="button"
                onClick={() => setFormat('post')}
                aria-label="Formato Post 4:5"
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors"
                style={
                  format === 'post'
                    ? { backgroundColor: themeSpec.primarySoft, color: themeSpec.textPrimary }
                    : { color: themeSpec.textSecondary }
                }
              >
                <Square className="h-3 w-3" aria-hidden="true" />
                <span>4:5</span>
              </button>
            </div>

            <span
              className="h-4 w-px"
              style={{ backgroundColor: themeSpec.modalBorder }}
              aria-hidden="true"
            />

            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              aria-label={theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-opacity hover:opacity-85"
              style={{ color: themeSpec.textPrimary }}
            >
              {theme === 'dark' ? (
                <>
                  <Moon className="h-3 w-3" style={{ color: themeSpec.primary }} aria-hidden="true" />
                  <span>Oscuro</span>
                </>
              ) : (
                <>
                  <Sun className="h-3 w-3" style={{ color: themeSpec.warning }} aria-hidden="true" />
                  <span>Claro</span>
                </>
              )}
            </button>

            {kind === 'daily' && (
              <>
                <span
                  className="h-4 w-px"
                  style={{ backgroundColor: themeSpec.modalBorder }}
                  aria-hidden="true"
                />
                <button
                  type="button"
                  onClick={() => setShowGoalTitles((prev) => !prev)}
                  title={showGoalTitles ? 'Ocultar nombres de tareas' : 'Mostrar nombres de tareas'}
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors"
                  style={
                    showGoalTitles
                      ? { color: themeSpec.textSecondary }
                      : { backgroundColor: themeSpec.primarySoft, color: themeSpec.primary }
                  }
                >
                  {showGoalTitles ? (
                    <>
                      <Eye className="h-3 w-3" aria-hidden="true" />
                      <span>Tareas</span>
                    </>
                  ) : (
                    <>
                      <EyeOff className="h-3 w-3" aria-hidden="true" />
                      <span>Privado</span>
                    </>
                  )}
                </button>
              </>
            )}

            {kind === 'profile' && (
              <>
                <span
                  className="h-4 w-px"
                  style={{ backgroundColor: themeSpec.modalBorder }}
                  aria-hidden="true"
                />
                <button
                  type="button"
                  onClick={() => {
                    const equipped =
                      profileSource?.cosmetics?.avatarFrame ??
                      fetchedCosmetics?.avatarFrame ??
                      'neon-ring';
                    const options: ProfileAvatarFrame[] = Array.from(
                      new Set<ProfileAvatarFrame>(['none', 'neon-ring', equipped])
                    );
                    const idx = options.indexOf(equippedAvatarFrame);
                    setAvatarFrameOverride(options[(idx + 1) % options.length]);
                  }}
                  className="rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors"
                  style={
                    equippedAvatarFrame !== 'none'
                      ? { backgroundColor: themeSpec.primarySoft, color: themeSpec.primary }
                      : { color: themeSpec.textSecondary }
                  }
                >
                  {equippedAvatarFrame === 'none' ? 'Sin marco' : 'Marco'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const equipped =
                      profileSource?.cosmetics?.cardFinish ??
                      fetchedCosmetics?.cardFinish ??
                      'matte';
                    const options: ProfileCardFinish[] = Array.from(
                      new Set<ProfileCardFinish>(['matte', equipped])
                    );
                    const idx = options.indexOf(equippedCardFinish);
                    setCardFinishOverride(options[(idx + 1) % options.length]);
                  }}
                  className="rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors"
                  style={
                    equippedCardFinish !== 'matte'
                      ? { backgroundColor: themeSpec.warningSoft, color: themeSpec.warning }
                      : { color: themeSpec.textSecondary }
                  }
                >
                  {equippedCardFinish === 'matte'
                    ? 'Mate'
                    : equippedCardFinish === 'brushed-gold'
                      ? 'Oro'
                      : equippedCardFinish === 'prismatic'
                        ? 'Prisma'
                        : 'Foil'}
                </button>

                {availablePins.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowPins((prev) => !prev)}
                    className="rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors"
                    style={
                      showPins
                        ? { backgroundColor: themeSpec.successSoft, color: themeSpec.success }
                        : { color: themeSpec.textSecondary }
                    }
                  >
                    {showPins ? `Pines (${availablePins.length})` : 'Sin pines'}
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Crisp Share / Download Footer */}
        <div
          className="flex shrink-0 items-center gap-2 border-t px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:px-5"
          style={{
            backgroundColor: themeSpec.modalBg,
            borderColor: themeSpec.modalBorder,
          }}
        >
          <button
            type="button"
            onClick={handleShare}
            disabled={isExporting}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-bold shadow-lg transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
            style={{
              background: primaryGradient,
              color: themeSpec.onPrimary,
            }}
          >
            <Share2 className="h-4 w-4" aria-hidden="true" />
            <span>Compartir</span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            disabled={isExporting}
            aria-label="Guardar imagen"
            className="inline-flex items-center justify-center gap-1.5 rounded-2xl border px-3.5 py-2.5 text-sm font-semibold transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
            style={{
              backgroundColor: themeSpec.pillBg,
              borderColor: themeSpec.pillBorder,
              color: themeSpec.textPrimary,
            }}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Guardar</span>
          </button>

          {clipboardSupported && (
            <button
              type="button"
              onClick={handleCopy}
              disabled={isExporting}
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl border px-3 py-2.5 text-sm font-semibold transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
              style={{
                backgroundColor: themeSpec.pillBg,
                borderColor: themeSpec.pillBorder,
                color: themeSpec.textPrimary,
              }}
              aria-label="Copiar imagen al portapapeles"
            >
              {copied ? (
                <Check className="h-4 w-4" style={{ color: themeSpec.success }} aria-hidden="true" />
              ) : (
                <Copy className="h-4 w-4" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{copied ? 'Copiada' : 'Copiar'}</span>
            </button>
          )}

          {kind === 'profile' && effectiveProfileSource.publicProfileUrl && (
            <button
              type="button"
              onClick={() => {
                if (typeof navigator !== 'undefined' && navigator.clipboard) {
                  navigator.clipboard
                    .writeText(effectiveProfileSource.publicProfileUrl!)
                    .catch(() => toast.error('No pudimos copiar el link.'));
                }
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl border px-3 py-2.5 text-sm font-semibold transition-all hover:brightness-110 active:scale-[0.98]"
              style={{
                backgroundColor: themeSpec.pillBg,
                borderColor: themeSpec.pillBorder,
                color: themeSpec.textPrimary,
              }}
              aria-label="Copiar link del perfil público"
            >
              <Copy className="h-4 w-4" aria-hidden="true" />
              <span>Link</span>
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
