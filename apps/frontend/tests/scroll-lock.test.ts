import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  lockBodyScroll,
  resetBodyScrollLockForTest,
} from '@/lib/utils/scrollLock';

const originalDocument = globalThis.document;

describe('lockBodyScroll', () => {
  beforeAll(() => {
    (globalThis as unknown as { document: { body: { style: { overflow: string } } } }).document = {
      body: { style: { overflow: '' } },
    };
  });

  afterAll(() => {
    (globalThis as unknown as { document: Document | undefined }).document = originalDocument;
  });

  beforeEach(() => {
    resetBodyScrollLockForTest();
  });

  it('restores scrollable body even when overlapping sheets unlock out of order', () => {
    const unlockSheet1 = lockBodyScroll();
    expect(document.body.style.overflow).toBe('hidden');

    const unlockSheet2 = lockBodyScroll();
    expect(document.body.style.overflow).toBe('hidden');

    // Sheet 1 closes while Sheet 2 is still open
    unlockSheet1();
    expect(document.body.style.overflow).toBe('hidden');

    // Sheet 2 closes -> body scroll must be unlocked (never stuck at 'hidden')
    unlockSheet2();
    expect(document.body.style.overflow).toBe('');
  });

  it('is idempotent when the same unlock callback is called twice', () => {
    const unlock1 = lockBodyScroll();
    const unlock2 = lockBodyScroll();
    unlock1();
    unlock1();
    expect(document.body.style.overflow).toBe('hidden');
    unlock2();
    expect(document.body.style.overflow).toBe('');
  });
});
