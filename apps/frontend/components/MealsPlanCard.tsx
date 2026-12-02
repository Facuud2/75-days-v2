'use client';

import { useMemo, useState } from 'react';
import { CalendarClock, Check, ChevronRight, Clock, Plus, Sparkles } from 'lucide-react';
import { MealRoutine, MealRoutineItem } from '@/lib/api/health';
import { formatMealTime } from '@/lib/utils/mealTime';
import MealThumbnail from './MealThumbnail';

interface MealPlanItem {
  id: string;
  name: string;
  calories: number;
  prepTimeMin?: number;
  mealType?: string;
  photoUrl?: string | null;
  createdAt?: string;
}

type SlotFilterId = 'all' | 'breakfast' | 'lunch' | 'snack' | 'dinner';

const SLOT_LABELS: Record<string, string> = {
  breakfast: 'Desayuno',
  lunch: 'Almuerzo',
  snack: 'Merienda / Snack',
  dinner: 'Cena',
};

const SLOT_FILTERS: { id: SlotFilterId; label: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'breakfast', label: 'Desayuno' },
  { id: 'lunch', label: 'Almuerzo' },
  { id: 'snack', label: 'Merienda' },
  { id: 'dinner', label: 'Cena' },
];

interface MealsPlanCardProps {
  meals: MealPlanItem[];
  onMealPress: (meal: MealPlanItem) => void;
  activeRoutine?: MealRoutine | null;
  pendingPlannedItems?: MealRoutineItem[];
  onLogPlannedItem?: (item: MealRoutineItem) => void;
  onApplyAllPlanned?: () => void;
  onOpenRoutineBuilder?: () => void;
  onOpenAiRecommendations?: () => void;
  className?: string;
}

/**
 * Tarjeta "Plan de comidas" estilo BitePal con filtro por turno.
 * Combina comidas registradas del día con comidas pendientes de la rutina activa
 * (con registro directo en 1 toque) y accesos a Rutina / Recomendaciones IA.
 */
const MEALS_PAGE_SIZE = 20;

export default function MealsPlanCard({
  meals,
  onMealPress,
  activeRoutine,
  pendingPlannedItems = [],
  onLogPlannedItem,
  onApplyAllPlanned,
  onOpenRoutineBuilder,
  onOpenAiRecommendations,
  className,
}: MealsPlanCardProps) {
  const [activeSlot, setActiveSlot] = useState<SlotFilterId>('all');
  const [visibleCount, setVisibleCount] = useState(MEALS_PAGE_SIZE);

  const filteredPending = useMemo(
    () =>
      activeSlot === 'all'
        ? pendingPlannedItems
        : pendingPlannedItems.filter((item) => item.mealType === activeSlot),
    [pendingPlannedItems, activeSlot]
  );

  const filteredMeals = useMemo(
    () =>
      activeSlot === 'all'
        ? meals
        : meals.filter((meal) => meal.mealType === activeSlot),
    [meals, activeSlot]
  );

  const hasAnything = filteredMeals.length > 0 || filteredPending.length > 0;

  return (
    <section
      aria-label="Plan de comidas"
      className={`rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-0 shadow-[0_2px_12px_rgba(0,0,0,0.03)] dark:shadow-none ${className ?? ''}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4 pb-2.5">
        <div className="min-w-0 flex-1">
          <h2 className="text-[16px] font-bold tracking-[-0.01em] text-[var(--text-primary)]">
            Plan de comidas
          </h2>
          {activeRoutine ? (
            <p className="mt-0.5 line-clamp-2 text-[11.5px] text-[var(--text-muted)] [overflow-wrap:anywhere]">
              Rutina activa:{' '}
              <span dir="auto" className="font-semibold text-[var(--accent-text)]">
                {activeRoutine.name}
              </span>
            </p>
          ) : null}
        </div>

        {onOpenRoutineBuilder || onOpenAiRecommendations ? (
          <div className="flex items-center gap-1.5">
            {onOpenRoutineBuilder ? (
              <button
                type="button"
                onClick={onOpenRoutineBuilder}
                className="flex min-h-11 sm:min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                Rutina
              </button>
            ) : null}
            {onOpenAiRecommendations ? (
              <button
                type="button"
                onClick={onOpenAiRecommendations}
                className="flex min-h-11 sm:min-h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--accent-fill)]/15 px-3 text-xs font-semibold text-[var(--accent-text)] transition-colors hover:bg-[var(--accent-fill)]/25 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Ideas IA
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Pills de filtro por turno */}
      <div
        role="tablist"
        aria-label="Filtrar comidas por turno"
        className="flex items-center gap-1.5 overflow-x-auto px-4 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {SLOT_FILTERS.map((slot) => {
          const isSelected = activeSlot === slot.id;
          return (
            <button
              key={slot.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => {
                setActiveSlot(slot.id);
                setVisibleCount(MEALS_PAGE_SIZE);
              }}
              className={`min-h-11 sm:min-h-9 shrink-0 cursor-pointer rounded-full px-3.5 text-[12px] font-semibold transition-colors active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                isSelected
                  ? 'bg-[var(--accent-fill)] text-[var(--on-accent)]'
                  : 'border border-[var(--border-subtle)] bg-[var(--surface-inset)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {slot.label}
            </button>
          );
        })}
      </div>

      {/* Pending Planned Items from Active Routine (flat dashed rows, zero nested cards) */}
      {filteredPending.length > 0 ? (
        <div className="space-y-2 border-t border-[var(--divider)] px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-semibold text-[var(--text-muted)]">
              Pendientes de tu rutina ({filteredPending.length})
            </span>
            {onApplyAllPlanned && pendingPlannedItems.length > 1 && activeSlot === 'all' ? (
              <button
                type="button"
                onClick={onApplyAllPlanned}
                className="min-h-9 cursor-pointer text-[12px] font-semibold text-[var(--accent-text)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                Registrar todo el día
              </button>
            ) : null}
          </div>
          {filteredPending.map((item, idx) => {
            const slotName = SLOT_LABELS[item.mealType] ?? item.mealType;
            return (
              <div
                key={item.id ?? `${item.name}-${idx}`}
                className="flex items-center justify-between gap-3 rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--surface-inset)]/40 px-3.5 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <p
                    dir="auto"
                    className="line-clamp-2 text-[14px] font-semibold leading-[1.3] text-[var(--text-primary)] [overflow-wrap:anywhere]"
                  >
                    {item.name}
                  </p>
                  <p className="mt-0.5 text-[12px] text-[var(--text-muted)] tabular-nums">
                    {Math.round(item.calories).toLocaleString('es-AR')} kcal · {slotName} · P{' '}
                    {Math.round(item.proteinG).toLocaleString('es-AR')}g
                  </p>
                </div>
                {onLogPlannedItem ? (
                  <button
                    type="button"
                    onClick={() => onLogPlannedItem(item)}
                    className="flex min-h-11 sm:min-h-9 shrink-0 cursor-pointer items-center gap-1 rounded-full bg-[var(--accent-fill)] px-3.5 text-xs font-semibold text-[var(--on-accent)] transition-opacity hover:opacity-90 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Registrar
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}

      <div className="divide-y divide-[var(--divider)] overflow-hidden rounded-b-[24px] border-t border-[var(--divider)]">
        {!hasAnything ? (
          <div className="px-4 py-8 text-center">
            <p className="text-[13px] text-[var(--text-muted)]">
              {activeSlot === 'all'
                ? 'Sin comidas registradas hoy'
                : `Sin comidas registradas en ${SLOT_FILTERS.find((s) => s.id === activeSlot)?.label.toLowerCase()}`}
            </p>
          </div>
        ) : filteredMeals.length === 0 ? null : (
          <>
            {filteredMeals.slice(0, visibleCount).map((meal) => {
              const timeLabel = formatMealTime(meal.createdAt);
              const slotLabel = meal.mealType ? SLOT_LABELS[meal.mealType] ?? meal.mealType : null;
              return (
                <button
                  key={meal.id}
                  type="button"
                  onClick={() => onMealPress(meal)}
                  className="flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--surface-inset)]/60 active:bg-[var(--surface-inset)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--focus-ring)]"
                >
                  <MealThumbnail mealType={meal.mealType} photoUrl={meal.photoUrl} size={48} />
                  <div className="min-w-0 flex-1">
                    <p
                      id={`meal-plan-name-${meal.id}`}
                      dir="auto"
                      className="line-clamp-2 text-[15px] font-semibold leading-[1.35] text-[var(--text-primary)] [overflow-wrap:anywhere]"
                    >
                      {meal.name}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] text-[var(--text-muted)] tabular-nums">
                      <Check className="h-3 w-3 text-[var(--status-success)]" aria-hidden="true" />
                      <span>{Math.round(meal.calories).toLocaleString('es-AR')} kcal</span>
                      {slotLabel ? <span>· {slotLabel}</span> : null}
                      {timeLabel ? (
                        <span className="inline-flex items-center gap-0.5 font-medium text-[var(--text-secondary)]">
                          · <Clock className="h-3 w-3" aria-hidden="true" /> {timeLabel}
                        </span>
                      ) : null}
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                </button>
              );
            })}
            {filteredMeals.length > MEALS_PAGE_SIZE ? (
              <div className="flex items-center justify-center gap-3 px-4 py-3">
                {visibleCount < filteredMeals.length ? (
                  <button
                    type="button"
                    onClick={() => setVisibleCount((c) => c + MEALS_PAGE_SIZE)}
                    className="min-h-10 cursor-pointer rounded-full border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-4 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
                  >
                    Mostrar más (
                    {(filteredMeals.length - visibleCount).toLocaleString('es-AR')} restantes)
                  </button>
                ) : null}
                {visibleCount > MEALS_PAGE_SIZE ? (
                  <button
                    type="button"
                    onClick={() => setVisibleCount(MEALS_PAGE_SIZE)}
                    className="min-h-10 cursor-pointer rounded-full px-3 text-xs font-semibold text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
                  >
                    Mostrar menos
                  </button>
                ) : null}
              </div>
            ) : null}
          </>
        )}
      </div>
    </section>
  );
}
