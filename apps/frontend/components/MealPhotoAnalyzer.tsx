'use client';

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Camera,
  Loader2,
  Mic,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useReducedMotion } from 'motion/react';
import { aiService, AiMealItem, blobToBase64 } from '@/lib/api/ai';
import type { Ingredient } from '@/lib/api/health';
import {
  captureVideoFrameForAI,
  CompressedAiImage,
  compressImageForAI,
} from '@/lib/utils/image';
import {
  attachBaseDensity,
  computeMealTotals,
  scaleMealItemByGrams,
  updateMealItemNutrient,
} from '@/lib/utils/mealMath';
import { useVoiceRecorder } from '@/hooks/useVoiceRecorder';
import { useHealthStore } from '@/store/useHealthStore';
import { AutoGrowTextarea } from './nutrition/scanner/AutoGrowTextarea';
import { MealScannerCamera } from './nutrition/scanner/MealScannerCamera';
import { MealScannerAnalyzing } from './nutrition/scanner/MealScannerAnalyzing';
import { MealScannerTraySheet } from './nutrition/scanner/MealScannerTraySheet';
import { MealScannerPreparing } from './nutrition/scanner/MealScannerPreparing';
import { MealScannerConfirmation } from './nutrition/scanner/MealScannerConfirmation';
import { MealScannerEditorSheet } from './nutrition/scanner/MealScannerEditorSheet';
import type {
  AnalyzerStage,
  ConfirmMealPayload,
  DailyProgressSnapshot,
  MealTypeOption,
  ScannedMealItem,
} from './nutrition/scanner/types';

export type { AnalyzerStage, MealTypeOption };

interface MealPhotoAnalyzerProps {
  mealType: MealTypeOption;
  mealTime?: string;
  onMealTypeChange: (mealType: MealTypeOption) => void;
  onMealTimeChange?: (time: string) => void;
  dailyProgress?: DailyProgressSnapshot;
  onStageChange?: (stage: AnalyzerStage, meta?: { isFullscreen: boolean }) => void;
  onClose?: () => void;
  onOpenCustomMeals?: () => void;
  onOpenManualMeal?: () => void;
  onConfirmMeal: (meal: ConfirmMealPayload) => Promise<string | void> | void;
}

export default function MealPhotoAnalyzer({
  mealType,
  mealTime = '12:00',
  onMealTypeChange,
  onMealTimeChange,
  dailyProgress,
  onStageChange,
  onClose,
  onOpenCustomMeals,
  onOpenManualMeal,
  onConfirmMeal,
}: MealPhotoAnalyzerProps) {
  const [stage, setStageInternal] = useState<AnalyzerStage>('CAMERA');
  const reduceMotion = useReducedMotion();

  // Camera state
  const [cameraStatus, setCameraStatus] = useState<'starting' | 'ready' | 'fallback'>(
    'starting'
  );
  const [flashOn, setFlashOn] = useState(false);
  const [flashSupported, setFlashSupported] = useState(false);
  const [capturedImage, setCapturedImage] = useState<CompressedAiImage | null>(null);
  const [textDescription, setTextDescription] = useState('');
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [isAppendMode, setIsAppendMode] = useState(false);

  // Persistence state (PREPARING -> CONFIRMED)
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedMealId, setSavedMealId] = useState<string | null>(null);

  // Meal draft state
  const [dishName, setDishName] = useState('');
  const [coachComment, setCoachComment] = useState('');
  const [items, setItems] = useState<ScannedMealItem[]>([]);
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const [editorReturnStage, setEditorReturnStage] = useState<'TRAY' | 'CONFIRMED'>('TRAY');

  // AI Correction Bar state
  const [correctionText, setCorrectionText] = useState('');
  const [isApplyingCorrection, setIsApplyingCorrection] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const voiceTargetRef = useRef<'text' | 'correction'>('text');
  const localItemSeqRef = useRef(0);

  const baseId = useId();
  const { systemIngredients, fetchCatalogIfNeeded } = useHealthStore();
  const recorder = useVoiceRecorder();

  const isFullscreenStage =
    stage === 'CAMERA' ||
    stage === 'TRAY' ||
    stage === 'PREPARING' ||
    stage === 'CONFIRMED' ||
    (stage === 'ANALYZING' && Boolean(capturedImage));

  const setStage = useCallback((next: AnalyzerStage) => {
    setStageInternal(next);
  }, []);

  useEffect(() => {
    onStageChange?.(stage, { isFullscreen: isFullscreenStage });
  }, [stage, isFullscreenStage, onStageChange]);

  useEffect(() => {
    void fetchCatalogIfNeeded();
  }, [fetchCatalogIfNeeded]);

  const stopCameraTracks = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const stopCameraStream = useCallback(() => {
    stopCameraTracks();
    setFlashOn(false);
    setFlashSupported(false);
  }, [stopCameraTracks]);

  const handleToggleFlash = useCallback(async () => {
    const videoTrack = streamRef.current?.getVideoTracks()[0];
    if (!videoTrack || !flashSupported) {
      toast('El flash no está disponible en este dispositivo');
      return;
    }
    const next = !flashOn;
    try {
      await videoTrack.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setFlashOn(next);
    } catch {
      toast.error('No se pudo activar el flash.');
    }
  }, [flashOn, flashSupported]);

  // Keep live camera stream active across CAMERA and TRAY stages
  const keepCameraAlive = stage === 'CAMERA' || stage === 'TRAY';

  useEffect(() => {
    if (!keepCameraAlive) {
      stopCameraTracks();
      return;
    }

    if (streamRef.current) {
      if (videoRef.current && videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
        void videoRef.current.play().catch(() => {});
      }
      return;
    }

    let cancelled = false;

    async function initCamera() {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        if (!cancelled) setCameraStatus('fallback');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        const videoTrack = stream.getVideoTracks()[0];
        const caps =
          typeof videoTrack?.getCapabilities === 'function'
            ? (videoTrack.getCapabilities() as MediaTrackCapabilities & { torch?: boolean })
            : undefined;
        setFlashSupported(Boolean(caps?.torch));
        setFlashOn(false);

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        if (!cancelled) {
          setCameraStatus('ready');
        }
      } catch {
        stopCameraTracks();
        if (!cancelled) {
          setCameraStatus('fallback');
        }
      }
    }

    void initCamera();

    return () => {
      cancelled = true;
    };
  }, [keepCameraAlive, stopCameraTracks]);

  const effectiveFlashOn = keepCameraAlive && flashOn;
  const effectiveFlashSupported = keepCameraAlive && flashSupported;

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      stopCameraStream();
    };
  }, [stopCameraStream]);

  // Advance PREPARING -> CONFIRMED after brief checkmark hold
  useEffect(() => {
    if (stage !== 'PREPARING' || saveStatus !== 'saved') return;
    const delayMs = reduceMotion ? 260 : 650;
    const timer = window.setTimeout(() => {
      setStage('CONFIRMED');
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [stage, saveStatus, reduceMotion, setStage]);

  const thumbnailUrl = capturedImage?.thumbnailUrl ?? capturedImage?.previewUrl ?? null;
  const totals = useMemo(() => computeMealTotals(items, 1), [items]);

  const persistMeal = useCallback(
    async (payload: ConfirmMealPayload) => {
      setSaveStatus('saving');
      setSaveError(null);
      try {
        const resultId = await onConfirmMeal(payload);
        if (typeof resultId === 'string' && resultId) {
          setSavedMealId(resultId);
        }
        setSaveStatus('saved');
        return true;
      } catch (err: any) {
        setSaveStatus('error');
        setSaveError(err?.message || 'No se pudo guardar la comida. Intentá de nuevo.');
        return false;
      }
    },
    [onConfirmMeal]
  );

  const runAnalysis = useCallback(
    async (params: {
      image?: CompressedAiImage | null;
      description?: string;
      returnStageOnFail: 'CAMERA' | 'TEXT_INPUT';
      append: boolean;
    }) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setAnalysisError(null);
      setSaveStatus('idle');
      setSaveError(null);
      if (!params.append) {
        setSavedMealId(null);
      }
      setStage('ANALYZING');

      try {
        const response = await aiService.analyzeMeal(
          {
            imageBase64: params.image?.base64,
            imageMimeType: params.image?.mimeType,
            textDescription: params.description?.trim() || undefined,
            mealTypeHint: mealType,
          },
          controller.signal
        );

        if (!response.isFood || response.items.length === 0) {
          const msg =
            response.rejectionReason ||
            'No pudimos detectar comida clara. Probá otra foto o describila con el teclado.';
          setAnalysisError(msg);
          setStage(params.returnStageOnFail);
          return;
        }

        const itemPhoto = params.image?.thumbnailUrl ?? params.image?.previewUrl;
        const detectedItems: ScannedMealItem[] = response.items.map((raw) => {
          localItemSeqRef.current += 1;
          return {
            ...attachBaseDensity(raw),
            id: params.append
              ? `scan-${localItemSeqRef.current}-${raw.id}`
              : raw.id,
            ...(itemPhoto ? { photoUrl: itemPhoto } : {}),
          };
        });

        const resolvedName =
          response.dishName.replace(/\s+/g, ' ').trim() ||
          detectedItems
            .map((i) => i.name)
            .slice(0, 2)
            .join(' con ') ||
          'Comida';

        if (params.append) {
          setItems((prev) => [...prev, ...detectedItems]);
          setDishName((prev) =>
            prev.trim() ? `${prev.trim()} + ${resolvedName}`.slice(0, 120) : resolvedName
          );
          setIsAppendMode(false);
        } else {
          setDishName(resolvedName);
          setItems(detectedItems);
          if (response.suggestedMealType) {
            onMealTypeChange(response.suggestedMealType);
          }
        }

        if (response.coachComment?.trim()) {
          setCoachComment(response.coachComment.trim());
        } else if (!params.append) {
          setCoachComment('¡Buena suma para tu día! Todo listo para registrar.');
        }

        setExpandedItemId(null);
        setStage('TRAY');
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        const message =
          err?.message || 'No pudimos analizar tu comida. Intentá de nuevo.';
        setAnalysisError(message);
        setStage(params.returnStageOnFail);
      }
    },
    [mealType, onMealTypeChange, setStage]
  );

  const handleFilePicked = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) {
      input.value = '';
      return;
    }

    try {
      setAnalysisError(null);
      const compressed = await compressImageForAI(file);
      setCapturedImage(compressed);
      await runAnalysis({
        image: compressed,
        returnStageOnFail: 'CAMERA',
        append: isAppendMode,
      });
    } catch (err: any) {
      toast.error(err?.message || 'No se pudo procesar la foto.');
    } finally {
      input.value = '';
    }
  };

  const handleShutterPress = () => {
    if (cameraStatus === 'ready' && videoRef.current && videoRef.current.videoWidth > 0) {
      try {
        const frame = captureVideoFrameForAI(videoRef.current);
        setCapturedImage(frame);
        void runAnalysis({
          image: frame,
          returnStageOnFail: 'CAMERA',
          append: isAppendMode,
        });
        return;
      } catch {
        // Fallback to native file input
      }
    }
    cameraInputRef.current?.click();
  };

  const handleTextAnalyze = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textDescription.trim()) {
      toast.error('Escribí qué comiste o tomaste.');
      return;
    }
    if (!isAppendMode) {
      setCapturedImage(null);
    }
    void runAnalysis({
      description: textDescription,
      returnStageOnFail: 'TEXT_INPUT',
      append: isAppendMode,
    });
  };

  const handleApplyAiCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    const prompt = correctionText.trim();
    if (!prompt || isApplyingCorrection) return;

    setIsApplyingCorrection(true);
    try {
      const currentItemsPayload: AiMealItem[] = items.map((item) => ({
        id: item.id,
        name: item.name,
        servingLabel: item.servingLabel,
        estimatedGrams: item.estimatedGrams,
        calories: item.calories,
        proteinG: item.proteinG,
        carbG: item.carbG,
        fatG: item.fatG,
        fiberG: item.fiberG ?? 0,
        sugarG: item.sugarG ?? 0,
      }));

      const updated = await aiService.analyzeMeal({
        imageBase64: capturedImage?.base64,
        imageMimeType: capturedImage?.mimeType,
        correctionPrompt: prompt,
        currentDishName: dishName,
        currentItems: currentItemsPayload,
        mealTypeHint: mealType,
      });

      if (!updated.isFood || updated.items.length === 0) {
        toast.error(updated.rejectionReason || 'No pudimos aplicar ese ajuste.');
        return;
      }

      setDishName(updated.dishName || dishName);
      setItems(updated.items.map(attachBaseDensity));
      if (updated.coachComment?.trim()) {
        setCoachComment(updated.coachComment.trim());
      }
      setCorrectionText('');
      toast.success('Actualizado');
    } catch (err: any) {
      toast.error(err?.message || 'No se pudo recalcular con IA.');
    } finally {
      setIsApplyingCorrection(false);
    }
  };

  const handleToggleVoice = async (target: 'text' | 'correction') => {
    if (recorder.status === 'recording') {
      const res = await recorder.stopRecording();
      if (res.kind !== 'success') return;
      recorder.setTranscribing(true);
      try {
        const audioBase64 = await blobToBase64(res.blob);
        const tr = await aiService.transcribeAudio({
          audioBase64,
          mimeType: res.mimeType,
        });
        if (tr.hasSpeech && tr.transcript.trim()) {
          if (voiceTargetRef.current === 'text') {
            setTextDescription((prev) =>
              prev.trim() ? `${prev.trim()}\n${tr.transcript.trim()}` : tr.transcript.trim()
            );
          } else {
            setCorrectionText((prev) =>
              prev.trim() ? `${prev.trim()} ${tr.transcript.trim()}` : tr.transcript.trim()
            );
          }
        } else {
          toast('No se escuchó voz clara.');
        }
      } catch {
        toast.error('No pudimos transcribir el audio.');
      } finally {
        recorder.setTranscribing(false);
      }
      return;
    }

    voiceTargetRef.current = target;
    await recorder.startRecording();
  };

  const handleItemGramsChange = (id: string, rawValue: string) => {
    const cleaned = rawValue === '' ? 0 : Number(rawValue);
    if (!Number.isFinite(cleaned)) return;
    setItems((prev) =>
      prev.map((item) => (item.id === id ? scaleMealItemByGrams(item, cleaned) : item))
    );
  };

  const handleItemFieldChange = (
    id: string,
    field: 'name' | 'calories' | 'proteinG' | 'carbG' | 'fatG' | 'fiberG' | 'sugarG',
    rawValue: string
  ) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        if (field === 'name') {
          return { ...item, name: rawValue.slice(0, 120) };
        }
        return updateMealItemNutrient(item, field, Number(rawValue) || 0);
      })
    );
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
    if (expandedItemId === id) setExpandedItemId(null);
  };

  const handleAddManualItem = (draft: {
    name: string;
    grams: string;
    calories: string;
    proteinG: string;
    carbG: string;
    fatG: string;
  }) => {
    const cleanName = draft.name.trim();
    if (!cleanName) return false;

    const grams = Math.max(0, Math.min(5000, Number(draft.grams) || 0));
    localItemSeqRef.current += 1;
    const newItem: ScannedMealItem = attachBaseDensity({
      id: `manual-${localItemSeqRef.current}`,
      name: cleanName.slice(0, 120),
      servingLabel: grams > 0 ? `${Math.round(grams)} g` : undefined,
      estimatedGrams: grams,
      calories: Math.max(0, Number(draft.calories) || 0),
      proteinG: Math.max(0, Number(draft.proteinG) || 0),
      carbG: Math.max(0, Number(draft.carbG) || 0),
      fatG: Math.max(0, Number(draft.fatG) || 0),
      fiberG: 0,
      sugarG: 0,
    });

    setItems((prev) => [...prev, newItem]);
    return true;
  };

  const handleAddCatalogIngredient = (ing: Ingredient, rawGrams: string) => {
    const grams = Math.max(1, Math.min(3000, Number(rawGrams) || 100));
    const mult = grams / 100;
    localItemSeqRef.current += 1;
    const newItem: ScannedMealItem = attachBaseDensity({
      id: `ing-${ing.id}-${localItemSeqRef.current}`,
      name: ing.name,
      servingLabel: `${Math.round(grams)} g`,
      estimatedGrams: grams,
      calories: ing.caloriesPer100g * mult,
      proteinG: ing.proteinPer100g * mult,
      carbG: ing.carbPer100g * mult,
      fatG: ing.fatPer100g * mult,
      fiberG: 0,
      sugarG: 0,
    });
    setItems((prev) => [...prev, newItem]);
  };

  const handleResetToCamera = () => {
    abortRef.current?.abort();
    setAnalysisError(null);
    setCapturedImage(null);
    setIsAppendMode(false);
    setSaveStatus('idle');
    setSaveError(null);
    setSavedMealId(null);
    setItems([]);
    setDishName('');
    setCoachComment('');
    setStage('CAMERA');
  };

  const buildConfirmPayload = (): ConfirmMealPayload => {
    const finalName =
      dishName.replace(/\s+/g, ' ').trim() ||
      items
        .map((i) => i.name)
        .slice(0, 2)
        .join(' con ') ||
      'Comida';

    const rawPhotoUrl = thumbnailUrl ?? capturedImage?.previewUrl;
    const safePhotoUrl =
      rawPhotoUrl &&
      !(rawPhotoUrl.startsWith('data:') && rawPhotoUrl.length > 400_000)
        ? rawPhotoUrl
        : undefined;

    return {
      name: finalName,
      calories: totals.calories,
      proteinG: totals.proteinG,
      carbG: totals.carbG,
      fatG: totals.fatG,
      fiberG: totals.fiberG,
      sugarG: totals.sugarG,
      mealType,
      foodItems: items.map((item) => ({
        name: item.name.trim().slice(0, 120) || 'Alimento',
        category: (item.category ?? 'other') as any,
        weightGrams: Math.max(
          0,
          Math.min(5000, Number.isFinite(item.estimatedGrams) ? item.estimatedGrams : 0)
        ),
        source: item.id.startsWith('manual-')
          ? 'manual'
          : item.id.startsWith('ing-')
            ? 'catalog'
            : 'ai',
      })),
      ...(safePhotoUrl ? { photoUrl: safePhotoUrl } : {}),
      ...(savedMealId ? { existingMealId: savedMealId } : {}),
    };
  };

  const handleRegister = async () => {
    if (items.length === 0) {
      toast.error('Agregá al menos un alimento.');
      return;
    }
    setStage('PREPARING');
    await persistMeal(buildConfirmPayload());
  };

  const handleEditorPrimaryAction = async () => {
    if (items.length === 0) {
      toast.error('Agregá al menos un alimento.');
      return;
    }
    if (savedMealId) {
      const ok = await persistMeal(buildConfirmPayload());
      if (ok) {
        toast.success('Cambios guardados');
        setStage('CONFIRMED');
      } else {
        toast.error('No se pudieron guardar los cambios.');
      }
      return;
    }
    await handleRegister();
  };

  const isRecordingVoice = recorder.status === 'recording';
  const isTranscribingVoice = recorder.status === 'transcribing';

  return (
    <div className="space-y-3">
      {/* Hidden native inputs triggered by visible accessible controls */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFilePicked}
        aria-label="Tomar foto de comida"
        tabIndex={-1}
        aria-hidden="true"
        className="hidden"
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        onChange={handleFilePicked}
        aria-label="Seleccionar foto de comida de la galería"
        tabIndex={-1}
        aria-hidden="true"
        className="hidden"
      />

      {analysisError && stage !== 'CAMERA' ? (
        <div
          role="alert"
          className="flex items-start justify-between gap-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-3.5 py-2.5 text-[13px] text-[var(--status-danger)]"
        >
          <span className="min-w-0 leading-snug [overflow-wrap:anywhere]">
            {analysisError}
          </span>
          <button
            type="button"
            onClick={() => setAnalysisError(null)}
            aria-label="Cerrar aviso"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] active:scale-95"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {/* STAGE 1 & 3: LIVE CAMERA + OPTIONAL "MI COMIDA" TRAY OVERLAY */}
      {stage === 'CAMERA' || stage === 'TRAY' ? (
        <MealScannerCamera
          videoRef={videoRef}
          cameraStatus={cameraStatus}
          flashOn={effectiveFlashOn}
          flashSupported={effectiveFlashSupported}
          onToggleFlash={() => void handleToggleFlash()}
          onClose={onClose}
          onShutter={handleShutterPress}
          onOpenGallery={() => galleryInputRef.current?.click()}
          onOpenKeyboard={() => {
            setAnalysisError(null);
            setStage('TEXT_INPUT');
          }}
          onOpenCustomMeals={onOpenCustomMeals}
          thumbnailUrl={thumbnailUrl}
          analysisError={analysisError}
          onDismissError={() => setAnalysisError(null)}
          isAppendMode={isAppendMode}
          onCancelAppend={() => {
            setIsAppendMode(false);
            setStage('TRAY');
          }}
          trayOverlay={
            stage === 'TRAY' ? (
              <MealScannerTraySheet
                items={items}
                totals={totals}
                mealType={mealType}
                mealTime={mealTime}
                fallbackPhotoUrl={thumbnailUrl}
                onMealTypeChange={onMealTypeChange}
                onMealTimeChange={onMealTimeChange}
                onDiscard={handleResetToCamera}
                onEditItem={(id) => {
                  setExpandedItemId(id);
                  setEditorReturnStage('TRAY');
                  setStage('REVIEW');
                }}
                onAddAnotherScan={() => {
                  setIsAppendMode(true);
                  setStage('CAMERA');
                }}
                onRegister={() => void handleRegister()}
              />
            ) : undefined
          }
        />
      ) : null}

      {/* STAGE: CLEAN AUTO-GROWING KEYBOARD / VOICE MODE */}
      {stage === 'TEXT_INPUT' ? (
        <form onSubmit={handleTextAnalyze} className="space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[13px] text-[var(--text-muted)]">
              Contá con tus palabras qué comiste o tomaste.
            </p>
            <div className="flex shrink-0 items-center gap-1.5">
              {onOpenManualMeal ? (
                <button
                  type="button"
                  onClick={onOpenManualMeal}
                  className="inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-3 text-xs font-semibold text-[var(--text-secondary)] active:scale-[0.97]"
                >
                  Manual
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setStage('CAMERA')}
                className="inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-3 text-xs font-semibold text-[var(--text-primary)] active:scale-[0.97]"
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                Cámara
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] p-3 focus-within:border-[var(--focus-ring)]">
            <label htmlFor={`${baseId}-text-desc`} className="sr-only">
              Descripción de la comida
            </label>
            <AutoGrowTextarea
              id={`${baseId}-text-desc`}
              rows={3}
              maxHeightPx={220}
              maxLength={1200}
              autoFocus
              enterKeyHint="done"
              value={textDescription}
              onChange={setTextDescription}
              placeholder="Ej: 2 huevos revueltos, media palta y 1 tostada integral con café..."
              className="w-full bg-transparent text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            <div className="mt-2 flex items-center justify-end">
              <button
                type="button"
                onClick={() => void handleToggleVoice('text')}
                disabled={isTranscribingVoice}
                aria-label={isRecordingVoice ? 'Detener dictado' : 'Dictar comida por voz'}
                className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full transition-transform duration-100 active:scale-95 ${
                  isRecordingVoice
                    ? 'bg-[var(--accent-fill)] text-[var(--on-accent)] animate-pulse'
                    : 'bg-[var(--surface-raised)] text-[var(--text-secondary)]'
                }`}
              >
                {isTranscribingVoice ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : isRecordingVoice ? (
                  <Square className="h-3.5 w-3.5 fill-current" />
                ) : (
                  <Mic className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={!textDescription.trim() || isRecordingVoice || isTranscribingVoice}
            className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[var(--accent-fill)] px-4 text-[15px] font-semibold text-[var(--on-accent)] transition-transform duration-100 active:scale-[0.98] disabled:opacity-45"
          >
            <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
            Calcular calorías con IA
          </button>
        </form>
      ) : null}

      {/* STAGE 2: ANALYZING STATE (FULL-SCREEN PHOTO SCANNER OR IN-SHEET TEXT ANALYSIS) */}
      {stage === 'ANALYZING' ? (
        <MealScannerAnalyzing
          capturedImage={capturedImage}
          textDescription={capturedImage ? undefined : textDescription}
          onCancel={() => {
            abortRef.current?.abort();
            if (isAppendMode && items.length > 0) {
              setIsAppendMode(false);
              setStage('TRAY');
            } else if (!capturedImage) {
              setStage('TEXT_INPUT');
            } else {
              handleResetToCamera();
            }
          }}
        />
      ) : null}

      {/* STAGE 4: CIRCULAR PHOTO + ANIMATED RING + CHECKMARK */}
      {stage === 'PREPARING' ? (
        <MealScannerPreparing
          capturedImage={capturedImage}
          saveStatus={saveStatus}
          saveError={saveError}
          onBack={() => {
            setSaveStatus('idle');
            setSaveError(null);
            setStage('TRAY');
          }}
          onRetry={() => void handleRegister()}
        />
      ) : null}

      {/* STAGE 5: CONFIRMATION WITH DAILY PROGRESS, MACROS & ✓ LISTO */}
      {stage === 'CONFIRMED' ? (
        <MealScannerConfirmation
          dishName={dishName}
          coachComment={coachComment}
          mealType={mealType}
          mealTime={mealTime}
          capturedImage={capturedImage}
          items={items}
          totals={totals}
          dailyProgress={dailyProgress}
          onEdit={() => {
            setExpandedItemId(null);
            setEditorReturnStage('CONFIRMED');
            setStage('REVIEW');
          }}
          onDone={() => onClose?.()}
        />
      ) : null}

      {/* DETAILED EDITOR SHEET (MANUAL + CATALOG + AI CORRECTION) */}
      {stage === 'REVIEW' ? (
        <MealScannerEditorSheet
          baseId={baseId}
          dishName={dishName}
          onDishNameChange={setDishName}
          items={items}
          totals={totals}
          capturedImage={capturedImage}
          thumbnailUrl={thumbnailUrl}
          expandedItemId={expandedItemId}
          onExpandedItemIdChange={setExpandedItemId}
          onItemGramsChange={handleItemGramsChange}
          onItemFieldChange={handleItemFieldChange}
          onRemoveItem={handleRemoveItem}
          onAddManualItem={handleAddManualItem}
          onAddCatalogIngredient={handleAddCatalogIngredient}
          systemIngredients={systemIngredients}
          correctionText={correctionText}
          onCorrectionTextChange={setCorrectionText}
          onApplyAiCorrection={(e) => void handleApplyAiCorrection(e)}
          isApplyingCorrection={isApplyingCorrection}
          isRecordingVoice={isRecordingVoice}
          isTranscribingVoice={isTranscribingVoice}
          onToggleVoiceCorrection={() => void handleToggleVoice('correction')}
          onResetToCamera={handleResetToCamera}
          onBack={() => setStage(editorReturnStage)}
          onPrimaryAction={() => void handleEditorPrimaryAction()}
          savedMealId={savedMealId}
        />
      ) : null}
    </div>
  );
}
