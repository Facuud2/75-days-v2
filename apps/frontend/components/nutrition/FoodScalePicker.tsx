'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Minus, Plus, RotateCcw, Scale } from 'lucide-react';
import type { ServingUnit } from '@/lib/api/health';
import {
  clampPortionAmount,
  formatPortionValue,
  SERVING_UNIT_CONFIGS,
  SERVING_UNITS_ORDER,
} from '@/lib/utils/foodPortion';

export interface FoodScalePickerProps {
  amount: number;
  unit: ServingUnit;
  onAmountChange: (nextAmount: number) => void;
  onUnitChange: (nextUnit: ServingUnit) => void;
  caloriesValue: string;
  onCaloriesChange: (val: string) => void;
  isModified: boolean;
  onReset: () => void;
}

const TICK_SPACING_BY_UNIT: Record<ServingUnit, number> = {
  g: 10,
  ml: 10,
  u: 22,
  porcion: 24,
};

function triggerTickHaptic() {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(4);
    } catch {
      // Ignore environments that block vibrate
    }
  }
}

export default function FoodScalePicker({
  amount,
  unit,
  onAmountChange,
  onUnitChange,
  caloriesValue,
  onCaloriesChange,
  isModified,
  onReset,
}: FoodScalePickerProps) {
  const cfg = SERVING_UNIT_CONFIGS[unit];
  const tickSpacing = TICK_SPACING_BY_UNIT[unit];
  const { min, max, step, majorEvery, midEvery } = cfg;

  const [dragVisualValue, setVisualValue] = useState(amount);
  const [isDragging, setIsDragging] = useState(false);
  const [isCoasting, setIsCoasting] = useState(false);
  const visualValue = isDragging || isCoasting ? dragVisualValue : amount;

  const trackRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const visualRef = useRef(amount);
  const lastEmittedRef = useRef(amount);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startValue: number;
    history: Array<{ x: number; t: number }>;
  } | null>(null);

  const stopAnimation = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setIsCoasting(false);
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  // Keep dial refs synchronized when unit or amount changes externally (reset, unit switch)
  useEffect(() => {
    if (!isDragging && !isCoasting) {
      visualRef.current = amount;
      lastEmittedRef.current = amount;
    }
  }, [amount, unit, isDragging, isCoasting]);

  const emitIfChanged = useCallback(
    (snapped: number) => {
      if (snapped !== lastEmittedRef.current) {
        lastEmittedRef.current = snapped;
        triggerTickHaptic();
        onAmountChange(snapped);
      }
    },
    [onAmountChange]
  );

  const commitSnapped = useCallback(
    (rawVal: number) => {
      const snapped = clampPortionAmount(rawVal, unit);
      visualRef.current = snapped;
      setVisualValue(snapped);
      emitIfChanged(snapped);
      return snapped;
    },
    [unit, emitIfChanged]
  );

  const startMomentum = useCallback(
    (initialVelocityPxPerMs: number) => {
      stopAnimation();
      setIsCoasting(true);
      let velocityStepsPerMs = -(initialVelocityPxPerMs / tickSpacing) * step;
      let lastTime = performance.now();

      const tick = (now: number) => {
        const dt = Math.min(32, Math.max(1, now - lastTime));
        lastTime = now;

        const nextRaw = visualRef.current + velocityStepsPerMs * dt;
        const clamped = Math.min(max, Math.max(min, nextRaw));
        visualRef.current = clamped;
        setVisualValue(clamped);

        const snapped = clampPortionAmount(clamped, unit);
        emitIfChanged(snapped);

        const decay = Math.pow(0.92, dt / 16.67);
        velocityStepsPerMs *= decay;

        const hitBoundary = clamped <= min || clamped >= max;
        if (hitBoundary || Math.abs((velocityStepsPerMs * tickSpacing) / step) < 0.018) {
          rafRef.current = null;
          setIsCoasting(false);
          commitSnapped(clamped);
          return;
        }

        rafRef.current = requestAnimationFrame(tick);
      };

      rafRef.current = requestAnimationFrame(tick);
    },
    [stopAnimation, tickSpacing, step, max, min, unit, emitIfChanged, commitSnapped]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const wasCoasting = rafRef.current !== null;
    stopAnimation();
    const startVal = wasCoasting ? visualRef.current : amount;
    visualRef.current = startVal;
    lastEmittedRef.current = amount;
    setVisualValue(startVal);
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startValue: startVal,
      history: [{ x: e.clientX, t: performance.now() }],
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const now = performance.now();
    const deltaX = e.clientX - drag.startX;
    const rawVal = drag.startValue - (deltaX / tickSpacing) * step;
    const clamped = Math.min(max, Math.max(min, rawVal));

    visualRef.current = clamped;
    setVisualValue(clamped);

    const snapped = clampPortionAmount(clamped, unit);
    emitIfChanged(snapped);

    drag.history.push({ x: e.clientX, t: now });
    if (drag.history.length > 6) {
      drag.history.shift();
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setIsDragging(false);

    const now = performance.now();
    const recent = drag.history.filter((p) => now - p.t <= 90);
    if (recent.length >= 2) {
      const first = recent[0];
      const last = recent[recent.length - 1];
      const dt = Math.max(1, last.t - first.t);
      const velocityPxPerMs = (last.x - first.x) / dt;
      if (Math.abs(velocityPxPerMs) > 0.12) {
        startMomentum(velocityPxPerMs);
        return;
      }
    }

    commitSnapped(visualRef.current);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    let next: number | null = null;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      next = amount - step * (e.shiftKey ? majorEvery : 1);
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      next = amount + step * (e.shiftKey ? majorEvery : 1);
    } else if (e.key === 'PageDown') {
      next = amount - step * majorEvery;
    } else if (e.key === 'PageUp') {
      next = amount + step * majorEvery;
    } else if (e.key === 'Home') {
      next = min;
    } else if (e.key === 'End') {
      next = max;
    }

    if (next !== null) {
      e.preventDefault();
      stopAnimation();
      commitSnapped(next);
    }
  };

  const activeVisualValue = isDragging || isCoasting ? visualValue : amount;
  const formattedAmount = formatPortionValue(activeVisualValue, unit);

  const currentStepFloat = (activeVisualValue - min) / step;
  const centerIdx = Math.round(currentStepFloat);
  const totalSteps = Math.round((max - min) / step);
  const halfWindow = 22;
  const startIdx = Math.max(0, centerIdx - halfWindow);
  const endIdx = Math.min(totalSteps, centerIdx + halfWindow);

  const ticks: number[] = [];
  for (let i = startIdx; i <= endIdx; i++) {
    ticks.push(i);
  }

  const handleNudge = (direction: -1 | 1) => {
    stopAnimation();
    commitSnapped(amount + direction * step);
  };

  return (
    <div className="space-y-3 rounded-[24px] bg-[var(--surface-inset)] p-3.5 sm:p-4">
      {/* Top Bar: Kitchen Scale Header + Dynamic Unit Switcher */}
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold text-[var(--text-secondary)]">
          <Scale
            className="h-3.5 w-3.5 shrink-0 text-[var(--accent-text)]"
            strokeWidth={2.2}
            aria-hidden="true"
          />
          Balanza de cocina
        </span>

        {/* Unit Selector Pills */}
        <div
          role="radiogroup"
          aria-label="Unidad de porción"
          className="inline-flex shrink-0 items-center rounded-full bg-[var(--surface-card)] p-0.5"
        >
          {SERVING_UNITS_ORDER.map((u) => {
            const uCfg = SERVING_UNIT_CONFIGS[u];
            const active = unit === u;
            return (
              <button
                key={u}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => {
                  if (u !== unit) {
                    stopAnimation();
                    onUnitChange(u);
                  }
                }}
                className={`cursor-pointer whitespace-nowrap rounded-full px-2 py-1 text-[11px] font-semibold transition-all active:scale-95 sm:px-2.5 ${
                  active
                    ? 'bg-[var(--accent-fill)] text-[var(--on-accent)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {uCfg.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Digital Kitchen Scale LCD Readout: Left = Portion, Right = Live Calories */}
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--surface-card)] px-3.5 py-2.5">
        <div className="flex flex-col items-start">
          <div className="flex items-baseline gap-1.5">
            <span
              className="text-[32px] font-extrabold leading-none tracking-[-0.03em] text-[var(--text-primary)] tabular-nums"
              data-testid="food-scale-amount"
            >
              {formattedAmount}
            </span>
            <span className="text-sm font-semibold text-[var(--text-muted)]">
              {cfg.shortLabel}
            </span>
          </div>
          {isModified ? (
            <button
              type="button"
              onClick={() => {
                stopAnimation();
                onReset();
              }}
              className="mt-1.5 inline-flex cursor-pointer items-center gap-1 rounded-full bg-[var(--surface-inset)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] active:scale-95"
            >
              <RotateCcw className="h-2.5 w-2.5" aria-hidden="true" />
              Original
            </button>
          ) : (
            <span className="mt-1 text-[10px] font-medium text-[var(--text-muted)]">
              {cfg.label}
            </span>
          )}
        </div>

        <div className="flex flex-col items-end">
          <label htmlFor="edit-meal-kcal" className="sr-only">
            Calorías (kcal)
          </label>
          <div className="flex items-baseline gap-1 rounded-xl px-1.5 py-0.5 transition-colors focus-within:bg-[var(--surface-inset)]">
            <input
              id="edit-meal-kcal"
              required
              type="number"
              inputMode="numeric"
              min="1"
              max="25000"
              value={caloriesValue}
              onChange={(e) => onCaloriesChange(e.target.value)}
              className="w-[76px] bg-transparent text-right text-[24px] font-bold leading-none tracking-[-0.02em] text-[var(--text-primary)] tabular-nums focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            <span className="text-xs font-semibold text-[var(--text-muted)]">kcal</span>
          </div>
          <span className="pr-1.5 text-[10px] font-medium text-[var(--text-muted)]">
            Toca para editar
          </span>
        </div>
      </div>

      {/* Precision Kitchen Scale Dial + Fine Step Nudges */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => handleNudge(-1)}
          disabled={amount <= min}
          aria-label={`Restar ${step} ${cfg.shortLabel}`}
          className="flex h-10 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-[var(--surface-card)] text-[var(--text-secondary)] transition-transform hover:text-[var(--text-primary)] active:scale-95 disabled:opacity-35"
        >
          <Minus className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <div className="relative min-w-0 flex-1 overflow-hidden rounded-xl pt-1 pb-0.5">
          <div
            ref={trackRef}
            role="slider"
            tabIndex={0}
            aria-label={`Ajustar porción en ${cfg.label.toLowerCase()}`}
            aria-valuemin={min}
            aria-valuemax={max}
            aria-valuenow={amount}
            aria-valuetext={`${formattedAmount} ${cfg.shortLabel}`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
            onKeyDown={handleKeyDown}
            className="relative h-13 w-full cursor-grab select-none overflow-hidden active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
            style={{
              touchAction: 'none',
              WebkitTapHighlightColor: 'transparent',
              maskImage:
                'linear-gradient(to right, transparent 0%, black 14%, black 86%, transparent 100%)',
              WebkitMaskImage:
                'linear-gradient(to right, transparent 0%, black 14%, black 86%, transparent 100%)',
            }}
          >
            {/* Fixed Center Scale Needle + Triangular Pointer */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-1/2 z-10 flex -translate-x-1/2 flex-col items-center"
            >
              <svg
                width="10"
                height="6"
                viewBox="0 0 10 6"
                fill="none"
                className="text-[var(--accent-fill)]"
              >
                <path d="M5 6L0 0H10L5 6Z" fill="currentColor" />
              </svg>
              <div className="h-6 w-[2.5px] rounded-full bg-[var(--accent-fill)]" />
            </div>

            {/* Dial Ticks with subtle curvature attenuation toward edges */}
            <div aria-hidden="true" className="relative h-full w-full">
              {ticks.map((idx) => {
                const stepDelta = idx - currentStepFloat;
                const offsetPx = stepDelta * tickSpacing;
                const isMajor = idx % majorEvery === 0;
                const isMid = !isMajor && idx % midEvery === 0;
                const isActive = Math.abs(stepDelta) < 0.5;
                const tickValue = min + idx * step;

                const distRatio = Math.min(1, Math.abs(offsetPx) / 140);
                const arcDropPx = Math.round(distRatio * distRatio * 4);
                const arcOpacity = isActive
                  ? 1
                  : Math.max(0.2, (isMajor ? 0.85 : isMid ? 0.55 : 0.35) * (1 - distRatio * 0.45));

                return (
                  <div
                    key={idx}
                    className="absolute top-2 left-1/2 flex flex-col items-center"
                    style={{
                      transform: `translate3d(${offsetPx}px, ${arcDropPx}px, 0) translateX(-50%)`,
                      opacity: arcOpacity,
                    }}
                  >
                    <div
                      className="rounded-full transition-colors duration-75"
                      style={{
                        width: isMajor ? '2px' : '1.5px',
                        height: isMajor ? '19px' : isMid ? '12px' : '7px',
                        marginTop: isMajor ? '0px' : isMid ? '4px' : '7px',
                        backgroundColor: isActive
                          ? 'var(--accent-fill)'
                          : isMajor
                            ? 'var(--text-secondary)'
                            : 'var(--border-control)',
                      }}
                    />
                    {isMajor ? (
                      <span
                        className="mt-1 text-[10px] font-semibold leading-none tabular-nums"
                        style={{
                          color: isActive ? 'var(--text-primary)' : 'var(--text-muted)',
                        }}
                      >
                        {formatPortionValue(tickValue, unit)}
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => handleNudge(1)}
          disabled={amount >= max}
          aria-label={`Sumar ${step} ${cfg.shortLabel}`}
          className="flex h-10 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-[var(--surface-card)] text-[var(--text-secondary)] transition-transform hover:text-[var(--text-primary)] active:scale-95 disabled:opacity-35"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
