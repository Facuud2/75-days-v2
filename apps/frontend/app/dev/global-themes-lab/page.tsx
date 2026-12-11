'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  CalendarDays,
  Check,
  Dumbbell,
  Flame,
  Gauge,
  Moon,
  Smartphone,
  Sparkles,
  Sun,
  Trophy,
  WalletCards,
} from 'lucide-react';
import {
  COSMETICS_CATALOG,
  type ExclusiveThemeId,
} from '@/lib/utils/cosmeticsCatalog';
import { useResolvedAppearance } from '@/hooks/useResolvedAppearance';
import { useThemeStore } from '@/store/useThemeStore';
import '@/styles/global-themes-lab.css';

const GLOBAL_THEMES = COSMETICS_CATALOG.filter(
  (item): item is (typeof COSMETICS_CATALOG)[number] & { id: ExclusiveThemeId } =>
    item.category === 'globalTheme',
);

const THEME_SWATCHES: Record<ExclusiveThemeId, string[]> = {
  'track-sunset': ['#ea580c', '#f59e0b', '#fb7185'],
  'cyber-pulse': ['#a855f7', '#ec4899', '#38bdf8'],
  aurora: ['#10b981', '#06b6d4', '#34d399'],
  'obsidian-gold': ['#f59e0b', '#fde047', '#1c1917'],
  'prism-holo': ['#38bdf8', '#c084fc', '#f472b6'],
};

const previewStats = [
  { label: 'Racha actual', value: '18 días', icon: Flame },
  { label: 'Actividad semanal', value: '84%', icon: Activity },
  { label: 'Nivel', value: '12', icon: Trophy },
];

function GlobalThemePreview({ themeId }: { themeId: ExclusiveThemeId }) {
  return (
    <div data-global-theme={themeId} className="global-theme-stage overflow-hidden rounded-[22px] border border-[var(--border-subtle)] shadow-[0_24px_70px_-32px_rgba(0,0,0,.65)]">
      <div className="flex min-h-[560px]">
        <aside data-theme-surface className="hidden w-[178px] shrink-0 border-r border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 md:block">
          <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-5">
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-[var(--accent-fill)] text-[var(--on-accent)]">
              <Gauge size={16} />
            </span>
            <span className="text-xs font-bold tracking-tight text-[var(--text-primary)]">75 DAYS</span>
          </div>
          <nav className="mt-7 space-y-1 text-xs" aria-label="Vista previa de navegación">
            {[
              ['Resumen', Gauge, true],
              ['Entrenamiento', Dumbbell, false],
              ['Calendario', CalendarDays, false],
              ['Progreso', Trophy, false],
            ].map(([label, Icon, active]) => {
              const NavIcon = Icon as typeof Gauge;
              return (
                <div
                  key={label as string}
                  className={`flex items-center gap-2 rounded-xl px-3 py-2.5 ${active ? 'bg-[var(--accent-fill)] text-[var(--on-accent)]' : 'text-[var(--text-secondary)]'}`}
                >
                  <NavIcon size={14} />
                  {label as string}
                </div>
              );
            })}
          </nav>
        </aside>

        <div className="min-w-0 flex-1">
          <header data-theme-surface className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--surface-card)] px-5 py-4">
            <div>
              <p className="text-[11px] font-medium text-[var(--text-muted)]">MI RETO</p>
              <h2 className="mt-0.5 text-lg font-bold tracking-tight text-[var(--text-primary)]">Resumen diario</h2>
            </div>
            <div className="flex items-center gap-2">
              <span className="hidden rounded-full border border-[var(--border-subtle)] px-3 py-1 text-[11px] text-[var(--text-secondary)] sm:inline">Martes, 8 dic</span>
              <span className="grid h-9 w-9 place-items-center rounded-full bg-[var(--accent-fill)] text-[var(--on-accent)]"><Sparkles size={15} /></span>
            </div>
          </header>

          <main className="space-y-4 p-4 sm:p-6">
            <section data-theme-surface className="relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5">
              <div className="relative z-10 max-w-[58%] sm:max-w-[65%]">
                <p className="text-xs font-semibold text-[var(--accent-text)]">DÍA 18 DE 75</p>
                <h3 className="mt-2 text-2xl font-bold leading-tight tracking-tight text-[var(--text-primary)]">Hoy también cuenta.</h3>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">Llevas 32 de 45 minutos. Un último esfuerzo para cerrar el día.</p>
                <button type="button" className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[var(--accent-fill)] px-3.5 py-2 text-xs font-bold text-[var(--on-accent)]">
                  Continuar <ArrowUpRight size={14} />
                </button>
              </div>
              <div className="absolute -right-8 -top-16 h-52 w-52 rounded-full bg-[var(--accent-fill)] opacity-15 blur-3xl" aria-hidden="true" />
              <div className="absolute bottom-5 right-5 grid h-20 w-20 place-items-center rounded-full border-[10px] border-[var(--accent-fill)]/25 border-t-[var(--accent-fill)] text-center sm:h-24 sm:w-24">
                <span className="text-xl font-bold text-[var(--text-primary)]">71%</span>
              </div>
            </section>

            <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {previewStats.map(({ label, value, icon: Icon }) => (
                <div data-theme-surface key={label} className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4">
                  <div className="flex items-center justify-between"><Icon size={15} className="text-[var(--accent-text)]" /><span className="text-[10px] text-[var(--text-muted)]">+12%</span></div>
                  <p className="mt-3 text-xl font-bold tracking-tight text-[var(--text-primary)]">{value}</p>
                  <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{label}</p>
                </div>
              ))}
            </section>

            <section className="grid grid-cols-1 gap-4 lg:grid-cols-[1.35fr_1fr]">
              <div data-theme-surface className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5">
                <div className="flex items-center justify-between"><div><h4 className="text-sm font-bold text-[var(--text-primary)]">Actividad de la semana</h4><p className="mt-1 text-[11px] text-[var(--text-muted)]">Minutos completados</p></div><WalletCards size={16} className="text-[var(--text-muted)]" /></div>
                <div className="mt-6 flex h-28 items-end justify-between gap-2">
                  {[48, 72, 38, 92, 64, 78, 54].map((height, index) => <div key={index} className="flex h-full flex-1 flex-col justify-end gap-2"><div className={`rounded-t-md ${index === 3 ? 'bg-[var(--accent-fill)]' : 'bg-[var(--accent-fill)]/25'}`} style={{ height: `${height}%` }} /><span className="text-center text-[10px] text-[var(--text-muted)]">{'LMMJVSD'[index]}</span></div>)}
                </div>
              </div>
              <div data-theme-surface className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5"><div className="flex items-center justify-between"><h4 className="text-sm font-bold text-[var(--text-primary)]">Próximo objetivo</h4><span className="rounded-full bg-[var(--accent-fill)]/15 px-2 py-1 text-[10px] font-semibold text-[var(--accent-text)]">En curso</span></div><div className="mt-5 flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-xl bg-[var(--accent-fill)] text-[var(--on-accent)]"><Dumbbell size={19} /></span><div><p className="text-sm font-semibold text-[var(--text-primary)]">Fuerza · Tren superior</p><p className="mt-1 text-[11px] text-[var(--text-muted)]">25 min restantes</p></div></div><div className="mt-5 h-1.5 overflow-hidden rounded-full bg-[var(--progress-track)]"><div className="h-full w-[62%] rounded-full bg-[var(--accent-fill)]" /></div></div>
            </section>
          </main>
        </div>
      </div>
    </div>
  );
}

export default function GlobalThemesLabPage() {
  const appearance = useResolvedAppearance();
  const [selectedId, setSelectedId] = useState<ExclusiveThemeId>('track-sunset');
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const selectedTheme = useMemo(() => GLOBAL_THEMES.find((item) => item.id === selectedId), [selectedId]);

  useEffect(() => {
    const root = document.documentElement;
    const previousPalette = root.getAttribute('data-palette');
    const previousAppearance = root.getAttribute('data-appearance');
    root.setAttribute('data-palette', selectedId);
    return () => {
      if (previousPalette) root.setAttribute('data-palette', previousPalette);
      else root.removeAttribute('data-palette');
      if (previousAppearance) root.setAttribute('data-appearance', previousAppearance);
    };
  }, [selectedId]);

  const applyAppearance = (next: 'light' | 'dark') => {
    useThemeStore.getState().setAppearance(next);
    document.documentElement.setAttribute('data-appearance', next);
    document.documentElement.classList.toggle('dark', next === 'dark');
  };

  if (process.env.NODE_ENV !== 'development') return null;

  return (
    <main className="min-h-screen bg-[var(--surface-page)] text-[var(--text-primary)]">
      <div className="mx-auto max-w-[1380px] px-4 py-6 sm:px-6 lg:px-8">
        <header className="flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div><h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Laboratorio de temas globales</h1><p className="mt-2 max-w-[68ch] text-sm leading-relaxed text-[var(--text-secondary)]">Compará cómo se siente cada tema en una vista real de la app. Este laboratorio es visual: no equipa, no compra y no guarda cambios.</p></div>
          <div className="flex flex-wrap gap-2">
            <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-1" role="group" aria-label="Apariencia"><button type="button" onClick={() => applyAppearance('light')} aria-pressed={appearance === 'light'} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold ${appearance === 'light' ? 'bg-[var(--accent-fill)] text-[var(--on-accent)]' : 'text-[var(--text-secondary)]'}`}><Sun size={14} /> Claro</button><button type="button" onClick={() => applyAppearance('dark')} aria-pressed={appearance === 'dark'} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold ${appearance === 'dark' ? 'bg-[var(--accent-fill)] text-[var(--on-accent)]' : 'text-[var(--text-secondary)]'}`}><Moon size={14} /> Oscuro</button></div>
            <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-1" role="group" aria-label="Viewport"><button type="button" onClick={() => setViewport('desktop')} aria-pressed={viewport === 'desktop'} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold ${viewport === 'desktop' ? 'bg-[var(--accent-fill)] text-[var(--on-accent)]' : 'text-[var(--text-secondary)]'}`}><WalletCards size={14} /> Escritorio</button><button type="button" onClick={() => setViewport('mobile')} aria-pressed={viewport === 'mobile'} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold ${viewport === 'mobile' ? 'bg-[var(--accent-fill)] text-[var(--on-accent)]' : 'text-[var(--text-secondary)]'}`}><Smartphone size={14} /> Móvil</button></div>
          </div>
        </header>

        <section className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5" aria-label="Temas globales">
          {GLOBAL_THEMES.map((theme) => { const active = selectedId === theme.id; return <button key={theme.id} type="button" onClick={() => setSelectedId(theme.id)} aria-pressed={active} className={`group rounded-2xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${active ? 'border-[var(--accent-fill)] bg-[var(--surface-inset)]' : 'border-[var(--border-subtle)] bg-[var(--surface-card)] hover:border-[var(--border-control)]'}`}><div className="flex items-center justify-between"><div className="flex gap-1.5">{THEME_SWATCHES[theme.id].map((swatch) => <span key={swatch} className="h-5 w-5 rounded-full border border-white/10" style={{ backgroundColor: swatch }} />)}</div>{active && <span className="grid h-6 w-6 place-items-center rounded-full bg-[var(--accent-fill)] text-[var(--on-accent)]"><Check size={13} /></span>}</div><h2 className="mt-4 text-sm font-bold text-[var(--text-primary)]">{theme.name}</h2><p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">{theme.description}</p></button>; })}
        </section>

        <div className={`mx-auto mt-6 transition-[max-width] duration-300 ${viewport === 'mobile' ? 'max-w-[390px]' : 'max-w-none'}`}>
          <div className="mb-3 flex items-center justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent-text)]">Vista activa</p><h2 className="mt-1 text-xl font-bold tracking-tight">{selectedTheme?.name}</h2></div><span className="rounded-full border border-[var(--border-subtle)] px-3 py-1.5 text-[11px] text-[var(--text-secondary)]">{appearance === 'dark' ? 'Modo oscuro' : 'Modo claro'}</span></div>
          <GlobalThemePreview themeId={selectedId} />
        </div>
      </div>
    </main>
  );
}
