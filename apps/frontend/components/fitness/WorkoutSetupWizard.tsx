'use client';

import { useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Bike,
  ChevronRight,
  Dumbbell,
  Flame,
  Footprints,
  Home,
  Play,
  Sparkles,
  Trees,
  Waves,
  X,
} from 'lucide-react';
import type { CatalogExercise } from '@/lib/api/exerciseCatalog';
import type { StartExerciseInput, WorkoutEnvironment } from '@/store/useActiveWorkoutStore';
import ExerciseCatalogBrowser from './ExerciseCatalogBrowser';

interface WorkoutSetupWizardProps {
  onClose: () => void;
  onStartCardio: (sport: string, label: string) => void;
  onStartStrength: (
    exercises: StartExerciseInput[],
    title: string,
    environment: WorkoutEnvironment
  ) => void;
}

type WizardStep = 'environment' | 'exercises';

const ENVIRONMENT_OPTIONS = [
  {
    key: 'gym' as const,
    title: 'Gimnasio',
    subtitle: 'Máquinas, barras y mancuernas',
    icon: Dumbbell,
  },
  {
    key: 'home' as const,
    title: 'En casa',
    subtitle: 'Peso corporal y equipo básico',
    icon: Home,
  },
  {
    key: 'outdoor' as const,
    title: 'Al aire libre',
    subtitle: 'Caminata, running, bici o movilidad',
    icon: Trees,
  },
];

const OUTDOOR_ACTIVITIES = [
  { sport: 'walking', label: 'Caminar', icon: Activity },
  { sport: 'running', label: 'Correr', icon: Footprints },
  { sport: 'cycling', label: 'Ciclismo', icon: Bike },
  { sport: 'swimming', label: 'Natación', icon: Waves },
  { sport: 'yoga', label: 'Movilidad', icon: Sparkles },
  { sport: 'other', label: 'Actividad libre', icon: Flame },
] as const;

export default function WorkoutSetupWizard({
  onClose,
  onStartCardio,
  onStartStrength,
}: WorkoutSetupWizardProps) {
  const [step, setStep] = useState<WizardStep>('environment');
  const [env, setEnv] = useState<WorkoutEnvironment | null>(null);
  const [selectedIdsByEnv, setSelectedIdsByEnv] = useState<Record<string, string[]>>({});

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const activeEnvMeta = ENVIRONMENT_OPTIONS.find((item) => item.key === env);

  const handleConfirmExercises = (picked: CatalogExercise[]) => {
    if (picked.length === 0 || !env) return;
    setSelectedIdsByEnv((prev) => ({
      ...prev,
      [env]: picked.map((ex) => ex.id),
    }));

    const uniqueZones = [...new Set(picked.map((ex) => ex.bodyZoneLabel))].slice(0, 2);
    const autoTitle =
      uniqueZones.length > 0
        ? `Sesión de ${uniqueZones.join(' y ')}`
        : env === 'home'
          ? 'Entrenamiento en casa'
          : 'Entrenamiento en gimnasio';

    onStartStrength(
      picked.map((ex) => ({
        exerciseId: ex.id,
        exerciseName: ex.name,
        primaryMuscle: ex.primaryMuscle,
        equipment: ex.equipment,
        targetSets: 3,
        targetReps: 12,
        defaultRestSec: 90,
      })),
      autoTitle,
      env
    );
  };

  const handleStartEmptyLive = (targetEnv: WorkoutEnvironment) => {
    const title =
      targetEnv === 'home'
        ? 'Sesión libre en casa'
        : targetEnv === 'outdoor'
          ? 'Actividad libre'
          : 'Sesión libre';
    onStartStrength([], title, targetEnv);
  };

  const stepLabel = step === 'environment' ? 'Paso 1 de 2' : 'Paso 2 de 2';
  const stepHeading =
    step === 'environment'
      ? '¿Cómo querés entrenar?'
      : env === 'outdoor'
        ? 'Elegí tu actividad'
        : 'Elegí ejercicios';

  return (
    <div
      className="fixed inset-0 z-[120] flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="prestart-picker-title"
      onClick={onClose}
    >
      <div
        className={`flex w-full max-w-2xl flex-col overflow-hidden rounded-t-[20px] border border-[var(--border-subtle)] bg-[var(--surface-card)] sm:rounded-2xl ${
          step === 'exercises' && env !== 'outdoor' ? 'h-[88dvh]' : 'max-h-[88dvh]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Standardized Sheet Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[var(--divider)] px-4 py-3.5">
          <div className="flex min-w-0 items-center gap-2">
            {step !== 'environment' && (
              <button
                type="button"
                onClick={() => setStep('environment')}
                aria-label="Volver al paso anterior"
                className="flex h-10 w-10 shrink-0 cursor-pointer touch-manipulation items-center justify-center rounded-full bg-[var(--surface-inset)] text-[var(--text-secondary)] transition-colors active:scale-95 hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
              >
                <ArrowLeft className="h-4 w-4" strokeWidth={2} />
              </button>
            )}
            <div className="min-w-0">
              <h2
                id="prestart-picker-title"
                className="truncate text-base font-bold tracking-[-0.015em] text-[var(--text-primary)]"
              >
                {stepHeading}
              </h2>
              <p className="text-xs text-[var(--text-muted)] tabular-nums">
                {stepLabel}
                {activeEnvMeta && step !== 'environment' ? ` · ${activeEnvMeta.title}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="flex h-10 w-10 shrink-0 cursor-pointer touch-manipulation items-center justify-center rounded-full bg-[var(--surface-inset)] text-[var(--text-secondary)] transition-colors active:scale-95 hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>

        {/* Step 1: Instant Free Start + Environment Picker */}
        {step === 'environment' && (
          <div className="flex-1 space-y-3 overflow-y-auto overscroll-contain p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
            {/* 1-tap Free Live Session */}
            <button
              type="button"
              onClick={() => handleStartEmptyLive('gym')}
              className="flex min-h-[60px] w-full cursor-pointer touch-manipulation items-center justify-between gap-3 rounded-xl border border-[var(--accent-fill)]/35 bg-[var(--accent-fill)]/10 px-3.5 py-3 text-left transition-colors hover:bg-[var(--accent-fill)]/15 active:scale-[0.99]"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-fill)] text-[var(--on-accent)]">
                  <Play className="ml-0.5 h-4 w-4 fill-current" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <span className="block text-sm font-semibold text-[var(--text-primary)]">
                    Empezar sesión libre ahora
                  </span>
                  <span className="mt-0.5 block text-xs text-[var(--text-muted)]">
                    Abre el cronómetro ya y agregá ejercicios sobre la marcha
                  </span>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
            </button>

            <p className="px-1 pt-1 text-xs font-semibold text-[var(--text-muted)]">
              O elegí ejercicios por entorno
            </p>

            <div className="divide-y divide-[var(--divider)] overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)]">
              {ENVIRONMENT_OPTIONS.map((option) => {
                const Icon = option.icon;
                return (
                  <button
                    key={option.key}
                    type="button"
                    onClick={() => {
                      setEnv(option.key);
                      setStep('exercises');
                    }}
                    className="flex min-h-[60px] w-full cursor-pointer touch-manipulation items-center justify-between gap-3 px-4 py-3 text-left transition-colors duration-100 hover:bg-[var(--surface-raised)] active:bg-[var(--surface-raised)]"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-fill)]/12 text-[var(--accent-text)]">
                        <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <span className="block text-sm font-semibold text-[var(--text-primary)]">
                          {option.title}
                        </span>
                        <span className="block truncate text-xs text-[var(--text-muted)]">
                          {option.subtitle}
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-muted)]" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Step 2: Exercises (launches immediately on confirm) or Outdoor Activity */}
        {step === 'exercises' && (
          <div className="flex-1 overflow-y-auto overscroll-contain px-4 pt-4">
            {env === 'outdoor' ? (
              <div className="grid grid-cols-2 gap-2.5 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
                {OUTDOOR_ACTIVITIES.map((act) => {
                  const Icon = act.icon;
                  return (
                    <button
                      key={act.sport}
                      type="button"
                      onClick={() => onStartCardio(act.sport, act.label)}
                      className="flex min-h-[84px] cursor-pointer touch-manipulation flex-col items-start justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] p-3.5 text-left transition-colors duration-100 active:scale-[0.98] hover:bg-[var(--surface-raised)]"
                    >
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-fill)]/12 text-[var(--accent-text)]">
                        <Icon className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                      </span>
                      <span className="mt-2 text-sm font-semibold text-[var(--text-primary)]">
                        {act.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <ExerciseCatalogBrowser
                key={env}
                mode="picker"
                environment={env ?? 'gym'}
                initialSelectedIds={env ? selectedIdsByEnv[env] : undefined}
                onConfirmSelection={handleConfirmExercises}
                secondaryAction={{
                  label: 'Empezar libre',
                  onClick: () => handleStartEmptyLive(env ?? 'gym'),
                }}
                confirmLabel={(count) =>
                  count > 0 ? `Iniciar sesión (${count})` : 'Elegí ejercicios'
                }
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
