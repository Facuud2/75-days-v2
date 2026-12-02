'use client';
/* eslint-disable @next/next/no-img-element -- local compressed data URI preview is not a remote LCP image. */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useDragControls, useReducedMotion } from 'motion/react';
import {
  CalendarDays,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  Pencil,
  Plus,
  Scale,
  Share2,
  Trophy,
  Utensils,
  X,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import type { ChallengeDay } from '@/lib/calendar/challengeDays';
import type { Meal } from '@/lib/api/health';
import { useChallengeStore } from '@/store/useChallengeStore';
import { useAuthStore } from '@/store/useAuthStore';
import { useHealthStore } from '@/store/useHealthStore';
import { getQuestTasksForDate, useQuestStore } from '@/store/useQuestStore';
import { mealTypeLabel } from '@/lib/utils/display';
import { formatMealTime } from '@/lib/utils/mealTime';
import {
  MAX_DAILY_PROGRESS_PHOTOS,
  parseProgressPhotos,
  serializeProgressPhotos,
} from '@/lib/utils/progressPhotos';
import InlineMetricEditor from '@/components/InlineMetricEditor';
import RulerPicker from '@/components/onboarding/RulerPicker';
import LiquidUploadButton, { type UploadButtonPhase } from '@/components/ui/LiquidUploadButton';
import toast from 'react-hot-toast';
import {
  REDUCED_MOTION_TRANSITION,
  SHEET_ENTER_SPRING,
  SHEET_EXIT_TRANSITION,
  shouldDismissSheet,
} from '@/lib/motion/sheetPhysics';

const ShareProgressModal = dynamic(() => import('@/components/ShareProgressModal'), { ssr: false });
const LogMealModal = dynamic(() => import('@/components/LogMealModal'), { ssr: false });
const EditMealModal = dynamic(() => import('@/components/EditMealModal'), { ssr: false });

const statusText = { success: 'Completado', fail: 'No cumplido', rest: 'Descanso', pending: 'Pendiente', future: 'Futuro', inactive: 'Fuera del reto' } as const;

export default function DayDetailsSheet({ day, onClose, onPrevious, onNext }: { day: ChallengeDay; onClose: () => void; onPrevious?: () => void; onNext?: () => void }) {
  const { logs, logDailyGoal, logDailyGoalProgress, logDailyMetrics, customGoalsTemplate } = useChallengeStore();
  const userWeight = useAuthStore((s) => s.user?.weight);
  const profileWeight = useHealthStore((s) => s.profileData?.user?.currentWeight);
  const dayNutrition = useHealthStore((s) => s.dailyStatsByDate[day.date]);
  const fetchProfileBundle = useHealthStore((s) => s.fetchProfileBundle);
  const quests = useQuestStore((s) => s.quests);
  const fetchQuests = useQuestStore((s) => s.fetchQuests);
  const toggleQuestTask = useQuestStore((s) => s.toggleTask);
  const log = day.log;

  const fallbackWeight = useMemo(() => {
    const latestLogged = Object.values(logs)
      .filter((entry) => typeof entry.weight === 'number' && entry.weight > 0)
      .sort((a, b) => b.date.localeCompare(a.date))[0]?.weight;
    const raw = latestLogged ?? profileWeight ?? userWeight ?? 70;
    const clamped = Math.min(220, Math.max(30, raw));
    return Math.round(clamped * 10) / 10;
  }, [logs, profileWeight, userWeight]);

  const [selectedWeight, setSelectedWeight] = useState<number | null>(() =>
    typeof log?.weight === 'number' && log.weight > 0 ? log.weight : null
  );
  const [hasWeightTouched, setHasWeightTouched] = useState(false);
  const [photos, setPhotos] = useState<string[]>(() => parseProgressPhotos(log?.photoUrl));
  const [notes, setNotes] = useState(log?.notes ?? '');
  const closeRef = useRef<HTMLButtonElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isClosingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  const onPreviousRef = useRef(onPrevious);
  const onNextRef = useRef(onNext);
  const [isSaving, setIsSaving] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [isDragOverPhoto, setIsDragOverPhoto] = useState(false);
  const [justDroppedPhoto, setJustDroppedPhoto] = useState(false);
  const [uploadPhase, setUploadPhase] = useState<UploadButtonPhase>('idle');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadingCount, setUploadingCount] = useState(0);
  const uploadTimersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const [shareOpen, setShareOpen] = useState(false);
  const [isAddMealOpen, setIsAddMealOpen] = useState(false);
  const [editingMeal, setEditingMeal] = useState<Meal | null>(null);
  const hasNestedModalOpenRef = useRef(false);
  const dragControls = useDragControls();
  const reduceMotion = useReducedMotion();
  const reduceMotionRef = useRef(reduceMotion);

  useEffect(() => {
    onCloseRef.current = onClose;
    onPreviousRef.current = onPrevious;
    onNextRef.current = onNext;
    hasNestedModalOpenRef.current = shareOpen || isAddMealOpen || Boolean(editingMeal);
    reduceMotionRef.current = reduceMotion;
  });

  const dayKey = `${day.date}|${day.log?.weight ?? ''}|${day.log?.photoUrl ?? ''}|${day.log?.notes ?? ''}`;
  const [prevDayKey, setPrevDayKey] = useState(dayKey);
  if (prevDayKey !== dayKey) {
    setPrevDayKey(dayKey);
    setSelectedWeight(
      typeof day.log?.weight === 'number' && day.log.weight > 0 ? day.log.weight : null
    );
    setHasWeightTouched(false);
    setPhotos(parseProgressPhotos(day.log?.photoUrl));
    setNotes(day.log?.notes ?? '');
  }

  useEffect(() => {
    if (day.status !== 'future') {
      void fetchProfileBundle(day.date, { skipCoreProfile: true });
      if (!quests.length) {
        void fetchQuests();
      }
    }
  }, [day.date, day.status, fetchProfileBundle, fetchQuests, quests.length]);

  const editableGoals = useMemo(() => {
    if (log?.goals?.length) return log.goals;
    if (day.status === 'future' || !customGoalsTemplate?.length) return [];
    return customGoalsTemplate
      .filter((g) => (g.cadence || 'daily') === 'daily')
      .map((g, idx) => ({
        ...g,
        id: g.id ? `template-${g.id}` : `template-${idx}`,
        templateId: g.id ?? null,
        completed: false,
        currentValue: 0,
      }));
  }, [log?.goals, day.status, customGoalsTemplate]);

  const applicableQuests = useMemo(() => {
    if (day.status === 'future') return [];
    return quests
      .map((quest) => ({
        quest,
        evalState: getQuestTasksForDate(quest, day.date),
      }))
      .filter((entry) => entry.evalState.applicable && entry.evalState.tasks.length > 0);
  }, [quests, day.date, day.status]);

  const dismiss = useCallback(() => {
    // Keep this guard and callbacks in refs so parent re-renders (e.g. store
    // updates from saving metrics) never change `dismiss` identity or cancel
    // the close timer before `onClose` unmounts the sheet.
    if (isClosingRef.current) return;
    isClosingRef.current = true;
    setIsClosing(true);
    closeTimer.current = setTimeout(() => {
      closeTimer.current = null;
      onCloseRef.current();
    }, reduceMotionRef.current ? 110 : 200);
  }, []);

  useEffect(() => {
    closeRef.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
      if (closeTimer.current) {
        clearTimeout(closeTimer.current);
        closeTimer.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (hasNestedModalOpenRef.current) return;
      if (event.key === 'Escape') dismiss();
      const activeEl = document.activeElement as HTMLElement | null;
      const isInteractiveControl =
        activeEl?.tagName === 'INPUT' ||
        activeEl?.tagName === 'TEXTAREA' ||
        activeEl?.getAttribute('role') === 'slider';
      if (!event.defaultPrevented && !isInteractiveControl) {
        if (event.key === 'ArrowLeft') onPreviousRef.current?.();
        if (event.key === 'ArrowRight') onNextRef.current?.();
      }
      if (event.key === 'Tab') {
        const dialog = document.querySelector<HTMLElement>('.calendar-sheet');
        const focusable = dialog
          ? Array.from(
              dialog.querySelectorAll<HTMLElement>(
                'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [role="slider"][tabindex="0"]'
              )
            )
          : [];
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [dismiss]);

  const compressImageFile = (file: File): Promise<string | null> =>
    new Promise((resolve) => {
      // Fase 3 (Patrón imageProcessing.ts de appManifestV2): ObjectURL + revocación inmediata + WebP compacto
      const objectUrl = URL.createObjectURL(file);
      const image = new Image();
      image.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          const maxDim = 640;
          const scale = Math.min(1, maxDim / Math.max(image.width || 1, image.height || 1));
          canvas.width = Math.max(1, Math.round(image.width * scale));
          canvas.height = Math.max(1, Math.round(image.height * scale));
          canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
          const webpUrl = canvas.toDataURL('image/webp', 0.76);
          const finalUrl = webpUrl.startsWith('data:image/webp')
            ? webpUrl
            : canvas.toDataURL('image/jpeg', 0.72);
          resolve(finalUrl);
        } catch {
          resolve(null);
        } finally {
          URL.revokeObjectURL(objectUrl);
        }
      };
      image.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        resolve(null);
      };
      image.src = objectUrl;
    });

  const clearUploadTimers = useCallback(() => {
    uploadTimersRef.current.forEach((timer) => clearTimeout(timer));
    uploadTimersRef.current = [];
  }, []);

  useEffect(() => clearUploadTimers, [clearUploadTimers]);

  const processImageFiles = async (fileList: FileList | File[] | null | undefined) => {
    if (!fileList) return;
    const imageFiles = Array.from(fileList).filter((file) => file.type.startsWith('image/'));
    if (imageFiles.length === 0) return;

    const remaining = MAX_DAILY_PROGRESS_PHOTOS - photos.length;
    if (remaining <= 0) {
      toast.error(`Ya cargaste el máximo de ${MAX_DAILY_PROGRESS_PHOTOS} fotos para este día.`);
      return;
    }

    if (imageFiles.length > remaining) {
      toast(`Podés cargar hasta ${MAX_DAILY_PROGRESS_PHOTOS} fotos por día. Se agregaron ${remaining}.`);
    }

    const filesToProcess = imageFiles.slice(0, remaining);
    clearUploadTimers();
    setUploadingCount(filesToProcess.length);
    setUploadPhase('uploading');
    setUploadProgress(14);

    // Smoothly advance the liquid wave while local WebP compression runs
    const step1 = setTimeout(() => setUploadProgress((p) => Math.max(p, 48)), 140);
    const step2 = setTimeout(() => setUploadProgress((p) => Math.max(p, 78)), 300);
    uploadTimersRef.current.push(step1, step2);

    const minAnimationMs = reduceMotion ? 120 : 520;
    const [compressed] = await Promise.all([
      Promise.all(filesToProcess.map(compressImageFile)),
      new Promise((resolve) => {
        const t = setTimeout(resolve, minAnimationMs);
        uploadTimersRef.current.push(t);
      }),
    ]);

    const validUrls = compressed.filter((url): url is string => Boolean(url));
    if (validUrls.length === 0) {
      setUploadPhase('idle');
      setUploadProgress(0);
      return;
    }

    setUploadProgress(100);
    setPhotos((prev) => [...prev, ...validUrls].slice(0, MAX_DAILY_PROGRESS_PHOTOS));
    setJustDroppedPhoto(true);
    setUploadPhase('uploaded');

    const dropTimer = setTimeout(() => setJustDroppedPhoto(false), 500);
    const resetTimer = setTimeout(() => {
      setUploadPhase('idle');
      setUploadProgress(0);
    }, 1150);
    uploadTimersRef.current.push(dropTimer, resetTimer);
  };

  const handleImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    void processImageFiles(event.target.files);
    event.target.value = '';
  };

  const handlePhotoDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragOverPhoto(false);
    void processImageFiles(event.dataTransfer.files);
  };

  const save = () => {
    const metrics: { weight?: number | null; photoUrl?: string | null; notes?: string | null } = {};
    const roundedWeight =
      selectedWeight !== null && Number.isFinite(selectedWeight) && selectedWeight > 0
        ? Math.round(selectedWeight * 10) / 10
        : null;
    if (roundedWeight !== null && (hasWeightTouched || roundedWeight !== (log?.weight ?? null))) {
      metrics.weight = roundedWeight;
    } else if (roundedWeight === null && log?.weight != null) {
      metrics.weight = null;
    }

    const serializedPhotos = serializeProgressPhotos(photos);
    const existingSerialized = serializeProgressPhotos(parseProgressPhotos(log?.photoUrl));
    if (serializedPhotos !== existingSerialized) {
      metrics.photoUrl = serializedPhotos;
    }
    if (notes !== (log?.notes ?? '')) {
      metrics.notes = notes;
    }
    if (Object.keys(metrics).length) {
      void logDailyMetrics(day.date, metrics).catch(() => {
        toast.error('No se pudo sincronizar el registro.');
      });
    }
    toast.success(day.status === 'success' ? 'Registro guardado. Cumpliste con vos.' : 'Registro guardado');
    dismiss();
  };

  const enterTransition = reduceMotion ? REDUCED_MOTION_TRANSITION : SHEET_ENTER_SPRING;
  const exitTransition = reduceMotion ? REDUCED_MOTION_TRANSITION : SHEET_EXIT_TRANSITION;

  return (
    <motion.div
      className="calendar-sheet-backdrop"
      role="presentation"
      style={isClosing ? { pointerEvents: 'none' } : undefined}
      initial={{ opacity: 0 }}
      animate={{ opacity: isClosing ? 0 : 1 }}
      transition={{ duration: reduceMotion ? 0.1 : 0.18 }}
      onPointerDown={(event) => event.target === event.currentTarget && dismiss()}
    >
      <motion.section
        className="calendar-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="calendar-sheet-title"
        initial={reduceMotion ? { opacity: 0 } : { y: '100%' }}
        animate={
          isClosing
            ? reduceMotion
              ? { opacity: 0, transition: exitTransition }
              : { y: '100%', transition: exitTransition }
            : reduceMotion
              ? { opacity: 1, transition: enterTransition }
              : { y: 0, transition: enterTransition }
        }
        drag="y"
        dragListener={false}
        dragControls={dragControls}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0.04, bottom: 0.42 }}
        dragTransition={{ bounceStiffness: 420, bounceDamping: 34 }}
        onDragEnd={(_, info) => {
          if (shouldDismissSheet(info.offset.y, info.velocity.y)) dismiss();
        }}
      >
        <div
          className="calendar-sheet__handle"
          aria-hidden="true"
          onPointerDown={(event) => dragControls.start(event)}
        />
        <header className="calendar-sheet__header">
          <div>
            <p className="calendar-context-label"><CalendarDays size={14} aria-hidden="true" /> Día {day.dayNumber} de 75</p>
            <h2 id="calendar-sheet-title">{format(day.dateValue, "EEEE, d 'de' MMMM", { locale: es })}</h2>
          </div>
          <div className="flex items-center gap-2">
            {day.status !== 'future' && day.status !== 'inactive' && (
              <button
                type="button"
                className="calendar-icon-button"
                onClick={() => setShareOpen(true)}
                aria-label="Compartir estado de este día"
                title="Compartir día"
              >
                <Share2 size={18} />
              </button>
            )}
            <button ref={closeRef} type="button" className="calendar-icon-button" onClick={dismiss} aria-label="Cerrar detalle del día"><X size={20} /></button>
          </div>
        </header>

        <div className="calendar-sheet__body">
          <div className={`calendar-status calendar-status--${day.status}`}><span className="calendar-status__mark" aria-hidden="true" />{statusText[day.status]}{day.totalGoals ? ` · ${day.completedGoals}/${day.totalGoals} metas` : ''}</div>

          {editableGoals.length > 0 ? (
            <section className="calendar-sheet__section" aria-labelledby="goals-title">
              <div className="calendar-section-heading">
                <h3 id="goals-title">Metas del día</h3>
                <span>
                  {editableGoals.filter((g) => g.completed).length}/{editableGoals.length}
                </span>
              </div>
              <div className="calendar-goals-list">
                {editableGoals.map((goal) => {
                  const isQuantified =
                    goal.measurementType === 'count' || goal.measurementType === 'numeric';
                  const targetValue =
                    typeof goal.targetValue === 'number' && goal.targetValue > 0
                      ? goal.targetValue
                      : 1;
                  const currentValue =
                    typeof goal.currentValue === 'number'
                      ? goal.currentValue
                      : goal.completed
                        ? targetValue
                        : 0;
                  return (
                    <div key={goal.id} className="space-y-1.5">
                      <button
                        type="button"
                        disabled={day.status === 'future'}
                        onClick={() =>
                          void logDailyGoal(day.date, goal.id, !goal.completed).catch(() => {
                            toast.error('No se pudo actualizar la meta.');
                          })
                        }
                        className={`calendar-goal w-full ${goal.completed ? 'calendar-goal--done' : ''}`}
                        aria-pressed={goal.completed}
                      >
                        <span className="calendar-goal__check">
                          {goal.completed && <Check size={14} aria-hidden="true" />}
                        </span>
                        <span className="min-w-0 flex-1 text-left [overflow-wrap:anywhere]">{goal.title}</span>
                      </button>
                      {isQuantified && day.status !== 'future' && (
                        <div className="pl-2">
                          <InlineMetricEditor
                            currentValue={currentValue}
                            targetValue={targetValue}
                            targetUnit={goal.targetUnit || (goal.measurementType === 'count' ? 'veces' : '')}
                            measurementType={goal.measurementType || 'numeric'}
                            isCompleted={goal.completed}
                            compact
                            onDelta={(delta) =>
                              void logDailyGoalProgress(day.date, goal.id, { delta }).catch(() => {
                                toast.error('No se pudo actualizar el progreso.');
                              })
                            }
                            onSetValue={(val) =>
                              void logDailyGoalProgress(day.date, goal.id, {
                                currentValue: val,
                              }).catch(() => {
                                toast.error('No se pudo actualizar el progreso.');
                              })
                            }
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ) : (
            <p className="calendar-empty-note">Todavía no hay metas registradas para este día.</p>
          )}

          {applicableQuests.length > 0 ? (
            <section className="calendar-sheet__section" aria-labelledby="side-quests-day-title">
              <div className="calendar-section-heading">
                <h3 id="side-quests-day-title" className="inline-flex items-center gap-1.5">
                  <Trophy size={15} className="text-[var(--status-success)]" aria-hidden="true" />
                  Misiones secundarias
                </h3>
                <span>{applicableQuests.length}</span>
              </div>
              <div className="space-y-3">
                {applicableQuests.map(({ quest, evalState }) => (
                  <div
                    key={quest.id}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs font-bold text-[var(--text-primary)]">
                        {quest.title}
                      </p>
                      <span className="shrink-0 text-[11px] font-medium text-[var(--text-muted)] tabular-nums">
                        Día {evalState.dayNumber}/{quest.durationDays}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {evalState.tasks.map((task) => {
                        const periodTarget = task.periodTarget ?? 1;
                        const isDynamic =
                          task.measurementType === 'count' ||
                          task.measurementType === 'numeric' ||
                          periodTarget > 1;
                        const currentVal = task.currentValue ?? (task.completed ? periodTarget : 0);
                        return (
                          <div key={task.id} className="space-y-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                void toggleQuestTask(quest.id, task.id, 'toggle', {
                                  date: day.date,
                                })
                              }
                              className={`calendar-goal w-full ${task.completed ? 'calendar-goal--done' : ''}`}
                              aria-pressed={task.completed}
                            >
                              <span className="calendar-goal__check">
                                {task.completed && <Check size={14} aria-hidden="true" />}
                              </span>
                              <span className="min-w-0 flex-1 text-left [overflow-wrap:anywhere]">{task.title}</span>
                            </button>
                            {isDynamic && (
                              <div className="pl-2">
                                <InlineMetricEditor
                                  currentValue={currentVal}
                                  targetValue={periodTarget}
                                  targetUnit={
                                    task.targetUnit ||
                                    (task.measurementType === 'count' ? 'veces' : '')
                                  }
                                  measurementType={task.measurementType || 'numeric'}
                                  isCompleted={task.completed}
                                  compact
                                  onDelta={(delta) =>
                                    void toggleQuestTask(
                                      quest.id,
                                      task.id,
                                      delta > 0 ? 'increment' : 'decrement',
                                      { delta: Math.abs(delta), date: day.date }
                                    )
                                  }
                                  onSetValue={(val) =>
                                    void toggleQuestTask(quest.id, task.id, 'set', {
                                      value: val,
                                      date: day.date,
                                    })
                                  }
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {day.status !== 'future' ? (
            <section className="calendar-sheet__section" aria-labelledby="meals-day-title">
              <div className="calendar-section-heading">
                <h3 id="meals-day-title">
                  Comidas del día
                  {dayNutrition && dayNutrition.consumed > 0
                    ? ` · ${Math.round(dayNutrition.consumed)} kcal`
                    : ''}
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsAddMealOpen(true)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[var(--accent-fill)]/15 px-2.5 py-1 text-xs font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-fill)]/25"
                  >
                    <Plus size={13} aria-hidden="true" />
                    Agregar
                  </button>
                  <Link
                    href={`/nutrition?date=${day.date}`}
                    onClick={onClose}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <Utensils size={13} aria-hidden="true" />
                    Nutrición
                  </Link>
                </div>
              </div>

              {dayNutrition && dayNutrition.meals.length > 0 ? (
                <div className="divide-y divide-[var(--divider)] overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)]">
                  {dayNutrition.meals.map((meal) => {
                    const timeStr = formatMealTime(meal.createdAt);
                    return (
                      <button
                        key={meal.id}
                        type="button"
                        onClick={() => setEditingMeal(meal)}
                        className="flex w-full cursor-pointer items-center justify-between gap-2 px-3.5 py-2.5 text-left text-sm transition-colors hover:bg-[var(--surface-raised)]"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-[var(--text-primary)]">
                            {meal.name}
                          </p>
                          <p className="flex flex-wrap items-center gap-1 text-xs text-[var(--text-muted)] tabular-nums">
                            <span>{mealTypeLabel(meal.mealType)}</span>
                            {timeStr ? (
                              <span className="inline-flex items-center gap-0.5 font-medium text-[var(--text-secondary)]">
                                · <Clock size={11} aria-hidden="true" /> {timeStr}
                              </span>
                            ) : null}
                            <span>
                              · P {Math.round(meal.proteinG)}g · C {Math.round(meal.carbG)}g · G{' '}
                              {Math.round(meal.fatG)}g
                            </span>
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                            {Math.round(meal.calories)} kcal
                          </span>
                          <Pencil size={13} className="text-[var(--text-muted)]" aria-hidden="true" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="calendar-empty-note">
                  Sin comidas registradas en esta fecha.
                </p>
              )}
            </section>
          ) : null}

          <section className="calendar-sheet__section" aria-labelledby="notes-title">
            <div className="calendar-section-heading"><h3 id="notes-title">Registro personal</h3><FileText size={16} aria-hidden="true" /></div>
            <div className="calendar-field">
              <span className="flex w-full items-center justify-between">
                <span className="inline-flex items-center gap-1.5">
                  <Scale size={15} aria-hidden="true" /> Peso (kg)
                </span>
                {selectedWeight !== null ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedWeight(null);
                      setHasWeightTouched(true);
                    }}
                    className="cursor-pointer text-[11px] font-semibold text-[var(--calendar-muted)] underline-offset-2 hover:underline"
                  >
                    Limpiar
                  </button>
                ) : (
                  <span className="text-[11px] font-medium text-[var(--calendar-muted)]">
                    Deslizá la balanza
                  </span>
                )}
              </span>
              <div className="rounded-2xl border border-[var(--calendar-border)] bg-[var(--calendar-surface-raised)] px-3 py-3">
                <RulerPicker
                  label="Peso en kilogramos"
                  value={selectedWeight ?? fallbackWeight}
                  onChange={(nextWeight) => {
                    setSelectedWeight(nextWeight);
                    setHasWeightTouched(true);
                  }}
                  min={30}
                  max={220}
                  step={0.1}
                  unit="kg"
                  majorEvery={10}
                  midEvery={5}
                  tickSpacing={12}
                  formatValue={(v) => v.toFixed(1)}
                />
              </div>
            </div>
            <label className="calendar-field"><span><FileText size={15} aria-hidden="true" /> Nota</span><textarea rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="¿Cómo te sentiste hoy?" /></label>
            <div
              className="calendar-field"
              onDragEnter={(event) => {
                event.preventDefault();
                setIsDragOverPhoto(true);
              }}
              onDragOver={(event) => {
                event.preventDefault();
                if (!isDragOverPhoto) setIsDragOverPhoto(true);
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node)) {
                  setIsDragOverPhoto(false);
                }
              }}
              onDrop={handlePhotoDrop}
            >
              <span className="flex w-full items-center justify-between">
                <span className="inline-flex items-center gap-1.5">
                  <Camera size={15} aria-hidden="true" /> Cargar fotos
                </span>
                <span className="text-[11px] font-semibold tabular-nums text-[var(--calendar-muted)]">
                  {photos.length}/{MAX_DAILY_PROGRESS_PHOTOS}
                </span>
              </span>
              {photos.length > 0 ? (
                <motion.div
                  className={`grid grid-cols-3 gap-2 rounded-xl transition-colors ${isDragOverPhoto ? 'ring-2 ring-rose-400 p-1' : ''}`}
                  animate={
                    reduceMotion
                      ? undefined
                      : { scale: isDragOverPhoto ? 1.02 : justDroppedPhoto ? [1.03, 0.98, 1] : 1 }
                  }
                  transition={{ duration: 0.32, ease: [0.23, 1, 0.32, 1] }}
                >
                  {photos.map((url, index) => (
                    <div
                      key={`${index}-${url.slice(0, 32)}`}
                      className="relative aspect-square overflow-hidden rounded-xl border border-[var(--calendar-border)] bg-[var(--calendar-surface-raised)]"
                    >
                      <img
                        src={url}
                        alt={`Foto de progreso ${index + 1}`}
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== index))}
                        aria-label={`Eliminar foto ${index + 1}`}
                        className="absolute right-1.5 top-1.5 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-black/70 text-white transition-transform hover:bg-black/90 active:scale-90"
                      >
                        <X size={13} aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </motion.div>
              ) : null}
              {photos.length < MAX_DAILY_PROGRESS_PHOTOS || uploadPhase !== 'idle' ? (
                <LiquidUploadButton
                  phase={uploadPhase}
                  progress={uploadProgress}
                  isDragOver={isDragOverPhoto}
                  idleLabel={photos.length > 0 ? 'Agregar más fotos' : 'Subir o arrastrar fotos'}
                  idleSublabel={
                    photos.length > 0
                      ? `${MAX_DAILY_PROGRESS_PHOTOS - photos.length} ${
                          MAX_DAILY_PROGRESS_PHOTOS - photos.length === 1 ? 'espacio disponible' : 'espacios disponibles'
                        }`
                      : 'Hasta 3 imágenes por día'
                  }
                  uploadingLabel={uploadingCount > 1 ? 'Subiendo fotos…' : 'Subiendo foto…'}
                  uploadingSublabel={`${uploadingCount} ${uploadingCount === 1 ? 'imagen' : 'imágenes'} · ${Math.round(uploadProgress)}%`}
                  uploadedLabel={uploadingCount > 1 ? '¡Fotos cargadas!' : '¡Foto cargada!'}
                  uploadedSublabel={`${photos.length}/${MAX_DAILY_PROGRESS_PHOTOS} guardadas`}
                  onClick={() => fileInputRef.current?.click()}
                />
              ) : null}
              <input ref={fileInputRef} className="sr-only" type="file" accept="image/*" multiple onChange={handleImageUpload} />
            </div>
          </section>
        </div>

        <footer className="calendar-sheet__footer"><button type="button" onClick={onPrevious} disabled={!onPrevious} className="calendar-nav-button" aria-label="Día anterior"><ChevronLeft size={18} /></button><button type="button" onClick={() => void save()} disabled={isSaving} className="calendar-save-button">{isSaving ? 'Guardando…' : 'Guardar registro'}</button><button type="button" onClick={onNext} disabled={!onNext} className="calendar-nav-button" aria-label="Día siguiente"><ChevronRight size={18} /></button></footer>
      </motion.section>
      {shareOpen && (
        <ShareProgressModal
          open={shareOpen}
          onClose={() => setShareOpen(false)}
          initialKind="daily"
          dailySource={{
            date: day.date,
            dayNumber: Math.max(1, day.dayNumber),
            goals: log?.goals || [],
          }}
        />
      )}
      {isAddMealOpen && (
        <LogMealModal
          isOpen={isAddMealOpen}
          onClose={() => setIsAddMealOpen(false)}
          date={day.date}
          onSaved={() => void fetchProfileBundle(day.date, { skipCoreProfile: true })}
        />
      )}
      {editingMeal && (
        <EditMealModal
          isOpen={Boolean(editingMeal)}
          onClose={() => setEditingMeal(null)}
          meal={editingMeal}
          date={day.date}
          onSaved={() => void fetchProfileBundle(day.date, { skipCoreProfile: true })}
        />
      )}
    </motion.div>
  );
}
