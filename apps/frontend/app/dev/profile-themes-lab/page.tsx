'use client';

import { Suspense, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Check,
  Monitor,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import '@/styles/profile-themes-pack-a.css';
import '@/styles/profile-themes-pack-b.css';
import ProfileThemeStage from '@/components/profile/ProfileThemeStage';
import {
  BASELINE_FLAT_THEME_META,
  PROFILE_THEMES,
  getDefaultCustomForTheme,
  getProfileThemeById,
} from '@/lib/themes/profileThemes';
import type {
  ProfileThemeCustomState,
  SteamProfileThemeId,
} from '@/lib/themes/profileThemeTypes';
import type { RewardRarity } from '@/lib/utils/progression';

const RARITY_STYLES: Record<
  RewardRarity,
  { label: string; bg: string; border: string; color: string }
> = {
  common: {
    label: 'Común',
    bg: 'rgba(161, 161, 170, 0.14)',
    border: 'rgba(161, 161, 170, 0.32)',
    color: '#d4d4d8',
  },
  rare: {
    label: 'Raro',
    bg: 'rgba(56, 189, 248, 0.14)',
    border: 'rgba(56, 189, 248, 0.38)',
    color: '#7dd3fc',
  },
  epic: {
    label: 'Épico',
    bg: 'rgba(192, 132, 252, 0.15)',
    border: 'rgba(192, 132, 252, 0.4)',
    color: '#d8b4fe',
  },
  legendary: {
    label: 'Legendario',
    bg: 'rgba(251, 191, 36, 0.15)',
    border: 'rgba(251, 191, 36, 0.42)',
    color: '#fde68a',
  },
};

function resolveThemeId(raw: string | null): SteamProfileThemeId {
  if (!raw || raw === 'default-flat') return 'default-flat';
  const match = getProfileThemeById(raw);
  return match ? match.id : 'default-flat';
}

function ProfileThemesLabContent() {
  const searchParams = useSearchParams();
  const queryTheme = searchParams.get('theme');
  const isCleanMode = searchParams.get('clean') === '1';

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
      <main className="min-h-screen bg-[#09090b] p-4 sm:p-6">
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
    <main className="min-h-screen bg-[#09090b] text-zinc-100">
      <div className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6 lg:px-8">
        {/* Cabecera del laboratorio */}
        <header className="flex flex-col gap-4 border-b border-zinc-800/80 pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-50 sm:text-3xl">
              Laboratorio de Temas de Perfil
            </h1>
            <p className="mt-1.5 max-w-[68ch] text-sm text-zinc-400">
              Evaluación visual de 6 temas estilo Steam frente al baseline plano actual.
              Cada tema combina atmósfera de fondo, gradientes internos en tarjetas y marcos
              ornamentales.
            </p>
          </div>

          {/* Toggle de viewport */}
          <div
            className="inline-flex shrink-0 items-center rounded-xl border border-zinc-800 bg-zinc-900/80 p-1"
            role="group"
            aria-label="Modo de vista previa"
          >
            <button
              type="button"
              onClick={() => setViewport('desktop')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 ${
                viewport === 'desktop'
                  ? 'bg-zinc-100 text-zinc-950'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Monitor size={14} strokeWidth={1.8} aria-hidden="true" />
              Desktop Showcase
            </button>
            <button
              type="button"
              onClick={() => setViewport('mobile')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 ${
                viewport === 'mobile'
                  ? 'bg-zinc-100 text-zinc-950'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Smartphone size={14} strokeWidth={1.8} aria-hidden="true" />
              Mobile 390px
            </button>
          </div>
        </header>

        {/* Selector horizontal / grid de temas */}
        <section className="mt-6" aria-label="Selector de temas">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
            {allOptions.map((item) => {
              const isSelected = selectedId === item.id;
              const rarity = RARITY_STYLES[item.rarity];
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectTheme(item.id)}
                  className={`group flex flex-col justify-between rounded-xl border p-3.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 ${
                    isSelected
                      ? 'border-zinc-200 bg-zinc-900 shadow-lg shadow-black/40'
                      : 'border-zinc-800 bg-zinc-950/80 hover:border-zinc-700 hover:bg-zinc-900/50'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {item.previewSwatches.slice(0, 3).map((hex, idx) => (
                          <span
                            key={`${item.id}-swatch-${idx}`}
                            className="h-3.5 w-3.5 rounded-full border border-white/20"
                            style={{ backgroundColor: hex }}
                            aria-hidden="true"
                          />
                        ))}
                      </div>
                      {isSelected ? (
                        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-zinc-100 text-zinc-950">
                          <Check size={12} strokeWidth={2.5} aria-hidden="true" />
                        </span>
                      ) : null}
                    </div>

                    <p className="mt-2.5 text-sm font-semibold leading-snug text-zinc-100">
                      {item.name}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-zinc-400">
                      {item.inspoLabel}
                    </p>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5 border-t border-zinc-800/80 pt-2.5">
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
                    <span className="pv2-num text-[11px] font-medium text-zinc-300">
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
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
                  <SlidersHorizontal size={15} strokeWidth={1.8} aria-hidden="true" />
                  Personalización en vivo
                </h2>
                <button
                  type="button"
                  onClick={resetActiveCustom}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-300 transition-colors hover:border-zinc-700 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
                >
                  <RotateCcw size={12} strokeWidth={2} aria-hidden="true" />
                  Reset
                </button>
              </div>

              <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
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
                          className={disabled ? 'text-zinc-500' : 'font-medium text-zinc-200'}
                        >
                          {label}
                        </label>
                        <span className="pv2-num text-zinc-400">{val}%</span>
                      </div>
                      <input
                        id={`slider-${key}`}
                        type="range"
                        min={0}
                        max={100}
                        value={val}
                        disabled={disabled}
                        onChange={(e) => updateSlider(key, Number(e.target.value))}
                        className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-zinc-800 accent-zinc-100 disabled:cursor-not-allowed disabled:opacity-40"
                      />
                    </div>
                  );
                })}

                <div className="flex items-center justify-between border-t border-zinc-800/80 pt-4">
                  <div>
                    <p className="text-xs font-medium text-zinc-200">
                      Ornamentos y marco
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      Activa el marco SVG sobre el avatar
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={activeCustom.ornaments}
                    disabled={selectedId === 'default-flat'}
                    onClick={toggleOrnaments}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 disabled:cursor-not-allowed disabled:opacity-40 ${
                      activeCustom.ornaments
                        ? 'border-zinc-200 bg-zinc-100'
                        : 'border-zinc-700 bg-zinc-900'
                    }`}
                    aria-label="Alternar ornamentos y marco de avatar"
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                        activeCustom.ornaments
                          ? 'translate-x-6 bg-zinc-950'
                          : 'translate-x-1 bg-zinc-400'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>

            {/* Breakdown: Por qué va más allá de un color plano */}
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
                <Sparkles size={15} strokeWidth={1.8} aria-hidden="true" />
                Por qué va más allá de un color plano
              </h2>
              <p className="mt-1 text-xs text-zinc-400">
                {activeMeta.name} · {activeMeta.subtitle}
              </p>
              <ul className="mt-3.5 space-y-2.5 text-xs leading-relaxed text-zinc-300">
                {activeMeta.whyBeyondFlatColor.map((point, index) => (
                  <li key={index} className="flex items-start gap-2">
                    <span
                      className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-zinc-400"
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
        <div className="flex min-h-screen items-center justify-center bg-[#09090b] text-sm text-zinc-400">
          Cargando laboratorio de temas...
        </div>
      }
    >
      <ProfileThemesLabContent />
    </Suspense>
  );
}
