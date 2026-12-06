export type SquadMetric = 'score' | 'steps' | 'workout';

const INVITE_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const INVITE_CODE_LENGTH = 8;

/**
 * Generates an 8-character uppercase alphanumeric invite code excluding
 * visually ambiguous characters (0, O, 1, I) using a CSPRNG by default.
 */
export function generateSquadInviteCode(rng?: () => number): string {
  let code = '';
  if (rng) {
    for (let i = 0; i < INVITE_CODE_LENGTH; i++) {
      const idx = Math.floor(rng() * INVITE_CODE_ALPHABET.length);
      code += INVITE_CODE_ALPHABET[Math.min(idx, INVITE_CODE_ALPHABET.length - 1)];
    }
    return code;
  }

  const alphabetLen = INVITE_CODE_ALPHABET.length;
  const maxValid = 256 - (256 % alphabetLen);
  const buf = new Uint8Array(INVITE_CODE_LENGTH * 2);
  while (code.length < INVITE_CODE_LENGTH) {
    globalThis.crypto.getRandomValues(buf);
    for (let i = 0; i < buf.length && code.length < INVITE_CODE_LENGTH; i++) {
      if (buf[i] < maxValid) {
        code += INVITE_CODE_ALPHABET[buf[i] % alphabetLen];
      }
    }
  }
  return code;
}

export interface SquadDailyScoreInput {
  goalsCompleted: number;
  goalsTotal: number;
  status: string;
  sideQuestsAdvancedToday: number;
}

export interface SquadDailyScoreBreakdown {
  completionPct: number;
  perfectDayBonus: number;
  sideQuestBonus: number;
  totalScore: number;
}

/**
 * Normalizes daily progress into a fair competitive score regardless of
 * difficulty or number of daily goals:
 * - Main challenge completion: 0..100 pts
 * - Perfect day bonus (`status === 'success'`): +15 pts
 * - Personal side quests advanced today: +10 pts each, capped at +20 pts
 */
export function computeSquadDailyScore(
  input: SquadDailyScoreInput
): SquadDailyScoreBreakdown {
  const safeTotal = Math.max(0, Math.floor(input.goalsTotal));
  const safeCompleted = Math.max(0, Math.min(safeTotal, Math.floor(input.goalsCompleted)));
  const completionPct =
    safeTotal > 0 ? Math.round((safeCompleted / safeTotal) * 100) : 0;
  const perfectDayBonus = input.status === 'success' ? 15 : 0;
  const sideQuestBonus = Math.min(20, Math.max(0, Math.floor(input.sideQuestsAdvancedToday)) * 10);
  const totalScore = completionPct + perfectDayBonus + sideQuestBonus;

  return {
    completionPct,
    perfectDayBonus,
    sideQuestBonus,
    totalScore,
  };
}

export interface SquadRankableMember {
  score: number;
  status: string;
  streak: number;
  steps: number;
  workoutMin: number;
  joinedAt: Date | string;
}

function toTimestamp(value: Date | string): number {
  const ms = value instanceof Date ? value.getTime() : Date.parse(value);
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Deterministically ranks squad members by the selected metric with
 * tie-breakers so daily podios are unambiguous.
 */
export function rankSquadMembers<T extends SquadRankableMember>(
  members: T[],
  metric: SquadMetric = 'score'
): Array<T & { rank: number }> {
  const sorted = [...members].sort((a, b) => {
    if (metric === 'steps') {
      if (b.steps !== a.steps) return b.steps - a.steps;
      if (b.score !== a.score) return b.score - a.score;
      return toTimestamp(a.joinedAt) - toTimestamp(b.joinedAt);
    }

    if (metric === 'workout') {
      if (b.workoutMin !== a.workoutMin) return b.workoutMin - a.workoutMin;
      if (b.score !== a.score) return b.score - a.score;
      return toTimestamp(a.joinedAt) - toTimestamp(b.joinedAt);
    }

    // Default: 'score'
    if (b.score !== a.score) return b.score - a.score;
    const aSuccess = a.status === 'success' ? 1 : 0;
    const bSuccess = b.status === 'success' ? 1 : 0;
    if (bSuccess !== aSuccess) return bSuccess - aSuccess;
    if (b.streak !== a.streak) return b.streak - a.streak;
    if (b.steps !== a.steps) return b.steps - a.steps;
    if (b.workoutMin !== a.workoutMin) return b.workoutMin - a.workoutMin;
    return toTimestamp(a.joinedAt) - toTimestamp(b.joinedAt);
  });

  return sorted.map((member, index) => ({
    ...member,
    rank: index + 1,
  }));
}

export interface RawSquadGoalInput {
  id: string;
  title: string;
  description?: string | null;
  icon?: string | null;
  isPrivate?: boolean;
  completed: boolean;
  measurementType?: string;
  currentValue?: number;
  targetValue?: number;
  targetUnit?: string | null;
  binding?: unknown;
}

export interface MaskedSquadGoal {
  id: string;
  title: string;
  description: string | null;
  icon: string | null;
  isPrivate: boolean;
  isMasked: boolean;
  completed: boolean;
  measurementType: string;
  currentValue: number;
  targetValue: number;
  targetUnit: string | null;
}

/**
 * Masks private goal details when serialized for a squad partner.
 * Never leaks private titles, descriptions, units, or bindings over the wire.
 */
export function maskGoalForViewer(
  goal: RawSquadGoalInput,
  isSelf: boolean
): MaskedSquadGoal {
  const isPrivate = Boolean(goal.isPrivate);
  if (!isSelf && isPrivate) {
    return {
      id: goal.id,
      title: 'Meta privada',
      description: null,
      icon: 'lock',
      isPrivate: true,
      isMasked: true,
      completed: Boolean(goal.completed),
      measurementType: 'boolean',
      currentValue: goal.completed ? 1 : 0,
      targetValue: 1,
      targetUnit: null,
    };
  }

  return {
    id: goal.id,
    title: goal.title,
    description: goal.description ?? null,
    icon: goal.icon ?? null,
    isPrivate,
    isMasked: false,
    completed: Boolean(goal.completed),
    measurementType: goal.measurementType || 'boolean',
    currentValue: typeof goal.currentValue === 'number' ? goal.currentValue : goal.completed ? 1 : 0,
    targetValue: typeof goal.targetValue === 'number' && goal.targetValue > 0 ? goal.targetValue : 1,
    targetUnit: goal.targetUnit ?? null,
  };
}

export interface RawSquadSideQuestInput {
  id: string;
  title: string;
  description?: string | null;
  icon?: string | null;
  isPrivate?: boolean;
  completed: boolean;
  progress: number;
  durationDays: number;
  advancedToday: boolean;
}

export interface MaskedSquadSideQuest {
  id: string;
  title: string;
  description: string | null;
  icon: string | null;
  isPrivate: boolean;
  isMasked: boolean;
  completed: boolean;
  progress: number;
  durationDays: number;
  advancedToday: boolean;
}

/**
 * Masks private personal side-quest details when serialized for a squad partner.
 */
export function maskSideQuestForViewer(
  quest: RawSquadSideQuestInput,
  isSelf: boolean
): MaskedSquadSideQuest {
  const isPrivate = Boolean(quest.isPrivate);
  if (!isSelf && isPrivate) {
    return {
      id: quest.id,
      title: 'Misión privada',
      description: null,
      icon: 'lock',
      isPrivate: true,
      isMasked: true,
      completed: Boolean(quest.completed),
      progress: quest.progress,
      durationDays: quest.durationDays,
      advancedToday: Boolean(quest.advancedToday),
    };
  }

  return {
    id: quest.id,
    title: quest.title,
    description: quest.description ?? null,
    icon: quest.icon ?? null,
    isPrivate,
    isMasked: false,
    completed: Boolean(quest.completed),
    progress: quest.progress,
    durationDays: quest.durationDays,
    advancedToday: Boolean(quest.advancedToday),
  };
}
