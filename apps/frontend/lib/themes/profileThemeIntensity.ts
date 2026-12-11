import type { ProfileThemeCustomState } from './profileThemeTypes';

/**
 * Niveles de intensidad con nombre.
 *
 * Antes la pestaña "Temas" exponía cuatro sliders de porcentaje
 * (`cardDepth`, `atmosphere`, `glow`, `toneShift`) y el usuario no podía
 * anticipar qué cambiaba en pantalla al moverlos. Cada nivel mueve las cuatro
 * variables juntas sobre los valores por defecto del tema, así que la escena
 * conserva su carácter (Synthwave nace con más resplandor, Obsidian con más
 * contraste) y el usuario elige "cuánto" de un vistazo.
 */
export type ProfileThemeIntensityLevelId = 'suave' | 'equilibrado' | 'intenso' | 'maximo';

export type ProfileThemeIntensityKey = keyof Omit<ProfileThemeCustomState, 'ornaments'>;

export interface ProfileThemeIntensityLevel {
  id: ProfileThemeIntensityLevelId;
  label: string;
  /** Qué se siente al elegirlo, en las palabras del producto. */
  hint: string;
  /** Factor por variable aplicado sobre el `defaultCustom` del tema. */
  scale: Record<ProfileThemeIntensityKey, number>;
}

export const PROFILE_THEME_INTENSITY_LEVELS: readonly ProfileThemeIntensityLevel[] = [
  {
    id: 'suave',
    label: 'Suave',
    hint: 'Aire de fondo: la escena se insinúa.',
    scale: { cardDepth: 0.65, atmosphere: 0.25, glow: 0.25, toneShift: 0.5 },
  },
  {
    id: 'equilibrado',
    label: 'Equilibrado',
    hint: 'El punto medio del tema, tal como fue diseñado.',
    scale: { cardDepth: 1, atmosphere: 1, glow: 1, toneShift: 1 },
  },
  {
    id: 'intenso',
    label: 'Intenso',
    hint: 'Color y luz marcados sin perder legibilidad.',
    scale: { cardDepth: 0.86, atmosphere: 1.1, glow: 1.15, toneShift: 1.25 },
  },
  {
    id: 'maximo',
    label: 'Al máximo',
    hint: 'Toda la escena encendida. Difícil de leer por detrás.',
    scale: { cardDepth: 1.05, atmosphere: 1.25, glow: 1.3, toneShift: 1.5 },
  },
] as const;

export const DEFAULT_INTENSITY_LEVEL_ID: ProfileThemeIntensityLevelId = 'equilibrado';

const INTENSITY_KEYS: readonly ProfileThemeIntensityKey[] = [
  'cardDepth',
  'atmosphere',
  'glow',
  'toneShift',
];

/** Anclas de cada slider para que el ajuste fino no dependa de un número suelto. */
export const INTENSITY_SLIDER_ANCHORS: Record<
  ProfileThemeIntensityKey,
  { low: string; high: string }
> = {
  cardDepth: { low: 'Plano', high: 'Profundo' },
  atmosphere: { low: 'Discreto', high: 'Marcado' },
  glow: { low: 'Apagado', high: 'Encendido' },
  toneShift: { low: 'Frío', high: 'Cálido' },
};

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function getLevel(id: ProfileThemeIntensityLevelId): ProfileThemeIntensityLevel {
  return (
    PROFILE_THEME_INTENSITY_LEVELS.find((level) => level.id === id) ??
    PROFILE_THEME_INTENSITY_LEVELS[1]
  );
}

/**
 * Aplica un nivel sobre la base del tema. `ornaments` no forma parte de la
 * intensidad: es una decisión aparte y se conserva tal cual.
 */
export function applyIntensityToCustom(
  base: ProfileThemeCustomState,
  levelId: ProfileThemeIntensityLevelId,
): ProfileThemeCustomState {
  const { scale } = getLevel(levelId);
  return {
    cardDepth: clampPercent(base.cardDepth * scale.cardDepth),
    atmosphere: clampPercent(base.atmosphere * scale.atmosphere),
    glow: clampPercent(base.glow * scale.glow),
    toneShift: clampPercent(base.toneShift * scale.toneShift),
    ornaments: base.ornaments,
  };
}

/**
 * Reconoce el nivel activo comparando la configuración con las cuatro
 * variantes calculadas desde la base. Devuelve `null` cuando el usuario movió
 * un slider y ya no corresponde a ningún nivel.
 */
export function matchIntensityLevel(
  config: ProfileThemeCustomState,
  base: ProfileThemeCustomState,
): ProfileThemeIntensityLevelId | null {
  for (const level of PROFILE_THEME_INTENSITY_LEVELS) {
    const candidate = applyIntensityToCustom(base, level.id);
    const matches = INTENSITY_KEYS.every(
      (key) => Math.abs(candidate[key] - config[key]) <= 1,
    );
    if (matches) return level.id;
  }
  return null;
}

export function isDefaultCustom(
  config: ProfileThemeCustomState,
  base: ProfileThemeCustomState,
): boolean {
  return (
    INTENSITY_KEYS.every((key) => config[key] === base[key]) &&
    config.ornaments === base.ornaments
  );
}

/** Texto accesible de un slider: nombre + valor + ancla. */
export function describeIntensitySlider(
  label: string,
  value: number,
  key: ProfileThemeIntensityKey,
): string {
  const anchor = value >= 50 ? INTENSITY_SLIDER_ANCHORS[key].high : INTENSITY_SLIDER_ANCHORS[key].low;
  return `${label}: ${value} %, ${anchor.toLowerCase()}`;
}
