'use client';

import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
    X,
    Utensils,
    Loader2,
    CheckCircle2,
    ArrowLeft,
    Plus,
    Bookmark,
    Flame,
    Clock,
    Pencil,
    Trash2,
    Search,
} from 'lucide-react';
import { CustomFood, Ingredient } from '@/lib/api/health';
import { useHealthStore } from '@/store/useHealthStore';
import { buildMealTimestamp, defaultTimeForMealSlot } from '@/lib/utils/mealTime';
import MealPhotoAnalyzer, { AnalyzerStage } from '@/components/MealPhotoAnalyzer';
import toast from 'react-hot-toast';

interface LogMealModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSaved: () => void;
    date: string; // YYYY-MM-DD
    initialTab?: 'AI' | 'MANUAL' | 'CUSTOM';
    initialMealType?: 'breakfast' | 'lunch' | 'dinner' | 'snack';
}

type Tab = 'AI' | 'MANUAL' | 'CUSTOM';
type Step = 'MAIN' | 'CREATE_CUSTOM';
type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';

function inferDefaultMealType(): MealType {
    const hour = new Date().getHours();
    if (hour < 11) return 'breakfast';
    if (hour < 16) return 'lunch';
    if (hour < 19) return 'snack';
    return 'dinner';
}

export default function LogMealModal(props: LogMealModalProps) {
    if (!props.isOpen) return null;
    return (
        <LogMealModalContent
            onClose={props.onClose}
            onSaved={props.onSaved}
            date={props.date}
            initialTab={props.initialTab}
            initialMealType={props.initialMealType}
        />
    );
}

function LogMealModalContent({ onClose, onSaved, date, initialTab, initialMealType }: Omit<LogMealModalProps, 'isOpen'>) {
    const [activeTab, setActiveTab] = useState<Tab>(initialTab ?? 'AI');
    const [aiStage, setAiStage] = useState<AnalyzerStage>('CAMERA');
    const [aiStageFullscreen, setAiStageFullscreen] = useState(true);
    const [step, setStep] = useState<Step>('MAIN');
    const [mealType, setMealType] = useState<MealType>(() => initialMealType ?? inferDefaultMealType());
    const [mealTime, setMealTime] = useState<string>(() =>
        defaultTimeForMealSlot(initialMealType ?? inferDefaultMealType(), date)
    );
    const [hasEditedTime, setHasEditedTime] = useState(false);

    // Custom Foods / Recipe Builder state (Cached via useHealthStore for 0ms open)
    const {
        customFoods,
        systemIngredients,
        dailyStatsByDate,
        isLoadingCustomFoods: isLoadingCustom,
        fetchCatalogIfNeeded,
        logMealOptimistic,
        updateMealOptimistic,
        createCustomFoodOptimistic,
        updateCustomFoodOptimistic,
        deleteCustomFoodOptimistic,
    } = useHealthStore();

    // New / Edit Recipe Builder State
    const [editingCustomFoodId, setEditingCustomFoodId] = useState<string | null>(null);
    const [newCustomFood, setNewCustomFood] = useState({
        name: '',
        description: '',
        servingSize: '',
    });
    const [recipeIngredients, setRecipeIngredients] = useState<{ ingredientId: string; weightGrams: number; ingredient?: Ingredient }[]>([]);
    const [ingredientSearch, setIngredientSearch] = useState('');
    const [isSelectingIngredient, setIsSelectingIngredient] = useState(false);

    // Anti double-click / submission guard
    const [isSaving, setIsSaving] = useState(false);
    const [updatingFoodId, setUpdatingFoodId] = useState<string | null>(null);
    const [deletingFoodId, setDeletingFoodId] = useState<string | null>(null);
    const isLoggingCustomRef = useRef(false);

    // Direct manual meal entry state
    const [manualMeal, setManualMeal] = useState({
        name: '',
        calories: '',
        proteinG: '',
        carbG: '',
        fatG: '',
    });
    const [manualError, setManualError] = useState<string | null>(null);

    useEffect(() => {
        void fetchCatalogIfNeeded();
    }, [fetchCatalogIfNeeded]);

    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose();
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [onClose]);

    const resetRecipeForm = () => {
        setEditingCustomFoodId(null);
        setNewCustomFood({ name: '', description: '', servingSize: '' });
        setRecipeIngredients([]);
        setIngredientSearch('');
        setIsSelectingIngredient(false);
    };

    const handleOpenCreateCustom = () => {
        resetRecipeForm();
        setStep('CREATE_CUSTOM');
    };

    const handleOpenEditCustom = (food: CustomFood) => {
        setEditingCustomFoodId(food.id);
        setNewCustomFood({
            name: food.name,
            description: food.description ?? '',
            servingSize: food.servingSize ?? '',
        });
        const mappedIngredients = (food.ingredients ?? []).map((item) => {
            const matched =
                item.ingredient ??
                systemIngredients.find((ing) => ing.id === item.ingredientId);
            return {
                ingredientId: item.ingredientId,
                weightGrams: item.weightGrams,
                ingredient: matched,
            };
        });
        setRecipeIngredients(mappedIngredients);
        setIngredientSearch('');
        setIsSelectingIngredient(false);
        setStep('CREATE_CUSTOM');
    };

    const handleDeleteCustomFood = async (food: CustomFood) => {
        if (deletingFoodId === food.id) return;
        setDeletingFoodId(food.id);
        try {
            await deleteCustomFoodOptimistic(food.id);
            toast.success(`"${food.name}" eliminada`);
        } catch {
            toast.error('No se pudo eliminar el platillo.');
        } finally {
            setDeletingFoodId(null);
        }
    };

    const addIngredientToRecipe = (ingredient: Ingredient) => {
        setRecipeIngredients((prev) => [...prev, { ingredientId: ingredient.id, weightGrams: 100, ingredient }]);
        setIsSelectingIngredient(false);
        setIngredientSearch('');
    };

    const updateIngredientWeight = (index: number, weightGrams: number) => {
        setRecipeIngredients((prev) => {
            const next = [...prev];
            next[index] = { ...next[index], weightGrams };
            return next;
        });
    };

    const removeIngredient = (index: number) => {
        setRecipeIngredients((prev) => prev.filter((_, i) => i !== index));
    };

    const currentRecipeMacros = recipeIngredients.reduce(
        (acc, item) => {
            if (!item.ingredient) return acc;
            const mult = item.weightGrams / 100;
            return {
                cals: acc.cals + item.ingredient.caloriesPer100g * mult,
                p: acc.p + item.ingredient.proteinPer100g * mult,
                c: acc.c + item.ingredient.carbPer100g * mult,
                f: acc.f + item.ingredient.fatPer100g * mult,
            };
        },
        { cals: 0, p: 0, c: 0, f: 0 }
    );

    const handleSaveCustomFood = async (e: React.FormEvent) => {
        e.preventDefault();
        if (isSaving) return;
        const trimmedName = newCustomFood.name.trim();
        if (!trimmedName || recipeIngredients.length === 0) return;

        const payload = {
            name: trimmedName,
            description: newCustomFood.description.trim() || null,
            servingSize: newCustomFood.servingSize.trim() || null,
            ingredients: recipeIngredients.map((i) => ({
                ingredientId: i.ingredientId,
                weightGrams: Math.max(1, i.weightGrams || 100),
            })),
        };
        const computed = {
            calories: currentRecipeMacros.cals,
            proteinG: currentRecipeMacros.p,
            carbG: currentRecipeMacros.c,
            fatG: currentRecipeMacros.f,
        };

        setIsSaving(true);
        const targetEditId = editingCustomFoodId;
        if (targetEditId) setUpdatingFoodId(targetEditId);
        setStep('MAIN');
        resetRecipeForm();

        try {
            if (targetEditId) {
                await updateCustomFoodOptimistic(targetEditId, payload, computed);
                toast.success(`Platillo "${payload.name}" actualizado`);
            } else {
                await createCustomFoodOptimistic(payload, computed);
                toast.success(`Platillo "${payload.name}" guardado`);
            }
        } catch {
            toast.error(
                targetEditId
                    ? 'No se pudo actualizar el platillo personalizado.'
                    : 'No se pudo guardar el platillo personalizado.'
            );
        } finally {
            if (targetEditId) setUpdatingFoodId(null);
            setIsSaving(false);
        }
    };

    const handleLogCustomFood = (food: CustomFood) => {
        if (isLoggingCustomRef.current) return;
        isLoggingCustomRef.current = true;

        const payload = {
            date,
            mealType,
            name: food.name,
            calories: Math.max(1, Math.round(food.calories)),
            proteinG: food.proteinG,
            carbG: food.carbG,
            fatG: food.fatG,
            createdAt: buildMealTimestamp(date, mealTime),
        };
        // 0ms Optimistic UI: actualiza el store y cierra el modal al instante
        onClose();
        toast.success(`"${food.name}" registrada`);
        void logMealOptimistic(payload)
            .then(() => {
                onSaved();
            })
            .catch(() => {
                toast.error('No se pudo registrar la comida.');
            })
            .finally(() => {
                isLoggingCustomRef.current = false;
            });
    };

    const handleSaveManualMeal = (e: React.FormEvent) => {
        e.preventDefault();
        if (isLoggingCustomRef.current) return;
        setManualError(null);

        const trimmedName = manualMeal.name.trim();
        const rawCalories = manualMeal.calories.replace(',', '.').trim();
        const parsedCalories = Math.round(Number(rawCalories));
        if (!trimmedName) {
            setManualError('Ingresá el nombre de la comida.');
            return;
        }
        if (!rawCalories || !Number.isFinite(parsedCalories) || parsedCalories <= 0) {
            setManualError('Ingresá las calorías (mayor a 0).');
            return;
        }
        if (parsedCalories > 25000) {
            setManualError('Las calorías no pueden superar 25.000 kcal por comida.');
            return;
        }

        const parseMacro = (raw: string, label: string): { value: number; error?: string } => {
            const cleaned = raw.replace(',', '.').trim();
            if (!cleaned) return { value: 0 };
            const val = Number(cleaned);
            if (!Number.isFinite(val) || val < 0) {
                return { value: 0, error: `${label} no puede ser negativo.` };
            }
            if (val > 2000) {
                return { value: 0, error: `${label} no puede superar 2.000 g.` };
            }
            return { value: Math.round(val * 10) / 10 };
        };

        const p = parseMacro(manualMeal.proteinG, 'Proteínas');
        const c = parseMacro(manualMeal.carbG, 'Carbohidratos');
        const f = parseMacro(manualMeal.fatG, 'Grasas');
        const macroErr = p.error || c.error || f.error;
        if (macroErr) {
            setManualError(macroErr);
            return;
        }

        isLoggingCustomRef.current = true;
        const payload = {
            date,
            mealType,
            name: trimmedName,
            calories: parsedCalories,
            proteinG: p.value,
            carbG: c.value,
            fatG: f.value,
            createdAt: buildMealTimestamp(date, mealTime),
        };

        onClose();
        toast.success(`"${trimmedName}" registrada`);
        void logMealOptimistic(payload)
            .then(() => {
                onSaved();
            })
            .catch(() => {
                toast.error('No se pudo registrar la comida.');
            })
            .finally(() => {
                isLoggingCustomRef.current = false;
            });
    };

    const handleConfirmAiMeal = async (meal: {
        name: string;
        calories: number;
        proteinG: number;
        carbG: number;
        fatG: number;
        fiberG: number;
        sugarG: number;
        mealType: MealType;
        photoUrl?: string;
        existingMealId?: string;
        foodItems?: {
            name: string;
            category: string;
            weightGrams: number;
            source?: 'manual' | 'ai' | 'catalog';
        }[];
    }): Promise<string | void> => {
        const effectiveTime = hasEditedTime
            ? mealTime
            : defaultTimeForMealSlot(meal.mealType, date);
        const payload = {
            date,
            mealType: meal.mealType,
            name: meal.name,
            calories: meal.calories,
            proteinG: meal.proteinG,
            carbG: meal.carbG,
            fatG: meal.fatG,
            fiberG: meal.fiberG,
            sugarG: meal.sugarG,
            createdAt: buildMealTimestamp(date, effectiveTime),
            ...(meal.photoUrl ? { photoUrl: meal.photoUrl } : {}),
            ...(meal.foodItems?.length
                ? {
                      foodItems: meal.foodItems.map((item) => ({
                          ...item,
                          category: item.category as any,
                      })),
                  }
                : {}),
        };
        if (meal.existingMealId) {
            await updateMealOptimistic(meal.existingMealId, payload);
            onSaved();
            return meal.existingMealId;
        }
        const savedId = await logMealOptimistic(payload);
        onSaved();
        return savedId;
    };

    const dateStats = dailyStatsByDate[date];
    const dailyProgressSnapshot = {
        consumed: dateStats?.consumed ?? 0,
        dailyGoal: dateStats?.dailyGoal ?? 2000,
        proteinG: dateStats?.macros?.proteinG ?? 0,
        carbG: dateStats?.macros?.carbG ?? 0,
        fatG: dateStats?.macros?.fatG ?? 0,
        proteinGoal: dateStats?.macros?.goals?.proteinG ?? 150,
        carbGoal: dateStats?.macros?.goals?.carbG ?? 200,
        fatGoal: dateStats?.macros?.goals?.fatG ?? 65,
    };

    const isAiFullscreen =
        step === 'MAIN' &&
        activeTab === 'AI' &&
        aiStageFullscreen;

    const fullscreenAriaLabel =
        aiStage === 'ANALYZING'
            ? 'Analizando comida'
            : aiStage === 'TRAY'
                ? 'Mi comida detectada'
                : aiStage === 'PREPARING'
                    ? 'Preparando información de la comida'
                    : aiStage === 'CONFIRMED'
                        ? 'Resumen de progreso diario'
                        : 'Cámara para registrar comida';

    const mealTypeSelector = (
        <div className="space-y-2">
            <div className="flex bg-[var(--surface-inset)] p-1 rounded-xl border border-[var(--border-subtle)]">
                {([
                    { id: 'breakfast', label: 'Desayuno' },
                    { id: 'lunch', label: 'Almuerzo' },
                    { id: 'snack', label: 'Snack' },
                    { id: 'dinner', label: 'Cena' },
                ] as const).map((type) => (
                    <button
                        key={type.id}
                        type="button"
                        onClick={() => {
                            setMealType(type.id);
                            if (!hasEditedTime) {
                                setMealTime(defaultTimeForMealSlot(type.id, date));
                            }
                        }}
                        className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                            mealType === type.id
                                ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs'
                                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                    >
                        {type.label}
                    </button>
                ))}
            </div>
            <label className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3 py-1.5">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
                    <Clock className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
                    Horario
                </span>
                <input
                    type="time"
                    aria-label="Horario de la comida"
                    value={mealTime}
                    onChange={(e) => {
                        setMealTime(e.target.value);
                        setHasEditedTime(true);
                    }}
                    className="bg-transparent text-xs font-semibold text-[var(--text-primary)] tabular-nums focus:outline-none"
                />
            </label>
        </div>
    );

    const filteredIngredients = systemIngredients
        .filter((ing) => !ingredientSearch.trim() || ing.name.toLowerCase().includes(ingredientSearch.trim().toLowerCase()))
        .slice(0, 20);

    const modalContent = (
        <div
            className={isAiFullscreen ? 'fixed inset-0 z-[100]' : 'mobile-sheet-root fixed inset-0 z-[100] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4'}
            role="dialog"
            aria-modal="true"
            aria-labelledby={isAiFullscreen ? undefined : 'meal-modal-title'}
            aria-label={isAiFullscreen ? fullscreenAriaLabel : undefined}
            onClick={(e) => {
                if (!isAiFullscreen && e.target === e.currentTarget) onClose();
            }}
        >
            <div className={isAiFullscreen ? undefined : 'mobile-sheet-panel bg-[var(--surface-page)] border border-[var(--border-subtle)] rounded-t-[24px] sm:rounded-2xl w-full max-w-lg shadow-2xl flex flex-col max-h-[92dvh] sm:max-h-[85vh] overflow-hidden'}>
                {/* Header */}
                {!isAiFullscreen && (
                    <div className="flex items-center justify-between px-4 py-2.5 sm:px-5 sm:py-3 border-b border-[var(--border-subtle)] shrink-0">
                        <div className="flex items-center gap-2 min-w-0">
                            {(step !== 'MAIN' || ((activeTab === 'CUSTOM' || activeTab === 'MANUAL') && (initialTab ?? 'AI') === 'AI')) && (
                                <button
                                    type="button"
                                    aria-label="Volver"
                                    onClick={() => {
                                        if (step !== 'MAIN') {
                                            resetRecipeForm();
                                            setStep('MAIN');
                                        } else {
                                            setActiveTab('AI');
                                            setAiStage('CAMERA');
                                            setAiStageFullscreen(true);
                                        }
                                    }}
                                    className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                                >
                                    <ArrowLeft className="w-4.5 h-4.5" aria-hidden="true" />
                                </button>
                            )}
                            <h2 id="meal-modal-title" className="truncate text-[15px] sm:text-[17px] font-semibold tracking-[-0.01em] text-[var(--text-primary)] flex items-center gap-2">
                                {activeTab === 'CUSTOM' && step === 'MAIN' ? (
                                    <Bookmark className="w-4 h-4 shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
                                ) : (
                                    <Utensils className="w-4 h-4 shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
                                )}
                                <span className="truncate">
                                    {step === 'MAIN'
                                        ? activeTab === 'CUSTOM'
                                            ? 'Mis Comidas'
                                            : activeTab === 'MANUAL'
                                                ? 'Registrar manualmente'
                                                : aiStage === 'REVIEW'
                                                    ? 'Editar comida'
                                                    : aiStage === 'TEXT_INPUT'
                                                        ? 'Describir comida'
                                                        : aiStage === 'ANALYZING'
                                                            ? 'Analizando comida'
                                                            : 'Registrar Comida'
                                        : editingCustomFoodId
                                            ? 'Editar Plato Personalizado'
                                            : 'Crear Plato Personalizado'}
                                </span>
                            </h2>
                        </div>
                        <button
                            type="button"
                            aria-label="Cerrar registro de comida"
                            onClick={onClose}
                            className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-raised)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                        >
                            <X className="w-4.5 h-4.5" aria-hidden="true" />
                        </button>
                    </div>
                )}

                {/* Body Content */}
                <div className={isAiFullscreen ? undefined : 'flex-1 overflow-y-auto overscroll-contain px-3.5 py-2.5 sm:px-5 sm:py-4 scrollbar-thin scrollbar-thumb-zinc-700 scrollbar-track-transparent'}>
                    {step === 'MAIN' && (
                        <div className={isAiFullscreen ? undefined : activeTab === 'AI' ? 'space-y-3' : 'space-y-4'}>
                            {(activeTab === 'CUSTOM' || activeTab === 'MANUAL') && mealTypeSelector}

                            {activeTab === 'AI' && (
                                <MealPhotoAnalyzer
                                    mealType={mealType}
                                    mealTime={mealTime}
                                    onMealTypeChange={(nextType) => {
                                        setMealType(nextType);
                                        if (!hasEditedTime) {
                                            setMealTime(defaultTimeForMealSlot(nextType, date));
                                        }
                                    }}
                                    onMealTimeChange={(nextTime) => {
                                        setMealTime(nextTime);
                                        setHasEditedTime(true);
                                    }}
                                    dailyProgress={dailyProgressSnapshot}
                                    onStageChange={(nextStage, meta) => {
                                        setAiStage(nextStage);
                                        if (meta) {
                                            setAiStageFullscreen(meta.isFullscreen);
                                        }
                                    }}
                                    onClose={onClose}
                                    onOpenCustomMeals={() => setActiveTab('CUSTOM')}
                                    onOpenManualMeal={() => setActiveTab('MANUAL')}
                                    onConfirmMeal={handleConfirmAiMeal}
                                />
                            )}

                            {activeTab === 'MANUAL' && (
                                <form id="manual-meal-form" onSubmit={handleSaveManualMeal} className="space-y-3.5">
                                    {manualError && (
                                        <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-400">
                                            {manualError}
                                        </div>
                                    )}

                                    <div>
                                        <label htmlFor="manual-meal-name" className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                                            Nombre de la comida
                                        </label>
                                        <input
                                            id="manual-meal-name"
                                            type="text"
                                            required
                                            maxLength={200}
                                            placeholder="Ej: Ensalada proteica con pollo"
                                            value={manualMeal.name}
                                            onChange={(e) => setManualMeal((prev) => ({ ...prev, name: e.target.value }))}
                                            className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3.5 text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--focus-ring)] focus:outline-none"
                                        />
                                    </div>

                                    <div>
                                        <label htmlFor="manual-meal-calories" className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                                            Calorías (kcal)
                                        </label>
                                        <input
                                            id="manual-meal-calories"
                                            type="number"
                                            inputMode="numeric"
                                            min="1"
                                            max="25000"
                                            required
                                            placeholder="Ej: 600"
                                            value={manualMeal.calories}
                                            onChange={(e) => setManualMeal((prev) => ({ ...prev, calories: e.target.value }))}
                                            className="min-h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3.5 text-base font-bold text-[var(--text-primary)] tabular-nums placeholder:font-normal placeholder:text-[var(--text-muted)] focus:border-[var(--focus-ring)] focus:outline-none"
                                        />
                                    </div>

                                    <div className="grid grid-cols-3 gap-2">
                                        <div>
                                            <label htmlFor="manual-meal-prot" className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                                                Proteínas (g)
                                            </label>
                                            <input
                                                id="manual-meal-prot"
                                                type="number"
                                                inputMode="decimal"
                                                min="0"
                                                max="2000"
                                                step="0.1"
                                                placeholder="0"
                                                value={manualMeal.proteinG}
                                                onChange={(e) => setManualMeal((prev) => ({ ...prev, proteinG: e.target.value }))}
                                                className="min-h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-2.5 text-base text-[var(--text-primary)] tabular-nums focus:border-[var(--focus-ring)] focus:outline-none"
                                            />
                                        </div>
                                        <div>
                                            <label htmlFor="manual-meal-carb" className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                                                Carbos (g)
                                            </label>
                                            <input
                                                id="manual-meal-carb"
                                                type="number"
                                                inputMode="decimal"
                                                min="0"
                                                max="2000"
                                                step="0.1"
                                                placeholder="0"
                                                value={manualMeal.carbG}
                                                onChange={(e) => setManualMeal((prev) => ({ ...prev, carbG: e.target.value }))}
                                                className="min-h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-2.5 text-base text-[var(--text-primary)] tabular-nums focus:border-[var(--focus-ring)] focus:outline-none"
                                            />
                                        </div>
                                        <div>
                                            <label htmlFor="manual-meal-fat" className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                                                Grasas (g)
                                            </label>
                                            <input
                                                id="manual-meal-fat"
                                                type="number"
                                                inputMode="decimal"
                                                min="0"
                                                max="2000"
                                                step="0.1"
                                                placeholder="0"
                                                value={manualMeal.fatG}
                                                onChange={(e) => setManualMeal((prev) => ({ ...prev, fatG: e.target.value }))}
                                                className="min-h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-2.5 text-base text-[var(--text-primary)] tabular-nums focus:border-[var(--focus-ring)] focus:outline-none"
                                            />
                                        </div>
                                    </div>

                                    <button
                                        type="submit"
                                        className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[var(--accent-fill)] px-4 text-[15px] font-semibold text-[var(--on-accent)] transition-transform duration-100 active:scale-[0.98]"
                                    >
                                        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                                        Guardar comida
                                    </button>
                                </form>
                            )}

                            {activeTab === 'CUSTOM' && (
                                <div className="space-y-4">
                                    <div className="flex justify-between items-center mb-2 gap-2">
                                        <p className="text-xs text-[var(--text-muted)] font-semibold">Tus recetas frecuentes</p>
                                        <button
                                            type="button"
                                            onClick={handleOpenCreateCustom}
                                            className="min-h-9 shrink-0 text-xs bg-[var(--surface-inset)] border border-[var(--border-subtle)] text-[var(--accent-text)] font-bold px-3 py-1.5 rounded-lg hover:bg-[var(--surface-raised)] transition-colors flex items-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                                        >
                                            <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Nuevo
                                        </button>
                                    </div>

                                    {isLoadingCustom ? (
                                        <div className="py-10 flex justify-center">
                                            <Loader2 className="w-6 h-6 animate-spin text-[var(--text-muted)]" aria-hidden="true" />
                                        </div>
                                    ) : customFoods.length === 0 ? (
                                        <div className="text-center py-10 px-4 text-sm text-[var(--text-muted)] bg-[var(--surface-inset)] rounded-xl border border-dashed border-[var(--border-subtle)] space-y-3">
                                            <p>Aún no tienes platillos personalizados creados.</p>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setActiveTab('AI');
                                                    setAiStage('TEXT_INPUT');
                                                }}
                                                className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--accent-fill)]/12 px-3.5 text-xs font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-fill)]/20"
                                            >
                                                O describí tu comida con IA
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="space-y-2">
                                            {customFoods.map((food) => {
                                                const isDeleting = deletingFoodId === food.id;
                                                const isPendingSync =
                                                    food.id.startsWith('temp_') || updatingFoodId === food.id;
                                                return (
                                                    <div
                                                        key={food.id}
                                                        className="w-full min-h-14 flex items-center gap-2 p-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-inset)]/60 transition-colors"
                                                    >
                                                        <button
                                                            type="button"
                                                            onClick={() => handleLogCustomFood(food)}
                                                            disabled={isDeleting || isPendingSync}
                                                            className="min-w-0 flex-1 flex items-center gap-2 p-1.5 rounded-lg text-left group cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                                                        >
                                                            <div className="min-w-0 flex-1">
                                                                <div
                                                                    dir="auto"
                                                                    className="font-bold text-sm text-[var(--text-primary)] group-hover:text-[var(--accent-text)] transition-colors line-clamp-2 [overflow-wrap:anywhere]"
                                                                >
                                                                    {food.name}
                                                                </div>
                                                                <div className="text-xs text-[var(--text-muted)] mt-1 flex flex-wrap gap-2 tabular-nums">
                                                                    <span className="inline-flex items-center gap-1">
                                                                        <Flame className="h-3 w-3 text-[var(--accent-text)]" aria-hidden="true" />
                                                                        {Math.round(food.calories).toLocaleString('es-AR')} kcal
                                                                    </span>
                                                                    <span aria-hidden="true">|</span>
                                                                    <span>P: {food.proteinG}g</span>
                                                                    <span>C: {food.carbG}g</span>
                                                                    <span>G: {food.fatG}g</span>
                                                                </div>
                                                            </div>
                                                            <span className="text-[var(--accent-text)] p-1.5 rounded-lg shrink-0">
                                                                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                                                            </span>
                                                        </button>

                                                        <div className="flex shrink-0 items-center gap-1 border-l border-[var(--divider)] pl-1.5">
                                                            <button
                                                                type="button"
                                                                onClick={() => handleOpenEditCustom(food)}
                                                                disabled={isDeleting || isPendingSync}
                                                                aria-label={`Editar ${food.name}`}
                                                                title="Editar platillo"
                                                                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)] transition-colors disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                                                            >
                                                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => void handleDeleteCustomFood(food)}
                                                                disabled={isDeleting || isPendingSync}
                                                                aria-label={`Eliminar ${food.name}`}
                                                                title="Eliminar platillo"
                                                                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-red-500/10 hover:text-red-500 transition-colors disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                                                            >
                                                                {isDeleting ? (
                                                                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                                                ) : (
                                                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                                                )}
                                                            </button>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}

                    {step === 'CREATE_CUSTOM' && (
                        <div className="space-y-6">
                            {/* Recipe Form */}
                            <form id="create-custom-form" onSubmit={(e) => void handleSaveCustomFood(e)} className="space-y-4">
                                <div>
                                    <label htmlFor="custom-dish-name" className="text-xs font-semibold text-[var(--text-secondary)] mb-1 block">
                                        Nombre del Platillo *
                                    </label>
                                    <input
                                        id="custom-dish-name"
                                        required
                                        maxLength={200}
                                        type="text"
                                        value={newCustomFood.name}
                                        onChange={(e) => setNewCustomFood({ ...newCustomFood, name: e.target.value })}
                                        className="w-full bg-[var(--surface-inset)] border border-[var(--border-subtle)] rounded-lg px-3 py-2 text-base sm:text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--focus-ring)] focus:ring-2 focus:ring-[var(--focus-ring)]/30"
                                        placeholder="Ej: Avena Mágica"
                                    />
                                </div>

                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                    <div>
                                        <label htmlFor="custom-dish-serving" className="text-xs font-semibold text-[var(--text-secondary)] mb-1 block">
                                            Porción (opcional)
                                        </label>
                                        <input
                                            id="custom-dish-serving"
                                            maxLength={100}
                                            type="text"
                                            value={newCustomFood.servingSize}
                                            onChange={(e) => setNewCustomFood({ ...newCustomFood, servingSize: e.target.value })}
                                            className="w-full bg-[var(--surface-inset)] border border-[var(--border-subtle)] rounded-lg px-3 py-2 text-base sm:text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--focus-ring)]"
                                            placeholder="Ej: 1 bowl"
                                        />
                                    </div>
                                    <div>
                                        <label htmlFor="custom-dish-desc" className="text-xs font-semibold text-[var(--text-secondary)] mb-1 block">
                                            Notas (opcional)
                                        </label>
                                        <input
                                            id="custom-dish-desc"
                                            maxLength={500}
                                            type="text"
                                            value={newCustomFood.description}
                                            onChange={(e) => setNewCustomFood({ ...newCustomFood, description: e.target.value })}
                                            className="w-full bg-[var(--surface-inset)] border border-[var(--border-subtle)] rounded-lg px-3 py-2 text-base sm:text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--focus-ring)]"
                                            placeholder="Ej: Post-entreno"
                                        />
                                    </div>
                                </div>

                                {/* Ingredients Section */}
                                <div className="pt-2 border-t border-[var(--border-subtle)]">
                                    <div className="flex justify-between items-center mb-3">
                                        <p className="text-xs font-semibold text-[var(--text-secondary)]">Ingredientes</p>
                                        {!isSelectingIngredient && (
                                            <button
                                                type="button"
                                                onClick={() => setIsSelectingIngredient(true)}
                                                className="min-h-9 px-2.5 rounded-lg text-[var(--accent-text)] hover:bg-[var(--surface-inset)] text-xs font-bold flex items-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                                            >
                                                <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Añadir
                                            </button>
                                        )}
                                    </div>

                                    {/* Selected Ingredients List */}
                                    {recipeIngredients.length > 0 ? (
                                        <div className="space-y-2 mb-4">
                                            {recipeIngredients.map((item, index) => (
                                                <div key={`${item.ingredientId}-${index}`} className="flex items-center gap-2 p-2 rounded-lg bg-[var(--surface-card)] border border-[var(--border-subtle)]">
                                                    <div className="flex-1 min-w-0">
                                                        <p className="text-sm text-[var(--text-primary)] font-semibold truncate">
                                                            {item.ingredient?.name ?? 'Ingrediente'}
                                                        </p>
                                                        <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                                                            {item.ingredient
                                                                ? `${(item.ingredient.caloriesPer100g * (item.weightGrams / 100)).toFixed(0)} kcal`
                                                                : `${item.weightGrams} g`}
                                                        </p>
                                                    </div>
                                                    <div className="flex items-center gap-1.5">
                                                        <div className="relative">
                                                            <input
                                                                type="number"
                                                                min="1"
                                                                max="5000"
                                                                aria-label={`Gramos de ${item.ingredient?.name ?? 'ingrediente'}`}
                                                                value={item.weightGrams}
                                                                onChange={(e) => updateIngredientWeight(index, Number(e.target.value))}
                                                                className="w-18 bg-[var(--surface-inset)] border border-[var(--border-subtle)] rounded-md py-1.5 pl-2 pr-6 text-xs text-right text-[var(--text-primary)] tabular-nums focus:border-[var(--focus-ring)] focus:outline-none"
                                                            />
                                                            <span className="absolute right-2 top-1.5 text-xs text-[var(--text-muted)] pointer-events-none">g</span>
                                                        </div>
                                                        <button
                                                            type="button"
                                                            aria-label={`Quitar ${item.ingredient?.name ?? 'ingrediente'}`}
                                                            onClick={() => removeIngredient(index)}
                                                            className="flex h-9 w-9 cursor-pointer items-center justify-center hover:bg-[var(--surface-inset)] rounded-md text-[var(--text-muted)] hover:text-[var(--status-danger)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                                                        >
                                                            <X className="w-4 h-4" aria-hidden="true" />
                                                        </button>
                                                    </div>
                                                </div>
                                            ))}
                                            <div className="flex justify-between items-center p-3 mt-4 bg-[var(--surface-inset)] border border-[var(--border-subtle)] rounded-xl">
                                                <div>
                                                    <p className="text-[11px] text-[var(--accent-text)] font-bold">Total Estimado</p>
                                                    <p className="text-lg font-black text-[var(--text-primary)] tabular-nums">
                                                        {Math.round(currentRecipeMacros.cals).toLocaleString('es-AR')}{' '}
                                                        <span className="text-xs text-[var(--text-muted)] font-bold">kcal</span>
                                                    </p>
                                                </div>
                                                <div className="flex gap-3 text-xs text-[var(--text-secondary)] tabular-nums">
                                                    <span className="flex flex-col items-center">
                                                        <span className="font-bold text-[10px]" style={{ color: 'var(--chart-protein)' }}>P</span>
                                                        {currentRecipeMacros.p.toFixed(1)}g
                                                    </span>
                                                    <span className="flex flex-col items-center">
                                                        <span className="font-bold text-[10px]" style={{ color: 'var(--chart-carb)' }}>C</span>
                                                        {currentRecipeMacros.c.toFixed(1)}g
                                                    </span>
                                                    <span className="flex flex-col items-center">
                                                        <span className="font-bold text-[10px]" style={{ color: 'var(--chart-fat)' }}>G</span>
                                                        {currentRecipeMacros.f.toFixed(1)}g
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    ) : (
                                        !isSelectingIngredient && (
                                            <div className="text-center py-6 text-sm text-[var(--text-muted)] border border-dashed border-[var(--border-subtle)] rounded-xl bg-[var(--surface-inset)]">
                                                <Utensils className="w-5 h-5 mx-auto mb-2 text-[var(--text-muted)]" aria-hidden="true" />
                                                Empieza añadiendo ingredientes<br />para calcular los macros.
                                            </div>
                                        )
                                    )}

                                    {/* Ingredient Picker Overlay (Local systemIngredients) */}
                                    {isSelectingIngredient && (
                                        <div className="mt-2 bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-xl p-3 shadow-lg">
                                            <div className="flex justify-between items-center mb-2">
                                                <label htmlFor="ingredient-search-input" className="text-xs text-[var(--text-secondary)] font-bold">
                                                    Buscar ingrediente base
                                                </label>
                                                <button
                                                    type="button"
                                                    aria-label="Cerrar buscador de ingredientes"
                                                    onClick={() => setIsSelectingIngredient(false)}
                                                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-inset)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                                                >
                                                    <X className="w-4 h-4" aria-hidden="true" />
                                                </button>
                                            </div>
                                            <div className="relative mb-2">
                                                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" aria-hidden="true" />
                                                <input
                                                    id="ingredient-search-input"
                                                    type="text"
                                                    autoFocus
                                                    value={ingredientSearch}
                                                    onChange={(e) => setIngredientSearch(e.target.value)}
                                                    placeholder="Ej: Huevo, Pollo, Avena..."
                                                    className="w-full bg-[var(--surface-inset)] border border-[var(--border-subtle)] rounded-lg pl-9 pr-3 py-2 text-base sm:text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--focus-ring)] focus:outline-none"
                                                />
                                            </div>
                                            <div className="max-h-44 overflow-y-auto space-y-1 scrollbar-thin">
                                                {filteredIngredients.length === 0 ? (
                                                    <p className="py-4 text-center text-xs text-[var(--text-muted)]">
                                                        No encontramos ingredientes base con ese nombre.
                                                    </p>
                                                ) : (
                                                    filteredIngredients.map((ing) => (
                                                        <button
                                                            key={ing.id}
                                                            type="button"
                                                            onClick={() => addIngredientToRecipe(ing)}
                                                            className="w-full text-left p-2 hover:bg-[var(--surface-inset)] rounded-lg flex flex-col group overflow-hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                                                        >
                                                            <span className="text-sm font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-text)] truncate w-full">
                                                                {ing.name}
                                                            </span>
                                                            <span className="text-xs text-[var(--text-muted)] truncate w-full tabular-nums">
                                                                {ing.caloriesPer100g} kcal / 100g · P: {ing.proteinPer100g}g · C: {ing.carbPer100g}g · G: {ing.fatPer100g}g
                                                            </span>
                                                        </button>
                                                    ))
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </form>
                        </div>
                    )}
                </div>

                {/* Footer Controls */}
                {step === 'CREATE_CUSTOM' && (
                    <div className="p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] border-t border-[var(--border-subtle)] bg-[var(--surface-page)] shrink-0 z-10">
                        <button
                            type="submit"
                            form="create-custom-form"
                            disabled={isSaving || !newCustomFood.name.trim() || recipeIngredients.length === 0}
                            className="w-full min-h-12 flex justify-center items-center gap-2 bg-[var(--accent-fill)] text-[var(--on-accent)] font-bold py-3 rounded-xl transition-opacity disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                        >
                            {isSaving ? (
                                <><Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> Guardando Platillo...</>
                            ) : (
                                <><Utensils className="w-5 h-5" aria-hidden="true" /> {editingCustomFoodId ? 'Actualizar Platillo' : 'Guardar Platillo'}</>
                            )}
                        </button>
                    </div>
                )}
            </div>
        </div>
    );

    if (typeof document === 'undefined') return modalContent;
    return createPortal(modalContent, document.body);
}
