'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import toast, { type DefaultToastOptions, resolveValue, useToaster } from 'react-hot-toast';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';

const MAX_VISIBLE = 3;

export const DEFAULT_TOAST_OPTIONS: DefaultToastOptions = {
  duration: 2400,
  success: { duration: 2200 },
  error: { duration: 3200 },
  blank: { duration: 2400 },
};

// `useSyncExternalStore` keeps the server/hydration snapshot (`false`) separate
// from the client one without a state-setting effect.
const subscribeNoop = () => () => {};
const useIsClient = () => useSyncExternalStore(subscribeNoop, () => true, () => false);

export default function StackedToaster({ toastOptions }: { toastOptions?: DefaultToastOptions }) {
  const mergedToastOptions: DefaultToastOptions = {
    ...DEFAULT_TOAST_OPTIONS,
    ...toastOptions,
    success: { ...DEFAULT_TOAST_OPTIONS.success, ...toastOptions?.success },
    error: { ...DEFAULT_TOAST_OPTIONS.error, ...toastOptions?.error },
    blank: { ...DEFAULT_TOAST_OPTIONS.blank, ...toastOptions?.blank },
  };
  const { toasts, handlers } = useToaster(mergedToastOptions);
  const { startPause, endPause } = handlers;
  const [expanded, setExpanded] = useState(false);
  const [hasOpenModal, setHasOpenModal] = useState(false);
  const reduceMotion = useReducedMotion();

  const visibleToasts = toasts.filter((t) => t.visible).slice(0, MAX_VISIBLE);
  // The portal needs `document`, which does not exist during SSR. Render the
  // same empty shell on both passes so hydration matches.
  const isClient = useIsClient();

  useEffect(() => {
    if (!isClient) return;

    const checkOpenModal = () => {
      setHasOpenModal(
        Boolean(document.querySelector('[role="dialog"][aria-modal="true"], dialog[open]'))
      );
    };

    checkOpenModal();
    const observer = new MutationObserver(checkOpenModal);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['aria-modal', 'open', 'role'],
    });

    return () => observer.disconnect();
  }, [isClient]);

  if (!isClient) {
    return <div role="region" aria-label="Notificaciones" className="pointer-events-none" />;
  }

  return (
    // Rendered in a portal: a `fixed` element is positioned by its containing
    // block, so a page wrapper with `transform` (e.g. `animate-in`) stretched
    // this bar to full height and swallowed clicks meant for the page.
    createPortal(
      <div
        className={`pointer-events-none fixed inset-x-0 z-[120] flex justify-center px-4 sm:inset-x-auto sm:right-6 sm:justify-end sm:px-0 ${
          hasOpenModal
            ? 'top-[calc(0.75rem+env(safe-area-inset-top,0px))] sm:top-5'
            : 'bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] sm:bottom-6'
        }`}
        role="region"
        aria-label="Notificaciones"
        onMouseEnter={() => {
          setExpanded(true);
          startPause();
        }}
        onMouseLeave={() => {
          setExpanded(false);
          endPause();
        }}
      >
        <div className="relative flex w-full max-w-[min(92vw,22rem)] flex-col items-center sm:items-end">
          <AnimatePresence initial={false} mode="popLayout">
            {visibleToasts.map((t, index) => {
            const isFront = index === 0;
            const depthScale = expanded ? 1 : index === 0 ? 1 : index === 1 ? 0.92 : 0.84;
            const depthY = hasOpenModal
              ? expanded
                ? index * 48
                : index * 8
              : expanded
                ? -(index * 48)
                : index === 0
                  ? 0
                  : index === 1
                    ? -8
                    : -16;
            const depthOpacity = expanded ? 1 : index === 0 ? 1 : index === 1 ? 0.72 : 0.45;
            const enterExitY = hasOpenModal ? -20 : 28;

            return (
              <motion.div
                key={t.id}
                layout={!reduceMotion}
                drag={isFront && !reduceMotion ? 'x' : false}
                dragConstraints={{ left: -140, right: 140 }}
                dragElastic={{ left: 0.35, right: 0.35 }}
                dragSnapToOrigin
                onDragEnd={(_, info) => {
                  if (Math.abs(info.offset.x) > 48 || Math.abs(info.velocity.x) > 260) {
                    toast.dismiss(t.id);
                  }
                }}
                onClick={() => toast.dismiss(t.id)}
                initial={
                  reduceMotion
                    ? { opacity: 0 }
                    : { opacity: 0, y: enterExitY, scale: 0.96 }
                }
                animate={{
                  opacity: depthOpacity,
                  y: depthY,
                  scale: depthScale,
                  zIndex: MAX_VISIBLE - index,
                }}
                exit={
                  reduceMotion
                    ? { opacity: 0 }
                    : { opacity: 0, y: enterExitY * 0.6, scale: 0.94 }
                }
                transition={
                  reduceMotion
                    ? { duration: 0.14 }
                    : { type: 'spring', bounce: 0, duration: 0.28 }
                }
                style={{
                  position: isFront ? 'relative' : 'absolute',
                  ...(hasOpenModal ? { top: 0 } : { bottom: 0 }),
                  transformOrigin: hasOpenModal ? 'top center' : 'bottom center',
                }}
                className="pointer-events-auto flex w-fit max-w-full cursor-pointer touch-pan-y select-none items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-raised)]/90 px-3 py-1.5 text-[13px] font-medium leading-snug text-[var(--text-primary)] shadow-lg backdrop-blur-xl backdrop-saturate-180 tabular-nums [@media(prefers-reduced-transparency:reduce)]:bg-[var(--surface-raised)] [@media(prefers-reduced-transparency:reduce)]:backdrop-blur-none"
                {...t.ariaProps}
              >
                {t.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500 dark:text-emerald-400" strokeWidth={2} aria-hidden="true" />
                ) : t.type === 'error' ? (
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-500 dark:text-rose-400" strokeWidth={2} aria-hidden="true" />
                ) : null}

                <div className="min-w-0 flex-1 truncate">
                  {resolveValue(t.message, t)}
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
      </div>,
      document.body
    )
  );
}
