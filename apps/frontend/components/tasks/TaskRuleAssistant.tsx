'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  Bot,
  Check,
  ChevronLeft,
  Info,
  Loader2,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { format } from 'date-fns';
import {
  aiService,
  type AiConversationTurn,
  type AiTaskAssistantResponse,
  type TaskAssistantContributingRecord,
} from '@/lib/api/ai';
import { questService } from '@/lib/api/quests';
import type { Goal, PeriodGoalProgress } from '@/store/useChallengeStore';
import { useChallengeStore } from '@/store/useChallengeStore';
import { useQuestStore } from '@/store/useQuestStore';
import {
  buildUpdatedGoalTemplates,
  dailyGoalToContextTarget,
  periodGoalToContextTarget,
} from './taskTemplates';

export type AssistantTarget =
  | { scope: 'daily'; id: string; title: string; subtitle: string }
  | { scope: 'period'; id: string; title: string; subtitle: string }
  | {
      scope: 'sidequest';
      id: string;
      questId: string;
      title: string;
      subtitle: string;
    };

interface TaskRuleAssistantProps {
  open: boolean;
  onClose: () => void;
  /** Tarea con la que abrir el asistente (por ejemplo, desde el menú contextual). */
  initialTarget?: AssistantTarget | null;
  /** Si es true, renderiza solo el cuerpo inline sin portal, backdrop ni chrome externo. */
  embedded?: boolean;
  /** Notifica al contenedor cuando cambia la tarea activa (Paso 2 vs Paso 3). */
  onTargetChange?: (target: AssistantTarget | null) => void;
  /** Incrementar para volver desde Paso 3 (Ajuste) a Paso 2 (Tarea) desde un riel externo. */
  resetSignal?: number;
}

const RECORD_KIND_LABELS: Record<TaskAssistantContributingRecord['kind'], string> = {
  workout: 'Entrenamiento',
  meal: 'Comida',
  meal_item: 'Alimento',
  steps: 'Pasos',
  weight: 'Peso',
};

const SCOPE_BADGE_LABELS: Record<AssistantTarget['scope'], string> = {
  daily: 'Diaria',
  period: 'Período',
  sidequest: 'Sidequest',
};

function formatRecordAmount(record: TaskAssistantContributingRecord): string {
  if (typeof record.amount !== 'number') return '';
  const rounded =
    Math.abs(record.amount) >= 100
      ? Math.round(record.amount)
      : Math.round(record.amount * 10) / 10;
  return `${rounded}${record.unit ? ` ${record.unit}` : ''}`;
}

export default function TaskRuleAssistant({
  open,
  onClose,
  initialTarget = null,
  embedded = false,
  onTargetChange,
  resetSignal = 0,
}: TaskRuleAssistantProps) {
  const todayStr = useMemo(() => format(new Date(), 'yyyy-MM-dd'), []);
  const logs = useChallengeStore((s) => s.logs);
  const periodGoals = useChallengeStore((s) => s.periodGoals);
  const customGoalsTemplate = useChallengeStore((s) => s.customGoalsTemplate);
  const difficulty = useChallengeStore((s) => s.difficulty);
  const updateCustomGoals = useChallengeStore((s) => s.updateCustomGoals);
  const quests = useQuestStore((s) => s.quests);
  const fetchQuests = useQuestStore((s) => s.fetchQuests);

  const [target, setTarget] = useState<AssistantTarget | null>(initialTarget);
  const [result, setResult] = useState<AiTaskAssistantResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [message, setMessage] = useState('');
  const [history, setHistory] = useState<AiConversationTurn[]>([]);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const autoAskedRef = useRef<string | null>(null);
  const lastResetSignalRef = useRef(resetSignal);
  const reduceMotion = useReducedMotion();

  const dailyGoals = useMemo(() => logs[todayStr]?.goals ?? [], [logs, todayStr]);
  const isCommonPlan = difficulty !== 'Custom';

  const targets = useMemo<AssistantTarget[]>(() => {
    const list: AssistantTarget[] = [];
    for (const goal of dailyGoals) {
      list.push({
        scope: 'daily',
        id: goal.id,
        title: goal.title,
        subtitle: 'Tarea diaria',
      });
    }
    for (const periodGoal of periodGoals) {
      list.push({
        scope: 'period',
        id: periodGoal.id,
        title: periodGoal.title,
        subtitle:
          periodGoal.cadence === 'weekly'
            ? `Semana ${periodGoal.periodNumber}`
            : `Mes ${periodGoal.periodNumber}`,
      });
    }
    for (const quest of quests) {
      for (const task of quest.currentRun?.tasks ?? []) {
        list.push({
          scope: 'sidequest',
          id: task.id,
          questId: quest.id,
          title: task.title,
          subtitle: quest.title,
        });
      }
    }
    return list;
  }, [dailyGoals, periodGoals, quests]);

  const reset = useCallback(() => {
    setTarget(null);
    setResult(null);
    setMessage('');
    setHistory([]);
    setIsLoading(false);
    setIsApplying(false);
    autoAskedRef.current = null;
    onTargetChange?.(null);
  }, [onTargetChange]);

  const handleClose = useCallback(() => {
    reset();
    onClose();
  }, [reset, onClose]);

  useEffect(() => {
    if (resetSignal !== lastResetSignalRef.current) {
      lastResetSignalRef.current = resetSignal;
      reset();
    }
  }, [resetSignal, reset]);

  useEffect(() => {
    if (!open || embedded) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, embedded, handleClose]);

  const ask = useCallback(
    async (
      nextTarget: AssistantTarget,
      text?: string,
      historyOverride?: AiConversationTurn[]
    ) => {
      const effectiveHistory = historyOverride ?? history;
      setTarget(nextTarget);
      onTargetChange?.(nextTarget);
      setIsLoading(true);
      try {
        const response = await aiService.assistTaskRule({
          scope: nextTarget.scope,
          goalId: nextTarget.id,
          ...(nextTarget.scope === 'sidequest' ? { questId: nextTarget.questId } : {}),
          ...(text?.trim() ? { message: text.trim() } : {}),
          ...(effectiveHistory.length > 0 ? { history: effectiveHistory } : {}),
          timezoneOffset: new Date().getTimezoneOffset(),
        });
        setResult(response);
        if (text?.trim()) {
          setHistory((prev) =>
            [
              ...prev,
              { role: 'user' as const, text: text.trim() },
              { role: 'assistant' as const, text: response.assistantMessage },
            ].slice(-10)
          );
        }
      } catch (error: unknown) {
        const errMsg =
          error instanceof Error && error.message
            ? error.message
            : 'No pudimos analizar la regla. Intentá de nuevo.';
        toast.error(errMsg);
      } finally {
        setIsLoading(false);
      }
    },
    [history, onTargetChange]
  );

  // Al abrirse desde una tarea puntual, dispara el diagnóstico una sola vez.
  useEffect(() => {
    if (!open || !initialTarget) return;
    const key = `${initialTarget.scope}:${'questId' in initialTarget ? initialTarget.questId : ''}:${initialTarget.id}`;
    if (autoAskedRef.current === key) return;
    autoAskedRef.current = key;
    void ask(initialTarget, undefined, []);
    // `ask` cambia con el historial; el guard evita repeticiones.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialTarget]);

  const selectTarget = useCallback(
    (nextTarget: AssistantTarget) => {
      setTarget(nextTarget);
      setResult(null);
      setMessage('');
      setHistory([]);
      onTargetChange?.(nextTarget);
      void ask(nextTarget, undefined, []);
    },
    [ask, onTargetChange]
  );

  const sendMessage = useCallback(async () => {
    if (!target || !message.trim() || isLoading) return;
    const text = message;
    setMessage('');
    await ask(target, text);
  }, [target, message, isLoading, ask]);

  const applyProposal = useCallback(async () => {
    if (!target || !result?.proposal) return;
    const proposal = result.proposal;
    setIsApplying(true);
    try {
      if (target.scope === 'sidequest') {
        await questService.updateTaskRule(
          target.questId,
          target.id,
          {
            measurementType: proposal.measurementType,
            cadence: proposal.cadence,
            targetValue: proposal.targetValue,
            targetUnit: proposal.targetUnit,
            binding: proposal.binding,
          },
          new Date().getTimezoneOffset()
        );
        await fetchQuests();
      } else {
        const goal = dailyGoals.find((item) => item.id === target.id);
        const periodGoal = periodGoals.find((item) => item.id === target.id);
        const contextTask =
          target.scope === 'daily' && goal
            ? dailyGoalToContextTarget(goal as Goal)
            : target.scope === 'period' && periodGoal
              ? periodGoalToContextTarget(periodGoal as PeriodGoalProgress)
              : null;
        if (!contextTask) {
          throw new Error('No encontramos la tarea seleccionada.');
        }
        const nextMeasurementType =
          proposal.measurementType ??
          (contextTask.measurementType === 'boolean'
            ? 'boolean'
            : contextTask.measurementType);
        const updatedTemplates = buildUpdatedGoalTemplates({
          currentTemplates: customGoalsTemplate,
          fallbackDailyGoals: dailyGoals,
          fallbackPeriodGoals: periodGoals,
          target: contextTask,
          mode: 'edit',
          patch: {
            title: contextTask.title,
            description: contextTask.description ?? '',
            icon: contextTask.icon ?? 'target',
            cadence:
              (proposal.cadence as typeof contextTask.cadence) ?? contextTask.cadence,
            measurementType: nextMeasurementType,
            targetValue: proposal.targetValue ?? contextTask.targetValue,
            targetUnit:
              proposal.targetUnit !== undefined
                ? proposal.targetUnit
                : contextTask.targetUnit ?? null,
            binding: proposal.binding,
          },
        });
        if (updatedTemplates.length === 0) {
          throw new Error('No se pudo construir la actualización del plan.');
        }
        await updateCustomGoals(updatedTemplates);
      }

      const willConvert =
        Boolean(result.willConvertToCustom) ||
        (isCommonPlan && target.scope !== 'sidequest');
      toast.success(
        willConvert
          ? 'Plan convertido a Custom y regla actualizada. Tu racha y días anteriores se mantienen.'
          : 'Regla actualizada. Los días anteriores no se modificaron.'
      );
      handleClose();
    } catch (error: unknown) {
      const errMsg =
        error instanceof Error && error.message
          ? error.message
          : 'No se pudo aplicar la regla.';
      toast.error(errMsg);
    } finally {
      setIsApplying(false);
    }
  }, [
    target,
    result,
    isCommonPlan,
    dailyGoals,
    periodGoals,
    customGoalsTemplate,
    updateCustomGoals,
    fetchQuests,
    handleClose,
  ]);

  const bodyContent = (
    <div className="flex-1 overflow-y-auto px-4 py-4">
      {!target && (
        <div className="flex min-h-full flex-col justify-center space-y-4">
          <div className="text-center">
            <h3 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
              ¿Qué tarea querés revisar?
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
              Tocá una tarea para ver qué registros suman y ajustar su regla.
            </p>
          </div>

          {targets.length === 0 ? (
            <p className="py-6 text-center text-sm text-[var(--text-muted)]">
              Todavía no hay tareas activas para revisar.
            </p>
          ) : (
            <ul className="space-y-2" aria-label="Tareas activas">
              {targets.map((item) => (
                <li
                  key={`${item.scope}:${'questId' in item ? item.questId : ''}:${item.id}`}
                >
                  <button
                    type="button"
                    onClick={() => selectTarget(item)}
                    className="flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-4 py-2.5 text-left transition-colors hover:border-[var(--accent-fill)] hover:bg-[var(--surface-card)] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-medium text-[var(--text-primary)]">
                        {item.title}
                      </span>
                      {item.scope !== 'daily' && (
                        <span className="block truncate text-[11px] text-[var(--text-muted)]">
                          {item.subtitle}
                        </span>
                      )}
                    </span>
                    <span className="inline-flex shrink-0 items-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                      {SCOPE_BADGE_LABELS[item.scope]}
                    </span>
                    <ArrowRight
                      size={15}
                      aria-hidden="true"
                      className="shrink-0 text-[var(--text-muted)]"
                    />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {isCommonPlan && targets.length > 0 && (
            <p className="flex items-start gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3 py-2.5 text-xs leading-relaxed text-[var(--text-muted)]">
              <Info size={14} aria-hidden="true" className="mt-0.5 shrink-0" />
              <span>
                Si modificás una tarea del plan {difficulty}, pasará a{' '}
                <strong className="font-semibold text-[var(--text-primary)]">
                  Custom
                </strong>{' '}
                manteniendo tu racha y progreso.
              </span>
            </p>
          )}
        </div>
      )}

      {target && (
        <div className="space-y-3.5">
          {isLoading && !result && (
            <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3.5 py-3 text-sm text-[var(--text-muted)]">
              <Loader2
                size={16}
                aria-hidden="true"
                className="shrink-0 animate-spin text-[var(--accent-text)]"
              />
              <span>Revisando la regla y los registros del período…</span>
            </div>
          )}

          {result && (
            <>
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3.5 py-3">
                <p className="text-xs font-semibold text-[var(--text-muted)]">
                  Regla actual
                </p>
                <p className="mt-1 text-sm font-medium text-[var(--text-primary)]">
                  {result.currentBindingSummary}
                </p>
                <p className="mt-1 text-xs tabular-nums text-[var(--text-muted)]">
                  Progreso actual: {result.task.currentValue} / {result.task.target}
                  {result.task.targetUnit ? ` ${result.task.targetUnit}` : ''}
                </p>
                {(result.willConvertToCustom ||
                  (isCommonPlan && target.scope !== 'sidequest')) && (
                  <p className="mt-2 flex items-start gap-1.5 text-xs text-[var(--status-warning)]">
                    <Info size={13} aria-hidden="true" className="mt-0.5 shrink-0" />
                    <span>
                      Plan {result.planDifficulty ?? difficulty}: si aplicás un cambio,
                      pasará a Custom manteniendo tu racha y progreso actual.
                    </span>
                  </p>
                )}
              </div>

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3.5 py-3">
                <p className="text-xs font-semibold text-[var(--text-muted)]">
                  Diagnóstico
                </p>
                <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-[var(--text-primary)]">
                  {result.assistantMessage}
                </p>
                {result.question && (
                  <p className="mt-2.5 rounded-xl bg-[var(--surface-inset)] px-3 py-2 text-sm text-[var(--text-primary)]">
                    {result.question}
                  </p>
                )}
              </div>

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3.5 py-3">
                <p className="text-xs font-semibold tabular-nums text-[var(--text-muted)]">
                  {target.scope === 'daily'
                    ? `Registros que contribuyen hoy (${result.records.length})`
                    : `Registros del período (${result.records.length})`}
                </p>
                {result.records.length === 0 ? (
                  <p className="mt-1.5 text-sm text-[var(--text-muted)]">
                    No hay registros para el período actual.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {result.records.map((record, index) => (
                      <li
                        key={`${record.kind}-${record.label}-${index}`}
                        className="flex items-start justify-between gap-3 text-sm"
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-[var(--text-primary)]">
                            {record.label}
                          </span>
                          <span className="block text-xs text-[var(--text-muted)]">
                            {RECORD_KIND_LABELS[record.kind]}
                            {target.scope !== 'daily' && record.date
                              ? ` · ${record.date}`
                              : ''}
                            {record.meta ? ` · ${record.meta}` : ''}
                          </span>
                        </span>
                        <span className="shrink-0 text-xs font-medium tabular-nums text-[var(--text-muted)]">
                          {formatRecordAmount(record)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {result.proposal && !result.locked && (
                <div className="rounded-2xl border border-[var(--accent-fill)]/45 bg-[var(--accent-fill)]/10 px-3.5 py-3">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-text)]">
                    <Sparkles size={13} aria-hidden="true" />
                    Cambio propuesto
                  </p>
                  <p className="mt-1 text-sm font-medium text-[var(--text-primary)]">
                    {result.proposal.bindingSummary}
                  </p>
                  {(result.willConvertToCustom ||
                    (isCommonPlan && target.scope !== 'sidequest')) && (
                    <p className="mt-2 rounded-xl border border-[var(--status-warning)]/35 bg-[var(--status-warning)]/10 px-2.5 py-2 text-xs text-[var(--status-warning)]">
                      Tu plan actual es{' '}
                      <strong>{result.planDifficulty ?? difficulty}</strong>. Al aplicar
                      este cambio pasará a <strong>Custom</strong>, manteniendo tu racha
                      y progreso actual.
                    </p>
                  )}
                  <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                    Se aplica a la plantilla y al período actual. No se reescriben días
                    cerrados, rachas ni XP.
                  </p>
                  <button
                    type="button"
                    onClick={applyProposal}
                    disabled={isApplying}
                    className="mt-3 flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[var(--accent-fill)] px-4 py-2.5 text-sm font-semibold text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-fill-hover)] active:scale-[0.99] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                  >
                    {isApplying ? (
                      <Loader2 size={16} aria-hidden="true" className="animate-spin" />
                    ) : (
                      <Check size={16} aria-hidden="true" />
                    )}
                    {isApplying
                      ? 'Aplicando…'
                      : result.willConvertToCustom ||
                          (isCommonPlan && target.scope !== 'sidequest')
                        ? 'Pasar a Custom y aplicar'
                        : 'Confirmar cambio'}
                  </button>
                </div>
              )}
            </>
          )}

          {!result && !isLoading && (
            <button
              type="button"
              onClick={() => void ask(target, undefined, [])}
              className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-[var(--border-control)] bg-[var(--surface-inset)] px-4 py-2.5 text-sm font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-fill)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <Sparkles size={15} aria-hidden="true" className="text-[var(--accent-text)]" />
              Analizar esta tarea
            </button>
          )}
        </div>
      )}
    </div>
  );

  const footerContent = target ? (
    <footer
      data-testid="task-rule-followup-footer"
      className="border-t border-[var(--divider)] bg-[var(--surface-raised)] px-3 py-2.5 pb-[calc(0.65rem+env(safe-area-inset-bottom,0px))]"
    >
      <div className="flex items-center gap-2">
        <input
          ref={inputRef}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault();
              void sendMessage();
            }
          }}
          placeholder={
            result?.locked
              ? 'Preguntá por qué se cuenta así…'
              : 'Ej: debería ser máximo 2 comidas, no 3'
          }
          aria-label="Aclaración o ajuste para esta tarea"
          disabled={isLoading}
          className="min-h-11 min-w-0 flex-1 rounded-2xl border border-[var(--border-control)] bg-[var(--surface-inset)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-fill)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-fill)] disabled:opacity-60"
        />
        <button
          type="button"
          onClick={() => void sendMessage()}
          disabled={!message.trim() || isLoading}
          aria-label="Enviar mensaje al asistente"
          className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--accent-fill)] text-[var(--on-accent)] transition-transform active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          {isLoading ? (
            <Loader2 size={17} aria-hidden="true" className="animate-spin" />
          ) : (
            <Send size={17} aria-hidden="true" />
          )}
        </button>
      </div>
    </footer>
  ) : null;

  if (embedded) {
    if (!open) return null;
    return (
      <div
        className="flex min-h-0 flex-1 flex-col"
        data-testid="task-rule-assistant-embedded"
      >
        {target && (
          <div className="flex items-center justify-between gap-2 border-b border-[var(--divider)] px-4 py-2">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                {target.title}
              </p>
              <p className="truncate text-xs text-[var(--text-muted)]">
                {target.subtitle}
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
              {SCOPE_BADGE_LABELS[target.scope]}
            </span>
          </div>
        )}
        {bodyContent}
        {footerContent}
      </div>
    );
  }

  const sheet = (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-black/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={handleClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Asistente de reglas de tareas"
            className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-[var(--border-subtle)] bg-[var(--surface-raised)] text-[var(--text-primary)] shadow-2xl sm:rounded-3xl"
            initial={reduceMotion ? false : { y: 40, opacity: 0.6 }}
            animate={{ y: 0, opacity: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { y: 40, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 34 }}
            onClick={(event) => event.stopPropagation()}
          >
            <header className="flex items-center gap-3 border-b border-[var(--divider)] px-4 py-3">
              {target ? (
                <button
                  type="button"
                  onClick={reset}
                  aria-label="Volver a la lista de tareas"
                  className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-inset)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                >
                  <ChevronLeft size={20} />
                </button>
              ) : (
                <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--accent-fill)]/35 bg-[var(--surface-inset)] text-[var(--accent-text)]">
                  <Bot size={19} aria-hidden="true" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                  {target ? target.title : 'Asistente de reglas'}
                </p>
                <p className="truncate text-xs text-[var(--text-muted)]">
                  {target
                    ? target.subtitle
                    : 'Explicá cómo se cuenta una tarea o corregí su regla'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Cerrar asistente"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-inset)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <X size={20} />
              </button>
            </header>
            {bodyContent}
            {footerContent}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return createPortal(sheet, document.body);
}
