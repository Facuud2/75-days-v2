'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useDragControls, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ListChecks,
  MessageCircle,
  Mic,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { format } from 'date-fns';
import { usePathname } from 'next/navigation';
import { useUIStore } from '@/store/useUIStore';
import { useChallengeStore } from '@/store/useChallengeStore';
import { useQuestStore } from '@/store/useQuestStore';
import TaskRuleAssistant, {
  type AssistantTarget,
} from '@/components/tasks/TaskRuleAssistant';
import {
  aiService,
  blobToBase64,
  type AiConversationTurn,
} from '@/lib/api/ai';
import { useVoiceRecorder } from '@/hooks/useVoiceRecorder';
import VoiceOrb from '@/components/onboarding/VoiceOrb';
import {
  REDUCED_MOTION_TRANSITION,
  SHEET_ENTER_SPRING,
  SHEET_EXIT_TRANSITION,
  shouldDismissSheet,
} from '@/lib/motion/sheetPhysics';

export type AssistantPath = 'topic' | 'general' | 'tasks';

export interface AssistantStepRailItem {
  number: 1 | 2 | 3;
  label: string;
  active: boolean;
  completed: boolean;
}

export interface AssistantViewModel {
  path: AssistantPath;
  step: 1 | 2 | 3;
  showBackButton: boolean;
  showGeneralComposer: boolean;
  showResetChatButton: boolean;
  subtitle: string;
  rail: AssistantStepRailItem[];
}

export function resolveAssistantViewModel(params: {
  path: AssistantPath;
  hasSelectedTask: boolean;
  messageCount: number;
}): AssistantViewModel {
  const { path, hasSelectedTask, messageCount } = params;

  if (path === 'general') {
    return {
      path,
      step: 2,
      showBackButton: true,
      showGeneralComposer: true,
      showResetChatButton: messageCount > 0,
      subtitle: 'Conversación con tus datos de hoy',
      rail: [
        { number: 1, label: 'Tema', active: false, completed: true },
        { number: 2, label: 'Chat', active: true, completed: false },
      ],
    };
  }

  if (path === 'tasks') {
    const step: 2 | 3 = hasSelectedTask ? 3 : 2;
    return {
      path,
      step,
      showBackButton: true,
      showGeneralComposer: false,
      showResetChatButton: false,
      subtitle: hasSelectedTask
        ? 'Diagnóstico y ajuste de regla'
        : 'Reglas y conteo de tareas',
      rail: [
        { number: 1, label: 'Tema', active: false, completed: true },
        { number: 2, label: 'Tarea', active: step === 2, completed: step === 3 },
        { number: 3, label: 'Ajuste', active: step === 3, completed: false },
      ],
    };
  }

  return {
    path: 'topic',
    step: 1,
    showBackButton: false,
    showGeneralComposer: false,
    showResetChatButton: false,
    subtitle: 'Basado en tus datos de hoy',
    rail: [
      { number: 1, label: 'Tema', active: true, completed: false },
      { number: 2, label: 'Tarea', active: false, completed: false },
      { number: 3, label: 'Ajuste', active: false, completed: false },
    ],
  };
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  suggestedPrompts?: string[];
}

const ROUTE_PILL_LABEL: Record<string, string> = {
  '/dashboard': 'Hoy',
  '/nutrition': 'Nutrición',
  '/fitness': 'Fitness',
  '/calendar': 'Calendario',
  '/squad': 'Duelo',
  '/profile': 'Perfil',
  '/settings': 'Ajustes',
};

function getQuickPromptsForRoute(pathname: string): string[] {
  if (pathname.startsWith('/nutrition')) {
    return [
      '¿Cuánta proteína y calorías me quedan hoy?',
      'Sugerime una cena según mis macros',
      '¿Cómo voy con el agua hoy?',
    ];
  }
  if (pathname.startsWith('/fitness')) {
    return [
      '¿Qué me toca entrenar hoy?',
      'Resumime mis últimos 7 días',
      '¿Llego a la meta diaria de entreno?',
    ];
  }
  if (pathname.startsWith('/dashboard')) {
    return [
      '¿Qué me falta para cerrar el día?',
      '¿Cómo viene mi racha y tareas?',
      '¿Cómo voy de calorías y entreno hoy?',
    ];
  }
  return [
    '¿Qué me falta para cerrar el día?',
    'Resumime mi progreso de hoy',
    '¿Qué me conviene priorizar ahora?',
  ];
}

function formatRecordingTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export default function FloatingAssistantSheet() {
  const pathname = usePathname();
  const reduceMotion = useReducedMotion();
  const dragControls = useDragControls();

  const isOpen = useUIStore((s) => s.isAiAssistantOpen);
  const aiAssistantMode = useUIStore((s) => s.aiAssistantMode);
  const aiTaskRuleTarget = useUIStore((s) => s.aiTaskRuleTarget);
  const setAiAssistantMode = useUIStore((s) => s.setAiAssistantMode);
  const openTaskRuleAssistant = useUIStore((s) => s.openTaskRuleAssistant);
  const closeAiAssistant = useUIStore((s) => s.closeAiAssistant);

  const todayStr = useMemo(() => format(new Date(), 'yyyy-MM-dd'), []);
  const logs = useChallengeStore((s) => s.logs);
  const periodGoals = useChallengeStore((s) => s.periodGoals);
  const quests = useQuestStore((s) => s.quests);

  const activeTasksCount = useMemo(() => {
    const dailyCount = logs[todayStr]?.goals?.length ?? 0;
    const periodCount = periodGoals.length;
    const sidequestCount = quests.reduce(
      (sum, quest) => sum + (quest.currentRun?.tasks?.length ?? 0),
      0
    );
    return dailyCount + periodCount + sidequestCount;
  }, [logs, todayStr, periodGoals, quests]);

  const [activePath, setActivePath] = useState<AssistantPath>('topic');
  const [selectedTaskTarget, setSelectedTaskTarget] =
    useState<AssistantTarget | null>(null);
  const [taskResetSignal, setTaskResetSignal] = useState(0);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const wasOpenRef = useRef(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const {
    status: voiceStatus,
    isSpeaking,
    elapsedSeconds,
    errorMessage: voiceErrorMessage,
    subscribeAudioMetrics,
    startRecording,
    stopRecording,
    cancelRecording,
    resetStatus: resetVoiceStatus,
  } = useVoiceRecorder();

  const isRecordingVoice =
    voiceStatus === 'recording' || voiceStatus === 'requesting-permission';

  const routePill = ROUTE_PILL_LABEL[pathname] ?? 'Reto 75D';
  const emptyPrompts = useMemo(
    () => getQuickPromptsForRoute(pathname),
    [pathname]
  );

  // Sincroniza apertura/cierre y deep-links desde useUIStore.
  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      setActivePath('topic');
      setSelectedTaskTarget(null);
      return;
    }

    if (!wasOpenRef.current) {
      wasOpenRef.current = true;
      if (aiTaskRuleTarget) {
        setActivePath('tasks');
        setSelectedTaskTarget(aiTaskRuleTarget);
      } else if (aiAssistantMode === 'tasks') {
        setActivePath('tasks');
        setSelectedTaskTarget(null);
      } else {
        setActivePath('topic');
        setSelectedTaskTarget(null);
      }
      return;
    }

    if (aiTaskRuleTarget) {
      setActivePath('tasks');
      setSelectedTaskTarget(aiTaskRuleTarget);
    }
  }, [isOpen, aiAssistantMode, aiTaskRuleTarget]);

  const viewModel = useMemo(
    () =>
      resolveAssistantViewModel({
        path: activePath,
        hasSelectedTask: selectedTaskTarget !== null,
        messageCount: messages.length,
      }),
    [activePath, selectedTaskTarget, messages.length]
  );

  // Scroll al final cuando llegan mensajes o aparece el estado "pensando"
  useEffect(() => {
    if (!isOpen || activePath !== 'general') return;
    messagesEndRef.current?.scrollIntoView({
      behavior: reduceMotion ? 'auto' : 'smooth',
    });
  }, [isOpen, activePath, messages, isSending, reduceMotion]);

  // Cierre con Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (isRecordingVoice) {
          cancelRecording();
        } else {
          setAiAssistantMode('coach');
          closeAiAssistant();
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isRecordingVoice, cancelRecording, setAiAssistantMode, closeAiAssistant]);

  // Limpiar abort controller si se desmonta
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const buildHistoryPayload = useCallback((list: ChatMessage[]): AiConversationTurn[] => {
    return list.slice(-12).map((m) => ({
      role: m.role,
      text: m.text,
    }));
  }, []);

  const sendTextMessage = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed || isSending) return;

      setErrorMessage(null);
      resetVoiceStatus();

      const optimisticUserMsg: ChatMessage = {
        id: `user-${Date.now()}`,
        role: 'user',
        text: trimmed,
      };
      const historySnapshot = buildHistoryPayload(messages);

      setMessages((prev) => [...prev, optimisticUserMsg]);
      setInputText('');
      setIsSending(true);

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const res = await aiService.chatAssistant(
          {
            textInput: trimmed,
            history: historySnapshot,
            currentRoute: pathname,
            timezoneOffsetMin: new Date().getTimezoneOffset(),
          },
          controller.signal
        );

        const assistantMsg: ChatMessage = {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          text: res.reply,
          suggestedPrompts: res.suggestedPrompts,
        };
        setMessages((prev) => [...prev, assistantMsg]);
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'No pudimos conectar con el Coach IA. Intentá de nuevo.';
        setErrorMessage(msg);
      } finally {
        setIsSending(false);
      }
    },
    [isSending, messages, buildHistoryPayload, pathname, resetVoiceStatus]
  );

  const handleStartVoice = useCallback(async () => {
    if (isSending || isRecordingVoice) return;
    setErrorMessage(null);
    await startRecording();
  }, [isSending, isRecordingVoice, startRecording]);

  const handleCancelVoice = useCallback(() => {
    cancelRecording();
  }, [cancelRecording]);

  const handleSendVoice = useCallback(async () => {
    if (!isRecordingVoice || isSending) return;
    setErrorMessage(null);

    const result = await stopRecording();
    if (result.kind !== 'success') {
      if (result.kind === 'empty') {
        setErrorMessage('No detectamos audio. Probá hablar más cerca del micrófono.');
      } else if (result.kind === 'error') {
        setErrorMessage('No pudimos procesar el audio grabado.');
      }
      return;
    }

    const historySnapshot = buildHistoryPayload(messages);
    setIsSending(true);

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const audioBase64 = await blobToBase64(result.blob);
      const res = await aiService.chatAssistant(
        {
          audioBase64,
          mimeType: result.mimeType || 'audio/webm',
          history: historySnapshot,
          currentRoute: pathname,
          timezoneOffsetMin: new Date().getTimezoneOffset(),
        },
        controller.signal
      );

      const userMsg: ChatMessage = {
        id: `user-${Date.now()}`,
        role: 'user',
        text: res.userTranscript || 'Mensaje de voz',
      };
      const assistantMsg: ChatMessage = {
        id: `assistant-${Date.now() + 1}`,
        role: 'assistant',
        text: res.reply,
        suggestedPrompts: res.suggestedPrompts,
      };
      setMessages((prev) => [...prev, userMsg, assistantMsg]);
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'No pudimos procesar tu audio con el Coach IA.';
      setErrorMessage(msg);
    } finally {
      setIsSending(false);
      resetVoiceStatus();
    }
  }, [
    isRecordingVoice,
    isSending,
    stopRecording,
    buildHistoryPayload,
    messages,
    pathname,
    resetVoiceStatus,
  ]);

  const handleResetChat = useCallback(() => {
    abortControllerRef.current?.abort();
    if (isRecordingVoice) cancelRecording();
    setMessages([]);
    setErrorMessage(null);
    setIsSending(false);
    resetVoiceStatus();
  }, [isRecordingVoice, cancelRecording, resetVoiceStatus]);

  const handleClose = useCallback(() => {
    if (isRecordingVoice) cancelRecording();
    setAiAssistantMode('coach');
    closeAiAssistant();
  }, [isRecordingVoice, cancelRecording, setAiAssistantMode, closeAiAssistant]);

  const handleChooseTasks = useCallback(() => {
    setAiAssistantMode('tasks');
    setSelectedTaskTarget(null);
    setActivePath('tasks');
  }, [setAiAssistantMode]);

  const handleChooseGeneral = useCallback(() => {
    setAiAssistantMode('coach');
    setActivePath('general');
  }, [setAiAssistantMode]);

  const handleBack = useCallback(() => {
    if (activePath === 'general') {
      if (isRecordingVoice) cancelRecording();
      setActivePath('topic');
      setAiAssistantMode('coach');
      return;
    }
    if (activePath === 'tasks') {
      if (selectedTaskTarget !== null) {
        setSelectedTaskTarget(null);
        openTaskRuleAssistant(null);
        setTaskResetSignal((count) => count + 1);
      } else {
        setActivePath('topic');
        setAiAssistantMode('coach');
      }
    }
  }, [
    activePath,
    isRecordingVoice,
    cancelRecording,
    selectedTaskTarget,
    openTaskRuleAssistant,
    setAiAssistantMode,
  ]);

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendTextMessage(inputText);
    }
  };

  const enterTransition = reduceMotion ? REDUCED_MOTION_TRANSITION : SHEET_ENTER_SPRING;
  const exitTransition = reduceMotion ? REDUCED_MOTION_TRANSITION : SHEET_EXIT_TRANSITION;
  const stepTransition = reduceMotion
    ? { duration: 0.08 }
    : { duration: 0.18, ease: [0.22, 1, 0.36, 1] as const };

  const latestAssistantId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'assistant') return messages[i].id;
    }
    return null;
  }, [messages]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="presentation"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0.1 : 0.16 }}
          onClick={handleClose}
          className="fixed inset-0 z-[85] flex items-end justify-center bg-black/55 backdrop-blur-[2px] lg:pointer-events-none lg:items-end lg:justify-end lg:bg-transparent lg:backdrop-blur-none"
        >
          <motion.section
            role="dialog"
            aria-modal="true"
            aria-label="Coach IA"
            data-testid="floating-ai-sheet"
            onClick={(e) => e.stopPropagation()}
            drag="y"
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 320 }}
            dragElastic={{ top: 0.04, bottom: 0.35 }}
            onDragEnd={(_, info) => {
              if (shouldDismissSheet(info.offset.y, info.velocity.y)) {
                handleClose();
              }
            }}
            initial={
              reduceMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 36, scale: 0.98 }
            }
            animate={
              reduceMotion
                ? { opacity: 1 }
                : { opacity: 1, y: 0, scale: 1 }
            }
            exit={
              reduceMotion
                ? { opacity: 0, transition: exitTransition }
                : { opacity: 0, y: 32, scale: 0.98, transition: exitTransition }
            }
            transition={enterTransition}
            className="pointer-events-auto flex max-h-[82dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-[var(--border-subtle)] bg-[var(--surface-raised)] text-[var(--text-primary)] shadow-[0_-12px_40px_rgba(0,0,0,0.35)] lg:mb-24 lg:mr-6 lg:h-[560px] lg:max-h-[calc(100dvh-7.5rem)] lg:w-[400px] lg:rounded-3xl lg:shadow-[0_16px_48px_rgba(0,0,0,0.32)]"
          >
            {/* Mobile Drag Handle */}
            <div
              onPointerDown={(e) => dragControls.start(e)}
              className="flex cursor-grab items-center justify-center pb-1 pt-2.5 active:cursor-grabbing lg:hidden"
            >
              <span className="h-1 w-10 rounded-full bg-[var(--border-control)]" />
            </div>

            {/* Unified Single-Row Header */}
            <header className="flex items-center justify-between gap-2 border-b border-[var(--divider)] px-4 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--accent-fill)]/35 bg-[var(--surface-inset)]"
                >
                  <Sparkles className="h-4 w-4 text-[var(--accent-text)]" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="truncate text-[15px] font-semibold leading-tight text-[var(--text-primary)]">
                      Coach IA
                    </h2>
                    <span className="inline-flex shrink-0 items-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                      {routePill}
                    </span>
                  </div>
                  <p className="truncate text-[11px] text-[var(--text-muted)]">
                    {viewModel.subtitle}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                {viewModel.showResetChatButton && (
                  <button
                    type="button"
                    onClick={handleResetChat}
                    aria-label="Nueva charla"
                    title="Nueva charla"
                    className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-full px-2.5 text-xs font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-inset)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Nueva</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleClose}
                  aria-label="Cerrar Coach IA"
                  className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-inset)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </header>

            {/* Step Rail */}
            <nav
              aria-label="Pasos del asistente"
              data-testid="assistant-step-rail"
              className="flex min-h-10 items-center justify-between gap-2 border-b border-[var(--divider)] px-4 py-2"
            >
              {viewModel.showBackButton ? (
                <button
                  type="button"
                  onClick={handleBack}
                  data-testid="assistant-back-button"
                  className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-full px-2 text-xs font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-inset)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Volver</span>
                </button>
              ) : (
                <span aria-hidden="true" className="w-1" />
              )}

              <ol
                className={`flex items-center gap-2 ${
                  viewModel.showBackButton ? 'justify-end' : 'mx-auto justify-center'
                }`}
              >
                {viewModel.rail.map((item, idx) => (
                  <li key={item.label} className="inline-flex items-center gap-2">
                    {idx > 0 && (
                      <span
                        aria-hidden="true"
                        className="h-px w-4 bg-[var(--divider)]"
                      />
                    )}
                    <span
                      aria-current={item.active ? 'step' : undefined}
                      className={`inline-flex items-center gap-1.5 text-[11px] tabular-nums transition-colors ${
                        item.active
                          ? 'font-semibold text-[var(--text-primary)]'
                          : item.completed
                            ? 'font-medium text-[var(--text-muted)]'
                            : 'font-medium text-[var(--text-muted)] opacity-55'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`h-1.5 w-1.5 rounded-full ${
                          item.active
                            ? 'bg-[var(--accent-fill)]'
                            : item.completed
                              ? 'bg-[var(--accent-text)]/60'
                              : 'bg-[var(--border-control)]'
                        }`}
                      />
                      <span>
                        {item.number} {item.label}
                      </span>
                    </span>
                  </li>
                ))}
              </ol>

              {!viewModel.showBackButton && <span aria-hidden="true" className="w-1" />}
            </nav>

            {/* Scene Body */}
            <AnimatePresence mode="wait" initial={false}>
              {activePath === 'topic' && (
                <motion.div
                  key="step-topic"
                  data-testid="assistant-step-topic"
                  initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                  transition={stepTransition}
                  className="flex flex-1 flex-col items-center justify-center px-6 py-8 text-center"
                >
                  <span
                    aria-hidden="true"
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-[var(--accent-text)]/30 bg-[var(--accent-fill)]/12 text-[var(--accent-text)]"
                  >
                    <Sparkles className="h-5 w-5" />
                  </span>

                  <h3 className="mt-5 text-[18px] font-semibold leading-[1.3] tracking-[-0.015em] text-[var(--text-primary)]">
                    ¿Sobre qué querés hablar?
                  </h3>
                  <p className="mt-1.5 max-w-[260px] text-[13px] leading-relaxed text-[var(--text-muted)]">
                    Elegí un camino para seguir paso a paso en este mismo lugar.
                  </p>

                  <div className="mt-6 flex w-full flex-col items-center gap-3">
                    <button
                      type="button"
                      onClick={handleChooseTasks}
                      data-testid="assistant-pill-tasks"
                      className="inline-flex min-h-12 min-w-[248px] max-w-full cursor-pointer items-center justify-center gap-2.5 rounded-full border border-[var(--accent-fill)]/50 bg-[var(--surface-inset)] px-5 py-3 text-[13.5px] font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent-fill)] hover:bg-[var(--surface-card)] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                    >
                      <ListChecks
                        className="h-4 w-4 shrink-0 text-[var(--accent-text)]"
                        aria-hidden="true"
                      />
                      <span>Consultar sobre tareas</span>
                      {activeTasksCount > 0 && (
                        <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-[var(--accent-fill)]/15 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--accent-text)]">
                          {activeTasksCount}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleChooseGeneral}
                      data-testid="assistant-pill-general"
                      className="inline-flex min-h-12 min-w-[248px] max-w-full cursor-pointer items-center justify-center gap-2.5 rounded-full border border-[var(--border-control)] bg-[var(--surface-inset)] px-5 py-3 text-[13.5px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-fill)] hover:bg-[var(--surface-card)] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                    >
                      <MessageCircle
                        className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
                        aria-hidden="true"
                      />
                      <span>Consultas generales</span>
                    </button>
                  </div>
                </motion.div>
              )}

              {activePath === 'tasks' && (
                <motion.div
                  key="step-tasks"
                  initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                  transition={stepTransition}
                  className="flex min-h-0 flex-1 flex-col"
                >
                  <TaskRuleAssistant
                    embedded
                    open={isOpen}
                    initialTarget={aiTaskRuleTarget}
                    onTargetChange={setSelectedTaskTarget}
                    resetSignal={taskResetSignal}
                    onClose={handleClose}
                  />
                </motion.div>
              )}

              {activePath === 'general' && (
                <motion.div
                  key="step-general"
                  data-testid="assistant-step-general"
                  initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                  transition={stepTransition}
                  className="flex min-h-0 flex-1 flex-col"
                >
                  {/* Messages */}
                  <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3.5">
                    {messages.length === 0 ? (
                      <div className="flex min-h-full flex-col justify-center gap-5 py-2">
                        <div className="text-center">
                          <p className="text-[15px] font-semibold text-[var(--text-primary)]">
                            Preguntame lo que necesites
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                            Veo tu avance del reto, comidas, macros, agua y entrenamientos. Escribime o mandame un audio.
                          </p>
                        </div>

                        <div className="flex flex-col gap-2">
                          {emptyPrompts.map((prompt) => (
                            <button
                              key={prompt}
                              type="button"
                              onClick={() => void sendTextMessage(prompt)}
                              disabled={isSending}
                              className="min-h-11 w-full cursor-pointer rounded-full border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-4 py-2.5 text-left text-[13px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-fill)] hover:bg-[var(--surface-card)] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                            >
                              {prompt}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <>
                        {messages.map((msg) => {
                          const isUser = msg.role === 'user';
                          const showSuggested =
                            !isUser &&
                            msg.id === latestAssistantId &&
                            !isSending &&
                            msg.suggestedPrompts &&
                            msg.suggestedPrompts.length > 0;

                          return (
                            <div key={msg.id} className="space-y-2">
                              <div
                                className={`flex ${
                                  isUser ? 'justify-end' : 'justify-start'
                                }`}
                              >
                                <div
                                  className={`max-w-[86%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-relaxed ${
                                    isUser
                                      ? 'rounded-br-md bg-[var(--accent-fill)] text-[var(--on-accent)]'
                                      : 'rounded-bl-md border border-[var(--border-subtle)] bg-[var(--surface-inset)] text-[var(--text-primary)]'
                                  }`}
                                >
                                  {msg.text}
                                </div>
                              </div>

                              {showSuggested && (
                                <div className="flex flex-wrap gap-1.5 pl-1">
                                  {msg.suggestedPrompts!.map((chip) => (
                                    <button
                                      key={chip}
                                      type="button"
                                      onClick={() => void sendTextMessage(chip)}
                                      className="min-h-9 cursor-pointer rounded-full border border-[var(--border-control)] bg-[var(--surface-raised)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-fill)] hover:text-[var(--accent-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                                    >
                                      {chip}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}

                        {isSending && (
                          <div className="flex justify-start">
                            <div className="inline-flex items-center gap-1.5 rounded-2xl rounded-bl-md border border-[var(--border-subtle)] bg-[var(--surface-inset)] px-3.5 py-2.5 text-xs text-[var(--text-muted)]">
                              <Sparkles
                                className="h-3.5 w-3.5 animate-pulse text-[var(--accent-text)]"
                                aria-hidden="true"
                              />
                              <span>Analizando tu día…</span>
                            </div>
                          </div>
                        )}
                      </>
                    )}

                    {(errorMessage || voiceErrorMessage) && (
                      <div
                        role="alert"
                        className="flex items-start gap-2 rounded-2xl border border-[var(--status-danger)]/35 bg-[var(--status-danger)]/10 px-3 py-2.5 text-xs text-[var(--status-danger)]"
                      >
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="flex-1">{errorMessage || voiceErrorMessage}</span>
                      </div>
                    )}

                    <div ref={messagesEndRef} />
                  </div>

                  {/* General Chat Composer — ONLY rendered in Consultas generales */}
                  {viewModel.showGeneralComposer && (
                    <footer
                      data-testid="assistant-general-composer"
                      className="border-t border-[var(--divider)] bg-[var(--surface-raised)] px-3 py-2.5 pb-[calc(0.65rem+env(safe-area-inset-bottom,0px))]"
                    >
                      {isRecordingVoice ? (
                        <div className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--accent-fill)]/40 bg-[var(--surface-inset)] px-2.5 py-1.5">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <VoiceOrb
                              size="sm"
                              isRecording
                              isSpeaking={isSpeaking}
                              subscribeAudioMetrics={subscribeAudioMetrics}
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[var(--text-primary)]">
                                {voiceStatus === 'requesting-permission'
                                  ? 'Activando micrófono…'
                                  : isSpeaking
                                    ? 'Escuchando…'
                                    : 'Grabando audio'}
                              </p>
                              <p className="text-[11px] tabular-nums text-[var(--text-muted)]">
                                {formatRecordingTimer(elapsedSeconds)}
                              </p>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={handleCancelVoice}
                              aria-label="Cancelar grabación"
                              className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[var(--border-control)] bg-[var(--surface-raised)] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                            >
                              <X className="h-4 w-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleSendVoice()}
                              disabled={voiceStatus === 'requesting-permission'}
                              aria-label="Enviar audio"
                              className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-[var(--accent-fill)] text-[var(--on-accent)] transition-transform active:scale-95 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                            >
                              <Check className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-end gap-2">
                          <button
                            type="button"
                            onClick={() => void handleStartVoice()}
                            disabled={isSending}
                            aria-label="Grabar pregunta por voz"
                            className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--border-control)] bg-[var(--surface-inset)] text-[var(--text-primary)] transition-colors hover:border-[var(--accent-fill)] hover:text-[var(--accent-text)] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                          >
                            <Mic className="h-4 w-4" aria-hidden="true" />
                          </button>

                          <textarea
                            ref={textareaRef}
                            rows={1}
                            value={inputText}
                            onChange={(e) => setInputText(e.target.value)}
                            onKeyDown={handleTextareaKeyDown}
                            placeholder="Preguntame sobre tu día…"
                            aria-label="Mensaje para el Coach IA"
                            disabled={isSending}
                            className="max-h-24 min-h-11 flex-1 resize-none rounded-2xl border border-[var(--border-control)] bg-[var(--surface-inset)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-fill)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-fill)] disabled:opacity-60"
                          />

                          <button
                            type="button"
                            onClick={() => void sendTextMessage(inputText)}
                            disabled={isSending || !inputText.trim()}
                            aria-label="Enviar mensaje"
                            className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--accent-fill)] text-[var(--on-accent)] transition-transform active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                          >
                            <Send className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </footer>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
