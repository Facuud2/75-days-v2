'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import toast from 'react-hot-toast';
import { Trophy } from 'lucide-react';
import { useSquadStore } from '@/store/useSquadStore';
import { useSquadRealtime } from '@/hooks/useSquadRealtime';
import { useDayRolloverSync } from '@/hooks/useDayRolloverSync';
import type { SquadPrivacyPatch, SquadRevisionPayload } from '@/lib/api/squad';
import MemberDayTabs, { tabDomId } from '@/components/squad/MemberDayTabs';
import MemberGoalList from '@/components/squad/MemberGoalList';
import MemberMetricStrip from '@/components/squad/MemberMetricStrip';
import ScoringHelpSheet from '@/components/squad/ScoringHelpSheet';
import SquadEmptyState from '@/components/squad/SquadEmptyState';
import SquadHeader from '@/components/squad/SquadHeader';
import SquadHistory from '@/components/squad/SquadHistory';
import SquadInviteSheet from '@/components/squad/SquadInviteSheet';
import SquadRanking from '@/components/squad/SquadRanking';
import SquadScorebug from '@/components/squad/SquadScorebug';
import SquadSettingsSheet from '@/components/squad/SquadSettingsSheet';
import SquadSkeleton from '@/components/squad/SquadSkeleton';

const DevTimePanel =
  process.env.NODE_ENV === 'development'
    ? dynamic(() => import('@/components/dev/DevTimePanel'), { ssr: false })
    : null;

const DAY_PANEL_ID = 'squad-day-panel';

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
    clearError,
  } = useSquadStore();

  const [newSquadName, setNewSquadName] = useState('');
  const [inviteInput, setInviteInput] = useState('');
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [isScoringOpen, setIsScoringOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [recentlyUpdatedAt, setRecentlyUpdatedAt] = useState<number | null>(null);
  const lastRemoteToastAtRef = useRef<number>(0);

  const handleDayRollover = useCallback(() => {
    void fetchSquad(undefined, undefined, { silent: true });
  }, [fetchSquad]);

  useDayRolloverSync({ enabled: true, onDayRollover: handleDayRollover });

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

  const selfMember = useMemo(
    () => squad?.members.find((member) => member.isSelf) ?? null,
    [squad]
  );

  const handleRemoteUpdate = useCallback(
    (payload: SquadRevisionPayload) => {
      setRecentlyUpdatedAt(Date.now());
      const now = Date.now();
      if (now - lastRemoteToastAtRef.current < 8000) return;
      lastRemoteToastAtRef.current = now;

      const actorName =
        squad?.members.find((member) => member.userId === payload.actorUserId)?.name ||
        'Tu rival';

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

  const orderedDetailMembers = useMemo(() => {
    if (!squad) return [];
    const self = squad.members.find((member) => member.isSelf);
    const others = squad.members.filter((member) => !member.isSelf);
    return self ? [self, ...others] : squad.members;
  }, [squad]);

  const activeMember = useMemo(() => {
    if (orderedDetailMembers.length === 0) return null;
    if (selectedMemberId) {
      const found = orderedDetailMembers.find((member) => member.userId === selectedMemberId);
      if (found) return found;
    }
    return selfMember ?? orderedDetailMembers[0];
  }, [orderedDetailMembers, selectedMemberId, selfMember]);

  const leftMember = selfMember ?? orderedDetailMembers[0] ?? null;
  const rightMember = leftMember
    ? orderedDetailMembers.find((member) => member.userId !== leftMember.userId) ?? null
    : null;

  const dateLabel = useMemo(() => {
    if (!squad) return 'Hoy';
    if (squad.selectedDate === squad.today) return 'Hoy';
    return format(parseISO(squad.selectedDate), "EEE d 'de' MMM", { locale: es });
  }, [squad]);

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

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    const ok = await createSquad(newSquadName.trim() || undefined);
    if (ok) {
      toast.success('¡Duelo creado! Compartí tu código');
      setNewSquadName('');
    }
  };

  const handleJoin = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!inviteInput.trim()) return;
    const ok = await joinSquad(inviteInput.trim().toUpperCase());
    if (ok) {
      toast.success('¡Te uniste al duelo!');
      setInviteInput('');
    }
  };

  const handleLeave = async () => {
    const ok = await leaveSquad();
    if (ok) {
      setIsSettingsOpen(false);
      setConfirmLeave(false);
      setSelectedMemberId(null);
      toast.success('Saliste del duelo');
    }
  };

  const handleTogglePrivacy = async (key: keyof SquadPrivacyPatch) => {
    if (!selfMember) return;
    const ok = await updatePrivacy({ [key]: !selfMember.privacy[key] });
    if (ok) toast.success('Privacidad actualizada');
  };

  const handleRegenerate = async () => {
    const code = await regenerateInvite();
    if (code) toast.success('Código renovado');
  };

  const closeSettings = () => {
    setIsSettingsOpen(false);
    setConfirmLeave(false);
  };

  return (
    <div className="space-y-5 pb-12">
      <SquadHeader
        title={squad?.name?.trim() || 'Squad'}
        liveStatus={liveStatus}
        showActions={Boolean(squad)}
        onOpenInvite={() => setIsInviteOpen(true)}
        onOpenSettings={() => setIsSettingsOpen(true)}
      />

      {isLoading && !squad && <SquadSkeleton />}

      {!isLoading && !squad && (
        <SquadEmptyState
          name={newSquadName}
          inviteCode={inviteInput}
          isMutating={isMutating}
          onNameChange={setNewSquadName}
          onInviteChange={setInviteInput}
          onCreate={handleCreate}
          onJoin={handleJoin}
        />
      )}

      {squad && leftMember && (
        <>
          {squad.members.length <= 2 ? (
            <SquadScorebug
              left={leftMember}
              right={rightMember}
              metric={activeMetric}
              dateLabel={dateLabel}
              day={squad.selectedDate === squad.today ? leftMember.challengeDay : null}
              recentlyUpdated={Boolean(recentlyUpdatedAt)}
              onSelectMember={setSelectedMemberId}
              onOpenScoring={() => setIsScoringOpen(true)}
              onShareCode={() => void handleShareCode(squad.inviteCode)}
            />
          ) : (
            <SquadRanking
              members={squad.members}
              metric={activeMetric}
              selectedUserId={activeMember?.userId ?? null}
              onSelectMember={setSelectedMemberId}
            />
          )}

          {squad.yesterdayWinner && squad.yesterdayWinner.xpAwarded > 0 && (
            <div className="flex items-center justify-between gap-2 border-b border-[var(--divider)] py-2">
              <div className="flex min-w-0 items-center gap-2">
                <Trophy size={16} className="shrink-0 text-amber-500" aria-hidden="true" />
                <p className="truncate text-sm text-[var(--text-primary)]">
                  Ganador de ayer:{' '}
                  <span className="font-bold">{squad.yesterdayWinner.winnerName}</span>{' '}
                  <span className="text-[var(--text-muted)]">
                    ({squad.yesterdayWinner.winnerScore} pts)
                  </span>
                </p>
              </div>
              <span className="shrink-0 text-xs font-bold tabular-nums text-amber-700 dark:text-amber-300">
                +{squad.yesterdayWinner.xpAwarded} XP
              </span>
            </div>
          )}

          <MemberDayTabs
            members={orderedDetailMembers}
            activeUserId={activeMember?.userId ?? ''}
            panelId={DAY_PANEL_ID}
            onSelectMember={setSelectedMemberId}
          />

          {activeMember && (
            <div
              id={DAY_PANEL_ID}
              role="tabpanel"
              aria-labelledby={tabDomId(activeMember.userId)}
              className="space-y-5"
            >
              <MemberMetricStrip member={activeMember} />
              <MemberGoalList member={activeMember} />
            </div>
          )}

          <SquadHistory
            squad={squad}
            selfStreak={selfMember?.streak ?? 0}
            onSelectDate={(date) => void setSelectedDate(date)}
          />
        </>
      )}

      {isInviteOpen && squad && (
        <SquadInviteSheet
          code={squad.inviteCode}
          isOwner={squad.myRole === 'owner'}
          isMutating={isMutating}
          isFull={squad.members.length >= squad.maxMembers}
          onCopy={() => void handleCopyCode(squad.inviteCode)}
          onShare={() => void handleShareCode(squad.inviteCode)}
          onRegenerate={() => void handleRegenerate()}
          onClose={() => setIsInviteOpen(false)}
        />
      )}

      {isScoringOpen && <ScoringHelpSheet onClose={() => setIsScoringOpen(false)} />}

      {isSettingsOpen && squad && selfMember && (
        <SquadSettingsSheet
          member={selfMember}
          isMutating={isMutating}
          confirmLeave={confirmLeave}
          onTogglePrivacy={(key) => void handleTogglePrivacy(key)}
          onRequestLeave={() => setConfirmLeave(true)}
          onCancelLeave={() => setConfirmLeave(false)}
          onConfirmLeave={() => void handleLeave()}
          onClose={closeSettings}
        />
      )}

      {DevTimePanel && (
        <div className="pointer-events-none fixed bottom-20 right-4 z-[60] md:bottom-4">
          <div className="pointer-events-auto">
            <DevTimePanel />
          </div>
        </div>
      )}
    </div>
  );
}
