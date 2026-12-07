'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Check,
  Monitor,
  Moon,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Sun,
} from 'lucide-react';
import '@/styles/profile-themes-pack-a.css';
import '@/styles/profile-themes-pack-b.css';
import ProfileThemeStage from '@/components/profile/ProfileThemeStage';
import { useResolvedAppearance } from '@/hooks/useResolvedAppearance';
import { useThemeStore } from '@/store/useThemeStore';
import {
  BASELINE_FLAT_THEME_META,
  PROFILE_THEMES,
  getDefaultCustomForTheme,
  getProfileThemeById,
} from '@/lib/themes/profileThemes';
import type {
  ProfileThemeAppearance,
  ProfileThemeCustomState,
  SteamProfileThemeId,
} from '@/lib/themes/profileThemeTypes';
import type { RewardRarity } from '@/lib/utils/progression';

function getRarityStyle(
  rarity: RewardRarity,
  appearance: ProfileThemeAppearance,
): { label: string; bg: string; border: string; color: string } {
  const isLight = appearance === 'light';
  switch (rarity) {
    case 'common':
      return {
        label: 'Común',
        bg: 'var(--surface-inset)',
        border: 'var(--border-subtle)',
        color: 'var(--text-secondary)',
      };
    case 'rare':
      return {
        label: 'Raro',
        bg: 'color-mix(in srgb, #0284c7 14%, var(--surface-card))',
        border: 'color-mix(in srgb, #0284c7 40%, var(--border-subtle))',
        color: isLight ? '#0369a1' : '#7dd3fc',
      };
    case 'epic':
      return {
        label: 'Épico',
        bg: 'color-mix(in srgb, #9333ea 14%, var(--surface-card))',
        border: 'color-mix(in srgb, #9333ea 40%, var(--border-subtle))',
        color: isLight ? '#7e22ce' : '#d8b4fe',
      };
    case 'legendary':
      return {
        label: 'Legendario',
        bg: 'color-mix(in srgb, #d97706 14%, var(--surface-card))',
        border: 'color-mix(in srgb, #d97706 42%, var(--border-subtle))',
        color: isLight ? '#b45309' : '#fde68a',
      };
  }
}

function resolveThemeId(raw: string | null): SteamProfileThemeId {
  if (!raw || raw === 'default-flat') return 'default-flat';
  const match = getProfileThemeById(raw);
  return match ? match.id : 'default-flat';
}

function ProfileThemesLabContent() {
  const searchParams = useSearchParams();
  const queryTheme = searchParams.get('theme');
  const queryAppearance = searchParams.get('appearance');
  const isCleanMode = searchParams.get('clean') === '1';
  const appearance = useResolvedAppearance();

  useEffect(() => {
    if (queryAppearance === 'light' || queryAppearance === 'dark') {
      useThemeStore.getState().setAppearance(queryAppearance);
      document.documentElement.setAttribute('data-appearance', queryAppearance);
      document.documentElement.classList.toggle('dark', queryAppearance === 'dark');
    }
  }, [queryAppearance]);

  const applyAppearance = (next: ProfileThemeAppearance) => {
    useThemeStore.getState().setAppearance(next);
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-appearance', next);
      document.documentElement.classList.toggle('dark', next === 'dark');
    }
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('appearance', next);
      window.history.replaceState({}, '', url.toString());
    }
  };

  const [selectedId, setSelectedId] = useState<SteamProfileThemeId>(() =>
    resolveThemeId(queryTheme),
  );
  const [customByTheme, setCustomByTheme] = useState<
    Record<SteamProfileThemeId, ProfileThemeCustomState>
  >(() => ({
    'default-flat': getDefaultCustomForTheme('default-flat'),
    'synthwave-grid': getDefaultCustomForTheme('synthwave-grid'),
    'obsidian-tribal': getDefaultCustomForTheme('obsidian-tribal'),
    'neotokyo-kitsune': getDefaultCustomForTheme('neotokyo-kitsune'),
    'candlelit-occult': getDefaultCustomForTheme('candlelit-occult'),
    'vice-sunset': getDefaultCustomForTheme('vice-sunset'),
    'chromatic-glitch': getDefaultCustomForTheme('chromatic-glitch'),
  }));
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');

  const [prevQueryTheme, setPrevQueryTheme] = useState(queryTheme);
  if (queryTheme !== prevQueryTheme) {
    setPrevQueryTheme(queryTheme);
    if (queryTheme) {
      setSelectedId(resolveThemeId(queryTheme));
    }
  }

  const activeTheme = useMemo(
    () => getProfileThemeById(selectedId),
    [selectedId],
  );
  const activeMeta = activeTheme ?? BASELINE_FLAT_THEME_META;
  const activeCustom = customByTheme[selectedId];

  const handleSelectTheme = (id: SteamProfileThemeId) => {
    setSelectedId(id);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('theme', id);
      window.history.replaceState({}, '', url.toString());
    }
  };

  const updateSlider = (
    key: keyof Omit<ProfileThemeCustomState, 'ornaments'>,
    value: number,
  ) => {
    setCustomByTheme((prev) => ({
      ...prev,
      [selectedId]: {
        ...prev[selectedId],
        [key]: value,
      },
    }));
  };

  const toggleOrnaments = () => {
    setCustomByTheme((prev) => ({
      ...prev,
      [selectedId]: {
        ...prev[selectedId],
        ornaments: !prev[selectedId].ornaments,
      },
    }));
  };

  const resetActiveCustom = () => {
    setCustomByTheme((prev) => ({
      ...prev,
      [selectedId]: getDefaultCustomForTheme(selectedId),
    }));
  };

  if (isCleanMode) {
    return (
      <main className="min-h-screen bg-[var(--surface-page)] p-4 sm:p-6">
        <div className="mx-auto max-w-5xl">
          <ProfileThemeStage
            theme={activeTheme}
            custom={activeCustom}
            viewport={viewport}
          />
        </div>
      </main>
    );
  }

  const allOptions = [BASELINE_FLAT_THEME_META, ...PROFILE_THEMES];
  const sliderFields: Array<{
    key: keyof Omit<ProfileThemeCustomState, 'ornaments'>;
    label: string;
  }> = [
    { key: 'cardDepth', label: activeMeta.customLabels.cardDepth },
    { key: 'atmosphere', label: activeMeta.customLabels.atmosphere },
    { key: 'glow', label: activeMeta.customLabels.glow },
    { key: 'toneShift', label: activeMeta.customLabels.toneShift },
  ];

  return (
    <main className="min-h-screen bg-[var(--surface-page)] text-[var(--text-primary)]">
      <div className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6 lg:px-8">
        {/* Cabecera del laboratorio */}
        <header className="flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-3xl">
              Laboratorio de Temas de Perfil
            </h1>
            <p className="mt-1.5 max-w-[68ch] text-sm text-[var(--text-muted)]">
              Evaluación visual de 6 temas estilo Steam frente al baseline plano actual.
              Cada tema combina atmósfera de fondo, gradientes internos en tarjetas y marcos
              ornamentales.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Toggle Light / Dark */}
            <div
              className="inline-flex shrink-0 items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-1"
              role="group"
              aria-label="Apariencia"
            >
              <button
                type="button"
                onClick={() => applyAppearance('light')}
                aria-pressed={appearance === 'light'}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                  appearance === 'light'
                    ? 'bg-[var(--accent-fill)] text-[var(--on-accent)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Sun size={14} strokeWidth={1.8} aria-hidden="true" />
                Light
              </button>
              <button
                type="button"
                onClick={() => applyAppearance('dark')}
                aria-pressed={appearance === 'dark'}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                  appearance === 'dark'
                    ? 'bg-[var(--accent-fill)] text-[var(--on-accent)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Moon size={14} strokeWidth={1.8} aria-hidden="true" />
                Dark
              </button>
            </div>

            {/* Toggle de viewport */}
            <div
              className="inline-flex shrink-0 items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-1"
              role="group"
              aria-label="Modo de vista previa"
            >
              <button
                type="button"
                onClick={() => setViewport('desktop')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                  viewport === 'desktop'
                    ? 'bg-[var(--accent-fill)] text-[var(--on-accent)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Monitor size={14} strokeWidth={1.8} aria-hidden="true" />
                Desktop Showcase
              </button>
              <button
                type="button"
                onClick={() => setViewport('mobile')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                  viewport === 'mobile'
                    ? 'bg-[var(--accent-fill)] text-[var(--on-accent)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Smartphone size={14} strokeWidth={1.8} aria-hidden="true" />
                Mobile 390px
              </button>
            </div>
          </div>
        </header>

        {/* Selector horizontal / grid de temas */}
        <section className="mt-6" aria-label="Selector de temas">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
            {allOptions.map((item) => {
              const isSelected = selectedId === item.id;
              const rarity = getRarityStyle(item.rarity, appearance);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectTheme(item.id)}
                  className={`group flex flex-col justify-between rounded-xl border p-3.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                    isSelected
                      ? 'border-[var(--border-control)] bg-[var(--surface-inset)] shadow-lg'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-card)] hover:border-[var(--border-control)] hover:bg-[var(--surface-inset)]'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {item.previewSwatches.slice(0, 3).map((hex, idx) => (
                          <span
                            key={`${item.id}-swatch-${idx}`}
                            className="h-3.5 w-3.5 rounded-full border border-[var(--border-subtle)]"
                            style={{ backgroundColor: hex }}
                            aria-hidden="true"
                          />
                        ))}
                      </div>
                      {isSelected ? (
                        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[var(--accent-fill)] text-[var(--on-accent)]">
                          <Check size={12} strokeWidth={2.5} aria-hidden="true" />
                        </span>
                      ) : null}
                    </div>

                    <p className="mt-2.5 text-sm font-semibold leading-snug text-[var(--text-primary)]">
                      {item.name}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-[var(--text-muted)]">
                      {item.inspoLabel}
                    </p>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5 border-t border-[var(--border-subtle)] pt-2.5">
                    <span
                      className="rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
                      style={{
                        backgroundColor: rarity.bg,
                        borderColor: rarity.border,
                        color: rarity.color,
                      }}
                    >
                      {rarity.label}
                    </span>
                    <span className="pv2-num text-[11px] font-medium text-[var(--text-secondary)]">
                      {item.price === 0 ? 'Gratis' : `${item.price} pts`} · Nv.{item.requiredLevel}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Área principal: Stage + Panel de personalización */}
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
          {/* Escenario del perfil */}
          <section aria-label="Vista previa del perfil">
            <ProfileThemeStage
              theme={activeTheme}
              custom={activeCustom}
              viewport={viewport}
            />
          </section>

          {/* Panel lateral: Customizer + Breakdown */}
          <aside className="flex flex-col gap-5">
            {/* Live Customizer */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                  <SlidersHorizontal size={15} strokeWidth={1.8} aria-hidden="true" />
                  Personalización en vivo
                </h2>
                <button
                  type="button"
                  onClick={resetActiveCustom}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-control)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                >
                  <RotateCcw size={12} strokeWidth={2} aria-hidden="true" />
                  Reset
                </button>
              </div>

              <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
                {activeMeta.description}
              </p>

              <div className="mt-5 space-y-4">
                {sliderFields.map(({ key, label }) => {
                  const val = activeCustom[key];
                  const disabled = selectedId === 'default-flat';
                  return (
                    <div key={key}>
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <label
                          htmlFor={`slider-${key}`}
                          className={
                            disabled
                              ? 'text-[var(--text-muted)]'
                              : 'font-medium text-[var(--text-primary)]'
                          }
                        >
                          {label}
                        </label>
                        <span className="pv2-num text-[var(--text-muted)]">{val}%</span>
                      </div>
                      <input
                        id={`slider-${key}`}
                        type="range"
                        min={0}
                        max={100}
                        value={val}
                        disabled={disabled}
                        onChange={(e) => updateSlider(key, Number(e.target.value))}
                        className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-[var(--progress-track)] accent-[var(--accent-fill)] disabled:cursor-not-allowed disabled:opacity-40"
                      />
                    </div>
                  );
                })}

                <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-4">
                  <div>
                    <p className="text-xs font-medium text-[var(--text-primary)]">
                      Ornamentos y marco
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Activa el marco SVG sobre el avatar
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={activeCustom.ornaments}
                    disabled={selectedId === 'default-flat'}
                    onClick={toggleOrnaments}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:cursor-not-allowed disabled:opacity-40 ${
                      activeCustom.ornaments
                        ? 'border-[var(--accent-fill)] bg-[var(--accent-fill)]'
                        : 'border-[var(--border-control)] bg-[var(--surface-inset)]'
                    }`}
                    aria-label="Alternar ornamentos y marco de avatar"
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                        activeCustom.ornaments
                          ? 'translate-x-6 bg-[var(--on-accent)]'
                          : 'translate-x-1 bg-[var(--text-muted)]'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>

            {/* Breakdown: Por qué va más allá de un color plano */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <Sparkles size={15} strokeWidth={1.8} aria-hidden="true" />
                Por qué va más allá de un color plano
              </h2>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                {activeMeta.name} · {activeMeta.subtitle}
              </p>
              <ul className="mt-3.5 space-y-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                {activeMeta.whyBeyondFlatColor.map((point, index) => (
                  <li key={index} className="flex items-start gap-2">
                    <span
                      className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--text-muted)]"
                      aria-hidden="true"
                    />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}

export default function ProfileThemesLabPage() {
  if (process.env.NODE_ENV !== 'development') {
    return null;
  }

  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[var(--surface-page)] text-sm text-[var(--text-muted)]">
          Cargando laboratorio de temas...
        </div>
      }
    >
      <ProfileThemesLabContent />
    </Suspense>
  );
}
