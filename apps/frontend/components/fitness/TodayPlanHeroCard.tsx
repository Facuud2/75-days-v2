'use client';

import { useMemo, useState } from 'react';
import {
  Activity,
  ArrowUp,
  CalendarDays,
  Clock,
  Coffee,
  Dumbbell,
  Footprints,
  Home,
  Layers,
  Moon,
  Play,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Sunrise,
  Trees,
} from 'lucide-react';
import type {
  TrainingPlanRecord,
  TrainingPlanSlotRecord,
  TrainingSlotTimeOfDay,
} from '@/lib/api/health';
import { formatMuscleLabel, SPORT_LABELS_ES } from '@/lib/constants/fitness';

const DAY_SHORT = ['L', 'M', 'X', 'J', 'V', 'S', 'D'] as const;
const DAY_FULL = [
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
  'Domingo',
] as const;

const ENV_META: Record<
  string,
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  gym: { label: 'Gimnasio', icon: Dumbbell },
  home: { label: 'En casa', icon: Home },
  outdoor: { label: 'Aire libre', icon: Trees },
  mixed: { label: 'Mixto', icon: Layers },
};

const TIME_META: Record<
  Exclude<TrainingSlotTimeOfDay, 'any'>,
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  morning: { label: 'Mañana', icon: Sunrise },
  afternoon: { label: 'Tarde', icon: Sun },
  evening: { label: 'Noche', icon: Moon },
};

interface TodayPlanHeroCardProps {
  plans: TrainingPlanRecord[];
  activePlan: TrainingPlanRecord | null;
  todayMinutes?: number;
  requiredMin?: number;
  onOpenAiPlanner: (options?: { initialPrompt?: string; editActivePlan?: boolean }) => void;
  onOpenManualBuilder: (plan?: TrainingPlanRecord | null) => void;
  onSelectActivePlan: (planId: string) => void;
  onStartSlot: (slot: TrainingPlanSlotRecord) => void;
}

function getTodayIsoIndex(): number {
  return (new Date().getDay() + 6) % 7;
}

export default function TodayPlanHeroCard({
  plans,
  activePlan,
  todayMinutes = 0,
  requiredMin = 45,
  onOpenAiPlanner,
  onOpenManualBuilder,
  onSelectActivePlan,
  onStartSlot,
}: TodayPlanHeroCardProps) {
  const todayIdx = useMemo(() => getTodayIsoIndex(), []);
  const [selectedDay, setSelectedDay] = useState<number>(todayIdx);
  const [quickPrompt, setQuickPrompt] = useState('');

  const remainingMin = Math.max(0, requiredMin - todayMinutes);

  const visibleSlots = useMemo(() => {
    if (!activePlan) return [];
    const sorted = [...activePlan.slots].sort((a, b) => a.order - b.order);
    if (activePlan.scheduleType === 'weekly') {
      return sorted.filter((slot) => slot.dayOfWeek === selectedDay);
    }
    return sorted;
  }, [activePlan, selectedDay]);

  const activeDaysSet = useMemo(() => {
    const set = new Set<number>();
    if (!activePlan || activePlan.scheduleType !== 'weekly') return set;
    for (const slot of activePlan.slots) {
      if (slot.dayOfWeek !== null && slot.slotType !== 'rest') {
        set.add(slot.dayOfWeek);
      }
    }
    return set;
  }, [activePlan]);

  const emptyQuickPrompts = useMemo(() => {
    const items: Array<{ label: string; prompt: string }> = [];
    if (remainingMin > 0 && remainingMin < requiredMin) {
      items.push({
        label: `Sesión de ${remainingMin} min hoy`,
        prompt: `Me faltan ${remainingMin} minutos para cumplir mi meta de hoy. Armame una rutina práctica de ${remainingMin} minutos que pueda empezar ahora.`,
      });
    }
    items.push(
      {
        label: 'Semanal 4 días en gym',
        prompt:
          'Armame un plan semanal de 4 días en gimnasio equilibrado (empuje, tracción, piernas y tren superior)',
      },
      {
        label: `Diaria en casa ${requiredMin} min`,
        prompt: `Quiero una rutina diaria en casa de ${requiredMin} minutos sin máquinas para cumplir mi meta todos los días`,
      },
      {
        label: 'Caminata + Fuerza',
        prompt:
          'Organizame la semana con caminata por la mañana y fuerza por la tarde (brazos, piernas, pecho y core)',
      }
    );
    return items.slice(0, 3);
  }, [remainingMin, requiredMin]);

  const activeQuickPrompts = useMemo(() => {
    const dayName = DAY_FULL[selectedDay];
    const items: Array<{ label: string; prompt: string }> = [];
    if (remainingMin > 0 && selectedDay === todayIdx) {
      items.push({
        label: `Ajustar a ${remainingMin} min`,
        prompt: `Hoy me faltan ${remainingMin} minutos para mi meta. Adaptá los bloques de ${dayName} para completarlos sin sobrecargarme.`,
      });
    }
    items.push(
      {
        label: 'Hacer hoy en casa',
        prompt: `Adaptá el entrenamiento de ${dayName} para poder hacerlo hoy en casa sin máquinas de gimnasio.`,
      },
      {
        label: 'Subir intensidad',
        prompt:
          'Quiero progresar esta semana: revisá mi plan actual y ajustá series o ejercicios para subir la intensidad de forma equilibrada.',
      }
    );
    return items.slice(0, 3);
  }, [remainingMin, selectedDay, todayIdx]);

  const handleSubmitQuickPrompt = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickPrompt.trim();
    if (!trimmed) {
      onOpenAiPlanner({ editActivePlan: Boolean(activePlan) });
      return;
    }
    setQuickPrompt('');
    onOpenAiPlanner({
      initialPrompt: trimmed,
      editActivePlan: Boolean(activePlan),
    });
  };

  // EMPTY STATE — Focused AI Coach + Manual alternative
  if (!activePlan) {
    return (
      <section
        aria-label="Entrenador IA"
        className="rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 sm:p-5"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-fill)]/12 text-[var(--accent-text)]">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-[15px] font-bold tracking-[-0.015em] text-[var(--text-primary)]">
                Armá tu plan con IA
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Adaptado a tu meta diaria de {requiredMin} min
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onOpenManualBuilder(null)}
            className="inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3.5 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
            Manual
          </button>
        </div>

        <form onSubmit={handleSubmitQuickPrompt} className="mt-4">
          <div className="flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-inset)] p-1.5 pl-4 transition-colors focus-within:border-[var(--accent-fill)]">
            <input
              type="text"
              value={quickPrompt}
              onChange={(e) => setQuickPrompt(e.target.value)}
              placeholder="Ej: 4 días en gym, 45 min, foco en espalda y piernas..."
              aria-label="Pedirle un plan al Entrenador IA"
              className="min-h-9 min-w-0 flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Abrir Entrenador IA"
              className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--accent-fill)] text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-fill-hover)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <ArrowUp className="h-4 w-4" strokeWidth={2.25} aria-hidden="true" />
            </button>
          </div>
        </form>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {emptyQuickPrompts.map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={() => onOpenAiPlanner({ initialPrompt: chip.prompt })}
              className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-fill)]/45 hover:text-[var(--text-primary)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <Sparkles className="h-3 w-3 text-[var(--accent-text)]" aria-hidden="true" />
              {chip.label}
            </button>
          ))}
        </div>
      </section>
    );
  }

  const envInfo = ENV_META[activePlan.environment] ?? ENV_META.mixed;
  const EnvIcon = envInfo.icon;
  const scheduleLabel =
    activePlan.scheduleType === 'weekly'
      ? 'Plan semanal'
      : activePlan.scheduleType === 'daily'
        ? 'Rutina diaria'
        : 'Secuencia';

  return (
    <section
      aria-label="Plan de entrenamiento activo"
      className="overflow-hidden rounded-[24px] border border-[var(--border-subtle)] bg-[var(--surface-card)]"
    >
      {/* Top Plan Header */}
      <div className="border-b border-[var(--divider)] px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h2
              dir="auto"
              title={activePlan.name}
              className="line-clamp-2 text-[17px] font-bold tracking-[-0.02em] text-[var(--text-primary)] [overflow-wrap:anywhere]"
            >
              {activePlan.name}
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-fill)]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-text)]">
                <CalendarDays className="h-3 w-3" aria-hidden="true" />
                {scheduleLabel}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-inset)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                <EnvIcon className="h-3 w-3 text-[var(--text-muted)]" aria-hidden="true" />
                {envInfo.label}
              </span>
            </div>
            {activePlan.goalSummary ? (
              <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[var(--text-muted)]">
                {activePlan.goalSummary}
              </p>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => onOpenAiPlanner({ editActivePlan: true })}
              className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--accent-fill)]/12 px-3 text-xs font-semibold text-[var(--accent-text)] transition-colors hover:bg-[var(--accent-fill)]/20 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Ajustar IA
            </button>
            <button
              type="button"
              onClick={() => onOpenManualBuilder(activePlan)}
              aria-label="Editar plan manualmente"
              className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--text-primary)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              Editar
            </button>
          </div>
        </div>

        {/* Plan Switcher if user has multiple plans */}
        {plans.length > 1 ? (
          <div className="mt-3 flex min-w-0 items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {plans.map((p) => {
              const isCurrent = p.id === activePlan.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  title={p.name}
                  dir="auto"
                  onClick={() => !isCurrent && onSelectActivePlan(p.id)}
                  className={`max-w-[200px] shrink-0 cursor-pointer truncate rounded-full px-3 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                    isCurrent
                      ? 'bg-[var(--text-primary)] text-[var(--surface-page)]'
                      : 'border border-[var(--border-subtle)] bg-[var(--surface-inset)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {p.name}
                </button>
              );
            })}
          </div>
        ) : null}

        {/* Weekly L–D Strip */}
        {activePlan.scheduleType === 'weekly' ? (
          <div
            role="tablist"
            aria-label="Días de la semana"
            className="mt-4 grid grid-cols-7 gap-1.5"
          >
            {DAY_SHORT.map((letter, idx) => {
              const isSelected = selectedDay === idx;
              const isToday = todayIdx === idx;
              const hasTraining = activeDaysSet.has(idx);
              return (
                <button
                  key={letter}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  aria-label={DAY_FULL[idx]}
                  onClick={() => setSelectedDay(idx)}
                  className={`relative flex min-h-12 cursor-pointer flex-col items-center justify-center rounded-2xl border text-xs font-bold transition-colors active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                    isSelected
                      ? 'border-[var(--accent-fill)] bg-[var(--accent-fill)] text-[var(--on-accent)]'
                      : isToday
                        ? 'border-[var(--accent-fill)]/45 bg-[var(--surface-raised)] text-[var(--accent-text)]'
                        : 'border-transparent bg-[var(--surface-raised)] text-[var(--text-secondary)] hover:border-[var(--border-subtle)]'
                  }`}
                >
                  <span>{letter}</span>
                  <span
                    className={`mt-1 h-1.5 w-1.5 rounded-full ${
                      hasTraining
                        ? isSelected
                          ? 'bg-[var(--on-accent)]'
                          : 'bg-[var(--accent-fill)]'
                        : 'bg-transparent'
                    }`}
                  />
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {/* Day Slots Stack */}
      <div className="px-4 py-4 sm:px-5">
        <div className="mb-2.5 flex items-center justify-between">
          <p className="text-xs font-semibold text-[var(--text-secondary)]">
            {activePlan.scheduleType === 'weekly'
              ? `${DAY_FULL[selectedDay]}${selectedDay === todayIdx ? ' · Hoy' : ''}`
              : 'Bloques de tu rutina'}
          </p>
          <span className="text-xs font-medium text-[var(--text-muted)] tabular-nums">
            {visibleSlots.filter((s) => s.slotType !== 'rest').length}{' '}
            {visibleSlots.filter((s) => s.slotType !== 'rest').length === 1
              ? 'bloque'
              : 'bloques'}
          </span>
        </div>

        {visibleSlots.length === 0 ? (
          <div className="flex items-center gap-3 rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--surface-inset)]/60 px-3.5 py-3.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-card)] text-[var(--text-muted)]">
              <Coffee className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                Día libre / Descanso
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                Recuperá energía o pedile al Entrenador IA una sesión ligera si querés moverte hoy.
              </p>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-[var(--divider)]">
            {visibleSlots.map((slot, idx) => {
              const isRest = slot.slotType === 'rest';
              const isCardio = slot.slotType === 'cardio';
              const timeInfo =
                slot.timeOfDay !== 'any' ? TIME_META[slot.timeOfDay] : null;
              const TimeIcon = timeInfo?.icon;
              const exercisesCount = slot.exercises?.length ?? 0;

              return (
                <article
                  key={slot.id ?? `${slot.title}-${idx}`}
                  className="flex items-center justify-between gap-3 py-3.5 first:pt-1 last:pb-1"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <span
                      className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                        isRest
                          ? 'bg-[var(--surface-inset)] text-[var(--text-muted)]'
                          : isCardio
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : 'bg-[var(--accent-fill)]/12 text-[var(--accent-text)]'
                      }`}
                    >
                      {isRest ? (
                        <Coffee className="h-4 w-4" aria-hidden="true" />
                      ) : isCardio ? (
                        slot.sport === 'walking' || slot.sport === 'running' ? (
                          <Footprints className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Activity className="h-4 w-4" aria-hidden="true" />
                        )
                      ) : (
                        <Dumbbell className="h-4 w-4" aria-hidden="true" />
                      )}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3
                          dir="auto"
                          className="truncate text-sm font-bold text-[var(--text-primary)]"
                        >
                          {slot.title}
                        </h3>
                        {!isRest ? (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              isCardio
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                : 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                            }`}
                          >
                            {isCardio ? 'Cardio' : 'Fuerza'}
                          </span>
                        ) : null}
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)] tabular-nums">
                        {timeInfo && TimeIcon ? (
                          <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                            <TimeIcon className="h-3 w-3 text-[var(--accent-text)]" aria-hidden="true" />
                            {timeInfo.label}
                          </span>
                        ) : null}
                        {slot.targetDurationMin ? (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" aria-hidden="true" />
                            {slot.targetDurationMin.toLocaleString('es-AR')} min
                          </span>
                        ) : null}
                        {slot.targetSteps ? (
                          <span>{slot.targetSteps.toLocaleString('es-AR')} pasos</span>
                        ) : null}
                      </div>

                      {slot.focusMuscles.length > 0 ? (
                        <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
                          {slot.focusMuscles.slice(0, 4).map(formatMuscleLabel).join(' · ')}
                        </p>
                      ) : isCardio ? (
                        <p
                          dir="auto"
                          className="mt-0.5 line-clamp-2 text-xs text-[var(--text-muted)] [overflow-wrap:anywhere]"
                        >
                          {SPORT_LABELS_ES[slot.sport] ?? slot.sport}
                          {slot.notes ? ` · ${slot.notes}` : ''}
                        </p>
                      ) : slot.notes ? (
                        <p
                          dir="auto"
                          className="mt-0.5 line-clamp-1 text-xs text-[var(--text-muted)] [overflow-wrap:anywhere]"
                        >
                          {slot.notes}
                        </p>
                      ) : null}

                      {exercisesCount > 0 ? (
                        <p
                          dir="auto"
                          className="mt-0.5 line-clamp-1 text-[11px] text-[var(--text-muted)]"
                        >
                          {exercisesCount} {exercisesCount === 1 ? 'ej.' : 'ejs.'}:{' '}
                          {slot.exercises!.map((e) => e.exerciseName).join(' · ')}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  {!isRest ? (
                    <button
                      type="button"
                      onClick={() => onStartSlot(slot)}
                      aria-label={`Empezar ${slot.title}`}
                      className="inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--accent-fill)] px-3.5 text-xs font-bold text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-fill-hover)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      <span>Empezar</span>
                    </button>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}

        {/* Contextual AI Coach quick bar */}
        <div className="mt-3.5 space-y-2.5 border-t border-[var(--divider)] pt-3.5">
          <form onSubmit={handleSubmitQuickPrompt}>
            <div className="flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-inset)] p-1 pl-3.5 transition-colors focus-within:border-[var(--accent-fill)]">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
              <input
                type="text"
                value={quickPrompt}
                onChange={(e) => setQuickPrompt(e.target.value)}
                placeholder="Pedile un ajuste al Entrenador IA..."
                aria-label="Pedirle un ajuste al Entrenador IA"
                className="min-h-8 min-w-0 flex-1 bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Enviar al Entrenador IA"
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--accent-fill)] text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-fill-hover)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <ArrowUp className="h-3.5 w-3.5" strokeWidth={2.25} aria-hidden="true" />
              </button>
            </div>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {activeQuickPrompts.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() =>
                    onOpenAiPlanner({ initialPrompt: chip.prompt, editActivePlan: true })
                  }
                  className="inline-flex min-h-7 cursor-pointer items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-fill)]/45 hover:text-[var(--text-primary)] active:scale-95"
                >
                  {chip.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenAiPlanner({ editActivePlan: false })}
                className="inline-flex min-h-7 cursor-pointer items-center gap-1 text-[11px] font-semibold text-[var(--accent-text)] hover:underline"
              >
                Nuevo plan IA
              </button>
              <span className="text-[var(--text-muted)]" aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => onOpenManualBuilder(null)}
                className="inline-flex min-h-7 cursor-pointer items-center gap-1 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
                Manual
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
