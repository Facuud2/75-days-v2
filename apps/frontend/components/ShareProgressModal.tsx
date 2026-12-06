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
import { format as formatDate } from 'date-fns';
import { useChallengeStore, type Goal } from '@/store/useChallengeStore';
import { useAuthStore } from '@/store/useAuthStore';
import { useHealthStore } from '@/store/useHealthStore';
import { getPaletteConfig, useThemeStore } from '@/store/useThemeStore';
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
  const userName = useAuthStore((s) => s.user?.name);

  const dailyStatsByDate = useHealthStore((s) => s.dailyStatsByDate);
  const recentWorkouts = useHealthStore((s) => s.recentWorkouts);
  const fastingHistory = useHealthStore((s) => s.fastingHistory);
  const activeFasting = useHealthStore((s) => s.activeFasting);

  const colorPalette = useThemeStore((s) => s.colorPalette);
  const customPalette = useThemeStore((s) => s.customPalette);
  const appearance = useThemeStore((s) => s.appearance);

  const accentHex = useMemo(() => {
    if (colorPalette === 'custom') return customPalette.primary;
    return getPaletteConfig(colorPalette)?.primary ?? '#F43F5E';
  }, [colorPalette, customPalette.primary]);

  const hasDaily = Boolean(dailySource);
  const hasProfile = Boolean(profileSource);
  const resolveInitialKind = useCallback((): ShareCardKind => {
    if (initialKind === 'profile' && hasProfile) return 'profile';
    if (initialKind === 'daily' && !hasDaily) return hasProfile ? 'profile' : 'weekly';
    return initialKind;
  }, [initialKind, hasDaily, hasProfile]);

  const [selectedKind, setSelectedKind] = useState<ShareCardKind | null>(null);
  const kind = open ? (selectedKind ?? resolveInitialKind()) : resolveInitialKind();
  const setKind = setSelectedKind;
  const [format, setFormat] = useState<ShareCardFormat>('story');
  const [theme, setTheme] = useState<ShareCardTheme>(
    appearance === 'light' ? 'light' : 'dark'
  );
  const [showGoalTitles, setShowGoalTitles] = useState(true);
  const [avatarFrame, setAvatarFrame] = useState<ProfileAvatarFrame>(
    () => profileSource?.cosmetics?.avatarFrame ?? 'neon-ring'
  );
  const [cardFinish, setCardFinish] = useState<ProfileCardFinish>(
    () => profileSource?.cosmetics?.cardFinish ?? 'matte'
  );
  const [showPins, setShowPins] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [copied, setCopied] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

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

  const combinedFasting = useMemo(
    () => (activeFasting ? [activeFasting, ...fastingHistory] : fastingHistory),
    [activeFasting, fastingHistory]
  );

  const dailyPayload = useMemo(() => {
    if (!dailySource) return null;
    return buildDailySharePayload({
      date: dailySource.date,
      dayNumber: dailySource.dayNumber,
      difficulty,
      goals: dailySource.goals,
      streak,
      logs,
      userName,
      dailyStats: dailyStatsByDate[dailySource.date] ?? null,
      workouts: recentWorkouts,
      fastingSessions: combinedFasting,
      weightKg: logs[dailySource.date]?.weight ?? null,
    });
  }, [dailySource, difficulty, streak, logs, userName, dailyStatsByDate, recentWorkouts, combinedFasting]);

  const referenceDate = dailySource?.date ?? formatDate(new Date(), 'yyyy-MM-dd');

  const weeklyPayload = useMemo(() => {
    return buildWeeklySharePayload({
      referenceDate,
      currentDay: dailySource?.dayNumber ?? Math.max(1, currentDay),
      startDate,
      difficulty,
      streak,
      logs,
      periodGoals,
      dailyStatsByDate,
      recentWorkouts,
      fastingHistory: combinedFasting,
      userName,
    });
  }, [
    referenceDate,
    dailySource?.dayNumber,
    currentDay,
    startDate,
    difficulty,
    streak,
    logs,
    periodGoals,
    dailyStatsByDate,
    recentWorkouts,
    combinedFasting,
    userName,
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
      achievementsCount: profileSource?.unlockedAchievements ?? achievements.length,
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
    profileSource?.unlockedAchievements,
    achievements.length,
  ]);

  const availablePins = useMemo(
    () => profileSource?.cosmetics?.featuredPins ?? profileSource?.featuredPins ?? [],
    [profileSource]
  );

  const profilePayload = useMemo(() => {
    if (!profileSource) return null;
    return buildProfileSharePayload({
      name: profileSource.name,
      avatarUrl: profileSource.avatarUrl,
      bannerUrl: profileSource.bannerUrl,
      quote: profileSource.quote,
      level: profileSource.level,
      memberSince: profileSource.memberSince,
      streak,
      challengesCompleted: profileSource.challengesCompleted,
      points,
      currentDay,
      isChallengeActive: isActive,
      difficulty,
      unlockedAchievements: profileSource.unlockedAchievements,
      totalAchievements: profileSource.totalAchievements,
      dayGrid: isActive ? challengePayload.dayGrid : [],
      cosmetics: {
        avatarFrame,
        cardFinish,
        levelTitle: getTitleDisplayLabel(profileSource.cosmetics?.levelTitle),
        featuredPins: showPins ? availablePins : [],
      },
    });
  }, [
    profileSource,
    streak,
    points,
    currentDay,
    isActive,
    difficulty,
    challengePayload.dayGrid,
    avatarFrame,
    cardFinish,
    showPins,
    availablePins,
  ]);

  const detectedModules = useMemo(() => {
    const tags: string[] = [];
    if (kind === 'daily' && dailyPayload) {
      if (dailyPayload.totalCount > 0) tags.push('Hábitos');
      if (dailyPayload.workoutSummary) tags.push('Entreno');
      if (dailyPayload.nutritionSummary) tags.push('Nutrición');
      if (dailyPayload.fastingSummary) tags.push('Ayuno');
      if (dailyPayload.weightKg !== null) tags.push('Peso');
    } else if (kind === 'weekly') {
      tags.push(`Semana ${weeklyPayload.weekNumber}`);
      if (weeklyPayload.workoutSummary) tags.push('Entreno');
      if (weeklyPayload.weeklyGoals) tags.push('Metas');
      if (weeklyPayload.nutritionSummary || weeklyPayload.fastingSummary) tags.push('Salud');
    } else if (kind === 'challenge') {
      tags.push('Matriz 75D');
      if (challengePayload.totalWorkoutMinutes > 0) tags.push('Entrenos');
      if (challengePayload.weightDeltaKg !== null) tags.push('Peso');
      if (challengePayload.unlockedAchievementsCount) tags.push('Logros');
    }
    return tags;
  }, [kind, dailyPayload, weeklyPayload, challengePayload]);

  useEffect(() => {
    if (!open || !canvasRef.current) return;
    let cancelled = false;
    const canvas = canvasRef.current;

    if (kind === 'profile' && profilePayload) {
      void renderProfileShareCard(canvas, profilePayload, {
        format,
        theme,
        accentHex,
        isCancelled: () => cancelled,
      });
    } else if (kind === 'daily' && dailyPayload) {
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
    if (kind === 'profile' && profilePayload) {
      const slug = profilePayload.handle ? profilePayload.handle.replace(/^@/, '') : 'usuario';
      return `75-days-perfil-${slug}-${format}.png`;
    }
    if (kind === 'daily' && dailyPayload) {
      return `75-days-dia-${dailyPayload.dayNumber}-${format}.png`;
    }
    if (kind === 'weekly') {
      return `75-days-semana-${weeklyPayload.weekNumber}-${format}.png`;
    }
    return `75-days-progreso-${challengePayload.currentDay}-de-75-${format}.png`;
  }, [kind, format, dailyPayload, weeklyPayload.weekNumber, challengePayload.currentDay, profilePayload]);

  const getShareText = useCallback(() => {
    if (kind === 'profile' && profilePayload) {
      return `${profilePayload.name} · Nivel ${profilePayload.level} · Racha de ${profilePayload.streak} días en 75 Days Challenge`;
    }
    if (kind === 'daily' && dailyPayload) {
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
      toast.success('Imagen descargada');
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
      toast.success('Imagen copiada al portapapeles');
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
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-5 py-3.5">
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
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white/70 transition-colors hover:bg-white/10 hover:text-white"
            style={{ color: 'rgba(255, 255, 255, 0.85)', borderColor: 'rgba(255, 255, 255, 0.14)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Controls */}
        <div className="shrink-0 space-y-2.5 border-b border-white/10 px-5 py-3">
          {hasDaily ? (
            <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-white/5 p-1">
              <button
                type="button"
                onClick={() => setKind('daily')}
                className={`rounded-xl px-2.5 py-2 text-xs font-semibold transition-colors ${
                  kind === 'daily'
                    ? 'text-white shadow-sm'
                    : 'text-white/70 hover:text-white'
                }`}
                style={kind === 'daily' ? { backgroundColor: accentHex } : undefined}
              >
                Día
              </button>
              <button
                type="button"
                onClick={() => setKind('weekly')}
                className={`rounded-xl px-2.5 py-2 text-xs font-semibold transition-colors ${
                  kind === 'weekly'
                    ? 'text-white shadow-sm'
                    : 'text-white/70 hover:text-white'
                }`}
                style={kind === 'weekly' ? { backgroundColor: accentHex } : undefined}
              >
                Semana
              </button>
              <button
                type="button"
                onClick={() => setKind('challenge')}
                className={`rounded-xl px-2.5 py-2 text-xs font-semibold transition-colors ${
                  kind === 'challenge'
                    ? 'text-white shadow-sm'
                    : 'text-white/70 hover:text-white'
                }`}
                style={kind === 'challenge' ? { backgroundColor: accentHex } : undefined}
              >
                Reto completo
              </button>
            </div>
          ) : hasProfile ? (
            <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-white/5 p-1">
              <button
                type="button"
                onClick={() => setKind('profile')}
                className={`rounded-xl px-2.5 py-2 text-xs font-semibold transition-colors ${
                  kind === 'profile'
                    ? 'text-white shadow-sm'
                    : 'text-white/70 hover:text-white'
                }`}
                style={kind === 'profile' ? { backgroundColor: accentHex } : undefined}
              >
                Perfil
              </button>
              <button
                type="button"
                onClick={() => setKind('weekly')}
                className={`rounded-xl px-2.5 py-2 text-xs font-semibold transition-colors ${
                  kind === 'weekly'
                    ? 'text-white shadow-sm'
                    : 'text-white/70 hover:text-white'
                }`}
                style={kind === 'weekly' ? { backgroundColor: accentHex } : undefined}
              >
                Semana
              </button>
              <button
                type="button"
                onClick={() => setKind('challenge')}
                className={`rounded-xl px-2.5 py-2 text-xs font-semibold transition-colors ${
                  kind === 'challenge'
                    ? 'text-white shadow-sm'
                    : 'text-white/70 hover:text-white'
                }`}
                style={kind === 'challenge' ? { backgroundColor: accentHex } : undefined}
              >
                Reto completo
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-white/5 p-1">
              <button
                type="button"
                onClick={() => setKind('weekly')}
                className={`rounded-xl px-2.5 py-2 text-xs font-semibold transition-colors ${
                  kind === 'weekly'
                    ? 'text-white shadow-sm'
                    : 'text-white/70 hover:text-white'
                }`}
                style={kind === 'weekly' ? { backgroundColor: accentHex } : undefined}
              >
                Semana
              </button>
              <button
                type="button"
                onClick={() => setKind('challenge')}
                className={`rounded-xl px-2.5 py-2 text-xs font-semibold transition-colors ${
                  kind === 'challenge'
                    ? 'text-white shadow-sm'
                    : 'text-white/70 hover:text-white'
                }`}
                style={kind === 'challenge' ? { backgroundColor: accentHex } : undefined}
              >
                Reto completo
              </button>
            </div>
          )}

          {kind === 'profile' && profileSource && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const equipped = profileSource.cosmetics?.avatarFrame ?? 'neon-ring';
                  const options: ProfileAvatarFrame[] = Array.from(
                    new Set<ProfileAvatarFrame>(['none', 'neon-ring', equipped])
                  );
                  setAvatarFrame((prev) => {
                    const idx = options.indexOf(prev);
                    return options[(idx + 1) % options.length];
                  });
                }}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  avatarFrame !== 'none'
                    ? 'border-rose-500/45 bg-rose-500/15 text-rose-200'
                    : 'border-white/10 bg-white/5 text-white/65 hover:text-white'
                }`}
              >
                {avatarFrame === 'none' ? 'Marco: Sin marco' : 'Marco: Activo'}
              </button>

              <button
                type="button"
                onClick={() => {
                  const equipped = profileSource.cosmetics?.cardFinish ?? 'matte';
                  const options: ProfileCardFinish[] = Array.from(
                    new Set<ProfileCardFinish>(['matte', equipped])
                  );
                  setCardFinish((prev) => {
                    const idx = options.indexOf(prev);
                    return options[(idx + 1) % options.length];
                  });
                }}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  cardFinish !== 'matte'
                    ? 'border-amber-400/45 bg-amber-400/15 text-amber-200'
                    : 'border-white/10 bg-white/5 text-white/65 hover:text-white'
                }`}
              >
                {cardFinish === 'matte'
                  ? 'Acabado: Mate'
                  : cardFinish === 'brushed-gold'
                    ? 'Acabado: Oro'
                    : cardFinish === 'prismatic'
                      ? 'Acabado: Prisma'
                      : 'Acabado: Foil'}
              </button>

              {availablePins.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowPins((prev) => !prev)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    showPins
                      ? 'border-emerald-400/45 bg-emerald-400/15 text-emerald-200'
                      : 'border-white/10 bg-white/5 text-white/65 hover:text-white'
                  }`}
                >
                  {showPins ? `Insignias (${availablePins.length})` : 'Insignias: Ocultas'}
                </button>
              )}
            </div>
          )}

          {detectedModules.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-white/60">
              <span>Datos en lienzo:</span>
              {detectedModules.map((mod) => (
                <span
                  key={mod}
                  className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 font-medium text-white/85"
                >
                  {mod}
                </span>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Format selector: Story (9:16) vs Post (4:5) */}
            <div className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 p-1">
              <button
                type="button"
                onClick={() => setFormat('story')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  format === 'story'
                    ? 'bg-white/15 text-white'
                    : 'text-white/60 hover:text-white'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                Story 9:16
              </button>
              <button
                type="button"
                onClick={() => setFormat('post')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  format === 'post'
                    ? 'bg-white/15 text-white'
                    : 'text-white/60 hover:text-white'
                }`}
              >
                <Square className="h-3.5 w-3.5" aria-hidden="true" />
                Post 4:5
              </button>
            </div>

            <div className="flex items-center gap-2">
              {kind === 'daily' && (
                <button
                  type="button"
                  onClick={() => setShowGoalTitles((prev) => !prev)}
                  title={showGoalTitles ? 'Ocultar nombres de tareas' : 'Mostrar nombres de tareas'}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    showGoalTitles
                      ? 'border-white/10 bg-white/5 text-white/80 hover:bg-white/10'
                      : 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                  }`}
                >
                  {showGoalTitles ? (
                    <>
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Tareas</span>
                    </>
                  ) : (
                    <>
                      <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Privado</span>
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
                aria-label={theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-white/80 transition-colors hover:bg-white/10"
              >
                {theme === 'dark' ? (
                  <>
                    <Moon className="h-3.5 w-3.5 text-rose-300" aria-hidden="true" />
                    <span>Oscuro</span>
                  </>
                ) : (
                  <>
                    <Sun className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                    <span>Claro</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Canvas Preview */}
        <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto bg-black/40 p-3 sm:p-4">
          <canvas
            ref={canvasRef}
            className="max-h-[38dvh] w-auto max-w-full rounded-2xl border border-white/15 shadow-2xl sm:max-h-[46vh]"
            aria-label="Vista previa de la imagen para compartir"
          />
        </div>

        {/* Footer Actions */}
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-white/10 bg-[#120b0e] px-5 pt-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))]">
          <button
            type="button"
            onClick={handleDownload}
            disabled={isExporting}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/5 px-4 py-3 text-sm font-bold text-white transition-all hover:bg-white/10 active:scale-[0.98] disabled:opacity-50"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Guardar</span>
          </button>

          <button
            type="button"
            onClick={handleShare}
            disabled={isExporting}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-rose-500 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-rose-500/20 transition-all hover:bg-rose-600 active:scale-[0.98] disabled:opacity-50"
          >
            <Share2 className="h-4 w-4" aria-hidden="true" />
            <span>Compartir</span>
          </button>

          {clipboardSupported && (
            <button
              type="button"
              onClick={handleCopy}
              disabled={isExporting}
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/5 px-3.5 py-3 text-sm font-semibold text-white/90 transition-all hover:bg-white/10 active:scale-[0.98] disabled:opacity-50"
              aria-label="Copiar imagen al portapapeles"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                  <span>Copiada</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>Copiar</span>
                </>
              )}
            </button>
          )}

          {kind === 'profile' && profileSource?.publicProfileUrl && (
            <button
              type="button"
              onClick={() => {
                if (typeof navigator !== 'undefined' && navigator.clipboard) {
                  navigator.clipboard
                    .writeText(profileSource.publicProfileUrl!)
                    .then(() => toast.success('Link público copiado.'))
                    .catch(() => toast.error('No pudimos copiar el link.'));
                }
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/5 px-3.5 py-3 text-sm font-semibold text-white/90 transition-all hover:bg-white/10 active:scale-[0.98]"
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
