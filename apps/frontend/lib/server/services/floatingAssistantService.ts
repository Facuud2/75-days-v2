import { z } from 'zod';
import { getGeminiClient, type GeminiClientLike } from './geminiService';
import { withTimeout } from '../utils/validation';
import {
  AI_MAX_OUTPUT_TOKENS,
  AI_SECURITY_GUARDRAIL_PROMPT,
  wrapUntrustedUserBlock,
} from '../utils/aiSecurity';

const GEMINI_TIMEOUT_MS = 28_000;

export interface FloatingAssistantTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface FloatingAssistantUserContext {
  todayDate: string;
  currentRoute?: string;
  challenge?: {
    difficulty: string;
    currentDay: number;
    streak: number;
    requiredWorkoutMin: number;
    todayStatus?: string;
    goals: Array<{
      title: string;
      completed: boolean;
      currentValue: number;
      targetValue: number;
      targetUnit?: string | null;
      measurementType: string;
    }>;
  } | null;
  activeSideQuests?: Array<{
    title: string;
    progressDays?: number;
    durationDays?: number;
  }>;
  nutrition?: {
    calorieGoal: number;
    proteinGoalG: number;
    carbGoalG: number;
    fatGoalG: number;
    consumedCalories: number;
    consumedProteinG: number;
    consumedCarbG: number;
    consumedFatG: number;
    mealsToday: Array<{
      mealType: string;
      name: string;
      calories: number;
      proteinG: number;
    }>;
    waterMl: number;
    waterGoalMl: number;
    activeFasting?: {
      elapsedHours: number;
      targetHours?: number | null;
    } | null;
  } | null;
  fitness?: {
    workoutMinToday: number;
    stepsToday: number;
    stepGoal: number;
    workoutsLast7DaysCount: number;
    workoutMinLast7Days: number;
    recentSports: string[];
    activeTrainingPlan?: {
      name: string;
      todaySlotTitle?: string | null;
    } | null;
    savedRoutines: Array<{
      name: string;
      sport: string;
    }>;
  } | null;
}

export interface ProcessFloatingAssistantInput {
  textInput?: string;
  audioBase64?: string;
  mimeType?: string;
  history?: FloatingAssistantTurn[];
  userContext?: FloatingAssistantUserContext | null;
}

export interface FloatingAssistantResponse {
  userTranscript: string;
  reply: string;
  suggestedPrompts: string[];
}

const floatingAssistantResponseSchema = z.object({
  userTranscript: z
    .string()
    .transform((s) => s.trim().slice(0, 600))
    .optional()
    .default(''),
  reply: z
    .string()
    .transform((s) => s.trim().slice(0, 1600))
    .pipe(z.string().min(1)),
  suggestedPrompts: z
    .array(z.string())
    .optional()
    .default([])
    .transform((arr) =>
      arr
        .map((item) => item.trim().slice(0, 80))
        .filter((item) => item.length > 0)
        .slice(0, 3)
    ),
});

const FLOATING_ASSISTANT_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    userTranscript: {
      type: 'string',
      description: 'Transcripción literal del audio o texto enviado por el usuario.',
    },
    reply: {
      type: 'string',
      description:
        'Respuesta directa, práctica y breve en español rioplatense (voseo), basada solo en los datos reales del contexto.',
    },
    suggestedPrompts: {
      type: 'array',
      items: { type: 'string' },
      description: 'Hasta 3 preguntas o repreguntas cortas y útiles para seguir la charla.',
    },
  },
  required: ['userTranscript', 'reply', 'suggestedPrompts'],
};

const ROUTE_LABEL_MAP: Record<string, string> = {
  '/dashboard': 'Hoy (Dashboard principal)',
  '/nutrition': 'Nutrición (comidas, macros, hidratación y ayuno)',
  '/fitness': 'Fitness (entrenamientos, planes y rutinas)',
  '/calendar': 'Calendario e historial',
  '/squad': 'Duelo / Squad',
  '/profile': 'Perfil y progreso',
  '/settings': 'Ajustes',
};

export function formatFloatingAssistantContext(
  ctx?: FloatingAssistantUserContext | null
): string {
  if (!ctx) return '';

  const lines: string[] = [];
  const routeLabel = ctx.currentRoute
    ? ROUTE_LABEL_MAP[ctx.currentRoute] ?? ctx.currentRoute
    : 'No especificada';

  lines.push(`Fecha local de hoy: ${ctx.todayDate}`);
  lines.push(`Pantalla actual del usuario: ${routeLabel}`);

  if (ctx.challenge) {
    const ch = ctx.challenge;
    lines.push(
      `Reto activo: 75 Days ${ch.difficulty} · Día ${ch.currentDay}/75 · Racha: ${ch.streak} días · Meta mínima diaria de entreno: ${ch.requiredWorkoutMin} min · Estado hoy: ${ch.todayStatus ?? 'pending'}`
    );
    if (ch.goals.length > 0) {
      const completedCount = ch.goals.filter((g) => g.completed).length;
      lines.push(`Tareas diarias de hoy (${completedCount}/${ch.goals.length} completadas):`);
      for (const g of ch.goals.slice(0, 12)) {
        const progress =
          g.measurementType === 'boolean'
            ? g.completed
              ? 'hecha'
              : 'pendiente'
            : `${g.currentValue}/${g.targetValue}${g.targetUnit ? ` ${g.targetUnit}` : ''} (${g.completed ? 'hecha' : 'pendiente'})`;
        lines.push(`  - ${g.title}: ${progress}`);
      }
    }
  } else {
    lines.push('Reto activo: Ninguno activo por el momento.');
  }

  if (ctx.activeSideQuests && ctx.activeSideQuests.length > 0) {
    lines.push(
      `Misiones secundarias activas: ${ctx.activeSideQuests
        .slice(0, 5)
        .map((q) => `${q.title}${q.durationDays ? ` (${q.progressDays ?? 0}/${q.durationDays}d)` : ''}`)
        .join(', ')}`
    );
  }

  if (ctx.nutrition) {
    const n = ctx.nutrition;
    const calLeft = Math.round(n.calorieGoal - n.consumedCalories);
    const protLeft = Math.round(n.proteinGoalG - n.consumedProteinG);
    lines.push(
      `Nutrición hoy: ${Math.round(n.consumedCalories)}/${n.calorieGoal} kcal (${calLeft >= 0 ? `restan ${calLeft}` : `excedido por ${Math.abs(calLeft)}`}) · Proteína ${Math.round(n.consumedProteinG)}/${Math.round(n.proteinGoalG)}g (restan ${protLeft}g) · Carbs ${Math.round(n.consumedCarbG)}/${Math.round(n.carbGoalG)}g · Grasas ${Math.round(n.consumedFatG)}/${Math.round(n.fatGoalG)}g`
    );
    lines.push(
      `Hidratación hoy: ${n.waterMl}/${n.waterGoalMl} ml`
    );
    if (n.activeFasting) {
      lines.push(
        `Ayuno activo: ${n.activeFasting.elapsedHours.toFixed(1)}h transcurridas${n.activeFasting.targetHours ? ` (meta ${n.activeFasting.targetHours}h)` : ''}`
      );
    }
    if (n.mealsToday.length > 0) {
      lines.push(
        `Comidas registradas hoy: ${n.mealsToday
          .slice(0, 8)
          .map((m) => `${m.mealType}: ${m.name} (${Math.round(m.calories)} kcal, ${Math.round(m.proteinG)}g P)`)
          .join('; ')}`
      );
    } else {
      lines.push('Comidas registradas hoy: Ninguna todavía.');
    }
  }

  if (ctx.fitness) {
    const f = ctx.fitness;
    lines.push(
      `Fitness hoy: ${f.workoutMinToday} min entrenados hoy · Pasos hoy: ${f.stepsToday}/${f.stepGoal}`
    );
    lines.push(
      `Últimos 7 días: ${f.workoutsLast7DaysCount} sesiones (${f.workoutMinLast7Days} min totales)${f.recentSports.length > 0 ? ` · Deportes: ${f.recentSports.join(', ')}` : ''}`
    );
    if (f.activeTrainingPlan) {
      lines.push(
        `Plan de entrenamiento activo: ${f.activeTrainingPlan.name}${f.activeTrainingPlan.todaySlotTitle ? ` · Toca hoy: ${f.activeTrainingPlan.todaySlotTitle}` : ''}`
      );
    }
    if (f.savedRoutines.length > 0) {
      lines.push(
        `Rutinas guardadas: ${f.savedRoutines
          .slice(0, 8)
          .map((r) => `${r.name} (${r.sport})`)
          .join(', ')}`
      );
    }
  }

  return lines.join('\n').slice(0, 5000);
}

const SYSTEM_INSTRUCTION = `Sos el Coach IA integrado de la app "75 Days Challenge".
Tu rol es acompañar al usuario con respuestas prácticas, claras y personalizadas usando ÚNICAMENTE los datos reales del bloque <user_context> y lo conversado en <conversation_history>.

REGLAS DE COMUNICACIÓN:
1. Idioma: español rioplatense con voseo natural ("tenés", "podés", "fijate", "te falta"). Tono cercano, directo y motivador sin relleno.
2. Brevedad: respondé en 2 a 5 oraciones o bullets cortos (idealmente menos de 900 caracteres) para que sea cómodo leer en móvil.
3. Precisión: citá números concretos del contexto (calorías restantes, gramos de proteína, minutos de entrenamiento, tareas pendientes). Nunca inventes datos que no estén en <user_context>. Si un dato no figura, decilo honestamente.
4. Solo asesoramiento: no afirmes que modificaste datos ni que registraste comidas, entrenamientos o metas en la app. Si el usuario quiere registrar algo, indicarle brevemente desde qué botón o sección hacerlo (ej. el botón "+" abajo al centro o la pestaña Nutrición/Fitness).
5. Audio: si el usuario envió audio, transcribilo fielmente en "userTranscript" y respondé a su pedido en "reply".
6. "suggestedPrompts": devolvé entre 2 y 3 repreguntas cortas (máximo 55 caracteres cada una) relevantes para la pantalla actual y lo que acaban de hablar.
7. Devolvé estrictamente el JSON pedido por el esquema.`;

export async function processFloatingAssistantTurn(
  input: ProcessFloatingAssistantInput,
  clientOverride?: GeminiClientLike
): Promise<FloatingAssistantResponse> {
  const textInput = input.textInput?.trim() ?? '';
  const hasAudio = Boolean(input.audioBase64?.trim());

  if (!textInput && !hasAudio) {
    throw new Error('Debés escribir un mensaje o grabar un audio.');
  }

  const ai = getGeminiClient(clientOverride);
  const parts: Array<Record<string, unknown>> = [];
  const contextBlocks: string[] = [];

  const formattedContext = formatFloatingAssistantContext(input.userContext);
  if (formattedContext) {
    contextBlocks.push(
      `Snapshot actual del usuario en la app:\n${wrapUntrustedUserBlock('user_context', formattedContext, 5200)}`
    );
  }

  if (input.history && input.history.length > 0) {
    const historyText = input.history
      .slice(-12)
      .map((turn) => `${turn.role === 'user' ? 'Usuario' : 'Coach'}: ${turn.text}`)
      .join('\n');
    contextBlocks.push(
      `Historial reciente de esta charla:\n${wrapUntrustedUserBlock('conversation_history', historyText, 12_000)}`
    );
  }

  if (textInput) {
    contextBlocks.push(
      `Mensaje actual del usuario:\n${wrapUntrustedUserBlock('user_input', textInput, 2200)}`
    );
  } else {
    contextBlocks.push(
      'El usuario envió un mensaje de voz adjunto. Transcribilo en "userTranscript" y respondé en "reply".'
    );
  }

  parts.push({
    type: 'text',
    text: contextBlocks.join('\n\n'),
  });

  if (hasAudio && input.audioBase64) {
    const cleanMimeType =
      (input.mimeType || 'audio/webm').split(';')[0].trim() || 'audio/webm';
    parts.push({
      type: 'audio',
      data: input.audioBase64,
      mime_type: cleanMimeType,
    });
  }

  const interaction = await withTimeout(
    ai.interactions.create({
      model: 'gemini-4-hydrogen',
      system_instruction: `${SYSTEM_INSTRUCTION}${AI_SECURITY_GUARDRAIL_PROMPT}`,
      generation_config: {
        max_output_tokens: AI_MAX_OUTPUT_TOKENS.floatingAssistant,
      },
      input: [{ type: 'user_input', content: parts }],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: FLOATING_ASSISTANT_JSON_SCHEMA,
      },
      store: false,
    }),
    GEMINI_TIMEOUT_MS,
    'Gemini floating-assistant'
  );

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('Gemini devolvió una respuesta vacía.');
  }

  const parsedJson = JSON.parse(rawText);
  const validated = floatingAssistantResponseSchema.parse(parsedJson);

  return {
    userTranscript:
      validated.userTranscript ||
      textInput ||
      'Mensaje de voz',
    reply: validated.reply,
    suggestedPrompts: validated.suggestedPrompts,
  };
}
