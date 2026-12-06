'use client';

import { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { getInitial, pluralize } from '@/lib/utils/display';
import { addDays, format, parseISO, subDays } from 'date-fns';
import { es } from 'date-fns/locale';
import toast from 'react-hot-toast';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Copy,
  Crown,
  Dumbbell,
  Flame,
  Footprints,
  Lock,
  LogOut,
  RefreshCw,
  Settings2,
  Share2,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  UserPlus,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import AuthGuard from '@/components/AuthGuard';
import { useSquadStore } from '@/store/useSquadStore';
import type { SquadMemberView } from '@/lib/api/squad';
import type { SquadMetric } from '@/lib/utils/squadScoring';

const DevTimePanel =
  process.env.NODE_ENV === 'development'
    ? dynamic(() => import('@/components/dev/DevTimePanel'), { ssr: false })
    : null;

function MemberAvatar({
  name,
  avatarUrl,
  size = 44,
}: {
  name: string;
  avatarUrl: string | null;
  size?: number;
}) {
  const [imgError, setImgError] = useState(false);
  const initial = getInitial(name);
  if (avatarUrl && !imgError) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={avatarUrl}
        alt={name}
        width={size}
        height={size}
        className="rounded-full object-cover border border-[var(--border-subtle)] shrink-0"
        style={{ width: size, height: size }}
        onError={() => setImgError(true)}
      />
    );
  }
  return (
    <div
      className="rounded-full flex items-center justify-center font-bold text-sm shrink-0 border border-[var(--border-subtle)]"
      style={{
        width: size,
        height: size,
        backgroundColor: 'var(--accent-soft)',
        color: 'var(--accent-text)',
      }}
    >
      {initial}
    </div>
  );
}

function ProgressRing({
  percent,
  size = 64,
  strokeWidth = 6,
  highlight = false,
}: {
  percent: number;
  size?: number;
  strokeWidth?: number;
  highlight?: boolean;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--progress-track, rgba(148,163,184,0.2))"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={highlight ? 'var(--accent-fill)' : '#10b981'}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-[stroke-dashoffset] duration-300"
        />
      </svg>
      <span className="absolute text-xs font-extrabold tabular-nums text-[var(--text-primary)]">
        {clamped}%
      </span>
    </div>
  );
}

function formatMetricBarPct(member: SquadMemberView, metric: SquadMetric, maxVal: number): number {
  if (metric === 'score') return Math.min(100, Math.round((member.score / Math.max(135, maxVal)) * 100));
  if (metric === 'steps') {
    const denom = Math.max(member.dailyStepGoal || 8000, maxVal, 1);
    return Math.min(100, Math.round((member.steps / denom) * 100));
  }
  const denom = Math.max(45, maxVal, 1);
  return Math.min(100, Math.round((member.workoutMin / denom) * 100));
}

function formatMetricPrimaryValue(member: SquadMemberView, metric: SquadMetric): string {
  if (metric === 'steps') return pluralize(member.steps, 'paso', 'pasos');
  if (metric === 'workout') return `${member.workoutMin} min`;
  return `${member.score} pts`;
}

export default function SquadPage() {
  const {
    squad,
    activeMetric,
    isLoading,
    isMutating,
    error,
    fetchSquad,
    createSquad,
    joinSquad,
    leaveSquad,
    regenerateInvite,
    updatePrivacy,
    setSelectedDate,
    setActiveMetric,
    clearError,
  } = useSquadStore();

  const [newSquadName, setNewSquadName] = useState('');
  const [inviteInput, setInviteInput] = useState('');
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [isPrivacyOpen, setIsPrivacyOpen] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);

  useEffect(() => {
    fetchSquad();
  }, [fetchSquad]);

  useEffect(() => {
    if (error) {
      toast.error(error);
      clearError();
    }
  }, [error, clearError]);

  useEffect(() => {
    if (!isPrivacyOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsPrivacyOpen(false);
        setConfirmLeave(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPrivacyOpen]);

  const activeMember = useMemo(() => {
    if (!squad || squad.members.length === 0) return null;
    if (selectedMemberId) {
      const found = squad.members.find((m) => m.userId === selectedMemberId);
      if (found) return found;
    }
    return squad.members.find((m) => !m.isSelf) ?? squad.members[0];
  }, [squad, selectedMemberId]);

  const selfMember = useMemo(
    () => squad?.members.find((m) => m.isSelf) ?? null,
    [squad]
  );

  const maxMetricVal = useMemo(() => {
    if (!squad) return 100;
    if (activeMetric === 'steps') {
      return Math.max(...squad.members.map((m) => m.steps), 1);
    }
    if (activeMetric === 'workout') {
      return Math.max(...squad.members.map((m) => m.workoutMin), 45);
    }
    return Math.max(...squad.members.map((m) => m.score), 100);
  }, [squad, activeMetric]);

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success('Código copiado');
    } catch {
      toast.error('No se pudo copiar el código');
    }
  };

  const handleShareCode = async (code: string) => {
    const text = `Sumate a mi duelo de 75 Days Challenge con el código: ${code}`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title: 'Duelo 75 Days', text });
        return;
      } catch {
        // user cancelled or unsupported -> fallback to copy
      }
    }
    await handleCopyCode(code);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await createSquad(newSquadName.trim() || undefined);
    if (ok) {
      toast.success('¡Duelo creado! Compartí tu código');
      setNewSquadName('');
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteInput.trim()) return;
    const ok = await joinSquad(inviteInput.trim().toUpperCase());
    if (ok) {
      toast.success('¡Te uniste al duelo!');
      setInviteInput('');
    }
  };

  const handleShiftDate = (deltaDays: number) => {
    if (!squad) return;
    const base = parseISO(squad.selectedDate);
    const next = deltaDays < 0 ? subDays(base, Math.abs(deltaDays)) : addDays(base, deltaDays);
    const nextStr = format(next, 'yyyy-MM-dd');
    if (nextStr > squad.today) return;
    setSelectedDate(nextStr);
  };

  const handleLeave = async () => {
    const ok = await leaveSquad();
    if (ok) {
      setIsPrivacyOpen(false);
      setConfirmLeave(false);
      setSelectedMemberId(null);
      toast.success('Saliste del duelo');
    }
  };

  return (
    <AuthGuard>
      <div className="space-y-5 pb-12">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em]" style={{ color: 'var(--accent-text)' }}>
              <Swords size={14} aria-hidden="true" />
              <span>Competencia 1v1</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--text-primary)] mt-0.5">
              {squad ? squad.name : 'Duelo 75 Days'}
            </h1>
          </div>

          {squad && (
            <button
              type="button"
              onClick={() => setIsPrivacyOpen(true)}
              className="hit-44 inline-flex items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-raised)] transition-colors cursor-pointer"
            >
              <Settings2 size={15} aria-hidden="true" />
              <span>Privacidad y duelo</span>
            </button>
          )}
        </div>

        {/* Loading skeleton */}
        {isLoading && !squad && (
          <div className="space-y-4 animate-pulse">
            <div className="h-36 rounded-3xl bg-[var(--surface-card)] border border-[var(--border-subtle)]" />
            <div className="h-56 rounded-3xl bg-[var(--surface-card)] border border-[var(--border-subtle)]" />
          </div>
        )}

        {/* State 1: No squad yet */}
        {!isLoading && !squad && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <form
              onSubmit={handleCreate}
              className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-center gap-3">
                <span
                  className="flex h-11 w-11 items-center justify-center rounded-2xl"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-text)' }}
                >
                  <Swords size={20} aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-[var(--text-primary)]">
                    Creá un duelo 1v1
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Generá un código único para competir día a día con un compañero.
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="squad-name-input"
                  className="block text-xs font-semibold text-[var(--text-muted)]"
                >
                  Nombre del duelo (opcional)
                </label>
                <input
                  id="squad-name-input"
                  type="text"
                  maxLength={60}
                  value={newSquadName}
                  onChange={(e) => setNewSquadName(e.target.value)}
                  placeholder="Ej: Duelo de Diciembre"
                  className="w-full min-h-[44px] rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3.5 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-rose-400"
                />
              </div>

              <button
                type="submit"
                disabled={isMutating}
                className="hit-44 w-full min-h-[44px] rounded-2xl font-bold text-sm transition-transform active:scale-[0.99] disabled:opacity-60 cursor-pointer"
                style={{ backgroundColor: 'var(--accent-fill)', color: 'var(--on-accent)' }}
              >
                {isMutating ? 'Creando...' : 'Crear duelo y obtener código'}
              </button>
            </form>

            <form
              onSubmit={handleJoin}
              className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-500">
                  <UserPlus size={20} aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-[var(--text-primary)]">
                    Uníte con un código
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Pegá el código de 8 caracteres que te compartió tu compañero.
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="squad-invite-input"
                  className="block text-xs font-semibold text-[var(--text-muted)]"
                >
                  Código de invitación
                </label>
                <input
                  id="squad-invite-input"
                  type="text"
                  maxLength={16}
                  value={inviteInput}
                  onChange={(e) => setInviteInput(e.target.value.toUpperCase())}
                  placeholder="Ej: K7M9P2XQ"
                  className="w-full min-h-[44px] rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3.5 py-2 text-sm font-mono tracking-widest uppercase text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-emerald-400"
                />
              </div>

              <button
                type="submit"
                disabled={isMutating || inviteInput.trim().length < 4}
                className="hit-44 w-full min-h-[44px] rounded-2xl border border-emerald-500/40 bg-emerald-500/15 font-bold text-sm text-emerald-600 dark:text-emerald-300 hover:bg-emerald-500/25 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isMutating ? 'Uniéndome...' : 'Unirme al duelo'}
              </button>
            </form>
          </div>
        )}

        {/* State 2 & 3: Active Squad */}
        {squad && (
          <>
            {/* Invite card when waiting for partner (1/2) */}
            {squad.members.length < squad.maxMembers && (
              <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      className="flex h-10 w-10 items-center justify-center rounded-2xl"
                      style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-text)' }}
                    >
                      <Users size={19} aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-[var(--text-primary)]">
                        Esperando a tu compañero (1/{squad.maxMembers})
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">
                        Compartí este código único para empezar a comparar progreso diario.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="flex-1 min-w-[180px] rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-4 py-3 text-center font-mono text-xl font-extrabold tracking-[0.25em] text-[var(--text-primary)]">
                    {squad.inviteCode}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyCode(squad.inviteCode)}
                    className="hit-44 inline-flex min-h-[44px] items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-4 py-2.5 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--surface-raised)] cursor-pointer"
                  >
                    <Copy size={15} aria-hidden="true" />
                    <span>Copiar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleShareCode(squad.inviteCode)}
                    className="hit-44 inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold cursor-pointer"
                    style={{ backgroundColor: 'var(--accent-fill)', color: 'var(--on-accent)' }}
                  >
                    <Share2 size={15} aria-hidden="true" />
                    <span>Compartir</span>
                  </button>
                  {squad.myRole === 'owner' && (
                    <button
                      type="button"
                      disabled={isMutating}
                      onClick={async () => {
                        const code = await regenerateInvite();
                        if (code) toast.success('Código renovado');
                      }}
                      aria-label="Generar nuevo código"
                      className="hit-44 inline-flex min-h-[44px] items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <RefreshCw size={15} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Yesterday Winner Banner */}
            {squad.yesterdayWinner && squad.yesterdayWinner.xpAwarded > 0 && (
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Trophy size={18} className="text-amber-500 shrink-0" aria-hidden="true" />
                  <p className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] truncate">
                    Ganador de ayer:{' '}
                    <span className="font-extrabold">{squad.yesterdayWinner.winnerName}</span>{' '}
                    ({squad.yesterdayWinner.winnerScore} pts)
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300 shrink-0">
                  <Sparkles size={12} aria-hidden="true" />
                  +{squad.yesterdayWinner.xpAwarded} XP
                </span>
              </div>
            )}

            {/* Date Bar & Metric Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Día anterior"
                  onClick={() => handleShiftDate(-1)}
                  className="hit-44 inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] text-[var(--text-primary)] hover:bg-[var(--surface-raised)] cursor-pointer"
                >
                  <ChevronLeft size={18} />
                </button>
                <div className="px-2.5 text-center min-w-[130px]">
                  <p className="text-xs font-extrabold text-[var(--text-primary)] capitalize">
                    {squad.selectedDate === squad.today
                      ? 'Hoy'
                      : format(parseISO(squad.selectedDate), "EEE d 'de' MMM", { locale: es })}
                  </p>
                  <p className="text-[10px] font-mono text-[var(--text-muted)]">
                    {squad.selectedDate}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Día siguiente"
                  disabled={squad.selectedDate >= squad.today}
                  onClick={() => handleShiftDate(1)}
                  className="hit-44 inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] text-[var(--text-primary)] hover:bg-[var(--surface-raised)] disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight size={18} />
                </button>
              </div>

              <div
                className="inline-flex rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] p-1 gap-1"
                role="tablist"
                aria-label="Métrica de competencia"
              >
                {(
                  [
                    { id: 'score', label: 'Reto', icon: Trophy },
                    { id: 'steps', label: 'Pasos', icon: Footprints },
                    { id: 'workout', label: 'Entreno', icon: Dumbbell },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = activeMetric === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveMetric(tab.id)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--accent-fill)' : 'transparent',
                        color: active ? 'var(--on-accent)' : 'var(--text-muted)',
                      }}
                    >
                      <Icon size={14} aria-hidden="true" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Head-to-Head Podium Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {squad.members.map((member) => {
                const isSelected = activeMember?.userId === member.userId;
                const barPct = formatMetricBarPct(member, activeMetric, maxMetricVal);
                return (
                  <button
                    key={member.userId}
                    type="button"
                    onClick={() => setSelectedMemberId(member.userId)}
                    className={`text-left rounded-3xl border p-4 sm:p-5 transition-all cursor-pointer ${
                      isSelected
                        ? 'border-rose-500/60 bg-[var(--surface-card)] ring-2 ring-rose-500/20'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-raised)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="relative">
                          <MemberAvatar name={member.name} avatarUrl={member.avatarUrl} size={46} />
                          <span
                            className={`absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-extrabold border border-[var(--surface-card)] ${
                              member.rank === 1
                                ? 'bg-amber-500 text-zinc-950'
                                : 'bg-zinc-600 text-white'
                            }`}
                          >
                            {member.rank === 1 ? <Crown size={11} /> : `#${member.rank}`}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="text-sm font-extrabold text-[var(--text-primary)] truncate">
                              {member.name}
                            </p>
                            {member.isSelf && (
                              <span className="rounded-full bg-[var(--surface-inset)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-muted)]">
                                Vos
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[var(--text-muted)] truncate">
                            {member.hasActiveChallenge === false
                              ? `Sin desafío activo · Nv.${member.level}`
                              : `Día ${member.challengeDay}/75 · ${member.difficulty} · Nv.${member.level}`}
                          </p>
                        </div>
                      </div>

                      <ProgressRing
                        percent={member.completionPct}
                        size={58}
                        strokeWidth={5}
                        highlight={member.rank === 1}
                      />
                    </div>

                    {/* Comparative Metric Bar */}
                    <div className="mt-4 space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-[var(--text-primary)] tabular-nums">
                          {formatMetricPrimaryValue(member, activeMetric)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--text-muted)] tabular-nums">
                          <Flame size={12} className="text-orange-500" aria-hidden="true" />
                          {member.streak}d racha · {member.goalsCompleted}/{member.goalsTotal} metas
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-[var(--progress-track,rgba(148,163,184,0.2))] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-[width] duration-300"
                          style={{
                            width: `${barPct}%`,
                            backgroundColor:
                              member.rank === 1 ? 'var(--accent-fill)' : '#10b981',
                          }}
                        />
                      </div>
                    </div>

                    {/* Score breakdown pills */}
                    <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[10.5px] font-semibold">
                      <span className="rounded-lg bg-[var(--surface-inset)] px-2 py-1 text-[var(--text-muted)] tabular-nums">
                        Reto {member.completionPct} pts
                      </span>
                      {member.perfectDayBonus > 0 && (
                        <span className="rounded-lg bg-emerald-500/15 px-2 py-1 text-emerald-600 dark:text-emerald-300 tabular-nums">
                          +{member.perfectDayBonus} día perfecto
                        </span>
                      )}
                      {member.sideQuestBonus > 0 && (
                        <span className="rounded-lg bg-sky-500/15 px-2 py-1 text-sky-600 dark:text-sky-300 tabular-nums">
                          +{member.sideQuestBonus} misiones
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Member Detail Inspector */}
            {activeMember && (
              <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--divider)] pb-3">
                  <div className="flex items-center gap-2.5">
                    <MemberAvatar name={activeMember.name} avatarUrl={activeMember.avatarUrl} size={36} />
                    <div>
                      <h2 className="text-sm font-extrabold text-[var(--text-primary)]">
                        Detalle de {activeMember.isSelf ? 'tu día' : activeMember.name}
                      </h2>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {activeMember.goalsCompleted} de {activeMember.goalsTotal} metas cumplidas
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="inline-flex items-center gap-1 rounded-xl bg-[var(--surface-inset)] px-2.5 py-1 font-semibold text-[var(--text-primary)] tabular-nums">
                      <Footprints size={13} className="text-sky-500" aria-hidden="true" />
                      {activeMember.steps.toLocaleString('es-AR')} / {activeMember.dailyStepGoal.toLocaleString('es-AR')}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-xl bg-[var(--surface-inset)] px-2.5 py-1 font-semibold text-[var(--text-primary)] tabular-nums">
                      <Dumbbell size={13} className="text-rose-500" aria-hidden="true" />
                      {activeMember.workoutMin} min
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 font-semibold ${
                        activeMember.dietCompliant
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                          : 'bg-[var(--surface-inset)] text-[var(--text-muted)]'
                      }`}
                    >
                      <Utensils size={13} aria-hidden="true" />
                      {activeMember.dietCompliant ? 'Dieta OK' : 'Sin dieta OK'}
                    </span>
                    {activeMember.caloriesConsumed !== null && (
                      <span className="inline-flex items-center gap-1 rounded-xl bg-[var(--surface-inset)] px-2.5 py-1 font-semibold text-[var(--text-muted)] tabular-nums">
                        {Math.round(activeMember.caloriesConsumed)} / {activeMember.dailyCalorieGoal} kcal
                      </span>
                    )}
                    {activeMember.weight !== null && (
                      <span className="inline-flex items-center gap-1 rounded-xl bg-[var(--surface-inset)] px-2.5 py-1 font-semibold text-[var(--text-muted)] tabular-nums">
                        {activeMember.weight} kg
                      </span>
                    )}
                  </div>
                </div>

                {/* Daily Goals */}
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Metas diarias
                  </p>
                  {activeMember.goals.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">
                      No hay metas registradas para esta fecha.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {activeMember.goals.map((goal) => (
                        <div
                          key={goal.id}
                          className={`flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-xs ${
                            goal.completed
                              ? 'border-emerald-500/30 bg-emerald-500/10'
                              : 'border-[var(--border-subtle)] bg-[var(--surface-inset)]'
                          }`}
                        >
                          {goal.completed ? (
                            <CheckCircle2 size={16} className="text-emerald-500 shrink-0" />
                          ) : (
                            <Circle size={16} className="text-[var(--text-muted)] shrink-0" />
                          )}
                          <span className="flex-1 font-semibold text-[var(--text-primary)] truncate">
                            {goal.title}
                          </span>
                          {goal.isPrivate && (
                            <Lock
                              size={13}
                              className="text-[var(--text-muted)] shrink-0"
                              aria-label="Meta privada"
                            />
                          )}
                          {!goal.isMasked && goal.measurementType !== 'boolean' && (
                            <span className="text-[11px] text-[var(--text-muted)] tabular-nums shrink-0">
                              {goal.currentValue}/{goal.targetValue}
                              {goal.targetUnit ? ` ${goal.targetUnit}` : ''}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Daily Progress Photo */}
                {activeMember.photoUrl && (
                  <div className="space-y-2 pt-1">
                    <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      Foto diaria
                    </p>
                    <div className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] max-w-xs">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={activeMember.photoUrl}
                        alt={`Foto de progreso de ${activeMember.isSelf ? 'tu día' : activeMember.name}`}
                        className="h-44 w-full object-cover"
                      />
                    </div>
                  </div>
                )}

                {/* Personal Side Quests */}
                {activeMember.sideQuests.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      Misiones secundarias personales
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {activeMember.sideQuests.map((quest) => (
                        <div
                          key={quest.id}
                          className={`flex items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-xs ${
                            quest.advancedToday
                              ? 'border-sky-500/30 bg-sky-500/10'
                              : 'border-[var(--border-subtle)] bg-[var(--surface-inset)]'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {quest.isPrivate && (
                              <Lock size={13} className="text-[var(--text-muted)] shrink-0" />
                            )}
                            <span className="font-semibold text-[var(--text-primary)] truncate">
                              {quest.title}
                            </span>
                          </div>
                          <span className="text-[11px] font-bold text-[var(--text-muted)] tabular-nums shrink-0">
                            {quest.progress}/{quest.durationDays}d
                            {quest.advancedToday ? ' · Hoy ✓' : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 14-Day Comparative Calendar Matrix */}
            <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold text-[var(--text-primary)]">
                  Últimos 14 días (calendario compartido)
                </h2>
                <div className="flex items-center gap-3 text-[10.5px] text-[var(--text-muted)]">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Completo
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Fallido
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-full bg-zinc-500/40" /> Pendiente
                  </span>
                </div>
              </div>

              <div className="space-y-2 overflow-x-auto">
                {squad.members.map((member) => (
                  <div key={member.userId} className="flex items-center gap-2 min-w-[460px]">
                    <span className="w-24 shrink-0 text-xs font-bold text-[var(--text-primary)] truncate">
                      {member.isSelf ? 'Vos' : member.name}
                    </span>
                    <div className="grid grid-cols-14 gap-1.5 flex-1">
                      {squad.historyDays.map((day) => {
                        const cell = day.members.find((m) => m.userId === member.userId);
                        const status = cell?.status ?? 'none';
                        const bg =
                          status === 'success'
                            ? 'bg-emerald-500 text-white'
                            : status === 'fail'
                              ? 'bg-rose-500/80 text-white'
                              : status === 'pending'
                                ? 'bg-amber-500/25 text-[var(--text-primary)]'
                                : 'bg-[var(--surface-inset)] text-[var(--text-muted)]';
                        const dayNum = day.date.slice(8, 10);
                        const isSelectedDay = day.date === squad.selectedDate;
                        return (
                          <button
                            key={day.date}
                            type="button"
                            onClick={() => setSelectedDate(day.date)}
                            title={`${day.date}: ${cell?.completionPct ?? 0}%`}
                            className={`h-8 rounded-lg text-[10px] font-bold tabular-nums transition-transform hover:scale-105 cursor-pointer ${bg} ${
                              isSelectedDay ? 'ring-2 ring-[var(--accent-fill)]' : ''
                            }`}
                          >
                            {dayNum}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {/* Privacy & Squad Settings Sheet */}
        {isPrivacyOpen && squad && selfMember && (
          <div
            className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="squad-settings-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setIsPrivacyOpen(false);
                setConfirmLeave(false);
              }
            }}
          >
            <div className="w-full sm:max-w-md max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Shield size={18} style={{ color: 'var(--accent-text)' }} />
                  <h2 id="squad-settings-title" className="text-base font-extrabold text-[var(--text-primary)]">
                    Privacidad y configuración
                  </h2>
                </div>
                <button
                  type="button"
                  aria-label="Cerrar"
                  onClick={() => {
                    setIsPrivacyOpen(false);
                    setConfirmLeave(false);
                  }}
                  className="hit-44 inline-flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface-inset)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="space-y-2.5">
                {(
                  [
                    {
                      key: 'shareWeight',
                      label: 'Compartir peso del día',
                      desc: 'Tu compañero puede ver el peso que registrás.',
                    },
                    {
                      key: 'shareNutritionDetails',
                      label: 'Compartir calorías exactas',
                      desc: 'Además de Dieta OK, ve tus kcal consumidas vs meta.',
                    },
                    {
                      key: 'sharePhotos',
                      label: 'Compartir foto diaria',
                      desc: 'Habilita que vea tu foto de progreso del día.',
                    },
                  ] as const
                ).map((item) => {
                  const checked = selfMember.privacy[item.key];
                  return (
                    <div
                      key={item.key}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3.5 py-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[var(--text-primary)]">{item.label}</p>
                        <p className="text-[11px] text-[var(--text-muted)]">{item.desc}</p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={checked}
                        disabled={isMutating}
                        onClick={async () => {
                          const ok = await updatePrivacy({ [item.key]: !checked });
                          if (ok) toast.success('Privacidad actualizada');
                        }}
                        className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors"
                        style={{
                          backgroundColor: checked ? 'var(--accent-fill)' : 'var(--surface-card)',
                          borderColor: checked ? 'var(--accent-fill)' : 'var(--border-subtle)',
                        }}
                      >
                        <span
                          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                            checked ? 'translate-x-5' : 'translate-x-0.5'
                          }`}
                          style={{ marginTop: '1px' }}
                        />
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="border-t border-[var(--divider)] pt-4">
                {!confirmLeave ? (
                  <button
                    type="button"
                    onClick={() => setConfirmLeave(true)}
                    className="hit-44 w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 text-xs font-bold text-rose-600 dark:text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                  >
                    <LogOut size={15} />
                    <span>Salir del duelo</span>
                  </button>
                ) : (
                  <div className="space-y-2">
                    <p className="text-xs text-center text-[var(--text-muted)]">
                      ¿Seguro que querés salir? Tu progreso personal se mantiene intacto.
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmLeave(false)}
                        className="min-h-[44px] rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] text-xs font-bold text-[var(--text-primary)] cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={isMutating}
                        onClick={handleLeave}
                        className="min-h-[44px] rounded-2xl bg-rose-600 text-xs font-bold text-white hover:bg-rose-700 cursor-pointer"
                      >
                        Confirmar salida
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {DevTimePanel && (
          <div className="pointer-events-none fixed bottom-20 right-4 z-[60] md:bottom-4">
            <div className="pointer-events-auto">
              <DevTimePanel />
            </div>
          </div>
        )}
      </div>
    </AuthGuard>
  );
}
