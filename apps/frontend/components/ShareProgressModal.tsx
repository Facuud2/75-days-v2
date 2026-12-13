'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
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
import { useChallengeStore, type Goal } from '@/store/useChallengeStore';
import { useAuthStore } from '@/store/useAuthStore';
import { useHealthStore } from '@/store/useHealthStore';
import { getEffectivePalette, getPaletteConfig, useThemeStore } from '@/store/useThemeStore';
import { userService } from '@/lib/api/users';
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

  const accentHex = useMemo(() => {
    // Shared cards must follow whatever paints the app, including strict mode.
    const effective = getEffectivePalette(colorPalette, paletteMode, profileTheme);
    return getPaletteConfig(effective)?.primary ?? '#F43F5E';
  }, [colorPalette, paletteMode, profileTheme]);

  const [fetchedCosmetics, setFetchedCosmetics] = useState<EquippedCosmeticsState | null>(null);
  const [selectedKind, setSelectedKind] = useState<ShareCardKind | null>(null);
  const kind = open ? (selectedKind ?? initialKind) : initialKind;
  const setKind = setSelectedKind;
  const [format, setFormat] = useState<ShareCardFormat>('story');
  const [theme, setTheme] = useState<ShareCardTheme>(
    appearance === 'light' ? 'light' : 'dark'
  );
  const [showGoalTitles, setShowGoalTitles] = useState(true);
  const [avatarFrameOverride, setAvatarFrameOverride] = useState<ProfileAvatarFrame | null>(null);
  const [cardFinishOverride, setCardFinishOverride] = useState<ProfileCardFinish | null>(null);
  const [showPins, setShowPins] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [copied, setCopied] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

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
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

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

  const dailyPayload = useMemo(() => {
    const dayStats = dailyStatsByDate[effectiveDailySource.date] ?? null;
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
    dailyStatsByDate,
    recentWorkouts,
    combinedFasting,
    gamificationMeta,
  ]);

  const weeklyPayload = useMemo(() => {
    return buildWeeklySharePayload({
      referenceDate,
      currentDay: effectiveDailySource.dayNumber,
      startDate,
      difficulty,
      streak,
      logs,
      periodGoals,
      dailyStatsByDate,
      recentWorkouts,
      fastingHistory: combinedFasting,
      userName,
      gamification: gamificationMeta,
    });
  }, [
    referenceDate,
    effectiveDailySource.dayNumber,
    startDate,
    difficulty,
    streak,
    logs,
    periodGoals,
    dailyStatsByDate,
    recentWorkouts,
    combinedFasting,
    userName,
    gamificationMeta,
  ]);

  const challengePayload = useMemo(() => {
    return buildChallengeSharePayload({
      currentDay,
      difficulty,
      streak,
      startDate,
      logs,
      points,
      periodGoals,
      userName,
      dailyStatsByDate,
      recentWorkouts,
      achievementsCount: effectiveProfileSource.unlockedAchievements,
      gamification: gamificationMeta,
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
    dailyStatsByDate,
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
      dayGrid: isActive ? challengePayload.dayGrid : [],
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
    challengePayload.dayGrid,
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
      tags.push(`Semana ${weeklyPayload.weekNumber}`);
      if (weeklyPayload.workoutSummary) tags.push('Entreno');
      if (weeklyPayload.stepsSummary) tags.push('Pasos');
      if (weeklyPayload.weeklyGoals) tags.push('Metas');
      if (weeklyPayload.nutritionSummary || weeklyPayload.fastingSummary) tags.push('Salud');
    } else if (kind === 'challenge') {
      tags.push('Matriz 75D');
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
        accentHex,
        isCancelled: () => cancelled,
      });
    } else if (kind === 'daily') {
      renderDailyShareCard(canvas, dailyPayload, {
        format,
        theme,
        showGoalTitles,
        accentHex,
      });
    } else if (kind === 'weekly') {
      renderWeeklyShareCard(canvas, weeklyPayload, {
        format,
        theme,
        accentHex,
      });
    } else {
      renderChallengeShareCard(canvas, challengePayload, {
        format,
        theme,
        accentHex,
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
    accentHex,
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

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-white/10 bg-[#120b0e] text-white shadow-2xl sm:rounded-3xl"
        style={{ '--color-white': '#ffffff' } as React.CSSProperties}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header + 4-Mode Switcher */}
        <div className="shrink-0 space-y-2.5 border-b border-white/10 px-4 py-3 sm:px-5">
          <div className="flex items-center justify-between">
            <h2
              id="share-modal-title"
              className="text-base font-bold text-white"
              style={{ color: '#ffffff' }}
            >
              {kind === 'profile'
                ? 'Compartir perfil'
                : kind === 'weekly'
                  ? 'Compartir semana'
                  : kind === 'challenge'
                    ? 'Compartir reto completo'
                    : 'Compartir día'}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar modal de compartir"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white/70 transition-colors hover:bg-white/10 hover:text-white"
              style={{ color: 'rgba(255, 255, 255, 0.85)', borderColor: 'rgba(255, 255, 255, 0.14)' }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div
            role="tablist"
            aria-label="Tipo de tarjeta para compartir"
            className="grid grid-cols-4 gap-1 rounded-2xl bg-white/5 p-1"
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
                  className={`rounded-xl px-2 py-1.5 text-xs font-semibold transition-all ${
                    isSelected
                      ? 'text-white shadow-sm'
                      : 'text-white/65 hover:text-white'
                  }`}
                  style={isSelected ? { backgroundColor: accentHex } : undefined}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Preview Stage + Floating Inline Toolbar */}
        <div className="relative flex min-h-0 flex-1 flex-col items-center justify-between gap-2.5 overflow-y-auto bg-black/45 px-3 py-3 sm:px-5 sm:py-4">
          {detectedModules.length > 0 && (
            <div className="flex max-w-full flex-wrap items-center justify-center gap-1 text-[10px] text-white/60">
              {detectedModules.map((mod) => (
                <span
                  key={mod}
                  className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 font-medium text-white/75"
                >
                  {mod}
                </span>
              ))}
            </div>
          )}

          <div className="flex min-h-0 flex-1 items-center justify-center">
            <canvas
              ref={canvasRef}
              className="max-h-[45dvh] w-auto max-w-full rounded-2xl border border-white/15 shadow-2xl sm:max-h-[52vh]"
              aria-label="Vista previa de la imagen para compartir"
            />
          </div>

          {/* Sleek Compact Floating Toolbar */}
          <div className="flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-full border border-white/15 bg-[#191015]/90 px-2 py-1.5 shadow-xl backdrop-blur-md">
            <div className="inline-flex items-center rounded-full bg-white/5 p-0.5">
              <button
                type="button"
                onClick={() => setFormat('story')}
                aria-label="Formato Story 9:16"
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  format === 'story' ? 'bg-white/15 text-white' : 'text-white/60 hover:text-white'
                }`}
              >
                <Smartphone className="h-3 w-3" aria-hidden="true" />
                <span>9:16</span>
              </button>
              <button
                type="button"
                onClick={() => setFormat('post')}
                aria-label="Formato Post 4:5"
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  format === 'post' ? 'bg-white/15 text-white' : 'text-white/60 hover:text-white'
                }`}
              >
                <Square className="h-3 w-3" aria-hidden="true" />
                <span>4:5</span>
              </button>
            </div>

            <span className="h-4 w-px bg-white/10" aria-hidden="true" />

            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              aria-label={theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold text-white/80 transition-colors hover:bg-white/10"
            >
              {theme === 'dark' ? (
                <>
                  <Moon className="h-3 w-3 text-rose-300" aria-hidden="true" />
                  <span>Oscuro</span>
                </>
              ) : (
                <>
                  <Sun className="h-3 w-3 text-amber-300" aria-hidden="true" />
                  <span>Claro</span>
                </>
              )}
            </button>

            {kind === 'daily' && (
              <>
                <span className="h-4 w-px bg-white/10" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => setShowGoalTitles((prev) => !prev)}
                  title={showGoalTitles ? 'Ocultar nombres de tareas' : 'Mostrar nombres de tareas'}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    showGoalTitles
                      ? 'text-white/80 hover:bg-white/10'
                      : 'bg-rose-500/20 text-rose-200'
                  }`}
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
                <span className="h-4 w-px bg-white/10" aria-hidden="true" />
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
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    equippedAvatarFrame !== 'none'
                      ? 'bg-rose-500/20 text-rose-200'
                      : 'text-white/65 hover:bg-white/10 hover:text-white'
                  }`}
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
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    equippedCardFinish !== 'matte'
                      ? 'bg-amber-400/20 text-amber-200'
                      : 'text-white/65 hover:bg-white/10 hover:text-white'
                  }`}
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
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      showPins
                        ? 'bg-emerald-400/20 text-emerald-200'
                        : 'text-white/65 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {showPins ? `Pines (${availablePins.length})` : 'Sin pines'}
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Crisp Share / Download Footer */}
        <div className="flex shrink-0 items-center gap-2 border-t border-white/10 bg-[#120b0e] px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:px-5">
          <button
            type="button"
            onClick={handleShare}
            disabled={isExporting}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-bold text-white shadow-lg transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
            style={{ backgroundColor: accentHex }}
          >
            <Share2 className="h-4 w-4" aria-hidden="true" />
            <span>Compartir</span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            disabled={isExporting}
            aria-label="Guardar imagen"
            className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-sm font-semibold text-white transition-all hover:bg-white/10 active:scale-[0.98] disabled:opacity-50"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Guardar</span>
          </button>

          {clipboardSupported && (
            <button
              type="button"
              onClick={handleCopy}
              disabled={isExporting}
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/5 px-3 py-2.5 text-sm font-semibold text-white/90 transition-all hover:bg-white/10 active:scale-[0.98] disabled:opacity-50"
              aria-label="Copiar imagen al portapapeles"
            >
              {copied ? (
                <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" />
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
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/5 px-3 py-2.5 text-sm font-semibold text-white/90 transition-all hover:bg-white/10 active:scale-[0.98]"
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
