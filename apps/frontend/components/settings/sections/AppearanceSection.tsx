'use client';

import React from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { startCircularReveal } from '@/lib/themeTransition';
import { AppearanceMode, useThemeStore } from '@/store/useThemeStore';
import { SegmentedControl, SegmentedOption } from '../SegmentedControl';
import { SettingsGroup } from '../SettingsGroup';
import { SettingsRow } from '../SettingsRow';

const APPEARANCE_OPTIONS: SegmentedOption<AppearanceMode>[] = [
  { id: 'dark', label: 'Oscuro', icon: Moon },
  { id: 'light', label: 'Claro', icon: Sun },
  { id: 'system', label: 'Sistema', icon: Monitor },
];

export function AppearanceSection() {
  const { appearance, setAppearance } = useThemeStore();

  const switchAppearance = (
    mode: AppearanceMode,
    e: React.MouseEvent<HTMLButtonElement>
  ) => {
    const isDark =
      mode === 'dark' ||
      (mode === 'system' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches);
    startCircularReveal(e, () => {
      const root = document.documentElement;
      isDark ? root.classList.add('dark') : root.classList.remove('dark');
      root.setAttribute('data-appearance', isDark ? 'dark' : 'light');
      root.style.colorScheme = isDark ? 'dark' : 'light';
      setAppearance(mode);
    });
  };

  const isEffectiveDark =
    appearance === 'dark' ||
    (appearance === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  return (
    <div className="space-y-5">
      <SettingsGroup
        title="Apariencia"
        footer="El modo Sistema se sincroniza automáticamente con la configuración de tu dispositivo."
      >
        <div className="p-3.5">
          <SegmentedControl
            ariaLabel="Modo de apariencia"
            options={APPEARANCE_OPTIONS}
            value={appearance}
            onChange={switchAppearance}
          />
        </div>

        <div className="px-3.5 pb-3.5">
          <SettingsRow
            icon={isEffectiveDark ? Sun : Moon}
            iconBgClass="bg-rose-500/15"
            iconColorClass="text-[var(--accent-text)]"
            title={isEffectiveDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            detail={appearance === 'system' ? 'Sincronizado con el sistema' : undefined}
            onClick={(e) => {
              const next: AppearanceMode = isEffectiveDark ? 'light' : 'dark';
              switchAppearance(next, e);
            }}
          />
        </div>
      </SettingsGroup>
    </div>
  );
}
