export interface FloatingPosition {
  x: number;
  y: number;
}

export interface ViewportSize {
  width: number;
  height: number;
}

export interface DragVelocity {
  vx: number;
  vy: number;
}

export type FloatingCorner =
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right';

export const FLOATING_AI_BUTTON_SIZE = 52;
export const FLOATING_EDGE_MARGIN = 12;
export const DRAG_THRESHOLD_PX = 5;
export const FLOATING_AI_CORNER_STORAGE_KEY = 'floating-ai-button-corner-v1';

const VALID_CORNERS = new Set<FloatingCorner>([
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-right',
]);

/**
 * Restringe la posición (x, y) de un botón flotante para que siempre
 * permanezca dentro de los márgenes seguros del viewport durante el arrastre.
 */
export function clampFloatingPosition(
  pos: FloatingPosition,
  viewport: ViewportSize,
  size: number = FLOATING_AI_BUTTON_SIZE,
  margin: number = FLOATING_EDGE_MARGIN
): FloatingPosition {
  const maxX = Math.max(margin, viewport.width - size - margin);
  const maxY = Math.max(margin, viewport.height - size - margin);

  return {
    x: Math.min(Math.max(pos.x, margin), maxX),
    y: Math.min(Math.max(pos.y, margin), maxY),
  };
}

/**
 * Determina si el desplazamiento del puntero supera el umbral para considerarse drag
 * en lugar de un tap/click.
 */
export function hasExceededDragThreshold(
  deltaX: number,
  deltaY: number,
  threshold: number = DRAG_THRESHOLD_PX
): boolean {
  return Math.hypot(deltaX, deltaY) > threshold;
}

/**
 * Calcula la esquina destino al soltar el botón, combinando la posición actual
 * con una proyección de la velocidad de arrastre (estilo Next.js DevTools).
 */
export function resolveTargetCorner(
  pos: FloatingPosition,
  viewport: ViewportSize,
  size: number = FLOATING_AI_BUTTON_SIZE,
  velocity: DragVelocity = { vx: 0, vy: 0 }
): FloatingCorner {
  const maxProjection = 140;
  const projectionMs = 160;
  const projX = Math.min(
    Math.max(velocity.vx * projectionMs, -maxProjection),
    maxProjection
  );
  const projY = Math.min(
    Math.max(velocity.vy * projectionMs, -maxProjection),
    maxProjection
  );

  const centerX = pos.x + size / 2 + projX;
  const centerY = pos.y + size / 2 + projY;

  const isRight = centerX >= viewport.width / 2;
  const isBottom = centerY >= viewport.height / 2;

  if (isBottom) {
    return isRight ? 'bottom-right' : 'bottom-left';
  }
  return isRight ? 'top-right' : 'top-left';
}

export function readStoredFloatingCorner(
  storageKey: string = FLOATING_AI_CORNER_STORAGE_KEY
): FloatingCorner | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (raw && VALID_CORNERS.has(raw as FloatingCorner)) {
      return raw as FloatingCorner;
    }
    return null;
  } catch {
    return null;
  }
}

export function writeStoredFloatingCorner(
  corner: FloatingCorner,
  storageKey: string = FLOATING_AI_CORNER_STORAGE_KEY
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey, corner);
  } catch {
    // Ignorar errores de cuota o modo privado
  }
}
