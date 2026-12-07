import type { ServingUnit } from '@/lib/api/health';

export interface ServingUnitConfig {
  unit: ServingUnit;
  shortLabel: string;
  label: string;
  min: number;
  max: number;
  step: number;
  majorEvery: number;
  midEvery: number;
  defaultBase: number;
}

export const SERVING_UNITS_ORDER: ReadonlyArray<ServingUnit> = ['g', 'ml', 'u', 'porcion'];

export const SERVING_UNIT_CONFIGS: Record<ServingUnit, ServingUnitConfig> = {
  g: {
    unit: 'g',
    shortLabel: 'g',
    label: 'Gramos',
    min: 10,
    max: 1000,
    step: 5,
    majorEvery: 10,
    midEvery: 5,
    defaultBase: 200,
  },
  ml: {
    unit: 'ml',
    shortLabel: 'ml',
    label: 'Mililitros',
    min: 20,
    max: 1000,
    step: 10,
    majorEvery: 10,
    midEvery: 5,
    defaultBase: 250,
  },
  u: {
    unit: 'u',
    shortLabel: 'u',
    label: 'Unidades',
    min: 0.5,
    max: 12,
    step: 0.5,
    majorEvery: 2,
    midEvery: 1,
    defaultBase: 1,
  },
  porcion: {
    unit: 'porcion',
    shortLabel: 'porción',
    label: 'Porción',
    min: 0.25,
    max: 4,
    step: 0.25,
    majorEvery: 4,
    midEvery: 2,
    defaultBase: 1,
  },
};

export function clampPortionAmount(val: number, unit: ServingUnit): number {
  const cfg = SERVING_UNIT_CONFIGS[unit];
  const clamped = Math.min(cfg.max, Math.max(cfg.min, val));
  const steps = Math.round((clamped - cfg.min) / cfg.step);
  const precision = cfg.step < 1 ? (String(cfg.step).split('.')[1]?.length ?? 2) : 0;
  return Number((cfg.min + steps * cfg.step).toFixed(precision));
}

function normalizeFoodName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

const LIQUID_KEYWORDS = [
  'cafe',
  'espresso',
  'capuccino',
  'cappuccino',
  'latte',
  'submarino',
  'chocolatada',
  'leche',
  'jugo',
  'zumo',
  'limonada',
  'batido',
  'licuado',
  'smoothie',
  'agua',
  'te',
  'mate',
  'infusion',
  'sopa',
  'caldo',
  'yogur bebible',
  'cerveza',
  'vino',
  'gaseosa',
  'refresco',
  'soda',
  'kefir',
  'shake',
  'aceite',
];

const COUNTABLE_KEYWORDS = [
  'huevo',
  'manzana',
  'banana',
  'platano',
  'naranja',
  'pera',
  'durazno',
  'kiwi',
  'mandarina',
  'ciruela',
  'empanada',
  'medialuna',
  'croissant',
  'tostada',
  'rebanada',
  'galleta',
  'alfajor',
  'barrita',
  'taco',
  'arepa',
  'panqueque',
  'pancake',
  'waffle',
  'muffin',
  'donut',
  'factura',
  'sandwich',
  'sanguche',
  'hamburguesa',
  'choripan',
  'pancho',
  'wrap',
  'burrito',
  'salchicha',
  'tortilla',
  'omelette',
];

const WEIGHT_KEYWORDS = [
  'milanesa',
  'arroz',
  'pollo',
  'carne',
  'bife',
  'bistec',
  'chuleta',
  'lomo',
  'pechuga',
  'asado',
  'pescado',
  'salmon',
  'atun',
  'merluza',
  'cerdo',
  'ensalada',
  'pasta',
  'fideos',
  'ravioles',
  'noquis',
  'lentejas',
  'garbanzos',
  'porotos',
  'quinoa',
  'avena',
  'granola',
  'queso',
  'jamon',
  'palta',
  'aguacate',
  'papa',
  'batata',
  'pure',
  'verdura',
  'brocoli',
  'espinaca',
  'frutilla',
  'arandano',
  'nuez',
  'almendra',
  'mani',
  'yogur',
  'yogurt',
  'helado',
  'pan',
  'tarta',
  'pizza',
];

function buildKeywordPattern(keywords: ReadonlyArray<string>): RegExp {
  const escaped = keywords.map((kw) => kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp(`\\b(${escaped.join('|')})(?:s|es)?\\b`, 'i');
}

const LIQUID_PATTERN = buildKeywordPattern(LIQUID_KEYWORDS);
const COUNTABLE_PATTERN = buildKeywordPattern(COUNTABLE_KEYWORDS);
const WEIGHT_PATTERN = buildKeywordPattern(WEIGHT_KEYWORDS);

/**
 * Infers the most natural serving unit and baseline amount for a meal.
 * Respects persisted `savedUnit` + `savedAmount` when valid; otherwise inspects
 * explicit quantities in the dish name and falls back to category heuristics.
 */
export function inferFoodPortion(
  name: string,
  savedAmount?: number | null,
  savedUnit?: ServingUnit | null
): { unit: ServingUnit; amount: number } {
  if (
    savedUnit &&
    savedUnit in SERVING_UNIT_CONFIGS &&
    typeof savedAmount === 'number' &&
    Number.isFinite(savedAmount) &&
    savedAmount > 0
  ) {
    return {
      unit: savedUnit,
      amount: clampPortionAmount(savedAmount, savedUnit),
    };
  }

  const normalized = normalizeFoodName(name);

  if (normalized) {
    // 1. Explicit metric or unit quantity in dish name (e.g. "Pollo 180g", "300 ml leche", "1.5 l agua", "2 unidades")
    const explicitUnitMatch = normalized.match(
      /\b(\d+(?:[.,]\d+)?)\s*(g|gr|gramos?|ml|cc|l|litros?|porcion(?:es)?|u|ud|uds|unidad(?:es)?)\b/
    );
    if (explicitUnitMatch) {
      const rawNum = Number(explicitUnitMatch[1].replace(',', '.'));
      const rawUnit = explicitUnitMatch[2];
      if (Number.isFinite(rawNum) && rawNum > 0) {
        if (rawUnit.startsWith('g')) {
          return { unit: 'g', amount: clampPortionAmount(rawNum, 'g') };
        }
        if (rawUnit === 'ml' || rawUnit === 'cc') {
          return { unit: 'ml', amount: clampPortionAmount(rawNum, 'ml') };
        }
        if (rawUnit.startsWith('l')) {
          return { unit: 'ml', amount: clampPortionAmount(rawNum * 1000, 'ml') };
        }
        if (rawUnit.startsWith('porcion')) {
          return { unit: 'porcion', amount: clampPortionAmount(rawNum, 'porcion') };
        }
        if (rawUnit === 'u' || rawUnit.startsWith('ud') || rawUnit.startsWith('unidad')) {
          return { unit: 'u', amount: clampPortionAmount(rawNum, 'u') };
        }
      }
    }

    // 2. Explicit count before a countable food (e.g. "2 huevos revueltos", "3 empanadas")
    const countableNumberMatch = normalized.match(/\b(\d+(?:[.,]\d+)?)\s+([a-z]+)/);
    if (countableNumberMatch) {
      const rawNum = Number(countableNumberMatch[1].replace(',', '.'));
      const followingWord = countableNumberMatch[2];
      if (Number.isFinite(rawNum) && rawNum > 0 && COUNTABLE_PATTERN.test(followingWord)) {
        return { unit: 'u', amount: clampPortionAmount(rawNum, 'u') };
      }
    }

    // 3. Category heuristics
    if (LIQUID_PATTERN.test(normalized)) {
      return { unit: 'ml', amount: SERVING_UNIT_CONFIGS.ml.defaultBase };
    }
    if (WEIGHT_PATTERN.test(normalized)) {
      return { unit: 'g', amount: SERVING_UNIT_CONFIGS.g.defaultBase };
    }
    if (COUNTABLE_PATTERN.test(normalized)) {
      return { unit: 'u', amount: SERVING_UNIT_CONFIGS.u.defaultBase };
    }
  }

  return { unit: 'porcion', amount: SERVING_UNIT_CONFIGS.porcion.defaultBase };
}

export function formatPortionValue(value: number, unit: ServingUnit): string {
  const rounded = clampPortionAmount(value, unit);
  if (Number.isInteger(rounded)) return String(rounded);
  return String(Number(rounded.toFixed(2)));
}
