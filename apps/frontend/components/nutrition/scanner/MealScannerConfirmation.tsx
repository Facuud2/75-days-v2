'use client';

import { useEffect, useState } from 'react';
import { ArrowLeft, Check, Flame, Pencil, Sparkles, Utensils } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { CompressedAiImage } from '@/lib/utils/image';
import {
  formatCaloriesDisplay,
  MealMacroTotals,
  roundMacro,
} from '@/lib/utils/mealMath';
import {
  REDUCED_MOTION_TRANSITION,
  SHEET_ENTER_SPRING,
} from '@/lib/motion/sheetPhysics';
import {
  DailyProgressSnapshot,
  MEAL_TYPE_LABELS,
  MealTypeOption,
  ScannedMealItem,
} from './types';

interface MealScannerConfirmationProps {
  dishName: string;
  coachComment?: string;
  mealType: MealTypeOption;
  mealTime: string;
  capturedImage: CompressedAiImage | null;
  items: ScannedMealItem[];
  totals: MealMacroTotals;
  dailyProgress?: DailyProgressSnapshot;
  onEdit: () => void;
  onDone: () => void;
}

export function MealScannerConfirmation({
  dishName,
  coachComment,
  mealType,
  mealTime,
  capturedImage,
  items,
  totals,
  dailyProgress,
  onEdit,
  onDone,
}: MealScannerConfirmationProps) {
  const reduceMotion = useReducedMotion();
  const [animatedDelta, setAnimatedDelta] = useState(0);
  const [dismissedComment, setDismissedComment] = useState<string | null>(null);
  const trimmedComment = coachComment?.trim() || '';
  const showCoachBubble = Boolean(trimmedComment) && dismissedComment !== trimmedComment;
  const displayedDelta =
    reduceMotion || totals.calories <= 0 ? Math.max(0, totals.calories) : animatedDelta;

  // Smooth +kcal counter animation
  useEffect(() => {
    if (reduceMotion) return;
    const target = Math.max(0, totals.calories);
    if (target === 0) return;
    const durationMs = 550;
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setAnimatedDelta(Math.round(target * eased));
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [totals.calories, reduceMotion]);

  // Ephemeral AI coach speech bubble (auto-dismisses gently)
  useEffect(() => {
    if (!trimmedComment) return;
    const timer = window.setTimeout(() => setDismissedComment(trimmedComment), 5500);
    return () => window.clearTimeout(timer);
  }, [trimmedComment]);

  const dailyGoal = Math.max(1, Math.round(dailyProgress?.dailyGoal ?? 2000));
  const consumedAfter = Math.round(dailyProgress?.consumed ?? totals.calories);
  const caloriePct = Math.min(100, Math.round((consumedAfter / dailyGoal) * 100));
  const isOverGoal = consumedAfter > dailyGoal;

  const macroRows = [
    {
      label: 'Carbos',
      value: roundMacro(dailyProgress?.carbG ?? totals.carbG),
      added: roundMacro(totals.carbG),
      goal: Math.max(1, Math.round(dailyProgress?.carbGoal ?? 200)),
      color: 'var(--chart-carb)',
    },
    {
      label: 'Grasas',
      value: roundMacro(dailyProgress?.fatG ?? totals.fatG),
      added: roundMacro(totals.fatG),
      goal: Math.max(1, Math.round(dailyProgress?.fatGoal ?? 65)),
      color: 'var(--chart-fat)',
    },
    {
      label: 'Proteínas',
      value: roundMacro(dailyProgress?.proteinG ?? totals.proteinG),
      added: roundMacro(totals.proteinG),
      goal: Math.max(1, Math.round(dailyProgress?.proteinGoal ?? 150)),
      color: 'var(--chart-protein)',
    },
  ];

  return (
    <div className="fixed inset-0 z-[100] flex flex-col overflow-hidden bg-[var(--surface-page)] text-[var(--text-primary)]">
      {/* Top Bar */}
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 pt-[max(0.85rem,env(safe-area-inset-top))] pb-3">
        <button
          type="button"
          onClick={onDone}
          aria-label="Cerrar resumen de comida"
          className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[var(--text-primary)] transition-transform duration-100 active:scale-95"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </button>

        <div className="min-w-0 flex-1 text-center">
          <h2 className="truncate text-[16px] font-bold tracking-[-0.015em] text-[var(--text-primary)]">
            {dishName || 'Comida registrada'}
          </h2>
          <p className="text-[12px] text-[var(--text-muted)] tabular-nums">
            {MEAL_TYPE_LABELS[mealType]} · Hoy, {mealTime}
          </p>
        </div>

        <button
          type="button"
          onClick={onEdit}
          aria-label="Editar comida"
          className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--surface-card)] border border-[var(--border-subtle)] text-[var(--text-primary)] transition-transform duration-100 active:scale-95"
        >
          <Pencil className="h-4.5 w-4.5" aria-hidden="true" />
        </button>
      </header>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto overscroll-contain px-5 pt-5 pb-28">
        <div className="mx-auto max-w-lg space-y-5">
          {/* Circular Photo Hero + Ephemeral AI Coach Bubble */}
          <div className="relative flex flex-col items-center">
            <div className="relative h-48 w-48 overflow-hidden rounded-full border-4 border-[var(--surface-card)] bg-[var(--surface-inset)] shadow-lg sm:h-52 sm:w-52">
              {capturedImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={capturedImage.previewUrl}
                  alt={dishName || 'Comida registrada'}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-[var(--accent-text)]">
                  <Utensils className="h-14 w-14" strokeWidth={1.6} aria-hidden="true" />
                </div>
              )}
            </div>

            <AnimatePresence>
              {showCoachBubble ? (
                <motion.button
                  type="button"
                  onClick={() => setDismissedComment(trimmedComment)}
                  initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.96 }}
                  transition={reduceMotion ? REDUCED_MOTION_TRANSITION : SHEET_ENTER_SPRING}
                  title="Tocá para ocultar"
                  className="mt-3 max-w-[300px] cursor-pointer rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 py-2.5 text-left shadow-md"
                >
                  <div className="flex items-start gap-2">
                    <Sparkles
                      className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-text)]"
                      aria-hidden="true"
                    />
                    <p className="text-[13.5px] font-medium leading-snug text-[var(--text-primary)]">
                      {coachComment}
                    </p>
                  </div>
                </motion.button>
              ) : null}
            </AnimatePresence>
          </div>

          {/* Progreso diario Card */}
          <section
            aria-labelledby="daily-progress-heading"
            className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 tabular-nums shadow-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <h3
                id="daily-progress-heading"
                className="text-[14px] font-bold text-[var(--text-primary)]"
              >
                Progreso diario
              </h3>
              <button
                type="button"
                onClick={onEdit}
                className="cursor-pointer rounded-full border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3 py-1 text-[12px] font-semibold text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] active:scale-95"
              >
                Editar
              </button>
            </div>

            <div className="mt-3 flex items-baseline justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Flame className="h-5 w-5 text-[var(--accent-text)]" aria-hidden="true" />
                <span className="text-[26px] font-extrabold leading-none tracking-[-0.03em] text-[var(--text-primary)]">
                  +{displayedDelta} kcal
                </span>
              </div>
              <span className="text-[13px] font-medium text-[var(--text-muted)]">
                {consumedAfter.toLocaleString('es-AR')} / {dailyGoal.toLocaleString('es-AR')} kcal
              </span>
            </div>

            {/* Daily Calorie Bar */}
            <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-inset)]">
              <motion.div
                className="h-full rounded-full"
                style={{
                  backgroundColor: isOverGoal
                    ? 'var(--status-danger)'
                    : 'var(--accent-fill)',
                }}
                initial={{ width: reduceMotion ? `${caloriePct}%` : '0%' }}
                animate={{ width: `${caloriePct}%` }}
                transition={
                  reduceMotion
                    ? REDUCED_MOTION_TRANSITION
                    : { duration: 0.6, ease: [0.22, 1, 0.36, 1] }
                }
              />
            </div>

            {/* Unlocked Macros Breakdown */}
            <div className="mt-4 grid grid-cols-3 gap-2.5">
              {macroRows.map((macro) => {
                const pct = Math.min(100, Math.round((macro.value / macro.goal) * 100));
                return (
                  <div
                    key={macro.label}
                    className="rounded-xl bg-[var(--surface-inset)] px-2.5 py-2.5"
                  >
                    <span
                      className="block text-[11px] font-semibold"
                      style={{ color: macro.color }}
                    >
                      {macro.label}
                    </span>
                    <span className="mt-0.5 block text-[15px] font-bold text-[var(--text-primary)]">
                      +{macro.added}g
                    </span>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-card)]">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: macro.color,
                        }}
                      />
                    </div>
                    <span className="mt-1 block text-[10.5px] text-[var(--text-muted)]">
                      {macro.value} / {macro.goal}g
                    </span>
                  </div>
                );
              })}
            </div>

            {totals.fiberG > 0 || totals.sugarG > 0 ? (
              <div className="mt-3 flex items-center justify-end gap-3 border-t border-[var(--divider)] pt-2 text-[12px] text-[var(--text-muted)]">
                {totals.fiberG > 0 ? <span>Fibra {totals.fiberG}g</span> : null}
                {totals.sugarG > 0 ? <span>Azúcares {totals.sugarG}g</span> : null}
              </div>
            ) : null}
          </section>

          {/* Mi comida Card */}
          <section
            aria-labelledby="my-meal-summary-heading"
            className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-xs"
          >
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <h3
                id="my-meal-summary-heading"
                className="text-[14px] font-bold text-[var(--text-primary)]"
              >
                Mi comida
              </h3>
              <button
                type="button"
                onClick={onEdit}
                className="cursor-pointer rounded-full border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3 py-1 text-[12px] font-semibold text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] active:scale-95"
              >
                Editar datos
              </button>
            </div>

            <div className="divide-y divide-[var(--divider)]">
              {items.map((item) => {
                const portion =
                  item.servingLabel?.trim() || `${Math.round(item.estimatedGrams)}g`;
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 py-2.5 first:pt-1 last:pb-1"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-semibold text-[var(--text-primary)]">
                        {item.name}
                      </p>
                      <p className="mt-0.5 truncate text-[11.5px] text-[var(--text-muted)] tabular-nums">
                        {portion} · P {roundMacro(item.proteinG)}g · C {roundMacro(item.carbG)}g · G{' '}
                        {roundMacro(item.fatG)}g
                      </p>
                    </div>
                    <span className="shrink-0 whitespace-nowrap text-[13.5px] font-bold text-[var(--text-primary)] tabular-nums">
                      {formatCaloriesDisplay(item.calories)} kcal
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>

      {/* Floating Bottom CTA: ✓ Listo */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex justify-center bg-gradient-to-t from-[var(--surface-page)] via-[var(--surface-page)]/90 to-transparent px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={onDone}
          className="pointer-events-auto inline-flex min-h-12 min-w-[160px] cursor-pointer items-center justify-center gap-2 rounded-full bg-[var(--accent-fill)] px-8 text-[15px] font-bold text-[var(--on-accent)] shadow-lg transition-transform duration-100 active:scale-95"
        >
          <Check className="h-4.5 w-4.5" strokeWidth={2.6} aria-hidden="true" />
          Listo
        </button>
      </div>
    </div>
  );
}
