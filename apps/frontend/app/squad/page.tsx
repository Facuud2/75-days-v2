'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  Footprints,
  HelpCircle,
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
import { useSquadRealtime } from '@/hooks/useSquadRealtime';
import type { SquadMemberView, SquadRevisionPayload } from '@/lib/api/squad';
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
    liveStatus,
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
  const [showScoringHelp, setShowScoringHelp] = useState(false);
  const [showInvitePanel, setShowInvitePanel] = useState(false);
  const [isManualSyncing, setIsManualSyncing] = useState(false);
  const [recentlyUpdatedAt, setRecentlyUpdatedAt] = useState<number | null>(null);
  const lastRemoteToastAtRef = useRef<number>(0);

  useEffect(() => {
    fetchSquad(undefined, undefined, { silent: Boolean(useSquadStore.getState().squad) });
  }, [fetchSquad]);

  useEffect(() => {
    if (!recentlyUpdatedAt) return;
    const timer = setTimeout(() => setRecentlyUpdatedAt(null), 1500);
    return () => clearTimeout(timer);
  }, [recentlyUpdatedAt]);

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

  const selfMember = useMemo(
    () => squad?.members.find((m) => m.isSelf) ?? null,
    [squad]
  );

  const handleRemoteUpdate = useCallback(
    (payload: SquadRevisionPayload) => {
      setRecentlyUpdatedAt(Date.now());
      const now = Date.now();
      if (now - lastRemoteToastAtRef.current < 8000) return;
      lastRemoteToastAtRef.current = now;

      const actorName =
        squad?.members.find((m) => m.userId === payload.actorUserId)?.name || 'Tu rival';

      let message = `${actorName} actualizó su progreso`;
      if (payload.reason === 'member_joined') {
        message = `${actorName} se sumó al duelo`;
      } else if (payload.reason === 'member_left') {
        message = 'Un integrante salió del duelo';
      }

      toast(message, { duration: 3000 });
    },
    [squad?.members]
  );

  useSquadRealtime({
    enabled: true,
    squadId: squad?.id ?? null,
    selfUserId: selfMember?.userId ?? null,
    onRemoteUpdate: handleRemoteUpdate,
  });

  const handleManualSync = useCallback(async () => {
    if (isManualSyncing) return;
    setIsManualSyncing(true);
    try {
      await fetchSquad(undefined, undefined, { silent: true });
    } finally {
      setIsManualSyncing(false);
    }
  }, [fetchSquad, isManualSyncing]);

  const orderedDetailMembers = useMemo(() => {
    if (!squad) return [];
    const self = squad.members.find((m) => m.isSelf);
    const others = squad.members.filter((m) => !m.isSelf);
    return self ? [self, ...others] : squad.members;
  }, [squad]);

  const activeMember = useMemo(() => {
    if (!squad || squad.members.length === 0) return null;
    if (selectedMemberId) {
      const found = squad.members.find((m) => m.userId === selectedMemberId);
      if (found) return found;
    }
    return selfMember ?? squad.members[0];
  }, [squad, selectedMemberId, selfMember]);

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
            <div className="flex flex-wrap items-center gap-2">
              {/* Live sync status pill */}
              <div
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-muted)]"
                title={
                  liveStatus === 'live'
                    ? 'Sincronización en vivo activa'
                    : liveStatus === 'offline'
                    ? 'Sin conexión a internet'
                    : 'Reconectando sincronización en vivo'
                }
              >
                {liveStatus === 'live' ? (
                  <span className="relative flex h-2 w-2" aria-hidden="true">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                  </span>
                ) : (
                  <span
                    className={`inline-flex h-2 w-2 rounded-full ${
                      liveStatus === 'offline' ? 'bg-slate-400' : 'bg-amber-500'
                    }`}
                    aria-hidden="true"
                  />
                )}
                <span>
                  {liveStatus === 'live'
                    ? 'En vivo'
                    : liveStatus === 'offline'
                    ? 'Offline'
                    : liveStatus === 'polling'
                    ? 'Sincronizando'
                    : 'Conectando'}
                </span>
              </div>

              <button
                type="button"
                onClick={handleManualSync}
                disabled={isManualSyncing}
                aria-label="Sincronizar ahora"
                title="Sincronizar ahora"
                className="hit-44 inline-flex h-9 w-9 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-raised)] transition-colors cursor-pointer disabled:opacity-60"
              >
                <RefreshCw
                  size={14}
                  className={isManualSyncing ? 'animate-spin' : ''}
                  aria-hidden="true"
                />
              </button>

              <button
                type="button"
                onClick={() => setShowInvitePanel((v) => !v)}
                aria-expanded={showInvitePanel || squad.members.length < squad.maxMembers}
                className="hit-44 inline-flex items-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-raised)] transition-colors cursor-pointer"
              >
                <UserPlus size={15} style={{ color: 'var(--accent-text)' }} aria-hidden="true" />
                <span>Invitar</span>
              </button>
              <button
                type="button"
                onClick={() => setIsPrivacyOpen(true)}
                className="hit-44 inline-flex items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-raised)] transition-colors cursor-pointer"
              >
                <Settings2 size={15} aria-hidden="true" />
                <span className="hidden sm:inline">Privacidad y duelo</span>
                <span className="sm:hidden">Ajustes</span>
              </button>
            </div>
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
            {/* Invite card when waiting for partner (1/2) or toggled via Invitar */}
            {(squad.members.length < squad.maxMembers || showInvitePanel) && (
              <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      className="flex h-9 w-9 items-center justify-center rounded-2xl shrink-0"
                      style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-text)' }}
                    >
                      <Users size={18} aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-[var(--text-primary)]">
                        {squad.members.length < squad.maxMembers
                          ? `Esperando a tu compañero (${squad.members.length}/${squad.maxMembers})`
                          : 'Código de invitación del duelo'}
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">
                        Compartí este código único para competir día a día.
                      </p>
                    </div>
                  </div>
                  {squad.members.length >= squad.maxMembers && (
                    <button
                      type="button"
                      aria-label="Cerrar invitación"
                      onClick={() => setShowInvitePanel(false)}
                      className="hit-44 inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface-inset)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex-1 min-w-[160px] rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-4 py-2.5 text-center font-mono text-lg font-extrabold tracking-[0.25em] text-[var(--text-primary)]">
                    {squad.inviteCode}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyCode(squad.inviteCode)}
                    className="hit-44 inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3.5 py-2 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--surface-raised)] cursor-pointer"
                  >
                    <Copy size={15} aria-hidden="true" />
                    <span>Copiar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleShareCode(squad.inviteCode)}
                    className="hit-44 inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-bold cursor-pointer"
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
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Trophy size={16} className="text-amber-500 shrink-0" aria-hidden="true" />
                  <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                    Ganador de ayer:{' '}
                    <span className="font-extrabold">{squad.yesterdayWinner.winnerName}</span>{' '}
                    ({squad.yesterdayWinner.winnerScore} pts)
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300 shrink-0">
                  <Sparkles size={11} aria-hidden="true" />
                  +{squad.yesterdayWinner.xpAwarded} XP
                </span>
              </div>
            )}

            {/* Unboxed Date Stepper & Metric Segmented Control */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Día anterior"
                  onClick={() => handleShiftDate(-1)}
                  className="hit-44 inline-flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-primary)] hover:bg-[var(--surface-card)] transition-colors cursor-pointer"
                >
                  <ChevronLeft size={18} />
                </button>
                <div className="px-2 text-center min-w-[116px]">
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
                  className="hit-44 inline-flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-primary)] hover:bg-[var(--surface-card)] disabled:opacity-35 transition-colors cursor-pointer"
                >
                  <ChevronRight size={18} />
                </button>
              </div>

              <div
                className="inline-flex rounded-xl bg-[var(--surface-card)] p-1 gap-1 border border-[var(--border-subtle)]"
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
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-bold transition-colors cursor-pointer"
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

            {/* Head-to-Head VS Hero (<= 2 members) or Compact Leaderboard (> 2 members) */}
            {squad.members.length <= 2 ? (
              (() => {
                const leftMember = selfMember ?? squad.members[0];
                const rightMember = squad.members.find((m) => m.userId !== leftMember?.userId) ?? null;
                const leftPct = leftMember ? formatMetricBarPct(leftMember, activeMetric, maxMetricVal) : 0;
                const rightPct = rightMember ? formatMetricBarPct(rightMember, activeMetric, maxMetricVal) : 0;

                return (
                  <div
                    className={`rounded-3xl border bg-[var(--surface-card)] p-4 sm:p-5 space-y-4 transition-all duration-500 ${
                      recentlyUpdatedAt
                        ? 'border-emerald-400/60 ring-2 ring-emerald-400/30 shadow-[0_0_24px_rgba(16,185,129,0.16)]'
                        : 'border-[var(--border-subtle)]'
                    }`}
                  >
                    {/* Top micro-bar with scoring help toggle */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                        Marcador del día
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowScoringHelp((v) => !v)}
                        aria-expanded={showScoringHelp}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                      >
                        <HelpCircle size={13} aria-hidden="true" />
                        <span>¿Cómo se puntúa?</span>
                      </button>
                    </div>

                    {showScoringHelp && (
                      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] p-3 grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] text-[var(--text-muted)]">
                        <div>
                          <span className="font-bold text-[var(--text-primary)]">Reto (0–100 pts):</span>{' '}
                          % de metas diarias cumplidas (justo entre Soft y Hard).
                        </div>
                        <div>
                          <span className="font-bold text-emerald-600 dark:text-emerald-400">Día perfecto (+15 pts):</span>{' '}
                          bonus al completar 100% de tus metas.
                        </div>
                        <div>
                          <span className="font-bold text-sky-600 dark:text-sky-400">Misiones (+10 pts c/u):</span>{' '}
                          hasta +20 pts/día por misiones secundarias.
                        </div>
                      </div>
                    )}

                    {/* Side-by-Side VS Scoreboard */}
                    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4">
                      {/* Left Player */}
                      {leftMember && (
                        <button
                          type="button"
                          onClick={() => setSelectedMemberId(leftMember.userId)}
                          className="text-left rounded-2xl p-2 -m-2 hover:bg-[var(--surface-inset)] transition-colors cursor-pointer min-w-0"
                        >
                          <div className="flex items-center gap-2.5">
                            <div className="relative shrink-0">
                              <MemberAvatar name={leftMember.name} avatarUrl={leftMember.avatarUrl} size={44} />
                              <span
                                className={`absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-extrabold border border-[var(--surface-card)] ${
                                  leftMember.rank === 1
                                    ? 'bg-amber-500 text-zinc-950'
                                    : 'bg-zinc-600 text-white'
                                }`}
                              >
                                {leftMember.rank === 1 ? <Crown size={11} /> : `#${leftMember.rank}`}
                              </span>
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1">
                                <p className="text-xs sm:text-sm font-extrabold text-[var(--text-primary)] truncate">
                                  {leftMember.name}
                                </p>
                                {leftMember.isSelf && (
                                  <span className="rounded-full bg-[var(--surface-inset)] px-1.5 py-0.5 text-[9px] font-bold text-[var(--text-muted)] shrink-0">
                                    Vos
                                  </span>
                                )}
                              </div>
                              <p className="text-[10.5px] text-[var(--text-muted)] truncate">
                                {leftMember.hasActiveChallenge === false
                                  ? `Sin desafío · Nv.${leftMember.level}`
                                  : `Día ${leftMember.challengeDay}/75 · ${leftMember.streak}d racha`}
                              </p>
                            </div>
                          </div>
                          <div className="mt-2.5 flex items-baseline gap-2">
                            <span className="text-xl sm:text-2xl font-black tracking-tight text-[var(--text-primary)] tabular-nums">
                              {formatMetricPrimaryValue(leftMember, activeMetric)}
                            </span>
                            <span className="text-[11px] font-semibold text-[var(--text-muted)] tabular-nums">
                              {leftMember.goalsCompleted}/{leftMember.goalsTotal} metas
                            </span>
                          </div>
                        </button>
                      )}

                      {/* Center VS Badge */}
                      <div className="flex flex-col items-center justify-center px-1">
                        <span
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[11px] font-black tracking-wider"
                          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-text)' }}
                        >
                          VS
                        </span>
                      </div>

                      {/* Right Player or Waiting Slot */}
                      {rightMember ? (
                        <button
                          type="button"
                          onClick={() => setSelectedMemberId(rightMember.userId)}
                          className="text-right rounded-2xl p-2 -m-2 hover:bg-[var(--surface-inset)] transition-colors cursor-pointer min-w-0"
                        >
                          <div className="flex flex-row-reverse items-center gap-2.5">
                            <div className="relative shrink-0">
                              <MemberAvatar name={rightMember.name} avatarUrl={rightMember.avatarUrl} size={44} />
                              <span
                                className={`absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-extrabold border border-[var(--surface-card)] ${
                                  rightMember.rank === 1
                                    ? 'bg-amber-500 text-zinc-950'
                                    : 'bg-zinc-600 text-white'
                                }`}
                              >
                                {rightMember.rank === 1 ? <Crown size={11} /> : `#${rightMember.rank}`}
                              </span>
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs sm:text-sm font-extrabold text-[var(--text-primary)] truncate">
                                {rightMember.name}
                              </p>
                              <p className="text-[10.5px] text-[var(--text-muted)] truncate">
                                {rightMember.hasActiveChallenge === false
                                  ? `Sin desafío · Nv.${rightMember.level}`
                                  : `Día ${rightMember.challengeDay}/75 · ${rightMember.streak}d racha`}
                              </p>
                            </div>
                          </div>
                          <div className="mt-2.5 flex items-baseline justify-end gap-2">
                            <span className="text-[11px] font-semibold text-[var(--text-muted)] tabular-nums">
                              {rightMember.goalsCompleted}/{rightMember.goalsTotal} metas
                            </span>
                            <span className="text-xl sm:text-2xl font-black tracking-tight text-[var(--text-primary)] tabular-nums">
                              {formatMetricPrimaryValue(rightMember, activeMetric)}
                            </span>
                          </div>
                        </button>
                      ) : (
                        <div className="flex flex-col items-end justify-center text-right rounded-2xl border border-dashed border-[var(--border-subtle)] px-3 py-2.5">
                          <p className="text-xs font-bold text-[var(--text-muted)]">Sin rival aún</p>
                          <button
                            type="button"
                            onClick={() => handleShareCode(squad.inviteCode)}
                            className="mt-1 text-[11px] font-bold cursor-pointer"
                            style={{ color: 'var(--accent-text)' }}
                          >
                            Compartir código
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Comparative Progress Bars */}
                    <div className="grid grid-cols-2 gap-2.5 pt-1">
                      <div className="space-y-1">
                        <div className="h-2 w-full rounded-full bg-[var(--progress-track,rgba(148,163,184,0.2))] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500 ease-out"
                            style={{
                              width: `${leftPct}%`,
                              backgroundColor: leftMember?.rank === 1 ? 'var(--accent-fill)' : '#10b981',
                            }}
                          />
                        </div>
                        {leftMember && (leftMember.perfectDayBonus > 0 || leftMember.sideQuestBonus > 0) && (
                          <div className="flex flex-wrap gap-1 text-[10px] font-semibold">
                            {leftMember.perfectDayBonus > 0 && (
                              <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-emerald-600 dark:text-emerald-300 tabular-nums">
                                +{leftMember.perfectDayBonus} perfecto
                              </span>
                            )}
                            {leftMember.sideQuestBonus > 0 && (
                              <span className="rounded-md bg-sky-500/15 px-1.5 py-0.5 text-sky-600 dark:text-sky-300 tabular-nums">
                                +{leftMember.sideQuestBonus} misiones
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="space-y-1">
                        <div className="h-2 w-full rounded-full bg-[var(--progress-track,rgba(148,163,184,0.2))] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500 ease-out ml-auto"
                            style={{
                              width: `${rightPct}%`,
                              backgroundColor: rightMember?.rank === 1 ? 'var(--accent-fill)' : '#10b981',
                            }}
                          />
                        </div>
                        {rightMember && (rightMember.perfectDayBonus > 0 || rightMember.sideQuestBonus > 0) && (
                          <div className="flex flex-wrap justify-end gap-1 text-[10px] font-semibold">
                            {rightMember.perfectDayBonus > 0 && (
                              <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-emerald-600 dark:text-emerald-300 tabular-nums">
                                +{rightMember.perfectDayBonus} perfecto
                              </span>
                            )}
                            {rightMember.sideQuestBonus > 0 && (
                              <span className="rounded-md bg-sky-500/15 px-1.5 py-0.5 text-sky-600 dark:text-sky-300 tabular-nums">
                                +{rightMember.sideQuestBonus} misiones
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()
            ) : (
              /* Compact Leaderboard for >2 members */
              <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Tabla de posiciones
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowScoringHelp((v) => !v)}
                    aria-expanded={showScoringHelp}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    <HelpCircle size={13} aria-hidden="true" />
                    <span>¿Cómo se puntúa?</span>
                  </button>
                </div>

                {showScoringHelp && (
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] p-3 grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] text-[var(--text-muted)]">
                    <div>
                      <span className="font-bold text-[var(--text-primary)]">Reto (0–100 pts):</span>{' '}
                      % de metas diarias cumplidas (justo entre Soft y Hard).
                    </div>
                    <div>
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">Día perfecto (+15 pts):</span>{' '}
                      bonus al completar 100% de tus metas.
                    </div>
                    <div>
                      <span className="font-bold text-sky-600 dark:text-sky-400">Misiones (+10 pts c/u):</span>{' '}
                      hasta +20 pts/día por misiones secundarias.
                    </div>
                  </div>
                )}

                <div className="divide-y divide-[var(--divider)]">
                  {squad.members.map((member) => {
                    const barPct = formatMetricBarPct(member, activeMetric, maxMetricVal);
                    const isSelected = activeMember?.userId === member.userId;
                    return (
                      <button
                        key={member.userId}
                        type="button"
                        onClick={() => setSelectedMemberId(member.userId)}
                        className={`w-full text-left py-2.5 px-2 -mx-2 rounded-2xl flex items-center gap-3 transition-colors cursor-pointer ${
                          isSelected ? 'bg-[var(--surface-inset)]' : 'hover:bg-[var(--surface-inset)]/60'
                        }`}
                      >
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold ${
                            member.rank === 1
                              ? 'bg-amber-500 text-zinc-950'
                              : 'bg-[var(--surface-inset)] text-[var(--text-muted)]'
                          }`}
                        >
                          {member.rank === 1 ? <Crown size={12} /> : member.rank}
                        </span>
                        <MemberAvatar name={member.name} avatarUrl={member.avatarUrl} size={36} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
                                {member.name}
                              </span>
                              {member.isSelf && (
                                <span className="rounded-full bg-[var(--surface-card)] px-1.5 py-0.5 text-[9px] font-bold text-[var(--text-muted)]">
                                  Vos
                                </span>
                              )}
                            </div>
                            <span className="text-xs sm:text-sm font-black text-[var(--text-primary)] tabular-nums shrink-0">
                              {formatMetricPrimaryValue(member, activeMetric)}
                            </span>
                          </div>
                          <div className="mt-1 flex items-center gap-2">
                            <div className="h-1.5 flex-1 rounded-full bg-[var(--progress-track,rgba(148,163,184,0.2))] overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all duration-500 ease-out"
                                style={{
                                  width: `${barPct}%`,
                                  backgroundColor: member.rank === 1 ? 'var(--accent-fill)' : '#10b981',
                                }}
                              />
                            </div>
                            <span className="text-[10px] text-[var(--text-muted)] tabular-nums shrink-0">
                              {member.goalsCompleted}/{member.goalsTotal} · {member.streak}d
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Member Detail Inspector with Explicit Tabs */}
            {activeMember && (
              <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 sm:p-5 space-y-4">
                {/* Explicit Detail Tabs (Tu día | <Rival>) */}
                <div
                  className="flex items-center gap-1.5 overflow-x-auto border-b border-[var(--divider)] pb-3"
                  role="tablist"
                  aria-label="Detalle del día por participante"
                >
                  {orderedDetailMembers.map((member) => {
                    const isActive = activeMember.userId === member.userId;
                    return (
                      <button
                        key={member.userId}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => setSelectedMemberId(member.userId)}
                        className={`inline-flex min-h-[38px] items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors shrink-0 cursor-pointer ${
                          isActive
                            ? 'text-[var(--on-accent)]'
                            : 'bg-[var(--surface-inset)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                        style={isActive ? { backgroundColor: 'var(--accent-fill)' } : undefined}
                      >
                        <MemberAvatar name={member.name} avatarUrl={member.avatarUrl} size={20} />
                        <span>{member.isSelf ? 'Tu día' : member.name}</span>
                        <span
                          className={`text-[10px] tabular-nums ${
                            isActive ? 'opacity-90' : 'text-[var(--text-muted)]'
                          }`}
                        >
                          {member.completionPct}%
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-extrabold text-[var(--text-primary)]">
                      Detalle de {activeMember.isSelf ? 'tu día' : activeMember.name}
                    </h2>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {activeMember.goalsCompleted} de {activeMember.goalsTotal} metas cumplidas
                    </p>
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
            <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <h2 className="text-sm font-extrabold text-[var(--text-primary)]">
                  Últimos 14 días
                </h2>
                <div className="flex flex-wrap items-center gap-3 text-[10.5px] text-[var(--text-muted)]">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Completo
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Fallido
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-500/40" /> Pendiente
                  </span>
                </div>
              </div>

              <div className="space-y-4">
                {squad.members.map((member) => {
                  const completedDays = squad.historyDays.reduce((acc, day) => {
                    const cell = day.members.find((m) => m.userId === member.userId);
                    return cell?.status === 'success' ? acc + 1 : acc;
                  }, 0);

                  return (
                    <div key={member.userId} className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <MemberAvatar name={member.name} avatarUrl={member.avatarUrl} size={24} />
                          <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                            {member.isSelf ? 'Vos' : member.name}
                          </span>
                        </div>
                        <span className="text-[11px] font-semibold text-[var(--text-muted)] tabular-nums shrink-0">
                          {completedDays}/14 días
                        </span>
                      </div>
                      <div className="grid grid-cols-7 gap-1.5">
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
                              className={`h-9 rounded-xl text-[11px] font-bold tabular-nums transition-transform hover:scale-105 cursor-pointer ${bg} ${
                                isSelectedDay
                                  ? 'ring-2 ring-offset-2 ring-offset-[var(--surface-card)] ring-[var(--accent-fill)]'
                                  : ''
                              }`}
                            >
                              {dayNum}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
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
