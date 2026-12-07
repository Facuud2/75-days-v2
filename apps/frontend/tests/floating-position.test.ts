import { describe, expect, it } from 'vitest';
import {
  clampFloatingPosition,
  DRAG_THRESHOLD_PX,
  FLOATING_AI_BUTTON_SIZE,
  FLOATING_EDGE_MARGIN,
  hasExceededDragThreshold,
  readStoredFloatingCorner,
  resolveTargetCorner,
  writeStoredFloatingCorner,
} from '@/lib/floatingPosition';

describe('floatingPosition', () => {
  it('clamps positions within safe viewport bounds', () => {
    const viewport = { width: 390, height: 844 };
    const maxX = viewport.width - FLOATING_AI_BUTTON_SIZE - FLOATING_EDGE_MARGIN;
    const maxY = viewport.height - FLOATING_AI_BUTTON_SIZE - FLOATING_EDGE_MARGIN;

    expect(clampFloatingPosition({ x: -20, y: -10 }, viewport)).toEqual({
      x: FLOATING_EDGE_MARGIN,
      y: FLOATING_EDGE_MARGIN,
    });

    expect(clampFloatingPosition({ x: 999, y: 1200 }, viewport)).toEqual({
      x: maxX,
      y: maxY,
    });

    expect(clampFloatingPosition({ x: 120, y: 400 }, viewport)).toEqual({
      x: 120,
      y: 400,
    });
  });

  it('handles tiny viewports gracefully without inverting bounds', () => {
    const tiny = { width: 40, height: 40 };
    expect(clampFloatingPosition({ x: 100, y: 100 }, tiny)).toEqual({
      x: FLOATING_EDGE_MARGIN,
      y: FLOATING_EDGE_MARGIN,
    });
  });

  it('distinguishes tap from drag using threshold', () => {
    expect(hasExceededDragThreshold(0, 0)).toBe(false);
    expect(hasExceededDragThreshold(3, 4)).toBe(false); // hypot(3, 4) === 5 === DRAG_THRESHOLD_PX
    expect(hasExceededDragThreshold(DRAG_THRESHOLD_PX + 0.1, 0)).toBe(true);
    expect(hasExceededDragThreshold(-4, -4)).toBe(true);
  });

  it('resolves the nearest corner based on quadrant and release velocity', () => {
    const viewport = { width: 400, height: 800 };

    expect(resolveTargetCorner({ x: 40, y: 80 }, viewport)).toBe('top-left');
    expect(resolveTargetCorner({ x: 300, y: 80 }, viewport)).toBe('top-right');
    expect(resolveTargetCorner({ x: 40, y: 650 }, viewport)).toBe('bottom-left');
    expect(resolveTargetCorner({ x: 300, y: 650 }, viewport)).toBe('bottom-right');

    // Desde cerca del centro, un flick rápido hacia arriba-izquierda debe elegir top-left
    expect(
      resolveTargetCorner(
        { x: 190, y: 390 },
        viewport,
        FLOATING_AI_BUTTON_SIZE,
        { vx: -1.2, vy: -1.5 }
      )
    ).toBe('top-left');
  });

  it('reads and writes stored corner safely when window is unavailable', () => {
    expect(readStoredFloatingCorner()).toBeNull();
    expect(() => writeStoredFloatingCorner('top-left')).not.toThrow();
  });
});
