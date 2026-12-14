/**
 * Reference-counted `document.body.style.overflow` lock.
 *
 * Overlapping sheets/modals (e.g. ProfileEditMenu -> CustomizeProfileSheet, or
 * ColorPaletteSection -> locked-palette BottomSheet) used to capture
 * `previousOverflow = 'hidden'` from the previous sheet and restore `'hidden'`
 * on close, permanently locking page scroll.
 */
let activeLocks = 0;
let initialOverflow: string | null = null;

export function lockBodyScroll(): () => void {
  if (typeof document === 'undefined') {
    return () => {};
  }

  if (activeLocks === 0) {
    initialOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  activeLocks += 1;

  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeLocks = Math.max(0, activeLocks - 1);
    if (activeLocks === 0) {
      document.body.style.overflow =
        initialOverflow && initialOverflow !== 'hidden' ? initialOverflow : '';
      initialOverflow = null;
    }
  };
}

export function resetBodyScrollLockForTest(): void {
  activeLocks = 0;
  initialOverflow = null;
  if (typeof document !== 'undefined') {
    document.body.style.overflow = '';
  }
}
