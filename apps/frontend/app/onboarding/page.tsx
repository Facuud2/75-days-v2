'use client';

import React, { useState, useEffect, useMemo, useRef, ChangeEvent } from 'react';
import { useAuthStore } from '@/store/useAuthStore';
import { useChallengeStore, Difficulty } from '@/store/useChallengeStore';
import { useQuestStore, type SideQuestTemplate } from '@/store/useQuestStore';
import { useUIStore } from '@/store/useUIStore';
import { userService } from '@/lib/api/users';
import type { AiSideQuestDraft, AiUserContext } from '@/lib/api/ai';
import { setPendingTutorial } from '@/lib/tutorial';
import { getInitial, getNameHandle, pluralize } from '@/lib/utils/display';
import { useRouter } from 'next/navigation';
import {
  ChevronRight,
  ChevronLeft,
  ArrowRight,
  SkipForward,
  Calendar,
  Pencil,
  Check,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import toast from 'react-hot-toast';
import { PLANS } from '@/components/PlansModal';
import RulerPicker from '@/components/onboarding/RulerPicker';
import VerticalWheelPicker from '@/components/onboarding/VerticalWheelPicker';
import QuestPreviewSheet from '@/components/onboarding/QuestPreviewSheet';
import CustomTaskEditorSheet, {
  createEmptyCustomTask,
  getCustomTaskIcon,
  type CustomTask,
} from '@/components/onboarding/CustomTaskEditorSheet';
import AICustomPlanSheet from '@/components/onboarding/AICustomPlanSheet';
import AISideQuestSheet from '@/components/onboarding/AISideQuestSheet';
import CustomPlanModeSheet from '@/components/onboarding/CustomPlanModeSheet';
import ImageCropperModal from '@/components/profile/ImageCropperModal';
import { calculateAgeBasedBmi, type BmiCategoryId } from '@/lib/utils/bmi';
import {
  assessWeightGoal,
  WEIGHT_GOAL_SEGMENTS,
} from '@/lib/utils/weightGoal';

type StepId =
  | 'profile'
  | 'age'
  | 'height'
  | 'weight'
  | 'targetWeight'
  | 'quests'
  | 'plan';

const BMI_SEGMENTS: Array<{ id: BmiCategoryId; label: string; colorVar: string }> = [
  { id: 'underweight', label: 'Bajo', colorVar: 'var(--status-info)' },
  { id: 'normal', label: 'Normal', colorVar: 'var(--status-success)' },
  { id: 'overweight', label: 'Sobrepeso', colorVar: 'var(--status-warning)' },
  { id: 'obesity', label: 'Obesidad', colorVar: 'var(--status-danger)' },
];

const EASE_OUT = [0.23, 1, 0.32, 1] as const;

export default function Onboarding() {
  const { user, updateProfile, completeOnboarding } = useAuthStore();
  const isGoogleUser = Boolean(user?.isGoogleUser);

  const steps: StepId[] = [
    'profile',
    'age',
    'height',
    'weight',
    'targetWeight',
    'quests',
    'plan',
  ];

  const totalSteps = steps.length;
  const [step, setStep] = useState(0);
  const currentStepId: StepId = steps[step] ?? 'age';

  const [direction, setDirection] = useState<1 | -1>(1);
  const [isChallengeLoading, setIsChallengeLoading] = useState(false);
  const { startChallenge } = useChallengeStore();
  const { availableQuests, fetchAvailableQuests, subscribeToQuest, createCustomQuest } = useQuestStore();
  const router = useRouter();
  const reduceMotion = useReducedMotion();

  const [fetchQuestsStatus, setFetchQuestsStatus] = useState<
    'idle' | 'loading' | 'success' | 'error'
  >('loading');

  useEffect(() => {
    fetchAvailableQuests().finally(() => setFetchQuestsStatus('success'));
  }, [fetchAvailableQuests]);

  // Google Profile step state (Twitter-style preview & edit)
  const [profileName, setProfileName] = useState(user?.name || '');
  const [profileAvatarUrl, setProfileAvatarUrl] = useState(
    user?.avatarUrl || ''
  );
  const [profileBannerUrl, setProfileBannerUrl] = useState(
    user?.bannerUrl || ''
  );
  const [profileQuote, setProfileQuote] = useState(
    user?.profileQuote || ''
  );
  const [failedAvatarPreview, setFailedAvatarPreview] = useState<string | null>(
    null
  );
  const [failedBannerPreview, setFailedBannerPreview] = useState<string | null>(
    null
  );
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [cropMode, setCropMode] = useState<'avatar' | 'banner'>('avatar');
  const [imageUploadError, setImageUploadError] = useState('');
  const [profileNameError, setProfileNameError] = useState('');
  const profileNameInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bannerFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (cropSrc?.startsWith('blob:')) {
        URL.revokeObjectURL(cropSrc);
      }
    };
  }, [cropSrc]);

  // Sync initial user values once hydrated
  const googleDetectedAge =
    isGoogleUser && typeof user?.age === 'number' ? user.age : null;
  const [age, setAge] = useState(user?.age ?? 25);
  const [weight, setWeight] = useState(user?.weight ?? 70.0);
  const [targetWeight, setTargetWeight] = useState<number | null>(
    user?.targetWeight ?? null
  );
  const [height, setHeight] = useState(user?.height ?? 170);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      if (user?.name && !profileName) {
        setProfileName(user.name);
      }
      if (user?.avatarUrl && !profileAvatarUrl) {
        setProfileAvatarUrl(user.avatarUrl);
      }
      if (user?.bannerUrl && !profileBannerUrl) {
        setProfileBannerUrl(user.bannerUrl);
      }
      if (user?.profileQuote && !profileQuote) {
        setProfileQuote(user.profileQuote);
      }
      if (typeof user?.age === 'number') {
        setAge(user.age);
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, user?.age]);

  // Side Quests (visual-only until user saves and starts the plan)
  const [selectedQuests, setSelectedQuests] = useState<string[]>([]);
  const [pendingCustomQuests, setPendingCustomQuests] = useState<AiSideQuestDraft[]>([]);
  const [previewQuest, setPreviewQuest] = useState<SideQuestTemplate | null>(null);
  const [isAiSideQuestSheetOpen, setIsAiSideQuestSheetOpen] = useState(false);

  const toggleQuestSelection = (questId: string) => {
    setSelectedQuests((prev) =>
      prev.includes(questId)
        ? prev.filter((id) => id !== questId)
        : [...prev, questId]
    );
  };

  // Challenge Selection
  const [difficulty, setDifficulty] = useState<Difficulty>('Medium');
  const [planDirection, setPlanDirection] = useState<1 | -1>(1);
  const [customTasks, setCustomTasks] = useState<CustomTask[]>([]);
  const [breakStreakOnPeriodFail, setBreakStreakOnPeriodFail] = useState(false);
  const [skippedPhysicalData, setSkippedPhysicalData] = useState(false);
  const [isCustomEditorOpen, setIsCustomEditorOpen] = useState(false);
  const [isAiPlanSheetOpen, setIsAiPlanSheetOpen] = useState(false);
  const [isCustomModeSheetOpen, setIsCustomModeSheetOpen] = useState(false);
  const [hydratedDraftKey, setHydratedDraftKey] = useState<string | null>(null);
  const draftStorageKey = `onboarding-draft-${user?.id || 'anon'}`;

  // Restaurar el paso y borrador del onboarding al refrescar la página
  // Se hidrata en un estado dedicado para evitar que el efecto de guardado
  // sobrescriba sessionStorage con step=0 antes de aplicar el borrador (StrictMode-safe).
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (hydratedDraftKey === draftStorageKey) return;

    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      try {
        const raw = sessionStorage.getItem(draftStorageKey);
        if (raw) {
          const draft = JSON.parse(raw);
          if (typeof draft.step === 'number') {
            setStep(Math.max(0, Math.min(totalSteps - 1, draft.step)));
          }
          if (typeof draft.profileName === 'string' && draft.profileName.trim()) {
            setProfileName(draft.profileName);
          }
          if (typeof draft.profileQuote === 'string') {
            setProfileQuote(draft.profileQuote);
          }
          if (typeof draft.age === 'number') setAge(draft.age);
          if (typeof draft.weight === 'number') setWeight(draft.weight);
          if (draft.targetWeight === null || typeof draft.targetWeight === 'number') {
            setTargetWeight(draft.targetWeight);
          }
          if (typeof draft.height === 'number') setHeight(draft.height);
          if (typeof draft.skippedPhysicalData === 'boolean') {
            setSkippedPhysicalData(draft.skippedPhysicalData);
          }
          if (Array.isArray(draft.selectedQuests)) setSelectedQuests(draft.selectedQuests);
          if (Array.isArray(draft.pendingCustomQuests)) setPendingCustomQuests(draft.pendingCustomQuests);
          if (draft.difficulty) setDifficulty(draft.difficulty);
          if (Array.isArray(draft.customTasks)) setCustomTasks(draft.customTasks);
          if (typeof draft.isAiPlanSheetOpen === 'boolean') {
            setIsAiPlanSheetOpen(draft.isAiPlanSheetOpen);
          }
        }
      } catch {
        // Ignorar borrador corrupto
      } finally {
        if (!cancelled) {
          setHydratedDraftKey(draftStorageKey);
        }
      }
    });

    return () => {
      cancelled = true;
    };
  }, [draftStorageKey, hydratedDraftKey, totalSteps]);

  useEffect(() => {
    if (hydratedDraftKey !== draftStorageKey || typeof window === 'undefined') return;
    try {
      sessionStorage.setItem(
        draftStorageKey,
        JSON.stringify({
          step,
          profileName,
          profileQuote,
          age,
          weight,
          targetWeight,
          height,
          skippedPhysicalData,
          selectedQuests,
          pendingCustomQuests,
          difficulty,
          customTasks,
          isAiPlanSheetOpen,
        })
      );
    } catch {
      // Ignorar errores de cuota
    }
  }, [
    draftStorageKey,
    hydratedDraftKey,
    step,
    profileName,
    profileQuote,
    age,
    weight,
    targetWeight,
    height,
    skippedPhysicalData,
    selectedQuests,
    pendingCustomQuests,
    difficulty,
    customTasks,
    isAiPlanSheetOpen,
  ]);

  const onboardingAiUserContext = useMemo<AiUserContext>(() => {
    const selectedTemplateSummaries = selectedQuests
      .map((qId) => availableQuests.find((aq) => aq.id === qId))
      .filter((q): q is SideQuestTemplate => Boolean(q))
      .map((q) => ({
        title: q.title,
        difficulty: q.difficulty,
        durationDays: q.durationDays,
        description: q.description,
        tasks: q.tasks?.map((t) => t.title) ?? [],
      }));

    const pendingSummaries = pendingCustomQuests.map((q) => ({
      title: q.title,
      difficulty: q.difficulty,
      durationDays: q.durationDays,
      description: q.description,
      tasks: q.tasks.map((t) => t.title),
    }));

    return {
      age,
      heightCm: height,
      weightKg: weight,
      targetWeightKg: targetWeight,
      activeSideQuests: [...selectedTemplateSummaries, ...pendingSummaries],
    };
  }, [age, height, weight, targetWeight, selectedQuests, availableQuests, pendingCustomQuests]);

  const validCustomTasks = customTasks.filter((t) => t.title.trim() !== '');
  const hasCustomTasks = validCustomTasks.length > 0;

  const isPlanStepValid = () => {
    if (difficulty === 'Custom') {
      return hasCustomTasks;
    }
    return true;
  };

  const openCustomEditor = () => {
    if (customTasks.length === 0) {
      setCustomTasks([createEmptyCustomTask()]);
    }
    setIsCustomEditorOpen(true);
  };

  const handleSelectDifficulty = (nextDiff: Difficulty) => {
    const prevIdx = PLANS.findIndex((p) => p.difficulty === difficulty);
    const nextIdx = PLANS.findIndex((p) => p.difficulty === nextDiff);
    if (nextIdx !== prevIdx) {
      setPlanDirection(nextIdx > prevIdx ? 1 : -1);
      setDifficulty(nextDiff);
    }
  };

  const canProceed = () => {
    if (currentStepId === 'profile') {
      return profileName.trim().length >= 2;
    }
    if (currentStepId === 'plan') {
      return isPlanStepValid();
    }
    return true;
  };

  const goToStep = (nextStep: number) => {
    if (nextStep < 0 || nextStep >= totalSteps) return;
    setDirection(nextStep > step ? 1 : -1);
    setStep(nextStep);
  };

  const processProfileImageFile = (
    file: File | undefined,
    mode: 'avatar' | 'banner'
  ) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setImageUploadError('Seleccioná un archivo de imagen válido.');
      return;
    }
    setImageUploadError('');
    const objectUrl = URL.createObjectURL(file);
    setCropMode(mode);
    setCropSrc(objectUrl);
  };

  const handleAvatarFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    processProfileImageFile(event.target.files?.[0], 'avatar');
    event.target.value = '';
  };

  const handleBannerFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    processProfileImageFile(event.target.files?.[0], 'banner');
    event.target.value = '';
  };

  const persistAndCompleteOnboarding = async (
    finalDifficulty: Difficulty,
    tasksToPersist: CustomTask[],
    extraCustomQuests: AiSideQuestDraft[] = []
  ) => {
    if (isChallengeLoading) return;
    setIsChallengeLoading(true);
    try {
      const formattedCustomGoals = tasksToPersist
        .filter((t) => t.title.trim())
        .map(
          (
            { title, description, icon, cadence, measurementType, targetValue, targetUnit },
            index
          ) => ({
            title: title.trim(),
            description: description.trim(),
            icon,
            cadence: cadence || ('daily' as const),
            measurementType: measurementType || ('boolean' as const),
            targetValue: targetValue ?? 1,
            targetUnit: targetUnit?.trim() || null,
            order: index,
          })
        );

      // startChallenge debe completar antes que completeOnboarding: si corren en
      // paralelo y completeOnboarding termina primero, AuthGuard redirige a
      // /dashboard antes de que el reto exista en la DB y en el store.
      if (!useChallengeStore.getState().isActive) {
        await startChallenge(
          finalDifficulty,
          finalDifficulty === 'Custom' ? formattedCustomGoals : undefined,
          finalDifficulty === 'Custom' ? breakStreakOnPeriodFail : undefined
        );
      }

      // Persistir todas las misiones secundarias elegidas o diseñadas con IA recién al confirmar
      const seenQuestTitles = new Set<string>();
      const selectedTemplates = selectedQuests
        .map((qId) => availableQuests.find((aq) => aq.id === qId))
        .filter((q): q is NonNullable<typeof q> => {
          if (!q) return false;
          const key = q.title.trim().toLowerCase();
          if (seenQuestTitles.has(key)) return false;
          seenQuestTitles.add(key);
          return true;
        });

      const allCustomQuests = [...pendingCustomQuests, ...extraCustomQuests].filter((quest) => {
        const key = quest.title.trim().toLowerCase();
        if (!key || seenQuestTitles.has(key)) return false;
        seenQuestTitles.add(key);
        return true;
      });

      const questResults = await Promise.all([
        ...selectedTemplates.map((q) =>
          subscribeToQuest(q.title, q.difficulty, q.durationDays)
        ),
        ...allCustomQuests.map((quest) =>
          createCustomQuest({
            title: quest.title,
            description: quest.description,
            icon: quest.icon,
            difficulty: quest.difficulty,
            durationDays: quest.durationDays,
            tasks: quest.tasks.map((t) => ({
              title: t.title,
              description: t.description?.trim() || '',
              icon: t.icon || 'target',
              frequency: t.frequency,
              targetValue: t.targetValue ?? null,
              targetUnit: t.targetUnit?.trim() || '',
            })),
          })
        ),
      ]);

      if (questResults.some((ok) => !ok)) {
        throw new Error('No pudimos guardar alguna de tus misiones secundarias. Intentá de nuevo.');
      }

      // Asegurar que el store refleje los datos físicos confirmados (o limpios si se omitieron)
      if (skippedPhysicalData) {
        updateProfile({
          age: undefined,
          weight: undefined,
          targetWeight: undefined,
          height: undefined,
        });
      } else {
        updateProfile({
          age,
          weight,
          height,
          targetWeight: targetWeight ?? undefined,
        });
      }

      await completeOnboarding();
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem(draftStorageKey);
      }
      const completedUserId = useAuthStore.getState().user?.id;
      setPendingTutorial(completedUserId);
      useUIStore.getState().openTutorial();
      setIsAiPlanSheetOpen(false);
      router.push('/dashboard');
    } catch (err: any) {
      toast.error(err?.message || 'No pudimos finalizar la configuración. Intentá de nuevo.');
      setIsChallengeLoading(false);
    }
  };

  const handleNext = async () => {
    if (currentStepId === 'profile' && profileName.trim().length < 2) {
      setProfileNameError('Ingresá tu nombre (mínimo 2 caracteres) para continuar.');
      profileNameInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      profileNameInputRef.current?.focus();
      return;
    }
    if (!canProceed()) return;

    if (currentStepId === 'profile') {
      const cleanedName = profileName.trim();
      const cleanedAvatar = profileAvatarUrl.trim() || null;
      const cleanedBanner = profileBannerUrl.trim() || null;
      const cleanedQuote = profileQuote.trim() || null;
      updateProfile({
        name: cleanedName,
        avatarUrl: cleanedAvatar,
        bannerUrl: cleanedBanner,
        profileQuote: cleanedQuote,
      });
      // Persist immediately so app data always takes precedence over Google
      userService
        .updateProfile({
          name: cleanedName,
          avatarUrl: cleanedAvatar,
          bannerUrl: cleanedBanner,
          profileQuote: cleanedQuote,
        })
        .catch(() => {});
      goToStep(step + 1);
      return;
    }

    if (currentStepId === 'age') {
      setSkippedPhysicalData(false);
      updateProfile({ age });
      goToStep(step + 1);
      return;
    }

    if (currentStepId === 'height') {
      setSkippedPhysicalData(false);
      updateProfile({ age, height });
      goToStep(step + 1);
      return;
    }

    if (currentStepId === 'weight') {
      setSkippedPhysicalData(false);
      updateProfile({ age, height, weight });
      goToStep(step + 1);
      return;
    }

    if (currentStepId === 'targetWeight') {
      const finalTarget =
        targetWeight ?? Math.max(30, Number((weight - 5).toFixed(1)));
      setSkippedPhysicalData(false);
      setTargetWeight(finalTarget);
      updateProfile({
        age,
        weight,
        targetWeight: finalTarget,
        height,
      });
      goToStep(step + 1);
      return;
    }

    if (currentStepId === 'quests') {
      // Mantenemos las selecciones en memoria hasta el guardado final del plan
      goToStep(step + 1);
      return;
    }

    if (currentStepId === 'plan') {
      await persistAndCompleteOnboarding(difficulty, customTasks);
      return;
    }

    goToStep(step + 1);
  };

  const handleSkipOptional = () => {
    if (currentStepId === 'profile') {
      const fallbackName = (profileName.trim() || user?.name || '').trim();
      if (fallbackName.length >= 2) {
        updateProfile({ name: fallbackName });
      }
      goToStep(step + 1);
    } else if (currentStepId === 'targetWeight') {
      setSkippedPhysicalData(false);
      setTargetWeight(null);
      updateProfile({
        age,
        weight,
        targetWeight: undefined,
        height,
      });
      goToStep(step + 1);
    } else if (currentStepId === 'quests') {
      goToStep(step + 1);
    }
  };

  const handleSkipPhysicalData = () => {
    setSkippedPhysicalData(true);
    setTargetWeight(null);
    updateProfile({
      age: undefined,
      weight: undefined,
      targetWeight: undefined,
      height: undefined,
    });
    const questsIndex = steps.indexOf('quests');
    const planIndex = steps.indexOf('plan');
    const targetIndex = questsIndex >= 0 ? questsIndex : planIndex;
    if (targetIndex > step) {
      goToStep(targetIndex);
    }
  };

  const activePlan = PLANS.find((p) => p.difficulty === difficulty) ?? PLANS[1];
  const activePlanTasks =
    activePlan.difficulty === 'Custom' && hasCustomTasks
      ? validCustomTasks.map((task) => {
          const Icon = getCustomTaskIcon(task.icon);
          return {
            icon: (
              <Icon
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: 'var(--accent-text)' }}
              />
            ),
            label: task.title,
          };
        })
      : activePlan.tasks;

  const getStepMeta = (id: StepId) => {
    switch (id) {
      case 'profile':
        return isGoogleUser
          ? {
              eyebrow: 'Bienvenida · Perfil de Google',
              title: 'Así se verá tu perfil',
              subtitle:
                'Revisá cómo queda tu tarjeta y personalizá tu nombre o foto si querés.',
            }
          : {
              eyebrow: '¡Cuenta creada con éxito!',
              title: 'Te damos la bienvenida',
              subtitle:
                'Podés subir tu foto y personalizar tu tarjeta ahora o hacerlo después en tu perfil.',
            };
      case 'age':
        return googleDetectedAge !== null
          ? {
              eyebrow: 'Sobre vos · Edad',
              title: `¿Tenés ${googleDetectedAge} años?`,
              subtitle: `Confirmá si tu edad coincide con tu fecha de nacimiento en Google (${googleDetectedAge} años) o deslizá para cambiarla.`,
            }
          : {
              eyebrow: 'Sobre vos · Edad',
              title: '¿Cuántos años tenés?',
              subtitle: 'Deslizá los números hacia arriba o abajo.',
            };
      case 'height':
        return {
          eyebrow: 'Sobre vos · Altura',
          title: '¿Cuánto medís?',
          subtitle: 'Ajustá tu altura en centímetros.',
        };
      case 'weight':
        return {
          eyebrow: 'Sobre vos · Peso actual',
          title: '¿Cuál es tu peso actual?',
          subtitle: 'Arrastrá la regla para ajustar kilos y gramos.',
        };
      case 'targetWeight':
        return {
          eyebrow: 'Opcional · Meta de peso',
          title: '¿Cuál es tu peso ideal?',
          subtitle: 'Definí una meta o saltá este paso si preferís.',
        };
      case 'quests':
        return {
          eyebrow: 'Opcional · Misiones secundarias',
          title: 'Actividades dinámicas',
          subtitle: 'Sumá misiones paralelas a tu reto de 75 días.',
        };
      case 'plan':
        return {
          eyebrow: 'Último paso · Reto principal',
          title: 'Elegí tu reto',
          subtitle:
            'Seleccioná una dificultad base o elegí Custom para armar tus propias metas.',
        };
    }
  };

  const meta = getStepMeta(currentStepId);
  const suggestedTarget = Math.max(30, Number((weight - 5).toFixed(1)));
  const effectiveTargetWeight = targetWeight ?? suggestedTarget;
  const bmiInfo = calculateAgeBasedBmi(weight, height, age);
  const weightGoalInfo = assessWeightGoal(weight, effectiveTargetWeight);
  const showAvatarImage =
    Boolean(profileAvatarUrl.trim()) &&
    profileAvatarUrl.trim() !== failedAvatarPreview;
  const showBannerImage =
    Boolean(profileBannerUrl.trim()) &&
    profileBannerUrl.trim() !== failedBannerPreview;
  const handle = getNameHandle(profileName || 'usuario');

  return (
    <div className="h-[calc(100dvh-5.75rem)] md:h-auto md:min-h-[620px] max-w-lg mx-auto flex flex-col justify-between gap-3 overflow-hidden select-none">
      {/* Top Progress + Centered iOS-style Question Header */}
      <header className="shrink-0 space-y-4 pt-1">
        <div className="flex items-center gap-3">
          <div
            className="h-1.5 flex-1 rounded-full overflow-hidden"
            style={{ backgroundColor: 'var(--progress-track)' }}
            role="progressbar"
            aria-label="Progreso del onboarding"
            aria-valuenow={step + 1}
            aria-valuemin={1}
            aria-valuemax={totalSteps}
          >
            <motion.div
              className="h-full w-full rounded-full"
              style={{
                backgroundColor: 'var(--accent-fill)',
                transformOrigin: 'left',
              }}
              initial={false}
              animate={{ scaleX: (step + 1) / totalSteps }}
              transition={
                reduceMotion
                  ? { duration: 0.01 }
                  : { duration: 0.26, ease: EASE_OUT }
              }
            />
          </div>
          <span
            className="text-xs font-semibold tabular-nums shrink-0"
            style={{ color: 'var(--text-muted)' }}
          >
            {step + 1} / {totalSteps}
          </span>
        </div>

          <motion.div
            key={currentStepId}
            initial={reduceMotion ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.14, ease: 'easeOut' }}
            className="text-center space-y-1 px-2"
          >
            <p
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--accent-text)' }}
            >
              {meta.eyebrow}
            </p>
            <h1
              className="text-2xl sm:text-3xl font-bold tracking-tight leading-tight"
              style={{ color: 'var(--text-primary)' }}
            >
              {meta.title}
            </h1>
            <p
              className="text-xs sm:text-sm leading-snug"
              style={{ color: 'var(--text-muted)' }}
            >
              {meta.subtitle}
            </p>
          </motion.div>
      </header>

      {/* Main Full-Screen Focused Stage */}
      <div className="relative flex-1 min-h-0 flex flex-col justify-center overflow-hidden">
          <motion.div
            key={currentStepId}
            custom={direction}
            variants={{
              enter: (dir: 1 | -1) =>
                reduceMotion ? { opacity: 1, x: 0 } : { opacity: 0, x: `${dir * 26}%` },
              center: { opacity: 1, x: 0 },
            }}
            initial={reduceMotion ? false : 'enter'}
            animate="center"
            transition={
              reduceMotion
                ? { duration: 0.01 }
                : { duration: 0.25, ease: EASE_OUT }
            }
            className="h-full min-h-0 flex flex-col justify-center"
          >
            {/* Substep Google Profile: Vista previa estilo Twitter + Edición de name, fotos y frase */}
            {currentStepId === 'profile' && (
              <div className="h-full min-h-0 overflow-y-auto overscroll-contain space-y-3.5 px-1 py-1">
                {/* Tarjeta de vista previa estilo Twitter */}
                <section
                  aria-label="Vista previa de tu perfil"
                  className="rounded-3xl border overflow-hidden shadow-sm"
                  style={{
                    backgroundColor: 'var(--surface-card)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => bannerFileInputRef.current?.click()}
                    className="relative block h-24 w-full overflow-hidden cursor-pointer group"
                    style={{
                      background:
                        'linear-gradient(135deg, color-mix(in srgb, var(--accent-fill) 38%, var(--surface-inset)), var(--surface-inset))',
                    }}
                    aria-label="Cambiar portada de perfil"
                  >
                    {showBannerImage && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={profileBannerUrl.trim()}
                        alt="Portada de perfil"
                        className="h-full w-full object-cover"
                        onError={() =>
                          setFailedBannerPreview(profileBannerUrl.trim())
                        }
                      />
                    )}
                    <span
                      className="absolute inset-0 flex items-center justify-center bg-black/45 transition-colors group-hover:bg-black/55"
                      aria-hidden="true"
                    >
                      <Plus className="h-6 w-6 text-white" />
                    </span>
                    <span
                      aria-hidden="true"
                      className="absolute top-2.5 right-3 z-10 rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
                      style={{
                        backgroundColor: 'rgb(0 0 0 / 0.45)',
                        color: '#ffffff',
                      }}
                    >
                      Vista previa
                    </span>
                  </button>

                  <div className="px-4 pb-4">
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="relative z-10 -mt-10 h-20 w-20 rounded-full border-4 flex items-center justify-center text-2xl font-bold uppercase cursor-pointer group shrink-0"
                        style={{
                          borderColor: 'var(--surface-card)',
                          backgroundColor: 'var(--surface-inset)',
                          color: 'var(--accent-text)',
                        }}
                        aria-label="Cambiar foto de perfil"
                      >
                        <span className="h-full w-full rounded-full overflow-hidden flex items-center justify-center">
                          {showAvatarImage ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={profileAvatarUrl.trim()}
                              alt={profileName || 'Avatar'}
                              className="h-full w-full object-cover"
                              onError={() =>
                                setFailedAvatarPreview(profileAvatarUrl.trim())
                              }
                            />
                          ) : (
                            getInitial(profileName || 'U')
                          )}
                        </span>
                        <span
                          className="absolute -bottom-0.5 -right-0.5 h-6 w-6 rounded-full border-2 flex items-center justify-center shadow-sm transition-transform group-hover:scale-105"
                          style={{
                            backgroundColor: 'var(--accent-fill)',
                            borderColor: 'var(--surface-card)',
                            color: 'var(--on-accent)',
                          }}
                          aria-hidden="true"
                        >
                          <Plus className="h-3.5 w-3.5" strokeWidth={2.75} />
                        </span>
                      </button>

                      <p
                        className={`min-w-0 flex-1 pt-2 text-xs sm:text-sm leading-snug [overflow-wrap:anywhere] ${
                          profileQuote.trim() ? '' : 'italic'
                        }`}
                        style={{
                          color: profileQuote.trim()
                            ? 'var(--text-secondary)'
                            : 'var(--text-muted)',
                        }}
                      >
                        {profileQuote.trim() || 'Tu frase motivacional...'}
                      </p>
                    </div>

                    <div className="mt-2.5 min-w-0">
                      <p
                        className="text-lg font-bold leading-tight truncate"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {profileName.trim() || 'Tu nombre'}
                      </p>
                      <p
                        className="text-xs truncate mt-0.5"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        @{handle || 'usuario'}
                      </p>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span
                        className="pv2-chip"
                        style={{ color: 'var(--accent-text)' }}
                      >
                        Nivel 1
                      </span>
                      <span
                        className="text-xs"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        75 Days Challenge
                      </span>
                    </div>
                  </div>
                </section>

                {imageUploadError && (
                  <p
                    className="px-1 text-xs font-medium"
                    style={{ color: 'var(--status-danger)' }}
                  >
                    {imageUploadError}
                  </p>
                )}

                {/* Controles editables: Name y Frase motivacional */}
                <div
                  className="rounded-2xl border p-3.5 space-y-3"
                  style={{
                    backgroundColor: 'var(--surface-card)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div className="space-y-1">
                    <label
                      htmlFor="onboarding-profile-name"
                      className="block text-xs font-semibold"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      Nombre visible
                    </label>
                    <input
                      ref={profileNameInputRef}
                      id="onboarding-profile-name"
                      type="text"
                      value={profileName}
                      onChange={(e) => {
                        setProfileName(e.target.value);
                        if (profileNameError && e.target.value.trim().length >= 2) {
                          setProfileNameError('');
                        }
                      }}
                      placeholder="Tu nombre"
                      maxLength={80}
                      aria-invalid={Boolean(profileNameError)}
                      aria-describedby={profileNameError ? 'onboarding-profile-name-error' : undefined}
                      className="w-full min-h-[42px] rounded-xl border px-3 py-2 text-sm outline-none"
                      style={{
                        backgroundColor: 'var(--surface-inset)',
                        borderColor: profileNameError
                          ? 'var(--status-danger)'
                          : 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    />
                    {profileNameError && (
                      <p
                        id="onboarding-profile-name-error"
                        role="alert"
                        className="text-xs font-medium pt-0.5"
                        style={{ color: 'var(--status-danger)' }}
                      >
                        {profileNameError}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="onboarding-profile-quote"
                        className="block text-xs font-semibold"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        Frase motivacional
                      </label>
                      <span
                        className="text-[11px] tabular-nums"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {profileQuote.length}/120
                      </span>
                    </div>
                    <textarea
                      id="onboarding-profile-quote"
                      value={profileQuote}
                      onChange={(e) => setProfileQuote(e.target.value)}
                      placeholder="Ej.: Un día a la vez."
                      maxLength={120}
                      rows={2}
                      className="w-full resize-none rounded-xl border px-3 py-2 text-sm outline-none"
                      style={{
                        backgroundColor: 'var(--surface-inset)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    />
                  </div>
                  <div className="flex justify-center pt-0.5">
                    <button
                      type="button"
                      onClick={handleSkipOptional}
                      className="min-h-[34px] px-4 rounded-full text-xs font-semibold transition-transform active:scale-95 cursor-pointer"
                      style={{
                        touchAction: 'manipulation',
                        color: 'var(--text-muted)',
                      }}
                    >
                      Omitir personalización por ahora
                    </button>
                  </div>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  aria-label="Subir foto de perfil"
                  onChange={handleAvatarFileChange}
                  className="sr-only"
                />
                <input
                  ref={bannerFileInputRef}
                  type="file"
                  accept="image/*"
                  aria-label="Subir imagen de portada"
                  onChange={handleBannerFileChange}
                  className="sr-only"
                />
              </div>
            )}

            {/* Substep Edad — Vertical numbers-only wheel */}
            {currentStepId === 'age' && (
              <div className="flex flex-col items-center justify-center gap-3 py-2">
                <VerticalWheelPicker
                  label="Edad en años"
                  value={age}
                  onChange={setAge}
                  min={12}
                  max={110}
                  unitLabel="años"
                />
                <button
                  type="button"
                  onClick={handleSkipPhysicalData}
                  className="min-h-[36px] px-4 rounded-full text-xs font-semibold transition-transform active:scale-95 cursor-pointer shrink-0"
                  style={{
                    touchAction: 'manipulation',
                    color: 'var(--text-muted)',
                  }}
                >
                  Omitir datos físicos por ahora
                </button>
              </div>
            )}

            {/* Substep Altura — Horizontal iOS ruler */}
            {currentStepId === 'height' && (
              <div className="flex flex-col items-center justify-center gap-3 px-1">
                <div
                  className="w-full rounded-3xl border px-4 py-7"
                  style={{
                    backgroundColor: 'var(--surface-card)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <RulerPicker
                    label="Altura en centímetros"
                    value={height}
                    onChange={setHeight}
                    min={120}
                    max={225}
                    step={1}
                    unit="cm"
                    majorEvery={10}
                    midEvery={5}
                    tickSpacing={12}
                    formatValue={(v) => String(Math.round(v))}
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSkipPhysicalData}
                  className="min-h-[36px] px-4 rounded-full text-xs font-semibold transition-transform active:scale-95 cursor-pointer shrink-0"
                  style={{
                    touchAction: 'manipulation',
                    color: 'var(--text-muted)',
                  }}
                >
                  Omitir datos físicos por ahora
                </button>
              </div>
            )}

            {/* Substep Peso actual + Categorías de IMC según edad */}
            {currentStepId === 'weight' && (
              <div className="flex flex-col items-center justify-center gap-3 px-1">
                <div
                  className="w-full rounded-3xl border px-4 py-6"
                  style={{
                    backgroundColor: 'var(--surface-card)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <RulerPicker
                    label="Peso actual en kilogramos"
                    value={weight}
                    onChange={setWeight}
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

                {/* Age-based BMI card (only on current weight) */}
                <section
                  aria-live="polite"
                  className="w-full rounded-2xl border px-4 py-3 space-y-2.5"
                  style={{
                    backgroundColor: 'var(--surface-card)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p
                        className="text-xs font-semibold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        IMC estimado
                      </p>
                      <p
                        className="text-[11px]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Referencia {bmiInfo.ageGroupLabel} · {height} cm
                      </p>
                    </div>

                    <div
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold tabular-nums border whitespace-nowrap shrink-0"
                      style={{
                        backgroundColor: `color-mix(in srgb, ${bmiInfo.colorVar} 14%, transparent)`,
                        borderColor: `color-mix(in srgb, ${bmiInfo.colorVar} 38%, transparent)`,
                        color: bmiInfo.colorVar,
                      }}
                    >
                      <span>{bmiInfo.bmi.toFixed(1)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{bmiInfo.label}</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
                    {BMI_SEGMENTS.map((seg) => {
                      const isActive = seg.id === bmiInfo.categoryId;
                      return (
                        <div key={seg.id} className="space-y-1">
                          <div
                            className="h-1.5 rounded-full transition-opacity duration-150"
                            style={{
                              backgroundColor: seg.colorVar,
                              opacity: isActive ? 1 : 0.22,
                            }}
                          />
                          <p
                            className="text-[10px] text-center font-medium truncate"
                            style={{
                              color: isActive
                                ? 'var(--text-primary)'
                                : 'var(--text-muted)',
                              fontWeight: isActive ? 700 : 500,
                            }}
                          >
                            {seg.label}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </section>

                <button
                  type="button"
                  onClick={handleSkipPhysicalData}
                  className="min-h-[36px] px-4 rounded-full text-xs font-semibold transition-transform active:scale-95 cursor-pointer shrink-0"
                  style={{
                    touchAction: 'manipulation',
                    color: 'var(--text-muted)',
                  }}
                >
                  Omitir datos físicos por ahora
                </button>
              </div>
            )}

            {/* Substep Peso ideal (Opcional) — comparativa estilo Bitepal */}
            {currentStepId === 'targetWeight' && (
              <div className="h-full min-h-0 overflow-y-auto overscroll-contain flex flex-col items-center justify-center gap-3 px-1 py-1">
                <div
                  className="w-full rounded-3xl border px-4 py-5"
                  style={{
                    backgroundColor: 'var(--surface-card)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <RulerPicker
                    label="Peso ideal en kilogramos"
                    value={effectiveTargetWeight}
                    onChange={(val) => setTargetWeight(val)}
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

                {/* Comparativa peso actual vs peso buscado + nivel de meta */}
                <section
                  aria-live="polite"
                  className="w-full rounded-2xl border px-4 py-3 space-y-2.5"
                  style={{
                    backgroundColor: 'var(--surface-card)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-semibold tabular-nums">
                        <span style={{ color: 'var(--text-muted)' }}>
                          {weightGoalInfo.currentWeight.toFixed(1)} kg
                        </span>
                        <ArrowRight
                          className="w-3.5 h-3.5 shrink-0"
                          style={{ color: 'var(--text-muted)' }}
                          aria-hidden="true"
                        />
                        <span style={{ color: 'var(--text-primary)' }}>
                          {weightGoalInfo.targetWeight.toFixed(1)} kg
                        </span>
                      </div>
                      <p
                        className="text-sm font-bold tracking-tight tabular-nums mt-0.5"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {weightGoalInfo.headline}
                        {weightGoalInfo.direction !== 'maintain' && (
                          <>
                            {' '}
                            <span
                              className="ml-1 text-xs font-medium"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              ({weightGoalInfo.percentChange.toFixed(1)}%)
                            </span>
                          </>
                        )}
                      </p>
                    </div>

                    <div
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold tabular-nums border whitespace-nowrap shrink-0"
                      style={{
                        backgroundColor: `color-mix(in srgb, ${weightGoalInfo.colorVar} 14%, transparent)`,
                        borderColor: `color-mix(in srgb, ${weightGoalInfo.colorVar} 38%, transparent)`,
                        color: weightGoalInfo.colorVar,
                      }}
                    >
                      {weightGoalInfo.direction !== 'maintain' && (
                        <>
                          <span>
                            {weightGoalInfo.deltaKg > 0 ? '+' : ''}
                            {weightGoalInfo.deltaKg.toFixed(1)} kg
                          </span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span>{weightGoalInfo.label}</span>
                    </div>
                  </div>

                  <p
                    className="text-[11px] leading-snug"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {weightGoalInfo.message}
                  </p>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" aria-hidden="true">
                    {WEIGHT_GOAL_SEGMENTS.map((seg, idx) => {
                      const segLevel = idx + 1;
                      const isReached =
                        weightGoalInfo.levelIndex > 0 &&
                        segLevel <= weightGoalInfo.levelIndex;
                      const isCurrent = seg.id === weightGoalInfo.levelId;
                      return (
                        <div key={seg.id} className="space-y-1">
                          <div
                            className="h-1.5 rounded-full transition-opacity duration-150"
                            style={{
                              backgroundColor: isReached
                                ? weightGoalInfo.colorVar
                                : seg.colorVar,
                              opacity: isReached ? 1 : 0.2,
                            }}
                          />
                          <p
                            className="text-[11px] text-center"
                            style={{
                              color: isCurrent
                                ? 'var(--text-primary)'
                                : 'var(--text-muted)',
                              fontWeight: isCurrent ? 700 : 500,
                            }}
                          >
                            {seg.label}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </section>

                <button
                  type="button"
                  onClick={handleSkipOptional}
                  className="min-h-[36px] px-4 rounded-full text-xs font-semibold transition-transform active:scale-95 cursor-pointer shrink-0"
                  style={{
                    touchAction: 'manipulation',
                    color: 'var(--text-muted)',
                  }}
                >
                  Prefiero no definir una meta por ahora
                </button>
              </div>
            )}

            {/* Step Actividades dinámicas */}
            {currentStepId === 'quests' && (
              <div className="h-full min-h-0 overflow-y-auto overscroll-contain space-y-2.5 pr-0.5 py-1">
                {/* Opción para crear misión secundaria propia con IA */}
                <button
                  type="button"
                  onClick={() => setIsAiSideQuestSheetOpen(true)}
                  className="w-full p-3.5 text-left rounded-2xl border border-dashed transition-transform active:scale-[0.985] cursor-pointer flex items-center justify-between gap-3"
                  style={{
                    touchAction: 'manipulation',
                    backgroundColor: 'var(--surface-card)',
                    borderColor: 'var(--border-control)',
                  }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-9 h-9 rounded-xl border flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: 'var(--surface-inset)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--accent-text)',
                      }}
                    >
                      <Sparkles size={16} />
                    </span>
                    <div className="min-w-0">
                      <h3
                        className="font-semibold text-sm leading-snug"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        Crear misión secundaria con IA
                      </h3>
                      <p
                        className="text-xs mt-0.5 truncate"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Diseñá tu propia misión paralela · Consume 1 uso de IA (máx. 2 activas en Básico)
                      </p>
                    </div>
                  </div>
                  <ChevronRight size={16} className="shrink-0" style={{ color: 'var(--text-muted)' }} />
                </button>

                {/* Misiones personalizadas diseñadas con IA en este onboarding */}
                {pendingCustomQuests.map((quest, qIdx) => (
                  <div
                    key={`${quest.title}-${qIdx}`}
                    className="w-full p-3.5 rounded-2xl border flex items-center justify-between gap-2"
                    style={{
                      backgroundColor: 'var(--surface-raised)',
                      borderColor: 'var(--accent-fill)',
                    }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h3
                          className="font-semibold text-sm truncate"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {quest.title}
                        </h3>
                        <span
                          className="text-[11px] font-medium px-2 py-0.5 rounded-md shrink-0"
                          style={{
                            backgroundColor: 'var(--surface-inset)',
                            color: 'var(--accent-text)',
                          }}
                        >
                          IA · {quest.difficulty}
                        </span>
                      </div>
                      <p
                        className="text-xs mt-0.5 flex items-center gap-1.5"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <span>{pluralize(quest.durationDays, 'día', 'días')}</span>
                        <span aria-hidden="true">·</span>
                        <span>{pluralize(quest.tasks.length, 'tarea', 'tareas')}</span>
                      </p>
                    </div>

                    <button
                      type="button"
                      aria-label={`Quitar ${quest.title}`}
                      onClick={() =>
                        setPendingCustomQuests((prev) => prev.filter((_, idx) => idx !== qIdx))
                      }
                      className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 cursor-pointer"
                      style={{ color: 'var(--status-danger)' }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}

                {fetchQuestsStatus === 'loading' ? (
                  Array.from({ length: 4 }).map((_, i) => (
                    <div
                      key={i}
                      className="p-3.5 rounded-2xl border animate-pulse"
                      style={{
                        backgroundColor: 'var(--surface-card)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <div className="flex justify-between items-center">
                        <div className="pv2-skeleton h-4 w-2/3" />
                        <div className="pv2-skeleton h-4 w-16" />
                      </div>
                      <div className="pv2-skeleton h-3 w-1/3 mt-2" />
                    </div>
                  ))
                ) : availableQuests.length > 0 ? (
                  availableQuests.map((quest) => {
                    const isSelected = selectedQuests.includes(quest.id);
                    const taskCount = quest.tasks?.length ?? 0;
                    return (
                      <div
                        key={quest.id}
                        className="w-full p-3.5 text-left rounded-2xl border transition-colors flex items-center justify-between gap-2"
                        style={{
                          touchAction: 'manipulation',
                          backgroundColor: isSelected
                            ? 'var(--surface-raised)'
                            : 'var(--surface-card)',
                          borderColor: isSelected
                            ? 'var(--accent-fill)'
                            : 'var(--border-subtle)',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => setPreviewQuest(quest)}
                          className="min-w-0 flex-1 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-lg"
                        >
                          <div className="flex items-center gap-2">
                            <h3
                              className="font-semibold text-sm truncate"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {quest.title}
                            </h3>
                            <span
                              className="text-[11px] font-medium px-2 py-0.5 rounded-md shrink-0"
                              style={{
                                backgroundColor: 'var(--surface-inset)',
                                color: 'var(--text-muted)',
                              }}
                            >
                              {quest.difficulty === 'Easy'
                                ? 'Fácil'
                                : quest.difficulty === 'Hard'
                                  ? 'Difícil'
                                  : quest.difficulty === 'Medium'
                                    ? 'Media'
                                    : quest.difficulty}
                            </span>
                          </div>
                          <p
                            className="text-xs mt-0.5 flex items-center gap-1.5"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            <span>{pluralize(quest.durationDays, 'día', 'días')}</span>
                            {taskCount > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{pluralize(taskCount, 'tarea', 'tareas')}</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span
                              className="font-medium"
                              style={{ color: 'var(--accent-text)' }}
                            >
                              Ver detalle
                            </span>
                          </p>
                        </button>

                        <button
                          type="button"
                          aria-label={
                            isSelected
                              ? `Quitar ${quest.title}`
                              : `Seleccionar ${quest.title}`
                          }
                          aria-pressed={isSelected}
                          onClick={() => toggleQuestSelection(quest.id)}
                          className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-transform active:scale-90 cursor-pointer"
                          style={{ touchAction: 'manipulation' }}
                        >
                          <span
                            className="w-6 h-6 rounded-full flex items-center justify-center border transition-colors"
                            style={{
                              backgroundColor: isSelected
                                ? 'var(--accent-fill)'
                                : 'transparent',
                              borderColor: isSelected
                                ? 'var(--accent-fill)'
                                : 'var(--border-control)',
                              color: 'var(--on-accent)',
                            }}
                          >
                            {isSelected && <Check size={14} strokeWidth={3} />}
                          </span>
                        </button>
                      </div>
                    );
                  })
                ) : (
                  <div
                    className="rounded-2xl border p-4 sm:p-6 text-center"
                    style={{
                      backgroundColor: 'var(--surface-card)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <p
                      className="text-sm font-medium"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      No hay actividades disponibles en este momento.
                    </p>
                    <p
                      className="text-xs mt-1"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      Podés continuar al siguiente paso y elegir tu plan.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Step Elegí tu desafío */}
            {currentStepId === 'plan' && (
              <div className="h-full min-h-0 flex flex-col justify-center gap-3">
                <div
                  className="grid grid-cols-4 gap-1 p-1 rounded-2xl border shrink-0 relative"
                  style={{
                    backgroundColor: 'var(--surface-card)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  {PLANS.map((plan) => {
                    const isSelected = difficulty === plan.difficulty;
                    return (
                      <button
                        key={plan.difficulty}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => handleSelectDifficulty(plan.difficulty)}
                        className="relative min-h-[44px] px-1.5 rounded-xl text-xs font-semibold transition-transform active:scale-95 cursor-pointer truncate z-10"
                        style={{
                          touchAction: 'manipulation',
                          color: isSelected
                            ? 'var(--on-accent)'
                            : 'var(--text-muted)',
                        }}
                      >
                        {isSelected && (
                          <motion.span
                            layoutId="onboarding-plan-pill"
                            transition={
                              reduceMotion
                                ? { duration: 0.01 }
                                : { duration: 0.22, ease: EASE_OUT }
                            }
                            className="absolute inset-0 rounded-xl -z-10"
                            style={{ backgroundColor: 'var(--accent-fill)' }}
                          />
                        )}
                        {plan.difficulty}
                      </button>
                    );
                  })}
                </div>

                <div className="relative overflow-hidden min-h-0">
                    <motion.section
                      key={difficulty}
                      custom={planDirection}
                      variants={{
                        enter: (dir: 1 | -1) =>
                          reduceMotion
                            ? { opacity: 1, x: 0 }
                            : { opacity: 0, x: dir * 20 },
                        center: { opacity: 1, x: 0 },
                      }}
                      initial={reduceMotion ? false : 'enter'}
                      animate="center"
                      transition={
                        reduceMotion
                          ? { duration: 0.01 }
                          : { duration: 0.18, ease: EASE_OUT }
                      }
                      className="rounded-2xl border p-4 space-y-3 max-h-full overflow-y-auto overscroll-contain"
                      style={{
                        backgroundColor: 'var(--surface-card)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h2
                            className="font-bold text-lg leading-tight"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {activePlan.title}
                          </h2>
                          <p
                            className="text-xs mt-1 leading-relaxed"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {activePlan.description}
                          </p>
                        </div>
                        <span
                          className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full shrink-0 border"
                          style={{
                            backgroundColor: 'var(--surface-inset)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          <Calendar className="w-3 h-3" />
                          75 días
                        </span>
                      </div>

                      <div className="space-y-2 pt-1">
                        <div className="flex items-center justify-between">
                          <p
                            className="text-[11px] font-bold uppercase tracking-wider"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {difficulty === 'Custom' && hasCustomTasks
                              ? `Tus tareas (${validCustomTasks.length})`
                              : 'Tareas Diarias'}
                          </p>
                          {difficulty === 'Custom' && hasCustomTasks && (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setIsAiPlanSheetOpen(true)}
                                className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg border transition-transform active:scale-95 cursor-pointer"
                                style={{
                                  touchAction: 'manipulation',
                                  backgroundColor: 'var(--surface-inset)',
                                  borderColor: 'var(--border-subtle)',
                                  color: 'var(--accent-text)',
                                }}
                              >
                                <Sparkles size={12} />
                                Editar con IA
                              </button>
                              <button
                                type="button"
                                onClick={openCustomEditor}
                                className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg border transition-transform active:scale-95 cursor-pointer"
                                style={{
                                  touchAction: 'manipulation',
                                  backgroundColor: 'var(--surface-inset)',
                                  borderColor: 'var(--border-subtle)',
                                  color: 'var(--accent-text)',
                                }}
                              >
                                <Pencil size={12} />
                                Editar tareas
                              </button>
                            </div>
                          )}
                        </div>

                        <ul className="space-y-2">
                          {activePlanTasks.map((task, i) => (
                            <li
                              key={i}
                              className="flex items-center gap-2.5 text-xs font-medium"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              <span className="shrink-0">{task.icon}</span>
                              <span className="leading-snug truncate">
                                {task.label}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </motion.section>
                </div>
              </div>
            )}
          </motion.div>
      </div>

      {/* Pinned Bottom Action Bar */}
      <footer className="shrink-0 flex items-center justify-between gap-3 pt-1 pb-[env(safe-area-inset-bottom,0px)]">
        {step > 0 ? (
          <button
            type="button"
            onClick={() => goToStep(step - 1)}
            className="min-h-[48px] px-4 rounded-2xl font-semibold text-sm flex items-center gap-1 border transition-transform active:scale-95 cursor-pointer"
            style={{
              touchAction: 'manipulation',
              backgroundColor: 'var(--surface-card)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <ChevronLeft size={18} />
            Anterior
          </button>
        ) : null}

        {currentStepId === 'quests' &&
        selectedQuests.length === 0 &&
        pendingCustomQuests.length === 0 ? (
          <button
            type="button"
            onClick={handleSkipOptional}
            className="flex-1 min-h-[48px] px-6 rounded-2xl font-semibold text-sm flex items-center justify-center gap-2 transition-transform active:scale-[0.98] cursor-pointer"
            style={{
              touchAction: 'manipulation',
              backgroundColor: 'var(--accent-fill)',
              color: 'var(--on-accent)',
            }}
          >
            Saltar
            <SkipForward size={18} />
          </button>
        ) : currentStepId === 'plan' &&
          difficulty === 'Custom' &&
          !hasCustomTasks ? (
          <button
            type="button"
            onClick={() => setIsCustomModeSheetOpen(true)}
            className="flex-1 min-h-[48px] px-6 rounded-2xl font-semibold text-sm flex items-center justify-center gap-2 transition-transform active:scale-[0.98] cursor-pointer"
            style={{
              touchAction: 'manipulation',
              backgroundColor: 'var(--accent-fill)',
              color: 'var(--on-accent)',
            }}
          >
            <Sparkles size={16} />
            Configurar plan Custom
          </button>
        ) : (
          <button
            type="button"
            onClick={handleNext}
            disabled={isChallengeLoading}
            className={`flex-1 min-h-[48px] px-6 rounded-2xl font-semibold text-sm flex items-center justify-center gap-2 transition-transform ${
              !isChallengeLoading
                ? 'active:scale-[0.98] cursor-pointer'
                : 'opacity-50 cursor-not-allowed'
            }`}
            style={{
              touchAction: 'manipulation',
              backgroundColor: 'var(--accent-fill)',
              color: 'var(--on-accent)',
            }}
          >
            {isChallengeLoading ? (
              <>
                Creando tu desafío <span className="pv2-skeleton w-4 h-4" />
              </>
            ) : (
              <>
                {currentStepId === 'plan' ? 'Comenzar Desafío' : 'Siguiente'}
                <ChevronRight size={18} />
              </>
            )}
          </button>
        )}
      </footer>
      <QuestPreviewSheet
        quest={previewQuest}
        isSelected={
          previewQuest ? selectedQuests.includes(previewQuest.id) : false
        }
        onToggleSelect={toggleQuestSelection}
        onClose={() => setPreviewQuest(null)}
      />

      <CustomPlanModeSheet
        isOpen={isCustomModeSheetOpen}
        onSelectAi={() => {
          setIsCustomModeSheetOpen(false);
          setIsAiPlanSheetOpen(true);
        }}
        onSelectManual={() => {
          setIsCustomModeSheetOpen(false);
          openCustomEditor();
        }}
        onClose={() => setIsCustomModeSheetOpen(false)}
      />

      <CustomTaskEditorSheet
        isOpen={isCustomEditorOpen}
        tasks={customTasks}
        onChange={setCustomTasks}
        breakStreakOnPeriodFail={breakStreakOnPeriodFail}
        onChangeBreakStreak={setBreakStreakOnPeriodFail}
        onClose={() => {
          setCustomTasks((prev) => prev.filter((t) => t.title.trim() !== ''));
          setIsCustomEditorOpen(false);
        }}
      />

      <AICustomPlanSheet
        isOpen={isAiPlanSheetOpen}
        initialTasks={customTasks}
        userContext={onboardingAiUserContext}
        saveButtonLabel="Guardar todo y comenzar plan"
        isSaving={isChallengeLoading}
        onApplyPlan={async (tasks, createdSideQuests = []) => {
          setCustomTasks(tasks);
          await persistAndCompleteOnboarding('Custom', tasks, createdSideQuests);
        }}
        onEditManually={(tasks, createdSideQuests = []) => {
          setCustomTasks(tasks);
          if (createdSideQuests.length > 0) {
            setPendingCustomQuests((prev) => {
              const seen = new Set(prev.map((q) => q.title.trim().toLowerCase()));
              const next = [...prev];
              for (const q of createdSideQuests) {
                const key = q.title.trim().toLowerCase();
                if (key && !seen.has(key)) {
                  seen.add(key);
                  next.push(q);
                }
              }
              return next;
            });
          }
          setIsAiPlanSheetOpen(false);
          setIsCustomEditorOpen(true);
        }}
        onClose={() => setIsAiPlanSheetOpen(false)}
      />

      <AISideQuestSheet
        isOpen={isAiSideQuestSheetOpen}
        userContext={onboardingAiUserContext}
        saveButtonLabel="Sumar misión al onboarding"
        onApplyQuest={(quest) => {
          setPendingCustomQuests((prev) => [...prev, quest]);
          setIsAiSideQuestSheetOpen(false);
        }}
        onClose={() => setIsAiSideQuestSheetOpen(false)}
      />

      <ImageCropperModal
        open={Boolean(cropSrc)}
        src={cropSrc}
        mode={cropMode}
        onCancel={() => {
          setCropSrc(null);
        }}
        onApply={(croppedDataUrl) => {
          setImageUploadError('');
          if (cropMode === 'banner') {
            setFailedBannerPreview(null);
            setProfileBannerUrl(croppedDataUrl);
          } else {
            setFailedAvatarPreview(null);
            setProfileAvatarUrl(croppedDataUrl);
          }
          setCropSrc(null);
        }}
      />
    </div>
  );
}
