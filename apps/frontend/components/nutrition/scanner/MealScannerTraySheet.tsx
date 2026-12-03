'use client';

import { CheckCircle2, Clock, Pencil, Plus, Trash2, Utensils } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { formatCaloriesDisplay, MealMacroTotals } from '@/lib/utils/mealMath';
import {
  REDUCED_MOTION_TRANSITION,
  SHEET_ENTER_SPRING,
} from '@/lib/motion/sheetPhysics';
import {
  MEAL_TYPE_LABELS,
  MealTypeOption,
  ScannedMealItem,
} from './types';

interface MealScannerTraySheetProps {
  items: ScannedMealItem[];
  totals: MealMacroTotals;
  mealType: MealTypeOption;
  mealTime: string;
  fallbackPhotoUrl: string | null;
  onMealTypeChange: (next: MealTypeOption) => void;
  onMealTimeChange?: (next: string) => void;
  onDiscard: () => void;
  onEditItem: (itemId: string) => void;
  onAddAnotherScan: () => void;
  onRegister: () => void;
}

export function MealScannerTraySheet({
  items,
  totals,
  mealType,
  mealTime,
  fallbackPhotoUrl,
  onMealTypeChange,
  onMealTimeChange,
  onDiscard,
  onEditItem,
  onAddAnotherScan,
  onRegister,
}: MealScannerTraySheetProps) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      initial={reduceMotion ? { opacity: 0 } : { y: 40, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={reduceMotion ? REDUCED_MOTION_TRANSITION : SHEET_ENTER_SPRING}
      className="relative z-20 flex max-h-[64dvh] w-full flex-col rounded-t-[28px] border-t border-[var(--border-subtle)] bg-[var(--surface-page)] text-[var(--text-primary)] shadow-[0_-14px_42px_rgba(0,0,0,0.45)]"
    >
      {/* Drag Handle */}
      <div className="flex justify-center pt-2.5 pb-1" aria-hidden="true">
        <span className="h-1 w-10 rounded-full bg-[var(--border-subtle)]" />
      </div>

      {/* Header: Mi comida xN + Trash */}
      <div className="flex items-start justify-between gap-3 px-5 pt-1.5 pb-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="text-[22px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
              Mi comida
            </h2>
            <span className="inline-flex items-center rounded-full bg-[var(--surface-inset)] px-2.5 py-0.5 text-[12px] font-bold text-[var(--text-secondary)] tabular-nums">
              x{items.length}
            </span>
          </div>

          {/* Meal slot + time row */}
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[12.5px] text-[var(--text-muted)]">
            <select
              aria-label="Momento del día"
              value={mealType}
              onChange={(e) => onMealTypeChange(e.target.value as MealTypeOption)}
              className="cursor-pointer rounded-lg bg-[var(--surface-inset)] px-2 py-1 text-[12px] font-semibold text-[var(--text-secondary)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              {(Object.keys(MEAL_TYPE_LABELS) as MealTypeOption[]).map((key) => (
                <option key={key} value={key}>
                  {MEAL_TYPE_LABELS[key]}
                </option>
              ))}
            </select>

            {onMealTimeChange ? (
              <label className="inline-flex items-center gap-1 rounded-lg bg-[var(--surface-inset)] px-2 py-1 text-[12px] font-semibold text-[var(--text-secondary)]">
                <Clock className="h-3 w-3 text-[var(--accent-text)]" aria-hidden="true" />
                <input
                  type="time"
                  aria-label="Horario de la comida"
                  value={mealTime}
                  onChange={(e) => onMealTimeChange(e.target.value)}
                  className="bg-transparent text-[12px] font-semibold text-[var(--text-primary)] tabular-nums focus:outline-none"
                />
              </label>
            ) : (
              <span className="tabular-nums">Hoy · {mealTime}</span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onDiscard}
          aria-label="Descartar comida"
          className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--surface-inset)] text-[var(--text-muted)] transition-colors hover:text-[var(--status-danger)] active:scale-95"
        >
          <Trash2 className="h-4.5 w-4.5" aria-hidden="true" />
        </button>
      </div>

      {/* Scrollable Items List */}
      <div className="flex-1 overflow-y-auto overscroll-contain px-5">
        <div className="divide-y divide-[var(--divider)] rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
          {items.map((item) => {
            const thumb = item.photoUrl ?? fallbackPhotoUrl;
            const portion = item.servingLabel?.trim() || `${Math.round(item.estimatedGrams)} g`;
            return (
              <div
                key={item.id}
                className="flex items-center gap-3 px-3.5 py-2.5"
              >
                <button
                  type="button"
                  onClick={() => onEditItem(item.id)}
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[var(--border-subtle)] bg-[var(--surface-inset)]">
                    {thumb ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={thumb}
                        alt=""
                        aria-hidden="true"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Utensils
                        className="h-4.5 w-4.5 text-[var(--text-muted)]"
                        aria-hidden="true"
                      />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[14.5px] font-semibold text-[var(--text-primary)]">
                        {item.name}
                      </span>
                      <CheckCircle2
                        className="h-3.5 w-3.5 shrink-0 text-[var(--status-success)]"
                        aria-hidden="true"
                      />
                    </div>
                    <p className="mt-0.5 truncate text-[12px] text-[var(--text-muted)] tabular-nums">
                      {portion} · {formatCaloriesDisplay(item.calories)} kcal
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onEditItem(item.id)}
                  aria-label={`Editar ${item.name}`}
                  className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--surface-inset)] text-[var(--text-secondary)] transition-transform duration-100 active:scale-95"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Sticky Footer: + Add Another | Registrar X kcal */}
      <div className="mt-3 flex items-center gap-3 border-t border-[var(--border-subtle)] bg-[var(--surface-page)] px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={onAddAnotherScan}
          aria-label="Agregar otro alimento"
          className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs transition-transform duration-100 active:scale-95"
        >
          <Plus className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onRegister}
          disabled={items.length === 0}
          className="flex min-h-12 flex-1 cursor-pointer items-center justify-center rounded-full bg-[var(--accent-fill)] px-5 text-[15px] font-bold text-[var(--on-accent)] shadow-md transition-transform duration-100 active:scale-[0.98] disabled:opacity-45 tabular-nums"
        >
          Registrar {totals.calories} kcal
        </button>
      </div>
    </motion.div>
  );
}
