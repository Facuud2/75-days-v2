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
}

const RECORD_KIND_LABELS: Record<TaskAssistantContributingRecord['kind'], string> = {
  workout: 'Entrenamiento',
  meal: 'Comida',
  meal_item: 'Alimento',
  steps: 'Pasos',
  weight: 'Peso',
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
}: TaskRuleAssistantProps) {
  const todayStr = useMemo(() => format(new Date(), 'yyyy-MM-dd'), []);
  const logs = useChallengeStore((s) => s.logs);
  const periodGoals = useChallengeStore((s) => s.periodGoals);
  const customGoalsTemplate = useChallengeStore((s) => s.customGoalsTemplate);
  const difficulty = useChallengeStore((s) => s.difficulty);
  const updateCustomGoals = useChallengeStore((s) => s.updateCustomGoals);
  const quests = useQuestStore((s) => s.quests);
  const fetchQuests = useQuestStore((s) => s.fetchQuests);

  const [target, setTarget] = useState<AssistantTarget | null>(null);
  const [result, setResult] = useState<AiTaskAssistantResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [message, setMessage] = useState('');
  const [history, setHistory] = useState<AiConversationTurn[]>([]);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const autoAskedRef = useRef<string | null>(null);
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
  }, []);

  const handleClose = useCallback(() => {
    reset();
    onClose();
  }, [reset, onClose]);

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
      } catch (error: any) {
        toast.error(
          error?.message ?? 'No pudimos analizar la regla. Intentá de nuevo.'
        );
      } finally {
        setIsLoading(false);
      }
    },
    [history]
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
      void ask(nextTarget, undefined, []);
    },
    [ask]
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
            cadence: (proposal.cadence as typeof contextTask.cadence) ?? contextTask.cadence,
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
    } catch (error: any) {
      toast.error(error?.message ?? 'No se pudo aplicar la regla.');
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
                <div className="space-y-4">
                  <div className="flex items-start gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-3 py-3 text-xs text-[var(--text-secondary)]">
                    <Info size={16} className="mt-0.5 shrink-0" />
                    <p>
                      Elegí una tarea para revisar qué registros contribuyen a su
                      conteo y ajustar su regla con confirmación. Si modificás una
                      tarea de un plan común ({difficulty}), tu plan pasará a ser{' '}
                      <strong>Custom</strong> manteniendo tu racha y progreso.
                    </p>
                  </div>

                  {targets.length === 0 ? (
                    <p className="py-8 text-center text-sm text-[var(--text-secondary)]">
                      Todavía no hay tareas disponibles para analizar.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {targets.map((item) => {
                        return (
                          <li key={`${item.scope}:${'questId' in item ? item.questId : ''}:${item.id}`}>
                            <button
                              type="button"
                              onClick={() => selectTarget(item)}
                              className="flex w-full items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-3 text-left transition active:scale-[0.99] hover:border-[var(--accent)]"
                            >
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-sunken)] text-[var(--text-secondary)]">
                                <Sparkles size={16} />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium">
                                  {item.title}
                                </span>
                                <span className="block truncate text-xs text-[var(--text-secondary)]">
                                  {item.subtitle}
                                </span>
                              </span>
                              <ArrowRight size={16} className="shrink-0 opacity-50" />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}

              {target && (
                <div className="space-y-4">
                  {isLoading && !result && (
                    <div className="flex items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-3 py-3 text-sm text-[var(--text-secondary)]">
                      <Loader2 size={16} className="animate-spin" />
                      Revisando la regla y los registros del período…
                    </div>
                  )}

                  {result && (
                    <>
                      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-3">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                          Regla actual
                        </p>
                        <p className="mt-1 text-sm font-medium">
                          {result.currentBindingSummary}
                        </p>
                        <p className="mt-1 text-xs text-[var(--text-secondary)]">
                          Progreso actual: {result.task.currentValue} /{' '}
                          {result.task.target}
                          {result.task.targetUnit ? ` ${result.task.targetUnit}` : ''}
                        </p>
                        {(result.willConvertToCustom ||
                          (isCommonPlan && target.scope !== 'sidequest')) && (
                          <p className="mt-2 flex items-start gap-1.5 text-xs text-amber-500">
                            <Info size={13} className="mt-0.5 shrink-0" />
                            Plan {result.planDifficulty ?? difficulty}: si aplicás un
                            cambio, pasará a ser un plan Custom manteniendo tu racha y
                            progreso actual.
                          </p>
                        )}
                      </div>

                      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-3">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                          Diagnóstico
                        </p>
                        <p className="mt-1 whitespace-pre-line text-sm leading-relaxed">
                          {result.assistantMessage}
                        </p>
                        {result.question && (
                          <p className="mt-2 rounded-xl bg-[var(--surface-sunken)] px-3 py-2 text-sm">
                            {result.question}
                          </p>
                        )}
                      </div>

                      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-3">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                          {target.scope === 'daily'
                            ? `Registros que contribuyen hoy (${result.records.length})`
                            : `Registros del período (${result.records.length})`}
                        </p>
                        {result.records.length === 0 ? (
                          <p className="mt-1 text-sm text-[var(--text-secondary)]">
                            No hay registros para el período actual.
                          </p>
                        ) : (
                          <ul className="mt-2 space-y-1.5">
                            {result.records.map((record, index) => (
                              <li
                                key={`${record.kind}-${record.label}-${index}`}
                                className="flex items-start justify-between gap-3 text-sm"
                              >
                                <span className="min-w-0">
                                  <span className="block truncate">{record.label}</span>
                                  <span className="block text-xs text-[var(--text-secondary)]">
                                    {RECORD_KIND_LABELS[record.kind]}
                                    {target.scope !== 'daily' && record.date
                                      ? ` · ${record.date}`
                                      : ''}
                                    {record.meta ? ` · ${record.meta}` : ''}
                                  </span>
                                </span>
                                <span className="shrink-0 text-xs font-medium text-[var(--text-secondary)]">
                                  {formatRecordAmount(record)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      {result.proposal && !result.locked && (
                        <div className="rounded-2xl border border-[var(--accent)]/50 bg-[var(--accent-soft)] px-3 py-3">
                          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--accent-strong)]">
                            <Sparkles size={13} />
                            Cambio propuesto
                          </p>
                          <p className="mt-1 text-sm font-medium">
                            {result.proposal.bindingSummary}
                          </p>
                          {(result.willConvertToCustom ||
                            (isCommonPlan && target.scope !== 'sidequest')) && (
                            <p className="mt-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-2.5 py-2 text-xs text-amber-300">
                              Tu plan actual es{' '}
                              <strong>{result.planDifficulty ?? difficulty}</strong>. Al
                              aplicar este cambio pasará a <strong>Custom</strong>,
                              manteniendo tu racha y progreso actual.
                            </p>
                          )}
                          <p className="mt-1 text-xs text-[var(--text-secondary)]">
                            Se aplica a la plantilla y al período actual. No se
                            reescriben días cerrados, rachas ni XP.
                          </p>
                          <button
                            type="button"
                            onClick={applyProposal}
                            disabled={isApplying}
                            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-strong)] px-3 py-2.5 text-sm font-semibold text-white transition active:scale-[0.99] disabled:opacity-60"
                          >
                            {isApplying ? (
                              <Loader2 size={16} className="animate-spin" />
                            ) : (
                              <Check size={16} />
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
                      className="flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] px-3 py-2.5 text-sm font-medium"
                    >
                      <Sparkles size={16} />
                      Analizar esta tarea
                    </button>
                  )}
                </div>
              )}
            </div>
  );

  const footerContent = target ? (
    <footer className="border-t border-[var(--divider)] bg-[var(--surface-raised)] px-3 py-2.5 pb-[calc(0.65rem+env(safe-area-inset-bottom,0px))]">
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
          disabled={isLoading}
          className="min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2.5 text-sm outline-none focus:border-[var(--accent)] disabled:opacity-60"
        />
        <button
          type="button"
          onClick={() => void sendMessage()}
          disabled={!message.trim() || isLoading}
          aria-label="Enviar mensaje al asistente"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-strong)] text-white transition active:scale-95 disabled:opacity-40"
        >
          {isLoading ? (
            <Loader2 size={17} className="animate-spin" />
          ) : (
            <Send size={17} />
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
          <div className="flex items-center gap-2.5 border-b border-[var(--divider)] px-4 py-2.5">
            <button
              type="button"
              onClick={reset}
              aria-label="Volver a la lista de tareas"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] transition hover:bg-[var(--surface-sunken)]"
            >
              <ChevronLeft size={18} />
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{target.title}</p>
              <p className="truncate text-xs text-[var(--text-secondary)]">
                {target.subtitle}
              </p>
            </div>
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
            <header className="flex items-center gap-3 border-b border-[var(--border-subtle)] px-4 py-3">
              {target ? (
                <button
                  type="button"
                  onClick={reset}
                  aria-label="Volver a la lista de tareas"
                  className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] transition hover:bg-[var(--surface-sunken)]"
                >
                  <ChevronLeft size={20} />
                </button>
              ) : (
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-strong)]">
                  <Bot size={19} />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">
                  {target ? target.title : 'Asistente de reglas'}
                </p>
                <p className="truncate text-xs text-[var(--text-secondary)]">
                  {target
                    ? target.subtitle
                    : 'Explicá cómo se cuenta una tarea o corregí su regla'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Cerrar asistente"
                className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] transition hover:bg-[var(--surface-sunken)]"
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
