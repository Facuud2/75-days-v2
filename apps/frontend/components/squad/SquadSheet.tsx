'use client';

import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

interface SquadSheetProps {
  title: string;
  titleId: string;
  onClose: () => void;
  children: React.ReactNode;
}

function getFocusable(panel: HTMLElement | null): HTMLElement[] {
  if (!panel) return [];
  return Array.from(
    panel.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )
  ).filter((element) => element.offsetParent !== null);
}

/**
 * Shared bottom sheet: safe-area padding, overscroll containment, body scroll
 * lock, focus trap, Escape to close and focus restore on unmount.
 */
export default function SquadSheet({ title, titleId, onClose, children }: SquadSheetProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const panel = panelRef.current;
    getFocusable(panel)[0]?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;

      const focusable = getFocusable(panel);
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }
      const firstElement = focusable[0];
      const lastElement = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(event) => {
        if (event.target === event.currentTarget) onCloseRef.current();
      }}
    >
      <div
        ref={panelRef}
        className="mobile-sheet-panel max-h-[90dvh] w-full overflow-y-auto overscroll-contain rounded-t-3xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-5 pt-4 sm:max-w-md sm:rounded-3xl sm:px-6 sm:pt-6 sm:pb-6"
        style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom, 0px))' }}
      >
        <div
          aria-hidden="true"
          className="mx-auto mb-3 h-1 w-11 rounded-full bg-[var(--border-control)] sm:hidden"
        />
        <div className="flex items-center justify-between gap-3 pb-3">
          <h2 id={titleId} className="text-base font-extrabold text-[var(--text-primary)]">
            {title}
          </h2>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={() => onCloseRef.current()}
            className="hit-44 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)] active:bg-[var(--surface-raised)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
