'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useDragControls, useReducedMotion } from 'motion/react';
import {
  Apple,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  Clock,
  Coffee,
  ImagePlus,
  Loader2,
  Maximize2,
  Moon,
  Pencil,
  Trash2,
  UtensilsCrossed,
  X,
  type LucideIcon,
} from 'lucide-react';
import { LogMealPayload, Meal, ServingUnit } from '@/lib/api/health';
import { useHealthStore } from '@/store/useHealthStore';
import { getLocalDateString } from '@/lib/utils/date';
import { buildMealTimestamp, extractTimeHHmm } from '@/lib/utils/mealTime';
import { compressImageForAI } from '@/lib/utils/image';
import { inferFoodPortion, SERVING_UNIT_CONFIGS } from '@/lib/utils/foodPortion';
import {
  REDUCED_MOTION_TRANSITION,
  SHEET_ENTER_SPRING,
  SHEET_EXIT_TRANSITION,
  shouldDismissSheet,
} from '@/lib/motion/sheetPhysics';
import MealThumbnail from '@/components/MealThumbnail';
import FoodScalePicker from '@/components/nutrition/FoodScalePicker';
import toast from 'react-hot-toast';

interface EditMealModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
  meal: Meal | null;
  date: string;
}

type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack';

const MEAL_SLOTS: ReadonlyArray<{
  id: MealSlot;
  label: string;
  Icon: LucideIcon;
}> = [
  { id: 'breakfast', label: 'Desayuno', Icon: Coffee },
  { id: 'lunch', label: 'Almuerzo', Icon: UtensilsCrossed },
  { id: 'snack', label: 'Snack', Icon: Apple },
  { id: 'dinner', label: 'Cena', Icon: Moon },
];

function roundOneDecimal(val: number): string {
  const rounded = Math.round(Math.max(0, val) * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function parseNum(raw: string): number {
  const parsed = Number(raw.replace(',', '.').trim());
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

function buildInitialFormData(meal: Meal, date: string) {
  return {
    mealDate: date,
    mealTime: extractTimeHHmm(meal.createdAt, meal.mealType),
    mealType: (meal.mealType ?? 'lunch') as MealSlot,
    name: meal.name ?? '',
    photoUrl: meal.photoUrl ?? null,
    calories: String(Math.round(meal.calories)),
    proteinG: roundOneDecimal(meal.proteinG),
    carbG: roundOneDecimal(meal.carbG),
    fatG: roundOneDecimal(meal.fatG),
    fiberG: roundOneDecimal(meal.fiberG ?? 0),
    sugarG: roundOneDecimal(meal.sugarG ?? 0),
  };
}

export default function EditMealModal({
  isOpen,
  onClose,
  onSaved,
  meal,
  date,
}: EditMealModalProps) {
  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && meal ? (
        <EditMealModalContent
          key={meal.id}
          meal={meal}
          date={date}
          onClose={onClose}
          onSaved={onSaved}
        />
      ) : null}
    </AnimatePresence>,
    document.body
  );
}

function EditMealModalContent({
  meal,
  date,
  onClose,
  onSaved,
}: {
  meal: Meal;
  date: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { updateMealOptimistic, deleteMealOptimistic, fetchProfileBundle } = useHealthStore();
  const dragControls = useDragControls();
  const reduceMotion = useReducedMotion();
  const todayStr = getLocalDateString();

  const initialPortion = useMemo(
    () => inferFoodPortion(meal.name ?? '', meal.servingAmount, meal.servingUnit),
    [meal.name, meal.servingAmount, meal.servingUnit]
  );

  const [formData, setFormData] = useState(() => buildInitialFormData(meal, date));
  const [portionUnit, setPortionUnit] = useState<ServingUnit>(initialPortion.unit);
  const [portionAmount, setPortionAmount] = useState<number>(initialPortion.amount);
  const [isModified, setIsModified] = useState(false);

  const [isPhotoViewerOpen, setIsPhotoViewerOpen] = useState(false);
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  const [showExtraNutrients, setShowExtraNutrients] = useState(
    () => (meal.fiberG ?? 0) > 0 || (meal.sugarG ?? 0) > 0
  );
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const baselineRef = useRef({
    calories: meal.calories,
    proteinG: meal.proteinG,
    carbG: meal.carbG,
    fatG: meal.fatG,
    fiberG: meal.fiberG ?? 0,
    sugarG: meal.sugarG ?? 0,
    amount: initialPortion.amount,
  });

  const photoInputRef = useRef<HTMLInputElement>(null);
  const proteinInputRef = useRef<HTMLInputElement>(null);
  const carbInputRef = useRef<HTMLInputElement>(null);
  const fatInputRef = useRef<HTMLInputElement>(null);
  const isSubmittingRef = useRef(false);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (isPhotoViewerOpen) {
          setIsPhotoViewerOpen(false);
        } else {
          onClose();
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose, isPhotoViewerOpen]);

  const handleAmountChange = (nextAmount: number) => {
    setPortionAmount(nextAmount);
    setIsModified(
      nextAmount !== initialPortion.amount || portionUnit !== initialPortion.unit
    );
    const base = baselineRef.current;
    const ratio = base.amount > 0 ? nextAmount / base.amount : 1;

    setFormData((prev) => ({
      ...prev,
      calories: String(Math.max(1, Math.round(base.calories * ratio))),
      proteinG: roundOneDecimal(base.proteinG * ratio),
      carbG: roundOneDecimal(base.carbG * ratio),
      fatG: roundOneDecimal(base.fatG * ratio),
      fiberG: roundOneDecimal(base.fiberG * ratio),
      sugarG: roundOneDecimal(base.sugarG * ratio),
    }));
  };

  const handleUnitChange = (nextUnit: ServingUnit) => {
    const nextBaseAmount = SERVING_UNIT_CONFIGS[nextUnit].defaultBase;
    // Recalibrate baseline to current form values so switching units never distorts macros
    baselineRef.current = {
      calories: Math.max(1, parseNum(formData.calories) || meal.calories),
      proteinG: parseNum(formData.proteinG),
      carbG: parseNum(formData.carbG),
      fatG: parseNum(formData.fatG),
      fiberG: parseNum(formData.fiberG),
      sugarG: parseNum(formData.sugarG),
      amount: nextBaseAmount,
    };
    setPortionUnit(nextUnit);
    setPortionAmount(nextBaseAmount);
    setIsModified(
      nextUnit !== initialPortion.unit || nextBaseAmount !== initialPortion.amount
    );
  };

  const handleResetPortion = () => {
    baselineRef.current = {
      calories: meal.calories,
      proteinG: meal.proteinG,
      carbG: meal.carbG,
      fatG: meal.fatG,
      fiberG: meal.fiberG ?? 0,
      sugarG: meal.sugarG ?? 0,
      amount: initialPortion.amount,
    };
    setPortionUnit(initialPortion.unit);
    setPortionAmount(initialPortion.amount);
    setIsModified(false);
    setFormData((prev) => ({
      ...prev,
      calories: String(Math.round(meal.calories)),
      proteinG: roundOneDecimal(meal.proteinG),
      carbG: roundOneDecimal(meal.carbG),
      fatG: roundOneDecimal(meal.fatG),
      fiberG: roundOneDecimal(meal.fiberG ?? 0),
      sugarG: roundOneDecimal(meal.sugarG ?? 0),
    }));
  };

  const updateNumericField = (
    field: 'calories' | 'proteinG' | 'carbG' | 'fatG' | 'fiberG' | 'sugarG',
    value: string
  ) => {
    setIsModified(true);
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handlePhotoButtonClick = () => {
    if (isProcessingPhoto) return;
    if (formData.photoUrl) {
      setIsPhotoViewerOpen(true);
    } else {
      photoInputRef.current?.click();
    }
  };

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsProcessingPhoto(true);
    try {
      const compressed = await compressImageForAI(file, {
        maxDimension: 640,
        quality: 0.82,
      });
      setFormData((prev) => ({ ...prev, photoUrl: compressed.thumbnailUrl }));
    } catch {
      toast.error('No se pudo procesar la foto seleccionada.');
    } finally {
      setIsProcessingPhoto(false);
    }
  };

  const handleRemovePhoto = () => {
    setFormData((prev) => ({ ...prev, photoUrl: null }));
    setIsPhotoViewerOpen(false);
  };

  const macroDistribution = useMemo(() => {
    const p = Math.max(0, Number(formData.proteinG) || 0);
    const c = Math.max(0, Number(formData.carbG) || 0);
    const f = Math.max(0, Number(formData.fatG) || 0);
    const pKcal = p * 4;
    const cKcal = c * 4;
    const fKcal = f * 9;
    const totalKcal = pKcal + cKcal + fKcal;

    if (totalKcal <= 0) {
      return { proteinPct: 0, carbPct: 0, fatPct: 0, hasMacros: false };
    }

    const proteinPct = Math.round((pKcal / totalKcal) * 100);
    const carbPct = Math.round((cKcal / totalKcal) * 100);
    const fatPct = Math.max(0, 100 - proteinPct - carbPct);
    return { proteinPct, carbPct, fatPct, hasMacros: true };
  }, [formData.proteinG, formData.carbG, formData.fatG]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current) return;
    const trimmedName = formData.name.trim();
    if (!trimmedName || !formData.calories) return;

    const parseDecimalClamped = (raw: string, max: number) => {
      const parsed = Number(raw.replace(',', '.').trim());
      if (!Number.isFinite(parsed) || parsed < 0) return 0;
      return Math.min(max, Math.round(parsed * 10) / 10);
    };

    const rawCals = Number(formData.calories.replace(',', '.').trim());
    if (!Number.isFinite(rawCals) || rawCals <= 0) {
      toast.error('Las calorías deben ser mayores a 0.');
      return;
    }

    isSubmittingRef.current = true;
    const targetDate = formData.mealDate || date;
    const payload: LogMealPayload = {
      date: targetDate,
      mealType: formData.mealType,
      name: trimmedName,
      calories: Math.min(25000, Math.max(1, Math.round(rawCals))),
      proteinG: parseDecimalClamped(formData.proteinG, 2000),
      carbG: parseDecimalClamped(formData.carbG, 2000),
      fatG: parseDecimalClamped(formData.fatG, 2000),
      fiberG: parseDecimalClamped(formData.fiberG, 1000),
      sugarG: parseDecimalClamped(formData.sugarG, 2000),
      createdAt: buildMealTimestamp(targetDate, formData.mealTime),
      photoUrl: formData.photoUrl ?? null,
      servingAmount: portionAmount,
      servingUnit: portionUnit,
    };

    onClose();
    toast.success(`"${payload.name}" actualizada`);
    void updateMealOptimistic(meal.id, payload)
      .then(() => {
        onSaved();
        if (targetDate !== date) {
          void fetchProfileBundle(date, { skipCoreProfile: true });
          void fetchProfileBundle(targetDate, { skipCoreProfile: true });
        }
      })
      .catch(() => {
        toast.error('No se pudieron guardar los cambios.');
      })
      .finally(() => {
        isSubmittingRef.current = false;
      });
  };

  const handleDelete = () => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    const mealId = meal.id;
    onClose();
    toast.success('Comida eliminada');
    void deleteMealOptimistic(mealId, date)
      .then(() => {
        onSaved();
      })
      .catch(() => {
        toast.error('No se pudo eliminar la comida.');
      })
      .finally(() => {
        isSubmittingRef.current = false;
      });
  };

  const numberInputClean =
    '[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none';

  const enterTransition = reduceMotion ? REDUCED_MOTION_TRANSITION : SHEET_ENTER_SPRING;
  const exitTransition = reduceMotion ? REDUCED_MOTION_TRANSITION : SHEET_EXIT_TRANSITION;

  return (
    <>
    <motion.div
      className="mobile-sheet-root fixed inset-0 z-[100] flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="presentation"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduceMotion ? 0.1 : 0.18 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        className="mobile-sheet-panel flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-2xl sm:rounded-[28px]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-meal-title"
        initial={reduceMotion ? { opacity: 0 } : { y: '100%' }}
        animate={reduceMotion ? { opacity: 1 } : { y: 0, transition: enterTransition }}
        exit={reduceMotion ? { opacity: 0 } : { y: '100%', transition: exitTransition }}
        drag="y"
        dragListener={false}
        dragControls={dragControls}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0.04, bottom: 0.42 }}
        dragTransition={{ bounceStiffness: 420, bounceDamping: 34 }}
        onDragEnd={(_, info) => {
          if (shouldDismissSheet(info.offset.y, info.velocity.y)) onClose();
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag Handle */}
        <div
          className="mx-auto mt-2.5 mb-1 h-1.5 w-11 shrink-0 cursor-grab touch-none rounded-full bg-[var(--border-control)]/40 active:cursor-grabbing sm:hidden"
          aria-hidden="true"
          onPointerDown={(event) => dragControls.start(event)}
        />

        {/* Clean Top Bar */}
        <div className="flex shrink-0 items-center justify-between px-4 pt-2 pb-2 sm:pt-3.5">
          <h2
            id="edit-meal-title"
            className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--text-secondary)]"
          >
            Editar comida
          </h2>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Eliminar este registro"
              aria-expanded={confirmingDelete}
              onClick={() => setConfirmingDelete((prev) => !prev)}
              className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full transition-colors active:scale-95 ${
                confirmingDelete
                  ? 'bg-red-500/15 text-[var(--status-danger)]'
                  : 'bg-[var(--surface-inset)] text-[var(--text-muted)] hover:text-[var(--status-danger)]'
              }`}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Cerrar edición de comida"
              onClick={onClose}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[var(--surface-inset)] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)] active:scale-95"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Inline 2-step Delete Confirmation Banner */}
        {confirmingDelete ? (
          <div className="mx-4 mb-2 flex shrink-0 items-center gap-2 rounded-2xl border border-red-500/30 bg-red-500/10 px-3 py-2.5">
            <span className="min-w-0 flex-1 text-xs font-medium text-[var(--text-primary)]">
              ¿Eliminar esta comida del registro?
            </span>
            <button
              type="button"
              onClick={() => setConfirmingDelete(false)}
              className="min-h-8 cursor-pointer rounded-full px-3 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-inset)]"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleDelete}
              className="min-h-8 cursor-pointer rounded-full bg-red-600 px-3.5 text-xs font-semibold text-[#ffffff] active:scale-95"
            >
              Eliminar
            </button>
          </div>
        ) : null}

        {/* Scrollable Content */}
        <form
          id="edit-meal-form"
          onSubmit={handleSubmit}
          className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 pt-1 pb-5"
        >
          {/* 1. Photo Control (always obvious and accessible even when photoUrl is null) */}
          <div>
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              aria-label="Seleccionar foto del plato"
              className="hidden"
              onChange={handlePhotoFileChange}
            />

            {formData.photoUrl ? (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handlePhotoButtonClick}
                  aria-label="Ver foto del plato en grande"
                  className="group relative shrink-0 cursor-pointer rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] active:scale-95"
                >
                  <MealThumbnail
                    mealType={formData.mealType}
                    photoUrl={formData.photoUrl}
                    alt={formData.name}
                    size={64}
                    className="rounded-2xl shadow-xs"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute right-1 bottom-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/65 text-white"
                  >
                    <Maximize2 className="h-2.5 w-2.5" />
                  </span>
                </button>

                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">
                    Foto del plato
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isProcessingPhoto}
                      onClick={() => photoInputRef.current?.click()}
                      className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--surface-inset)] px-3 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:opacity-90 active:scale-95 disabled:opacity-50"
                    >
                      {isProcessingPhoto ? (
                        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                      ) : (
                        <Camera className="h-3 w-3 text-[var(--accent-text)]" aria-hidden="true" />
                      )}
                      Cambiar foto
                    </button>
                    <button
                      type="button"
                      onClick={handleRemovePhoto}
                      className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-full bg-red-500/10 px-3 text-xs font-semibold text-[var(--status-danger)] transition-colors hover:bg-red-500/20 active:scale-95"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                      Quitar
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={isProcessingPhoto}
                onClick={() => photoInputRef.current?.click()}
                className="flex w-full cursor-pointer items-center gap-3 rounded-2xl border border-dashed border-[var(--border-control)] bg-[var(--surface-inset)]/60 px-3.5 py-2.5 text-left transition-colors hover:border-[var(--accent-fill)] active:scale-[0.99] disabled:opacity-50"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-card)] text-[var(--accent-text)]">
                  {isProcessingPhoto ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <ImagePlus className="h-4 w-4" aria-hidden="true" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-semibold text-[var(--text-primary)]">
                    Agregar foto del plato
                  </span>
                  <span className="block text-[11px] text-[var(--text-muted)]">
                    Opcional · Sube o saca una foto manualmente
                  </span>
                </span>
                <Camera className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* 2. Name / Time / Slot */}
          <div className="space-y-2.5">
            <div className="min-w-0">
              <div className="flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)]">
                <label htmlFor="edit-meal-name" className="cursor-pointer">
                  Nombre del plato
                </label>
                <Pencil className="h-2.5 w-2.5 opacity-60" aria-hidden="true" />
              </div>
              <textarea
                id="edit-meal-name"
                required
                rows={2}
                maxLength={200}
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="Ej. Batido de fresa y banana"
                className="mt-0.5 w-full resize-none rounded-xl bg-transparent px-0 py-0.5 text-[18px] font-bold leading-snug tracking-[-0.02em] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:bg-[var(--surface-inset)] focus:px-2.5 focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]"
              />
            </div>

            <div className="flex items-center justify-between gap-2 px-0.5 text-xs text-[var(--text-secondary)]">
              <label className="flex items-center gap-1.5 rounded-lg px-1.5 py-1 transition-colors focus-within:bg-[var(--surface-inset)]">
                <Calendar className="h-3.5 w-3.5 shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
                <span className="sr-only">Fecha</span>
                <input
                  id="edit-meal-date"
                  type="date"
                  max={todayStr}
                  value={formData.mealDate}
                  onChange={(e) => setFormData((d) => ({ ...d, mealDate: e.target.value }))}
                  className="bg-transparent text-xs font-semibold text-[var(--text-primary)] tabular-nums focus:outline-none"
                />
              </label>

              <span className="text-[var(--text-muted)] opacity-50" aria-hidden="true">
                ·
              </span>

              <label className="flex items-center gap-1.5 rounded-lg px-1.5 py-1 transition-colors focus-within:bg-[var(--surface-inset)]">
                <Clock className="h-3.5 w-3.5 shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
                <span className="sr-only">Horario</span>
                <input
                  id="edit-meal-time"
                  type="time"
                  value={formData.mealTime}
                  onChange={(e) => setFormData((d) => ({ ...d, mealTime: e.target.value }))}
                  className="bg-transparent text-xs font-semibold text-[var(--text-primary)] tabular-nums focus:outline-none"
                />
              </label>
            </div>

            <div
              className="grid grid-cols-4 gap-1 rounded-2xl bg-[var(--surface-inset)] p-1"
              role="radiogroup"
              aria-label="Momento del día"
            >
              {MEAL_SLOTS.map(({ id, label, Icon }) => {
                const active = formData.mealType === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setFormData((d) => ({ ...d, mealType: id }))}
                    className={`flex min-h-9 cursor-pointer items-center justify-center gap-1 rounded-xl px-1.5 text-[11px] font-semibold transition-all active:scale-95 ${
                      active
                        ? 'bg-[var(--surface-card)] text-[var(--accent-text)] shadow-xs'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={2.1} aria-hidden="true" />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Hero Block: Dynamic Food Scale Picker + Live Calories */}
          <FoodScalePicker
            amount={portionAmount}
            unit={portionUnit}
            onAmountChange={handleAmountChange}
            onUnitChange={handleUnitChange}
            caloriesValue={formData.calories}
            onCaloriesChange={(val) => updateNumericField('calories', val)}
            isModified={isModified}
            onReset={handleResetPortion}
          />

          {/* 4. Flat Macronutrients Section (no nested tiles or outer card) */}
          <div className="space-y-3 border-t border-[var(--border-subtle)]/70 pt-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                Macronutrientes
              </span>
              {macroDistribution.hasMacros ? (
                <span className="text-[11px] font-medium text-[var(--text-muted)] tabular-nums">
                  P {macroDistribution.proteinPct}% · C {macroDistribution.carbPct}% · G{' '}
                  {macroDistribution.fatPct}%
                </span>
              ) : null}
            </div>

            {/* Segmented Distribution Bar */}
            <div
              className="flex h-1.5 w-full gap-0.5 overflow-hidden rounded-full bg-[var(--progress-track)]"
              aria-hidden="true"
            >
              {macroDistribution.hasMacros ? (
                <>
                  {macroDistribution.proteinPct > 0 ? (
                    <div
                      className="h-full rounded-l-full transition-[width] duration-200"
                      style={{
                        width: `${macroDistribution.proteinPct}%`,
                        backgroundColor: 'var(--chart-protein)',
                      }}
                    />
                  ) : null}
                  {macroDistribution.carbPct > 0 ? (
                    <div
                      className="h-full transition-[width] duration-200"
                      style={{
                        width: `${macroDistribution.carbPct}%`,
                        backgroundColor: 'var(--chart-carb)',
                      }}
                    />
                  ) : null}
                  {macroDistribution.fatPct > 0 ? (
                    <div
                      className="h-full rounded-r-full transition-[width] duration-200"
                      style={{
                        width: `${macroDistribution.fatPct}%`,
                        backgroundColor: 'var(--chart-fat)',
                      }}
                    />
                  ) : null}
                </>
              ) : null}
            </div>

            {/* 3 Flat Macro Columns */}
            <div className="grid grid-cols-3 divide-x divide-[var(--border-subtle)]/60">
              {[
                {
                  id: 'edit-meal-p',
                  field: 'proteinG' as const,
                  label: 'Proteínas',
                  value: formData.proteinG,
                  color: 'var(--chart-protein)',
                  inputRef: proteinInputRef,
                },
                {
                  id: 'edit-meal-c',
                  field: 'carbG' as const,
                  label: 'Carbos',
                  value: formData.carbG,
                  color: 'var(--chart-carb)',
                  inputRef: carbInputRef,
                },
                {
                  id: 'edit-meal-f',
                  field: 'fatG' as const,
                  label: 'Grasas',
                  value: formData.fatG,
                  color: 'var(--chart-fat)',
                  inputRef: fatInputRef,
                },
              ].map((macro, idx) => (
                <div
                  key={macro.id}
                  onClick={() => macro.inputRef.current?.focus()}
                  className={`min-w-0 cursor-text py-1 ${
                    idx === 0 ? 'pr-3' : idx === 1 ? 'px-3' : 'pl-3'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: macro.color }}
                      aria-hidden="true"
                    />
                    <label
                      htmlFor={macro.id}
                      className="truncate text-[11px] font-semibold text-[var(--text-muted)]"
                    >
                      {macro.label}
                    </label>
                  </div>
                  <div className="mt-1 flex items-baseline gap-0.5 rounded-lg focus-within:bg-[var(--surface-inset)] focus-within:px-1.5">
                    <input
                      ref={macro.inputRef}
                      id={macro.id}
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="0.1"
                      value={macro.value}
                      onChange={(e) => updateNumericField(macro.field, e.target.value)}
                      className={`w-full min-w-0 bg-transparent text-[20px] font-bold leading-tight text-[var(--text-primary)] tabular-nums focus:outline-none ${numberInputClean}`}
                    />
                    <span className="shrink-0 text-xs font-medium text-[var(--text-muted)]">
                      g
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Flat Collapsible Secondary Nutrients (Fiber & Sugar) */}
            <div className="pt-1">
              <button
                type="button"
                aria-expanded={showExtraNutrients}
                onClick={() => setShowExtraNutrients((prev) => !prev)}
                className="flex w-full cursor-pointer items-center justify-between py-0.5 text-left text-xs font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
              >
                <span>
                  Más detalles{' '}
                  <span className="tabular-nums opacity-80">
                    · Fibra {formData.fiberG || '0'}g · Azúcares {formData.sugarG || '0'}g
                  </span>
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
                    showExtraNutrients ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {showExtraNutrients ? (
                <div className="mt-2 grid grid-cols-2 gap-4 border-t border-[var(--border-subtle)]/50 pt-2.5">
                  <div className="focus-within:border-[var(--focus-ring)] border-b border-[var(--border-subtle)] pb-1">
                    <label
                      htmlFor="edit-meal-fiber"
                      className="block text-[11px] font-medium text-[var(--text-muted)]"
                    >
                      Fibra (g)
                    </label>
                    <div className="mt-0.5 flex items-baseline gap-1">
                      <input
                        id="edit-meal-fiber"
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="0.1"
                        value={formData.fiberG}
                        onChange={(e) => updateNumericField('fiberG', e.target.value)}
                        className={`w-full bg-transparent text-[16px] font-semibold text-[var(--text-primary)] tabular-nums focus:outline-none ${numberInputClean}`}
                      />
                      <span className="text-xs text-[var(--text-muted)]">g</span>
                    </div>
                  </div>

                  <div className="focus-within:border-[var(--focus-ring)] border-b border-[var(--border-subtle)] pb-1">
                    <label
                      htmlFor="edit-meal-sugar"
                      className="block text-[11px] font-medium text-[var(--text-muted)]"
                    >
                      Azúcares (g)
                    </label>
                    <div className="mt-0.5 flex items-baseline gap-1">
                      <input
                        id="edit-meal-sugar"
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="0.1"
                        value={formData.sugarG}
                        onChange={(e) => updateNumericField('sugarG', e.target.value)}
                        className={`w-full bg-transparent text-[16px] font-semibold text-[var(--text-primary)] tabular-nums focus:outline-none ${numberInputClean}`}
                      />
                      <span className="text-xs text-[var(--text-muted)]">g</span>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </form>

        {/* Sticky Bottom CTA */}
        <div className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--surface-card)]/95 px-4 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom,0px))] backdrop-blur-md">
          <button
            type="submit"
            form="edit-meal-form"
            disabled={!formData.name.trim() || !formData.calories}
            className="flex min-h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[var(--accent-fill)] px-5 text-[15px] font-semibold text-[var(--on-accent)] shadow-md transition-transform duration-100 active:scale-[0.98] disabled:opacity-45"
          >
            <Check className="h-4 w-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
            Guardar cambios
          </button>
        </div>
      </motion.div>
    </motion.div>

    {isPhotoViewerOpen && formData.photoUrl ? (
      <div
        className="fixed inset-0 z-[110] flex flex-col items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        aria-label="Foto del plato en grande"
        onClick={(e) => {
          if (e.target === e.currentTarget) setIsPhotoViewerOpen(false);
        }}
      >
        <button
          type="button"
          onClick={() => setIsPhotoViewerOpen(false)}
          aria-label="Cerrar vista ampliada"
          className="fixed top-4 right-4 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25 active:scale-95"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={formData.photoUrl}
          alt={formData.name || 'Foto del plato'}
          className="max-h-[75dvh] max-w-full rounded-2xl object-contain shadow-2xl"
        />

        {formData.name.trim() ? (
          <p className="mt-3 max-w-md text-center text-sm font-semibold text-white/90">
            {formData.name}
          </p>
        ) : null}

        <div className="mt-4 flex items-center gap-2">
          <button
            type="button"
            disabled={isProcessingPhoto}
            onClick={() => photoInputRef.current?.click()}
            className="cursor-pointer rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/25 active:scale-95 disabled:opacity-50"
          >
            Cambiar foto
          </button>
          <button
            type="button"
            onClick={handleRemovePhoto}
            className="cursor-pointer rounded-full bg-red-500/20 px-3.5 py-1.5 text-xs font-semibold text-red-200 transition-colors hover:bg-red-500/30 active:scale-95"
          >
            Quitar foto
          </button>
        </div>
      </div>
    ) : null}
    </>
  );
}
