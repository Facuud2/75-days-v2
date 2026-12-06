import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  computeSquadDailyScore,
  generateSquadInviteCode,
  maskGoalForViewer,
  maskSideQuestForViewer,
  rankSquadMembers,
} from '../lib/utils/squadScoring';

// Mock db and xpEngine for controller tests
const mockCorePrisma = {
  squadMember: {
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  squad: {
    create: vi.fn(),
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
  },
  squadDailySnapshot: {
    findMany: vi.fn(),
    upsert: vi.fn(),
  },
  challenge: {
    findMany: vi.fn(),
  },
  sideQuest: {
    findMany: vi.fn(),
  },
  $transaction: vi.fn(async (cb: (tx: any) => Promise<any>) => cb(mockCorePrisma)),
};

const mockHealthPrisma = {
  userHealthProfile: { findMany: vi.fn() },
  dailySteps: { findMany: vi.fn() },
  workoutEntry: { findMany: vi.fn() },
  mealEntry: { findMany: vi.fn() },
};

vi.mock('../lib/server/db', () => ({
  getCorePrisma: () => mockCorePrisma,
  getHealthPrisma: () => mockHealthPrisma,
}));

vi.mock('../lib/server/utils/xpEngine', () => ({
  safeAwardXpEvent: vi.fn(async () => null),
}));

import {
  createSquad,
  getCurrentSquad,
  joinSquad,
} from '../lib/server/controllers/core/squadController';

function makeRes() {
  const res: any = {
    statusCode: 200,
    body: null,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe('squadScoring pure utilities', () => {
  it('generates 8-character invite codes without ambiguous characters', () => {
    for (let i = 0; i < 25; i++) {
      const code = generateSquadInviteCode();
      expect(code).toHaveLength(8);
      expect(code).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/);
    }
  });

  it('normalizes scores fairly across Soft (3/3) and Hard (6/6) plans', () => {
    const softPerfect = computeSquadDailyScore({
      goalsCompleted: 3,
      goalsTotal: 3,
      status: 'success',
      sideQuestsAdvancedToday: 0,
    });
    const hardPerfect = computeSquadDailyScore({
      goalsCompleted: 6,
      goalsTotal: 6,
      status: 'success',
      sideQuestsAdvancedToday: 0,
    });

    expect(softPerfect.completionPct).toBe(100);
    expect(hardPerfect.completionPct).toBe(100);
    expect(softPerfect.totalScore).toBe(115);
    expect(hardPerfect.totalScore).toBe(115);
  });

  it('caps side-quest daily bonus at +20 pts even with many side quests', () => {
    const partial = computeSquadDailyScore({
      goalsCompleted: 2,
      goalsTotal: 4,
      status: 'pending',
      sideQuestsAdvancedToday: 5,
    });
    expect(partial.completionPct).toBe(50);
    expect(partial.perfectDayBonus).toBe(0);
    expect(partial.sideQuestBonus).toBe(20);
    expect(partial.totalScore).toBe(70);
  });

  it('ranks members deterministically with tie-breakers and metric switching', () => {
    const a = {
      id: 'a',
      score: 115,
      status: 'success',
      streak: 5,
      steps: 6000,
      workoutMin: 45,
      joinedAt: '2026-12-01T10:00:00Z',
    };
    const b = {
      id: 'b',
      score: 115,
      status: 'success',
      streak: 5,
      steps: 9500,
      workoutMin: 30,
      joinedAt: '2026-12-01T11:00:00Z',
    };

    const byScore = rankSquadMembers([a, b], 'score');
    expect(byScore[0].id).toBe('b');
    expect(byScore[0].rank).toBe(1);
    expect(byScore[1].rank).toBe(2);

    const byWorkout = rankSquadMembers([a, b], 'workout');
    expect(byWorkout[0].id).toBe('a');
    expect(byWorkout[0].rank).toBe(1);
  });

  it('masks private goals and side quests for partner while preserving them for self', () => {
    const rawGoal = {
      id: 'g-1',
      title: 'Ir a terapia',
      description: 'Sesión semanal',
      icon: 'brain',
      isPrivate: true,
      completed: true,
      measurementType: 'numeric',
      currentValue: 60,
      targetValue: 60,
      targetUnit: 'min',
      binding: { kind: 'manual' },
    };

    const partnerView = maskGoalForViewer(rawGoal, false);
    expect(partnerView.title).toBe('Meta privada');
    expect(partnerView.description).toBeNull();
    expect(partnerView.icon).toBe('lock');
    expect(partnerView.targetUnit).toBeNull();
    expect(partnerView.isMasked).toBe(true);
    expect(partnerView.completed).toBe(true);

    const selfView = maskGoalForViewer(rawGoal, true);
    expect(selfView.title).toBe('Ir a terapia');
    expect(selfView.isMasked).toBe(false);

    const rawQuest = {
      id: 'q-1',
      title: 'Diario íntimo',
      description: 'Escribir 10 min',
      icon: 'book',
      isPrivate: true,
      completed: false,
      progress: 4,
      durationDays: 14,
      advancedToday: true,
    };
    const partnerQuest = maskSideQuestForViewer(rawQuest, false);
    expect(partnerQuest.title).toBe('Misión privada');
    expect(partnerQuest.description).toBeNull();
    expect(partnerQuest.isMasked).toBe(true);
    expect(partnerQuest.advancedToday).toBe(true);
  });
});

describe('squadController 1v1 & privacy enforcement', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects createSquad with 409 if user already belongs to an active squad', async () => {
    mockCorePrisma.squadMember.findFirst.mockResolvedValueOnce({ id: 'mem-1' });
    const req: any = { user: { id: 'u1' }, body: { name: 'Duelo' }, query: {}, params: {}, headers: {} };
    const res = makeRes();

    await createSquad(req, res);
    expect(res.statusCode).toBe(409);
  });

  it('rejects a third user joining a full 1v1 squad with 409', async () => {
    mockCorePrisma.squadMember.findFirst.mockResolvedValueOnce(null);
    mockCorePrisma.squad.findFirst.mockResolvedValueOnce({
      id: 'sq-1',
      inviteCode: 'ABCD2345',
      maxMembers: 2,
      status: 'active',
      members: [{ userId: 'u1' }, { userId: 'u2' }],
    });

    const req: any = {
      user: { id: 'u3' },
      body: { inviteCode: 'abcd2345' },
      query: {},
      params: {},
      headers: {},
    };
    const res = makeRes();

    await joinSquad(req, res);
    expect(res.statusCode).toBe(409);
  });

  it('masks partner private goals in getCurrentSquad while keeping exact completionPct and score', async () => {
    const now = new Date();
    const today = now.toISOString().slice(0, 10);

    mockCorePrisma.squadMember.findFirst.mockResolvedValueOnce({
      role: 'owner',
      squad: {
        id: 'sq-1',
        name: 'Duelo Test',
        inviteCode: 'K7M9P2XQ',
        maxMembers: 2,
        status: 'active',
        createdById: 'u1',
        createdAt: now,
        members: [
          {
            userId: 'u1',
            role: 'owner',
            joinedAt: now,
            shareWeight: false,
            shareNutritionDetails: false,
            sharePhotos: false,
            user: { id: 'u1', name: 'Facu', avatarUrl: null, profileQuote: null, totalXp: 100, level: 2 },
          },
          {
            userId: 'u2',
            role: 'member',
            joinedAt: now,
            shareWeight: false,
            shareNutritionDetails: false,
            sharePhotos: false,
            user: { id: 'u2', name: 'Mili', avatarUrl: null, profileQuote: null, totalXp: 80, level: 1 },
          },
        ],
      },
    });

    mockCorePrisma.challenge.findMany.mockResolvedValue([
      {
        userId: 'u1',
        currentDay: 5,
        difficulty: 'Hard',
        streak: 4,
        dailyLogs: [
          {
            date: today,
            status: 'pending',
            weight: null,
            photoUrl: null,
            goals: [
              { id: 'g1', title: 'Entrenar 45m', isPrivate: false, completed: true, measurementType: 'boolean', currentValue: 1, targetValue: 1 },
              { id: 'g2', title: 'Leer 10p', isPrivate: false, completed: false, measurementType: 'boolean', currentValue: 0, targetValue: 1 },
            ],
          },
        ],
      },
      {
        userId: 'u2',
        currentDay: 2,
        difficulty: 'Soft',
        streak: 1,
        dailyLogs: [
          {
            date: today,
            status: 'success',
            weight: 60,
            photoUrl: null,
            goals: [
              { id: 'g3', title: 'Secreto médico', isPrivate: true, completed: true, measurementType: 'boolean', currentValue: 1, targetValue: 1 },
              { id: 'g4', title: 'Agua 2L', isPrivate: false, completed: true, measurementType: 'boolean', currentValue: 1, targetValue: 1 },
            ],
          },
        ],
      },
    ]);

    mockCorePrisma.sideQuest.findMany.mockResolvedValue([]);
    mockHealthPrisma.userHealthProfile.findMany.mockResolvedValue([]);
    mockHealthPrisma.dailySteps.findMany.mockResolvedValue([]);
    mockHealthPrisma.workoutEntry.findMany.mockResolvedValue([]);
    mockHealthPrisma.mealEntry.findMany.mockResolvedValue([]);

    const req: any = {
      user: { id: 'u1' },
      query: { date: today, timezoneOffset: '0' },
      params: {},
      headers: {},
      body: {},
    };
    const res = makeRes();

    await getCurrentSquad(req, res);
    expect(res.statusCode).toBe(200);
    const partner = res.body.squad.members.find((m: any) => m.userId === 'u2');
    expect(partner.completionPct).toBe(100);
    expect(partner.score).toBe(115);
    expect(partner.weight).toBeNull(); // shareWeight=false
    const privateGoal = partner.goals.find((g: any) => g.id === 'g3');
    expect(privateGoal.title).toBe('Meta privada');
    expect(privateGoal.isMasked).toBe(true);
    expect(privateGoal.completed).toBe(true);
  });
});
