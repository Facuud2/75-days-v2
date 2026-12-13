'use client';

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Sparkles, X } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useUIStore } from '@/store/useUIStore';
import { useActiveWorkoutStore } from '@/store/useActiveWorkoutStore';
import { useThemePreviewStore } from '@/store/useThemePreviewStore';
import {
  clampFloatingPosition,
  FLOATING_AI_BUTTON_SIZE,
  type FloatingCorner,
  type FloatingPosition,
  hasExceededDragThreshold,
  readStoredFloatingCorner,
  resolveTargetCorner,
  writeStoredFloatingCorner,
} from '@/lib/floatingPosition';

function getCornerClasses(
  corner: FloatingCorner,
  hasMinimizedWorkout: boolean
): string {
  const horizontal =
    corner === 'top-left' || corner === 'bottom-left'
      ? 'left-4 lg:left-6'
      : 'right-4 lg:right-6';

  if (corner === 'top-left' || corner === 'top-right') {
    return `${horizontal} top-[calc(4.25rem+env(safe-area-inset-top,0px))] lg:top-6`;
  }

  const bottom = hasMinimizedWorkout
    ? 'bottom-[calc(9.35rem+env(safe-area-inset-bottom,0px))] lg:bottom-24'
    : 'bottom-[calc(4.85rem+env(safe-area-inset-bottom,0px))] lg:bottom-6';

  return `${horizontal} ${bottom}`;
}

/**
 * Orbe flotante global del Coach IA.
 * - Arrastrable por toda la pantalla con snap dinámico por física a cualquiera de las 4 esquinas (estilo Next.js DevTools).
 * - Sutil en reposo con tokens semánticos de superficie y acento.
 * - Aura cromática estilo Apple Intelligence en hover/active o cuando está abierto.
 * - Respeta header, bottom nav móvil y ActiveWorkoutBanner según la esquina activa.
 */
export default function FloatingAssistantButton() {
  const pathname = usePathname();
  const reduceMotion = useReducedMotion();

  const isAiAssistantOpen = useUIStore((s) => s.isAiAssistantOpen);
  const toggleAiAssistant = useUIStore((s) => s.toggleAiAssistant);
  const isBlockingModalOpen = useUIStore(
    (s) =>
      s.isQuickActionsOpen ||
      s.isLogMealModalOpen ||
      s.isLogWorkoutModalOpen ||
      s.isLogWorkoutMenuOpen ||
      s.isLogWeightModalOpen ||
      s.isLogStepsSheetOpen ||
      s.isPlansModalOpen ||
      s.isMembershipSheetOpen
  );

  const isWorkoutActive = useActiveWorkoutStore((s) => s.isActive);
  const isWorkoutMinimized = useActiveWorkoutStore((s) => s.isMinimized);
  const previewPalette = useThemePreviewStore((s) => s.previewPalette);
  const previewProfileTheme = useThemePreviewStore((s) => s.previewProfileTheme);
  const isWorkoutExpanded = isWorkoutActive && !isWorkoutMinimized;
  const hasMinimizedWorkout = isWorkoutActive && isWorkoutMinimized;
  const hasGlobalPreviewBar = Boolean(
    previewPalette ||
      (previewProfileTheme && previewProfileTheme !== 'none' && pathname !== '/profile')
  );

  const isHidden =
    pathname === '/onboarding' || isWorkoutExpanded || isBlockingModalOpen;

  const containerRef = useRef<HTMLDivElement>(null);
  const suppressNextClickRef = useRef(false);
  const activeDragCleanupRef = useRef<(() => void) | null>(null);
  const snapTimeoutRef = useRef<number | null>(null);

  const [corner, setCorner] = useState<FloatingCorner>(
    () => readStoredFloatingCorner() ?? 'bottom-right'
  );
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    return () => {
      activeDragCleanupRef.current?.();
      if (snapTimeoutRef.current !== null) {
        window.clearTimeout(snapTimeoutRef.current);
      }
    };
  }, []);

  const clearInlinePositioning = (el: HTMLDivElement) => {
    el.style.left = '';
    el.style.top = '';
    el.style.right = '';
    el.style.bottom = '';
    el.style.transform = '';
    el.style.transition = '';
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const container = containerRef.current;
    const button = e.currentTarget;
    if (!container) return;

    activeDragCleanupRef.current?.();
    if (snapTimeoutRef.current !== null) {
      window.clearTimeout(snapTimeoutRef.current);
      snapTimeoutRef.current = null;
    }

    try {
      button.setPointerCapture(e.pointerId);
    } catch {
      // Ignorar si el navegador no soporta pointer capture en este evento
    }

    // Leer posición visual actual (incluso si estaba en medio de una animación snap)
    const rect = container.getBoundingClientRect();
    container.style.transition = 'none';

    const startX = e.clientX;
    const startY = e.clientY;
    const originX = rect.left;
    const originY = rect.top;
    const buttonSize = rect.width || FLOATING_AI_BUTTON_SIZE;
    const pointerId = e.pointerId;
    let moved = false;
    let latestPos: FloatingPosition = { x: originX, y: originY };
    let prevSample = { x: startX, y: startY, t: performance.now() };
    let velocity = { vx: 0, vy: 0 };

    const applyTransform = (pos: FloatingPosition) => {
      container.style.left = '0px';
      container.style.top = '0px';
      container.style.right = 'auto';
      container.style.bottom = 'auto';
      container.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0)`;
    };

    const handlePointerMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) return;
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;

      const now = performance.now();
      const dt = now - prevSample.t;
      if (dt > 8) {
        velocity = {
          vx: (moveEvent.clientX - prevSample.x) / dt,
          vy: (moveEvent.clientY - prevSample.y) / dt,
        };
        prevSample = { x: moveEvent.clientX, y: moveEvent.clientY, t: now };
      }

      if (!moved) {
        if (!hasExceededDragThreshold(dx, dy)) return;
        moved = true;
        setIsDragging(true);
      }

      const clamped = clampFloatingPosition(
        { x: originX + dx, y: originY + dy },
        { width: window.innerWidth, height: window.innerHeight },
        buttonSize
      );
      latestPos = clamped;
      applyTransform(clamped);
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerEnd);
      window.removeEventListener('pointercancel', handlePointerEnd);
      try {
        if (button.hasPointerCapture(pointerId)) {
          button.releasePointerCapture(pointerId);
        }
      } catch {
        // Ignorar
      }
      activeDragCleanupRef.current = null;
    };

    const handlePointerEnd = (endEvent: PointerEvent) => {
      if (endEvent.pointerId !== pointerId) return;
      cleanup();

      if (!moved) return;

      suppressNextClickRef.current = true;
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 120);

      // Si el usuario detuvo el dedo/mouse antes de soltar, descartar inercia residual
      const releaseVelocity =
        performance.now() - prevSample.t > 90 ? { vx: 0, vy: 0 } : velocity;

      const targetCorner = resolveTargetCorner(
        latestPos,
        { width: window.innerWidth, height: window.innerHeight },
        buttonSize,
        releaseVelocity
      );

      // Medir la posición exacta en píxeles de la esquina destino dentro del mismo frame
      const visibilityClass = isAiAssistantOpen ? 'hidden lg:block' : 'block';
      clearInlinePositioning(container);
      container.className = `fixed z-[74] touch-none select-none ${getCornerClasses(
        targetCorner,
        hasMinimizedWorkout
      )} ${visibilityClass}`;
      const targetRect = container.getBoundingClientRect();

      // Volver al punto donde soltó el usuario y animar con física de resorte hacia la esquina
      applyTransform(latestPos);
      void container.offsetWidth;

      const snapDurationMs = reduceMotion ? 120 : 460;
      container.style.transition = reduceMotion
        ? `transform ${snapDurationMs}ms ease-out`
        : `transform ${snapDurationMs}ms cubic-bezier(0.22, 1.25, 0.36, 1)`;
      container.style.transform = `translate3d(${targetRect.left}px, ${targetRect.top}px, 0)`;

      setCorner(targetCorner);
      writeStoredFloatingCorner(targetCorner);
      setIsDragging(false);

      snapTimeoutRef.current = window.setTimeout(() => {
        if (containerRef.current) {
          clearInlinePositioning(containerRef.current);
        }
        snapTimeoutRef.current = null;
      }, snapDurationMs + 20);
    };

    activeDragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerEnd);
    window.addEventListener('pointercancel', handlePointerEnd);
  };

  const handleClick = () => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    toggleAiAssistant();
  };

  const positionClasses = getCornerClasses(corner, hasMinimizedWorkout || hasGlobalPreviewBar);

  return (
    <AnimatePresence>
      {!isHidden && (
        <div
          ref={containerRef}
          className={`fixed z-[74] touch-none select-none ${positionClasses} ${
            isAiAssistantOpen ? 'hidden lg:block' : 'block'
          }`}
        >
          <motion.div
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.85, y: 10 }}
            animate={reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.85, y: 10 }}
            transition={{ duration: reduceMotion ? 0.1 : 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            <button
              type="button"
              onPointerDown={handlePointerDown}
              onClick={handleClick}
              data-testid="floating-ai-button"
              aria-label={isAiAssistantOpen ? 'Cerrar Coach IA' : 'Abrir Coach IA'}
              aria-expanded={isAiAssistantOpen}
              className={`group relative flex h-[52px] w-[52px] touch-none select-none items-center justify-center rounded-full border border-[var(--border-control)] bg-[var(--surface-raised)]/95 text-[var(--text-primary)] shadow-[0_8px_24px_rgba(0,0,0,0.18)] backdrop-blur-md transition-[transform,border-color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] dark:shadow-[0_10px_28px_rgba(0,0,0,0.52)] ${
                isDragging
                  ? 'scale-105 cursor-grabbing border-[var(--accent-fill)]'
                  : 'cursor-grab hover:scale-[1.04] hover:border-[var(--accent-fill)] active:scale-95 active:cursor-grabbing'
              }`}
            >
              {/* Halo cromático GPU-only (opacity + transform) */}
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute -inset-1 rounded-full blur-md transition-[opacity,transform] duration-300 ${
                  isAiAssistantOpen || isDragging
                    ? 'scale-105 opacity-65'
                    : 'scale-95 opacity-25 group-hover:scale-105 group-hover:opacity-60'
                }`}
                style={{
                  background:
                    'conic-gradient(from 140deg, var(--accent-fill), #8B5CF6, #06B6D4, #EC4899, var(--accent-fill))',
                }}
              />

              {/* Aro interior sutil con acento de paleta */}
              <span
                aria-hidden="true"
                className="pointer-events-none relative flex h-[44px] w-[44px] items-center justify-center rounded-full border border-[var(--accent-fill)]/30 bg-[var(--surface-raised)]"
              >
                {isAiAssistantOpen ? (
                  <X className="h-5 w-5 text-[var(--text-primary)]" strokeWidth={2.2} />
                ) : (
                  <Sparkles
                    className="h-5 w-5 text-[var(--accent-text)] transition-transform duration-200 group-hover:scale-110"
                    strokeWidth={2.1}
                  />
                )}
              </span>
            </button>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
