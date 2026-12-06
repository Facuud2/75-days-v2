'use client';

import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Sparkles, X } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useUIStore } from '@/store/useUIStore';
import { useActiveWorkoutStore } from '@/store/useActiveWorkoutStore';

/**
 * Orbe flotante global del Coach IA.
 * - Sutil en reposo con tokens semánticos de superficie y acento.
 * - Aura cromática estilo Apple Intelligence en hover/active o cuando está abierto.
 * - Convive con la bottom nav móvil y se eleva sobre ActiveWorkoutBanner si hay un entreno minimizado.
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
  const isWorkoutExpanded = isWorkoutActive && !isWorkoutMinimized;
  const hasMinimizedWorkout = isWorkoutActive && isWorkoutMinimized;

  const isHidden =
    pathname === '/onboarding' || isWorkoutExpanded || isBlockingModalOpen;

  const bottomPositionClass = hasMinimizedWorkout
    ? 'bottom-[calc(9.35rem+env(safe-area-inset-bottom,0px))] lg:bottom-24'
    : 'bottom-[calc(4.85rem+env(safe-area-inset-bottom,0px))] lg:bottom-6';

  return (
    <AnimatePresence>
      {!isHidden && (
        <motion.div
          initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.85, y: 10 }}
          animate={reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.85, y: 10 }}
          transition={{ duration: reduceMotion ? 0.1 : 0.18, ease: [0.22, 1, 0.36, 1] }}
          className={`fixed right-4 z-[74] lg:right-6 ${bottomPositionClass} ${
            isAiAssistantOpen ? 'hidden lg:block' : 'block'
          }`}
        >
          <button
            type="button"
            onClick={toggleAiAssistant}
            data-testid="floating-ai-button"
            aria-label={isAiAssistantOpen ? 'Cerrar Coach IA' : 'Abrir Coach IA'}
            aria-expanded={isAiAssistantOpen}
            className="group relative flex h-[52px] w-[52px] cursor-pointer items-center justify-center rounded-full border border-[var(--border-control)] bg-[var(--surface-raised)]/95 text-[var(--text-primary)] shadow-[0_8px_24px_rgba(0,0,0,0.18)] backdrop-blur-md transition-[transform,border-color,box-shadow] duration-150 hover:scale-[1.04] hover:border-[var(--accent-fill)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] dark:shadow-[0_10px_28px_rgba(0,0,0,0.52)]"
          >
            {/* Halo cromático GPU-only (opacity + transform) */}
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute -inset-1 rounded-full blur-md transition-[opacity,transform] duration-300 ${
                isAiAssistantOpen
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
      )}
    </AnimatePresence>
  );
}
