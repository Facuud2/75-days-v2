'use client';

import { useId, useRef } from 'react';
import { ChevronDown, RotateCcw, Sparkles } from 'lucide-react';
import type { ProfileThemeConfig } from '@/lib/utils/cosmeticsCatalog';
import {
  DEFAULT_INTENSITY_LEVEL_ID,
  INTENSITY_SLIDER_ANCHORS,
  PROFILE_THEME_INTENSITY_LEVELS,
  applyIntensityToCustom,
  describeIntensitySlider,
  matchIntensityLevel,
  type ProfileThemeIntensityKey,
  type ProfileThemeIntensityLevelId,
} from '@/lib/themes/profileThemeIntensity';

interface ProfileThemeIntensityPickerProps {
  /** Base del tema: `defaultCustom`. Los niveles se calculan sobre esto. */
  baseConfig: ProfileThemeConfig;
  config: ProfileThemeConfig;
  /** Etiquetas propias de cada variable ("Horizonte y grilla neón", …). */
  labels: Record<ProfileThemeIntensityKey, string>;
  onChange: (next: ProfileThemeConfig) => void;
  onReset: () => void;
  disabled?: boolean;
  fineTuningOpen: boolean;
  onToggleFineTuning: () => void;
}

const SLIDER_ORDER: ProfileThemeIntensityKey[] = [
  'cardDepth',
  'atmosphere',
  'glow',
  'toneShift',
];

export default function ProfileThemeIntensityPicker({
  baseConfig,
  config,
  labels,
  onChange,
  onReset,
  disabled = false,
  fineTuningOpen,
  onToggleFineTuning,
}: ProfileThemeIntensityPickerProps) {
  const groupId = useId();
  const titleId = `${groupId}-title`;
  const fineId = `${groupId}-fine`;
  const chipRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const activeLevel = matchIntensityLevel(config, baseConfig);
  const activeDef =
    PROFILE_THEME_INTENSITY_LEVELS.find((level) => level.id === activeLevel) ?? null;
  const baseIntensity = Math.round(
    (baseConfig.cardDepth + baseConfig.atmosphere + baseConfig.glow + baseConfig.toneShift) / 4,
  );

  const selectLevel = (levelId: ProfileThemeIntensityLevelId) => {
    if (disabled) return;
    onChange(applyIntensityToCustom(baseConfig, levelId));
  };

  // Roving tabindex: las flechas mueven la selección, como un radiogroup nativo.
  const handleChipKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const total = PROFILE_THEME_INTENSITY_LEVELS.length;
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (index + 1) % total;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = (index - 1 + total) % total;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = total - 1;
    }
    if (nextIndex === null) return;
    event.preventDefault();
    const level = PROFILE_THEME_INTENSITY_LEVELS[nextIndex];
    selectLevel(level.id);
    chipRefs.current[nextIndex]?.focus();
  };

  const setKey = (key: ProfileThemeIntensityKey, value: number) => {
    onChange({ ...config, [key]: value });
  };

  return (
    <section aria-labelledby={titleId} className="space-y-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <h3
          id={titleId}
          className="text-xs font-semibold uppercase tracking-wider"
          style={{ color: 'var(--accent-text)' }}
        >
          Intensidad
        </h3>
        <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
          {activeDef ? activeDef.hint : 'Ajuste personalizado'}
        </span>
      </div>

      <div
        role="radiogroup"
        aria-labelledby={titleId}
        aria-disabled={disabled || undefined}
        className="grid grid-cols-2 gap-1.5 sm:grid-cols-4"
      >
        {PROFILE_THEME_INTENSITY_LEVELS.map((level, index) => {
          const selected = activeLevel === level.id;
          return (
            <button
              key={level.id}
              ref={(node) => {
                chipRefs.current[index] = node;
              }}
              type="button"
              role="radio"
              aria-checked={selected}
              tabIndex={selected || (activeLevel === null && index === 0) ? 0 : -1}
              disabled={disabled}
              onClick={() => selectLevel(level.id)}
              onKeyDown={(event) => handleChipKeyDown(event, index)}
              className="min-h-11 rounded-xl border px-2 py-2 text-xs font-semibold transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.97] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              style={{
                backgroundColor: selected ? 'var(--accent-fill)' : 'var(--surface-card)',
                borderColor: selected ? 'var(--accent-fill)' : 'var(--border-subtle)',
                color: selected ? 'var(--on-accent)' : 'var(--text-secondary)',
              }}
            >
              {level.label}
            </button>
          );
        })}
      </div>

      {activeLevel === null ? (
        <div
          className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2"
          style={{
            backgroundColor: 'var(--surface-card)',
            borderColor: 'var(--border-control)',
          }}
        >
          <span
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Sparkles size={12} aria-hidden="true" />
            Personalizado · {baseIntensity} % de base
          </span>
          <button
            type="button"
            disabled={disabled}
            onClick={() => selectLevel(DEFAULT_INTENSITY_LEVEL_ID)}
            className="text-[11px] font-semibold underline-offset-2 hover:underline disabled:opacity-50"
            style={{ color: 'var(--accent-text)' }}
          >
            Volver a Equilibrado
          </button>
        </div>
      ) : null}

      <button
        type="button"
        aria-expanded={fineTuningOpen}
        aria-controls={fineId}
        onClick={onToggleFineTuning}
        className="flex min-h-9 w-full items-center justify-between gap-2 rounded-xl px-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
      >
        <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
          Ajuste fino
        </span>
        <span className="inline-flex items-center gap-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
          {activeDef ? activeDef.label : 'Personalizado'}
          <ChevronDown
            size={14}
            aria-hidden="true"
            className="transition-transform duration-200"
            style={{ transform: fineTuningOpen ? 'rotate(180deg)' : undefined }}
          />
        </span>
      </button>

      {fineTuningOpen ? (
        <div
          id={fineId}
          className="space-y-3 rounded-xl border p-3"
          style={{
            backgroundColor: 'var(--surface-card)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {SLIDER_ORDER.map((key) => {
            const label = labels[key];
            const anchors = INTENSITY_SLIDER_ANCHORS[key];
            const inputId = `${groupId}-${key}`;
            return (
              <div key={key}>
                <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
                  <label htmlFor={inputId} style={{ color: 'var(--text-secondary)' }}>
                    {label}
                  </label>
                  <span className="pv2-num font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {config[key]}%
                  </span>
                </div>
                <input
                  id={inputId}
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={config[key]}
                  disabled={disabled}
                  aria-valuetext={describeIntensitySlider(label, config[key], key)}
                  onChange={(event) => setKey(key, Number(event.target.value))}
                  className="h-6 w-full cursor-pointer accent-[var(--accent-fill)]"
                />
                <div
                  className="flex justify-between text-[10px]"
                  style={{ color: 'var(--text-muted)' }}
                  aria-hidden="true"
                >
                  <span>{anchors.low}</span>
                  <span>{anchors.high}</span>
                </div>
              </div>
            );
          })}

          <div
            className="flex items-center justify-between gap-2 border-t pt-3"
            style={{ borderColor: 'var(--divider)' }}
          >
            <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Ornamentos y marco de avatar
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                role="switch"
                aria-checked={config.ornaments}
                disabled={disabled}
                onClick={() => onChange({ ...config, ornaments: !config.ornaments })}
                className="inline-flex min-h-8 items-center rounded-full border px-3 text-[11px] font-semibold transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                style={{
                  backgroundColor: config.ornaments ? 'var(--accent-fill)' : 'var(--surface-card)',
                  borderColor: config.ornaments ? 'var(--accent-fill)' : 'var(--border-subtle)',
                  color: config.ornaments ? 'var(--on-accent)' : 'var(--text-muted)',
                }}
              >
                {config.ornaments ? 'Activados' : 'Desactivados'}
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={onReset}
                aria-label="Restaurar el ajuste fino al diseño original del tema"
                className="inline-flex min-h-8 items-center gap-1 rounded-full px-2 text-[11px] font-medium disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                style={{ color: 'var(--text-muted)' }}
              >
                <RotateCcw size={12} aria-hidden="true" />
                Original
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
