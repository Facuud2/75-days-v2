'use client';

import { useState } from 'react';
import { Dices, Flame, Gift, Lock, Sparkles, Trophy, Zap } from 'lucide-react';
import toast from 'react-hot-toast';
import BottomSheet from './BottomSheet';
import ProgressBar from './ProgressBar';
import { userService } from '@/lib/api/users';
import type {
  GamblingKind,
  GamblingRewardOutcome,
  UserProgression,
} from '@/lib/utils/progression';

interface ProgressionSheetProps {
  open: boolean;
  onClose: () => void;
  progression: UserProgression | null;
  today: string;
  onProgressionUpdated: (next: UserProgression) => void;
}

const RARITY_LABEL: Record<string, string> = {
  common: 'Común',
  rare: 'Raro',
  epic: 'Épico',
  legendary: 'Legendario',
};

const RARITY_COLOR: Record<string, string> = {
  common: 'var(--text-secondary)',
  rare: '#38bdf8',
  epic: '#c084fc',
  legendary: '#f59e0b',
};

const SOURCE_LABEL: Record<string, string> = {
  daily_goal: 'Meta diaria completada',
  daily_success: 'Día de reto completado',
  period_goal: 'Meta periódica cumplida',
  side_quest_day: 'Día de misión secundaria',
  side_quest_run: 'Misión secundaria completada',
  challenge_complete: 'Reto de 75 días completado',
  health_workout: 'Entrenamiento registrado',
  health_nutrition: 'Nutrición registrada',
  health_fasting: 'Ayuno completado',
  health_steps: 'Meta de pasos alcanzada',
  health_weight: 'Pesaje registrado',
  achievement: 'Logro desbloqueado',
  daily_roll: 'Tirada diaria de suerte',
  weekly_chest: 'Cofre semanal de racha',
};

export default function ProgressionSheet({
  open,
  onClose,
  progression,
  today,
  onProgressionUpdated,
}: ProgressionSheetProps) {
  const [claimingKind, setClaimingKind] = useState<GamblingKind | null>(null);
  const [revealedReward, setRevealedReward] = useState<GamblingRewardOutcome | null>(null);

  const handleClaim = async (kind: GamblingKind) => {
    if (claimingKind) return;
    setClaimingKind(kind);
    setRevealedReward(null);

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    try {
      const [res] = await Promise.all([
        userService.claimProgressionReward(kind, today),
        prefersReducedMotion
          ? Promise.resolve()
          : new Promise((resolve) => setTimeout(resolve, 480)),
      ]);

      setRevealedReward(res.reward);
      if (res.progression) {
        onProgressionUpdated(res.progression);
      }

      if (res.award?.leveledUp && res.award.newLevel) {
        toast.success(`¡Subiste a Nivel ${res.award.newLevel}! (+${res.reward.xp} XP)`);
      } else {
        toast.success(`${res.reward.label}: +${res.reward.xp} XP`);
      }
    } catch (error: any) {
      toast.error(error?.message || 'No pudimos reclamar la recompensa.');
    } finally {
      setClaimingKind(null);
    }
  };

  if (!progression) {
    return (
      <BottomSheet
        open={open}
        onClose={onClose}
        title="Nivel y Progreso"
        description="Tu experiencia acumulada, rango y recompensas."
      >
        <div className="pv2-inset p-4 text-sm" style={{ color: 'var(--text-muted)' }}>
          Cargando tus datos de progresión...
        </div>
      </BottomSheet>
    );
  }

  const daily = progression.dailyRoll;
  const weekly = progression.weeklyChest;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={`Nivel ${progression.level} · ${progression.rankTitle}`}
      description="Sumá XP completando tu reto, misiones y salud todos los días."
    >
      <div className="space-y-5">
        {/* Nivel & Rango */}
        <section className="pv2-inset p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.08em]" style={{ color: 'var(--text-muted)' }}>
                Experiencia total
              </p>
              <p className="pv2-num mt-0.5 text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
                {progression.totalXp.toLocaleString('es-AR')} XP
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs font-semibold uppercase tracking-[0.08em]" style={{ color: 'var(--text-muted)' }}>
                Puntos tienda
              </p>
              <p className="pv2-num mt-0.5 text-base font-semibold" style={{ color: 'var(--accent-text)' }}>
                {(progression.cosmeticPoints ?? 0).toLocaleString('es-AR')} pts
              </p>
              <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                +{progression.xpThisWeek.toLocaleString('es-AR')} XP esta semana
              </p>
            </div>
          </div>

          <div className="mt-3">
            <div className="mb-1.5 flex items-center justify-between text-xs" style={{ color: 'var(--text-secondary)' }}>
              <span>Próximo nivel: {progression.level + 1}</span>
              <span className="pv2-num">
                {progression.currentLevelXp} / {progression.nextLevelXp} XP
              </span>
            </div>
            <ProgressBar
              value={progression.currentLevelXp}
              max={progression.nextLevelXp || 100}
              label="Progreso al próximo nivel"
              valueText={`Faltan ${progression.xpRemaining} XP`}
            />
          </div>

          {progression.nextRankTitle && progression.nextRankLevel ? (
            <p className="mt-2.5 flex items-center gap-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
              <Trophy size={13} aria-hidden="true" style={{ color: 'var(--accent-text)' }} />
              <span>
                Próximo rango: <strong style={{ color: 'var(--text-primary)' }}>{progression.nextRankTitle}</strong> en Nivel {progression.nextRankLevel}
              </span>
            </p>
          ) : null}
        </section>

        {/* Recompensas de Suerte */}
        <section>
          <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.08em]" style={{ color: 'var(--text-muted)' }}>
            <Sparkles size={14} aria-hidden="true" style={{ color: 'var(--accent-text)' }} />
            Recompensas de suerte
          </h3>

          {revealedReward ? (
            <div
              className="pv2-inset mb-3 flex items-center justify-between border p-3"
              style={{ borderColor: RARITY_COLOR[revealedReward.rarity] ?? 'var(--border-subtle)' }}
            >
              <div>
                <p className="text-xs font-bold uppercase tracking-wider" style={{ color: RARITY_COLOR[revealedReward.rarity] }}>
                  {RARITY_LABEL[revealedReward.rarity] ?? revealedReward.rarity}
                </p>
                <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {revealedReward.label}
                </p>
              </div>
              <span className="pv2-num text-lg font-bold" style={{ color: 'var(--accent-text)' }}>
                +{revealedReward.xp} XP
              </span>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* Tirada Diaria */}
            <div className="pv2-inset flex flex-col justify-between p-3.5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                    <Dices size={16} style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
                    Tirada Diaria
                  </span>
                  {daily.claimed ? (
                    <span className="text-[11px] font-semibold" style={{ color: RARITY_COLOR[daily.outcome?.rarity ?? 'common'] }}>
                      {RARITY_LABEL[daily.outcome?.rarity ?? 'common'] ?? 'Reclamado'}
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  {daily.claimed && daily.outcome
                    ? `Ganaste +${daily.outcome.amount} XP (${daily.outcome.label || 'Bonus diario'}).`
                    : daily.available
                      ? 'Día completado. Probá tu suerte para sumar XP extra.'
                      : 'Completá tu día de reto para desbloquear la tirada.'}
                </p>
              </div>

              <div className="mt-3">
                {daily.available ? (
                  <button
                    type="button"
                    disabled={claimingKind !== null}
                    onClick={() => handleClaim('daily_roll')}
                    className="w-full rounded-xl px-3 py-2 text-xs font-semibold transition-transform active:scale-95 disabled:opacity-60"
                    style={{
                      backgroundColor: 'var(--accent-fill)',
                      color: 'var(--on-accent)',
                    }}
                  >
                    {claimingKind === 'daily_roll' ? 'Tirando...' : 'Tirar ahora'}
                  </button>
                ) : (
                  <div
                    className="flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium"
                    style={{ backgroundColor: 'var(--surface-card)', color: 'var(--text-muted)' }}
                  >
                    {daily.claimed ? (
                      <span>Reclamada hoy</span>
                    ) : (
                      <>
                        <Lock size={12} aria-hidden="true" />
                        <span>Bloqueada</span>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Cofre Semanal */}
            <div className="pv2-inset flex flex-col justify-between p-3.5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                    <Gift size={16} style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
                    Cofre Semanal
                  </span>
                  <span className="pv2-num text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                    {weekly.daysCompletedThisWeek}/{weekly.targetDays} días
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  {weekly.claimed && weekly.outcome
                    ? `Abriste el cofre: +${weekly.outcome.amount} XP (${weekly.outcome.label || 'Cofre'}).`
                    : weekly.available
                      ? '¡Listo para abrir! Premio grande de XP rara, épica o mítica.'
                      : `Completá ${weekly.targetDays} días esta semana (o racha de 7) para abrirlo.`}
                </p>
              </div>

              <div className="mt-3">
                {weekly.available ? (
                  <button
                    type="button"
                    disabled={claimingKind !== null}
                    onClick={() => handleClaim('weekly_chest')}
                    className="w-full rounded-xl px-3 py-2 text-xs font-semibold transition-transform active:scale-95 disabled:opacity-60"
                    style={{
                      backgroundColor: 'var(--accent-fill)',
                      color: 'var(--on-accent)',
                    }}
                  >
                    {claimingKind === 'weekly_chest' ? 'Abriendo...' : 'Abrir cofre'}
                  </button>
                ) : (
                  <div
                    className="flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium"
                    style={{ backgroundColor: 'var(--surface-card)', color: 'var(--text-muted)' }}
                  >
                    {weekly.claimed ? (
                      <span>Abierto esta semana</span>
                    ) : (
                      <>
                        <Flame size={12} aria-hidden="true" />
                        <span>En progreso</span>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Actividad de XP reciente */}
        <section>
          <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.08em]" style={{ color: 'var(--text-muted)' }}>
            <Zap size={14} aria-hidden="true" style={{ color: 'var(--accent-text)' }} />
            Actividad de XP reciente
          </h3>
          {progression.recentEvents.length === 0 ? (
            <p className="pv2-inset p-3 text-xs" style={{ color: 'var(--text-muted)' }}>
              Todavía no registraste eventos de XP. Completá hábitos, misiones o entrenamientos para empezar.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {progression.recentEvents.map((ev) => (
                <li
                  key={ev.id}
                  className="pv2-inset flex items-center justify-between gap-2 px-3 py-2 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate font-medium" style={{ color: 'var(--text-primary)' }}>
                      {SOURCE_LABEL[ev.source] ?? ev.source}
                    </span>
                    {ev.isCrit ? (
                      <span
                        className="shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase"
                        style={{
                          backgroundColor: 'color-mix(in srgb, var(--accent-fill) 18%, transparent)',
                          color: 'var(--accent-text)',
                        }}
                      >
                        Crítico ×2
                      </span>
                    ) : null}
                  </div>
                  <span className="pv2-num shrink-0 font-semibold" style={{ color: 'var(--accent-text)' }}>
                    +{ev.amount} XP
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </BottomSheet>
  );
}
