'use client';

import { useId, type ReactNode } from 'react';
import { ChevronRight, Flame, Scale, Target, Trophy, Utensils } from 'lucide-react';
import ProgressBar from './ProgressBar';
import type { ChallengeSummary, HealthSummary, ProfileAchievement } from './types';
import { clampPercent, formatDecimal, formatInteger } from '@/lib/utils/display';

export type ProfileBoardSection = 'retos' | 'salud' | 'logros';

interface ProfileVisualBoardProps {
  challenge: ChallengeSummary;
  health: HealthSummary;
  achievements: ProfileAchievement[];
  loadingChallenge?: boolean;
  loadingHealth?: boolean;
  loadingNutrition?: boolean;
  locked?: boolean;
  onOpenSection: (section: ProfileBoardSection) => void;
}

function BoardCard({
  locked,
  onClick,
  ariaLabel,
  children,
}: {
  locked: boolean;
  onClick: () => void;
  ariaLabel: string;
  children: ReactNode;
}) {
  if (locked) {
    return (
      <div className="pv2-card flex min-h-[152px] flex-col justify-between p-4 text-left">
        {children}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className="pv2-card group flex min-h-[152px] flex-col justify-between p-4 text-left transition-colors hover:border-[color:var(--border-control)] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2"
      aria-label={ariaLabel}
    >
      {children}
    </button>
  );
}

function MiniWeightSparkline({
  points,
  goalWeight,
}: {
  points: Array<{ date: string; weight: number }>;
  goalWeight?: number | null;
}) {
  const gradId = useId();
  const valid = points.filter((p) => Number.isFinite(p.weight));
  const w = 136;
  const h = 56;
  const insetX = 6;
  const insetY = 8;

  if (valid.length < 2) {
    return (
      <svg viewBox={`0 0 ${w} ${h}`} className="h-14 w-[136px] shrink-0" aria-hidden="true">
        <line
          x1={insetX}
          y1={h / 2}
          x2={w - insetX}
          y2={h / 2}
          stroke="var(--border-subtle)"
          strokeWidth="1.25"
          strokeDasharray="3 3"
        />
        <line
          x1={insetX}
          y1={h / 2}
          x2={w - 14}
          y2={h / 2}
          stroke="var(--status-success)"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <circle cx={w - 14} cy={h / 2} r="4" fill="var(--status-success)" />
      </svg>
    );
  }

  const values = valid.map((p) => p.weight);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const pad = Math.max(0.3, (maxVal - minVal) * 0.18);
  const lo = minVal - pad;
  const hi = maxVal + pad;
  const span = hi - lo || 1;

  const xFor = (i: number) => insetX + (i / (values.length - 1)) * (w - insetX * 2);
  const yFor = (v: number) => insetY + ((hi - v) / span) * (h - insetY * 2);

  const linePath = values
    .map((v, i) => `${i === 0 ? 'M' : 'L'}${xFor(i).toFixed(1)},${yFor(v).toFixed(1)}`)
    .join(' ');
  const firstX = xFor(0).toFixed(1);
  const lastX = xFor(values.length - 1);
  const lastY = yFor(values[values.length - 1]);
  const areaPath = `${linePath} L${lastX.toFixed(1)},${h - 2} L${firstX},${h - 2} Z`;

  const goalInRange =
    typeof goalWeight === 'number' &&
    Number.isFinite(goalWeight) &&
    goalWeight >= lo &&
    goalWeight <= hi;
  const refY = goalInRange ? yFor(goalWeight) : h * 0.5;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-14 w-[136px] shrink-0" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--status-success)" stopOpacity="0.22" />
          <stop offset="100%" stopColor="var(--status-success)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <line
        x1={insetX}
        y1={refY}
        x2={w - insetX}
        y2={refY}
        stroke="var(--border-subtle)"
        strokeWidth="1"
        strokeDasharray="3 3"
      />
      <path d={areaPath} fill={`url(#${gradId})`} />
      <path
        d={linePath}
        fill="none"
        stroke="var(--status-success)"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={lastX} cy={lastY} r="3.5" fill="var(--status-success)" />
    </svg>
  );
}

/**
 * Tablero visual 2x2 con gráficos de telemetría real (Reto 75, Peso, Nutrición, Logros).
 * Cada tarjeta abre el panel detallado correspondiente al tocarla.
 */
export default function ProfileVisualBoard({
  challenge,
  health,
  achievements,
  loadingChallenge = false,
  loadingHealth = false,
  loadingNutrition = false,
  locked = false,
  onOpenSection,
}: ProfileVisualBoardProps) {
  // Reto 75
  const completedToday = (challenge.todayGoals || []).filter((g) => g.completed).length;
  const totalToday = (challenge.todayGoals || []).length;
  const challengePercent = challenge.isActive ? Math.round(clampPercent(challenge.currentDay, 75)) : 0;

  // Peso
  const hasWeight = health.currentWeight !== null && health.currentWeight > 0;
  const weightDelta = health.weightLost ?? 0;
  const weightDeltaText =
    health.weightLost !== null && Math.abs(weightDelta) > 0
      ? `${weightDelta > 0 ? '-' : '+'}${formatDecimal(Math.abs(weightDelta))} kg`
      : null;

  // Nutrición
  const nutrition = health.nutrition;
  const consumed = nutrition?.consumed ?? 0;
  const dailyGoal = nutrition?.dailyGoal ?? 0;
  const macros = [
    {
      label: 'P',
      val: nutrition?.macros.proteinG ?? 0,
      goal: nutrition?.macros.goals?.proteinG ?? 140,
      color: 'var(--chart-protein)',
    },
    {
      label: 'C',
      val: nutrition?.macros.carbG ?? 0,
      goal: nutrition?.macros.goals?.carbG ?? 220,
      color: 'var(--chart-carb)',
    },
    {
      label: 'G',
      val: nutrition?.macros.fatG ?? 0,
      goal: nutrition?.macros.goals?.fatG ?? 65,
      color: 'var(--chart-fat)',
    },
  ];

  // Logros
  const totalAch = achievements.length;
  const unlockedAch = achievements.filter((a) => a.unlocked).length;
  const achPercent = totalAch > 0 ? Math.round(clampPercent(unlockedAch, totalAch)) : 0;
  const nextAch = achievements.find((a) => !a.unlocked && a.progress > 0) || achievements.find((a) => !a.unlocked) || null;
  const ringRadius = 16;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - achPercent / 100);

  return (
    <section aria-labelledby="visual-board-heading">
      <div className="mb-3 flex items-center justify-between gap-2 px-0.5">
        <h2
          id="visual-board-heading"
          className="text-base font-semibold tracking-tight"
          style={{ color: 'var(--text-primary)' }}
        >
          Tablero de progreso
        </h2>
        {!locked ? (
          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Toca una tarjeta para ver más
          </span>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {/* Tarjeta 1: Reto 75 */}
        <BoardCard
          locked={locked}
          onClick={() => onOpenSection('retos')}
          ariaLabel="Abrir detalle de Reto 75"
        >
          <div className="flex w-full items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              <Target size={15} strokeWidth={1.75} style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
              Reto 75
            </span>
            {locked || loadingChallenge ? (
              <div className="pv2-skeleton h-4 w-10 rounded-full" aria-hidden="true" />
            ) : challenge.isActive && challenge.streak > 0 ? (
              <span className="pv2-chip" style={{ color: 'var(--accent-text)' }}>
                <Flame size={12} strokeWidth={2} aria-hidden="true" />
                {formatInteger(challenge.streak)}d
              </span>
            ) : (
              <ChevronRight size={16} strokeWidth={1.75} style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
            )}
          </div>

          {locked ? (
            <div className="mt-3 w-full" aria-hidden="true">
              <div className="flex items-baseline justify-between gap-2">
                <div className="pv2-skeleton h-7 w-24" />
                <div className="pv2-skeleton h-4 w-8" />
              </div>
              <div className="pv2-skeleton mt-2 h-3 w-32" />
              <div className="pv2-skeleton mt-3 h-2 w-full rounded-full" />
            </div>
          ) : loadingChallenge ? (
            <div className="mt-4 space-y-2.5">
              <div className="pv2-skeleton h-7 w-24" />
              <div className="pv2-skeleton h-2 w-full" />
            </div>
          ) : challenge.isActive ? (
            <div className="mt-3 w-full">
              <div className="flex items-baseline justify-between gap-2">
                <p className="pv2-num text-2xl font-semibold leading-none" style={{ color: 'var(--text-primary)' }}>
                  Día {formatInteger(challenge.currentDay)}
                  <span className="text-sm font-normal" style={{ color: 'var(--text-muted)' }}>
                    /75
                  </span>
                </p>
                <span className="pv2-mono text-xs" style={{ color: 'var(--text-muted)' }}>
                  {formatInteger(challengePercent)}%
                </span>
              </div>
              <p className="mt-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                {totalToday > 0
                  ? `${formatInteger(completedToday)} de ${formatInteger(totalToday)} tareas hoy`
                  : 'Sin tareas configuradas hoy'}
              </p>
              <ProgressBar
                className="mt-3"
                value={challenge.currentDay}
                max={75}
                label="Progreso del reto de 75 días"
              />
            </div>
          ) : (
            <div className="mt-3 w-full">
              <p className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                Sin reto activo
              </p>
              <p className="mt-1 text-xs leading-snug" style={{ color: 'var(--text-muted)' }}>
                Toca para elegir un plan y comenzar el día 1.
              </p>
            </div>
          )}
        </BoardCard>

        {/* Tarjeta 2: Peso */}
        <BoardCard
          locked={locked}
          onClick={() => onOpenSection('salud')}
          ariaLabel="Abrir detalle de Peso y Salud"
        >
          <div className="flex w-full items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              <Scale size={15} strokeWidth={1.75} style={{ color: 'var(--status-success)' }} aria-hidden="true" />
              Peso
            </span>
            {locked || loadingHealth ? (
              <div className="pv2-skeleton h-4 w-12" aria-hidden="true" />
            ) : weightDeltaText ? (
              <span
                className="pv2-mono text-xs font-semibold"
                style={{ color: weightDelta >= 0 ? 'var(--status-success)' : 'var(--status-warning)' }}
              >
                {weightDeltaText}
              </span>
            ) : (
              <ChevronRight size={16} strokeWidth={1.75} style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
            )}
          </div>

          {locked ? (
            <div className="mt-3 flex w-full items-center justify-between gap-3" aria-hidden="true">
              <div className="min-w-0 space-y-2">
                <div className="pv2-skeleton h-7 w-24" />
                <div className="pv2-skeleton h-3 w-20" />
              </div>
              <div className="pv2-skeleton h-14 w-[136px] shrink-0 rounded-xl" />
            </div>
          ) : loadingHealth ? (
            <div className="mt-4 space-y-2.5">
              <div className="pv2-skeleton h-7 w-24" />
              <div className="pv2-skeleton h-8 w-full" />
            </div>
          ) : hasWeight ? (
            <div className="mt-3 flex w-full items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="pv2-num text-2xl font-semibold leading-none" style={{ color: 'var(--text-primary)' }}>
                  {formatDecimal(health.currentWeight)}
                  <span className="ml-1 text-sm font-normal" style={{ color: 'var(--text-muted)' }}>
                    kg
                  </span>
                </p>
                <p className="mt-1.5 truncate text-xs" style={{ color: 'var(--text-muted)' }}>
                  {health.goalWeight !== null
                    ? `Meta ${formatDecimal(health.goalWeight)} kg`
                    : health.bmi !== null && health.bmi > 0
                      ? `IMC ${formatDecimal(health.bmi)}`
                      : 'Toca para ver más'}
                </p>
              </div>
              <MiniWeightSparkline points={health.weightHistory} goalWeight={health.goalWeight} />
            </div>
          ) : (
            <div className="mt-3 w-full">
              <p className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                Sin registro
              </p>
              <p className="mt-1 text-xs leading-snug" style={{ color: 'var(--text-muted)' }}>
                Registra tu peso actual para ver la curva.
              </p>
            </div>
          )}
        </BoardCard>

        {/* Tarjeta 3: Nutrición y Macros */}
        <BoardCard
          locked={locked}
          onClick={() => onOpenSection('salud')}
          ariaLabel="Abrir detalle de Nutrición"
        >
          <div className="flex w-full items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              <Utensils size={15} strokeWidth={1.75} style={{ color: 'var(--chart-carb)' }} aria-hidden="true" />
              Nutrición
            </span>
            {locked || loadingNutrition ? (
              <div className="pv2-skeleton h-4 w-16" aria-hidden="true" />
            ) : (
              <span className="pv2-mono text-xs" style={{ color: 'var(--text-muted)' }}>
                {dailyGoal > 0 ? `/ ${formatInteger(dailyGoal)} kcal` : 'Hoy'}
              </span>
            )}
          </div>

          {locked ? (
            <div className="mt-3 w-full" aria-hidden="true">
              <div className="pv2-skeleton h-7 w-24" />
              <div className="mt-3 space-y-1.5">
                {['P', 'C', 'G'].map((label) => (
                  <div key={label} className="flex items-center gap-2 text-[11px]">
                    <span className="pv2-mono w-3 font-medium" style={{ color: 'var(--text-muted)' }}>
                      {label}
                    </span>
                    <div className="pv2-skeleton h-1.5 flex-1 rounded-full" />
                    <div className="pv2-skeleton h-3 w-8" />
                  </div>
                ))}
              </div>
            </div>
          ) : loadingNutrition ? (
            <div className="mt-4 space-y-2">
              <div className="pv2-skeleton h-7 w-24" />
              <div className="pv2-skeleton h-2 w-full" />
              <div className="pv2-skeleton h-2 w-full" />
            </div>
          ) : (
            <div className="mt-3 w-full">
              <p className="pv2-num text-2xl font-semibold leading-none" style={{ color: 'var(--text-primary)' }}>
                {formatInteger(consumed)}
                <span className="ml-1 text-sm font-normal" style={{ color: 'var(--text-muted)' }}>
                  kcal
                </span>
              </p>

              <div className="mt-3 space-y-1.5">
                {macros.map((macro) => {
                  const pct = clampPercent(macro.val, macro.goal > 0 ? macro.goal : 100);
                  return (
                    <div key={macro.label} className="flex items-center gap-2 text-[11px]">
                      <span className="pv2-mono w-3 font-medium" style={{ color: 'var(--text-muted)' }}>
                        {macro.label}
                      </span>
                      <div
                        className="h-1.5 flex-1 overflow-hidden rounded-full"
                        style={{ backgroundColor: 'var(--progress-track)' }}
                      >
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${pct}%`, backgroundColor: macro.color }}
                        />
                      </div>
                      <span className="pv2-mono w-8 text-right" style={{ color: 'var(--text-secondary)' }}>
                        {formatInteger(macro.val)}g
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </BoardCard>

        {/* Tarjeta 4: Logros */}
        <BoardCard
          locked={locked}
          onClick={() => onOpenSection('logros')}
          ariaLabel="Abrir detalle de Logros"
        >
          <div className="flex w-full items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              <Trophy size={15} strokeWidth={1.75} style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
              Logros
            </span>
            {locked || loadingHealth ? (
              <div className="pv2-skeleton h-4 w-8" aria-hidden="true" />
            ) : (
              <span className="pv2-mono text-xs" style={{ color: 'var(--text-muted)' }}>
                {formatInteger(achPercent)}%
              </span>
            )}
          </div>

          {locked ? (
            <div className="mt-3 w-full" aria-hidden="true">
              <div className="flex items-center gap-3">
                <div className="pv2-skeleton h-[42px] w-[42px] shrink-0 rounded-full" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="pv2-skeleton h-6 w-16" />
                  <div className="pv2-skeleton h-3 w-24" />
                </div>
              </div>
              <div className="pv2-skeleton mt-3 h-3 w-36" />
            </div>
          ) : loadingHealth ? (
            <div className="mt-4 flex items-center gap-3">
              <div className="pv2-skeleton h-10 w-10 shrink-0 rounded-full" />
              <div className="flex-1 space-y-2">
                <div className="pv2-skeleton h-5 w-16" />
                <div className="pv2-skeleton h-3 w-24" />
              </div>
            </div>
          ) : totalAch > 0 ? (
            <div className="mt-3 w-full">
              <div className="flex items-center gap-3">
                <svg width="42" height="42" viewBox="0 0 42 42" className="shrink-0" aria-hidden="true">
                  <circle
                    cx="21"
                    cy="21"
                    r={ringRadius}
                    fill="none"
                    stroke="var(--progress-track)"
                    strokeWidth="4"
                  />
                  <circle
                    cx="21"
                    cy="21"
                    r={ringRadius}
                    fill="none"
                    stroke="var(--progress-fill)"
                    strokeWidth="4"
                    strokeDasharray={ringCirc}
                    strokeDashoffset={ringOffset}
                    strokeLinecap="round"
                    transform="rotate(-90 21 21)"
                  />
                </svg>
                <div className="min-w-0">
                  <p className="pv2-num text-2xl font-semibold leading-none" style={{ color: 'var(--text-primary)' }}>
                    {formatInteger(unlockedAch)}
                    <span className="text-sm font-normal" style={{ color: 'var(--text-muted)' }}>
                      /{formatInteger(totalAch)}
                    </span>
                  </p>
                  <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                    Desbloqueados
                  </p>
                </div>
              </div>
              <p className="mt-3 truncate text-xs" style={{ color: 'var(--text-secondary)' }}>
                {nextAch ? `Próximo: ${nextAch.title}` : 'Todos los logros completados'}
              </p>
            </div>
          ) : (
            <div className="mt-3 w-full">
              <p className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                Sin logros aún
              </p>
              <p className="mt-1 text-xs leading-snug" style={{ color: 'var(--text-muted)' }}>
                Toca para ver tu historial de hitos.
              </p>
            </div>
          )}
        </BoardCard>
      </div>
    </section>
  );
}
