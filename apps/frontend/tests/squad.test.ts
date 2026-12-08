import { describe, expect, it, vi, beforeEach } from 'vitest';
import { subDays } from 'date-fns';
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

const mockSafeAwardXpEvent = vi.fn(async (_payload?: any): Promise<any> => null);
vi.mock('../lib/server/utils/xpEngine', () => ({
  safeAwardXpEvent: (payload: any) => mockSafeAwardXpEvent(payload),
}));

import {
  createSquad,
  getCurrentSquad,
  joinSquad,
  leaveSquad,
  regenerateInviteCode,
  updateMemberPrivacy,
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

describe('squadScoring edge cases & full tie-breaker chain', () => {
  it('handles goalsTotal=0 and out-of-range/negative inputs safely', () => {
    const empty = computeSquadDailyScore({
      goalsCompleted: 3,
      goalsTotal: 0,
      status: 'pending',
      sideQuestsAdvancedToday: -2,
    });
    expect(empty.completionPct).toBe(0);
    expect(empty.perfectDayBonus).toBe(0);
    expect(empty.sideQuestBonus).toBe(0);
    expect(empty.totalScore).toBe(0);

    const clamped = computeSquadDailyScore({
      goalsCompleted: 10,
      goalsTotal: 4,
      status: 'success',
      sideQuestsAdvancedToday: 1,
    });
    expect(clamped.completionPct).toBe(100);
    expect(clamped.perfectDayBonus).toBe(15);
    expect(clamped.sideQuestBonus).toBe(10);
    expect(clamped.totalScore).toBe(125);
  });

  it('applies full score tie-breaker chain: success -> streak -> steps -> workoutMin -> joinedAt', () => {
    const base = {
      score: 100,
      status: 'pending',
      streak: 3,
      steps: 5000,
      workoutMin: 30,
      joinedAt: '2026-12-02T10:00:00Z',
    };

    const bySuccess = rankSquadMembers(
      [
        { ...base, id: 'p', status: 'pending', streak: 20 },
        { ...base, id: 's', status: 'success', streak: 1 },
      ],
      'score'
    );
    expect(bySuccess.map((m) => m.id)).toEqual(['s', 'p']);

    const byStreak = rankSquadMembers(
      [
        { ...base, id: 'low', streak: 2 },
        { ...base, id: 'high', streak: 8 },
      ],
      'score'
    );
    expect(byStreak.map((m) => m.id)).toEqual(['high', 'low']);

    const byWorkout = rankSquadMembers(
      [
        { ...base, id: 'w1', workoutMin: 20 },
        { ...base, id: 'w2', workoutMin: 60 },
      ],
      'score'
    );
    expect(byWorkout.map((m) => m.id)).toEqual(['w2', 'w1']);

    const byJoinedAt = rankSquadMembers(
      [
        { ...base, id: 'later', joinedAt: '2026-12-03T10:00:00Z' },
        { ...base, id: 'earlier', joinedAt: '2026-12-01T10:00:00Z' },
      ],
      'score'
    );
    expect(byJoinedAt.map((m) => m.id)).toEqual(['earlier', 'later']);
  });

  it('uses score and joinedAt as secondary tie-breakers for steps and workout metrics', () => {
    const stepsRanked = rankSquadMembers(
      [
        { id: 'a', score: 80, status: 'pending', streak: 1, steps: 8000, workoutMin: 45, joinedAt: '2026-12-01T10:00:00Z' },
        { id: 'b', score: 115, status: 'success', streak: 1, steps: 8000, workoutMin: 10, joinedAt: '2026-12-02T10:00:00Z' },
      ],
      'steps'
    );
    expect(stepsRanked.map((m) => m.id)).toEqual(['b', 'a']);

    const workoutRanked = rankSquadMembers(
      [
        { id: 'later', score: 100, status: 'pending', streak: 1, steps: 5000, workoutMin: 45, joinedAt: '2026-12-03T10:00:00Z' },
        { id: 'earlier', score: 100, status: 'pending', streak: 1, steps: 5000, workoutMin: 45, joinedAt: '2026-12-01T10:00:00Z' },
      ],
      'workout'
    );
    expect(workoutRanked.map((m) => m.id)).toEqual(['earlier', 'later']);
  });
});

describe('squadController lifecycle, privacy, settlement & historyDays', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('createSquad uses default name, retries P2002 collision, and validates Zod strict schema', async () => {
    mockCorePrisma.squadMember.findFirst.mockResolvedValueOnce(null);
    mockCorePrisma.squad.create
      .mockRejectedValueOnce({ code: 'P2002' })
      .mockResolvedValueOnce({ id: 'sq-new', name: 'Mi Duelo 75', inviteCode: 'ABCD2345', members: [] });

    const reqOk: any = { user: { id: 'u1' }, body: {}, query: {}, params: {}, headers: {} };
    const resOk = makeRes();
    await createSquad(reqOk, resOk);
    expect(resOk.statusCode).toBe(201);
    expect(mockCorePrisma.squad.create).toHaveBeenCalledTimes(2);
    expect(resOk.body.squad.name).toBe('Mi Duelo 75');

    const reqBad: any = {
      user: { id: 'u1' },
      body: { name: 'a'.repeat(61), extra: true },
      query: {},
      params: {},
      headers: {},
    };
    const resBad = makeRes();
    await createSquad(reqBad, resBad);
    expect(resBad.statusCode).toBe(400);
  });

  it('joinSquad returns 404 for unknown code and normalizes valid uppercase inviteCode', async () => {
    // New flow: squad.findFirst called first; if not found, returns 404 without calling squadMember.findFirst
    mockCorePrisma.squad.findFirst.mockResolvedValueOnce(null);

    const res404 = makeRes();
    await joinSquad(
      { user: { id: 'u2' }, body: { inviteCode: 'xxxx9999' }, query: {}, params: {}, headers: {} } as any,
      res404
    );
    expect(res404.statusCode).toBe(404);

    // 200 case: squad.findFirst returns squad, then squadMember.findFirst returns null, then create/findUnique
    mockCorePrisma.squad.findFirst.mockResolvedValueOnce({
      id: 'sq-1',
      inviteCode: 'K7M9P2XQ',
      maxMembers: 2,
      status: 'active',
      members: [{ userId: 'u1' }],
    });
    mockCorePrisma.squadMember.findFirst.mockResolvedValueOnce(null);
    mockCorePrisma.squadMember.create.mockResolvedValueOnce({ id: 'mem-2' });
    mockCorePrisma.squad.findUnique.mockResolvedValueOnce({ id: 'sq-1', members: [{ userId: 'u1' }, { userId: 'u2' }] });

    const res200 = makeRes();
    await joinSquad(
      { user: { id: 'u2' }, body: { inviteCode: ' k7m9p2xq ' }, query: {}, params: {}, headers: {} } as any,
      res200
    );
    expect(res200.statusCode).toBe(200);
    expect(mockCorePrisma.squadMember.create).toHaveBeenCalledWith({
      data: { squadId: 'sq-1', userId: 'u2', role: 'member' },
    });
  });

  it('regenerateInviteCode enforces owner role (403), open slot (409), and updates code (200)', async () => {
    mockCorePrisma.squadMember.findFirst.mockResolvedValueOnce({
      role: 'member',
      squad: { id: 'sq-1', maxMembers: 2, members: [{ id: 'm1' }] },
    });
    const res403 = makeRes();
    await regenerateInviteCode({ user: { id: 'u2' }, body: {}, query: {}, params: {}, headers: {} } as any, res403);
    expect(res403.statusCode).toBe(403);

    mockCorePrisma.squadMember.findFirst.mockResolvedValueOnce({
      role: 'owner',
      squad: { id: 'sq-1', maxMembers: 2, members: [{ id: 'm1' }, { id: 'm2' }] },
    });
    const res409 = makeRes();
    await regenerateInviteCode({ user: { id: 'u1' }, body: {}, query: {}, params: {}, headers: {} } as any, res409);
    expect(res409.statusCode).toBe(409);

    mockCorePrisma.squadMember.findFirst.mockResolvedValueOnce({
      role: 'owner',
      squad: { id: 'sq-1', maxMembers: 2, members: [{ id: 'm1' }] },
    });
    mockCorePrisma.squad.update.mockResolvedValueOnce({ id: 'sq-1', inviteCode: 'NEWCODE2' });
    const res200 = makeRes();
    await regenerateInviteCode({ user: { id: 'u1' }, body: {}, query: {}, params: {}, headers: {} } as any, res200);
    expect(res200.statusCode).toBe(200);
    expect(res200.body.inviteCode).toBe('NEWCODE2');
  });

  it('updateMemberPrivacy validates payload (400), missing squad (404), and persists partial flags', async () => {
    const res400 = makeRes();
    await updateMemberPrivacy(
      { user: { id: 'u1' }, body: { shareWeight: 'yes' }, query: {}, params: {}, headers: {} } as any,
      res400
    );
    expect(res400.statusCode).toBe(400);

    mockCorePrisma.squadMember.findFirst.mockResolvedValueOnce(null);
    const res404 = makeRes();
    await updateMemberPrivacy(
      { user: { id: 'u1' }, body: { shareWeight: true }, query: {}, params: {}, headers: {} } as any,
      res404
    );
    expect(res404.statusCode).toBe(404);

    mockCorePrisma.squadMember.findFirst.mockResolvedValueOnce({ id: 'm1' });
    mockCorePrisma.squadMember.update.mockResolvedValueOnce({
      id: 'm1',
      shareWeight: true,
      shareNutritionDetails: false,
      sharePhotos: true,
    });
    const res200 = makeRes();
    await updateMemberPrivacy(
      { user: { id: 'u1' }, body: { shareWeight: true, sharePhotos: true }, query: {}, params: {}, headers: {} } as any,
      res200
    );
    expect(res200.statusCode).toBe(200);
    expect(res200.body.privacy.shareWeight).toBe(true);
    expect(res200.body.privacy.sharePhotos).toBe(true);
  });

  it('leaveSquad transfers ownership when owner leaves, and archives squad when last member leaves', async () => {
    mockCorePrisma.squadMember.findFirst.mockResolvedValueOnce(null);
    const res404 = makeRes();
    await leaveSquad({ user: { id: 'u1' }, body: {}, query: {}, params: {}, headers: {} } as any, res404);
    expect(res404.statusCode).toBe(404);

    // Owner leaves with remaining partner -> transfer ownership
    mockCorePrisma.squadMember.findFirst.mockResolvedValueOnce({
      id: 'm1',
      userId: 'u1',
      role: 'owner',
      squad: {
        id: 'sq-1',
        members: [
          { id: 'm1', userId: 'u1', role: 'owner' },
          { id: 'm2', userId: 'u2', role: 'member' },
        ],
      },
    });
    const resTransfer = makeRes();
    await leaveSquad({ user: { id: 'u1' }, body: {}, query: {}, params: {}, headers: {} } as any, resTransfer);
    expect(resTransfer.statusCode).toBe(200);
    expect(mockCorePrisma.squadMember.delete).toHaveBeenCalledWith({ where: { id: 'm1' } });
    expect(mockCorePrisma.squadMember.update).toHaveBeenCalledWith({
      where: { id: 'm2' },
      data: { role: 'owner' },
    });

    // Last member leaves -> archive squad
    vi.clearAllMocks();
    mockCorePrisma.squadMember.findFirst.mockResolvedValueOnce({
      id: 'm2',
      userId: 'u2',
      role: 'owner',
      squad: {
        id: 'sq-1',
        members: [{ id: 'm2', userId: 'u2', role: 'owner' }],
      },
    });
    const resArchive = makeRes();
    await leaveSquad({ user: { id: 'u2' }, body: {}, query: {}, params: {}, headers: {} } as any, resArchive);
    expect(resArchive.statusCode).toBe(200);
    expect(mockCorePrisma.squad.update).toHaveBeenCalledWith({
      where: { id: 'sq-1' },
      data: { status: 'archived' },
    });
  });

  it('settleYesterdayIfNeeded settles snapshots, awards XP once, clamps future date, and builds 14-day historyDays', async () => {
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    const yesterday = new Date(now.getTime() - 86_400_000).toISOString().slice(0, 10);
    const threeDaysAgo = new Date(now.getTime() - 3 * 86_400_000);

    const squadMock = {
      id: 'sq-settle',
      name: 'Duelo Activo',
      inviteCode: 'K7M9P2XQ',
      maxMembers: 2,
      status: 'active',
      createdById: 'u1',
      createdAt: threeDaysAgo,
      members: [
        {
          userId: 'u1',
          role: 'owner',
          joinedAt: threeDaysAgo,
          shareWeight: false,
          shareNutritionDetails: false,
          sharePhotos: false,
          user: { id: 'u1', name: 'Facu', avatarUrl: null, profileQuote: null, totalXp: 100, level: 2 },
        },
        {
          userId: 'u2',
          role: 'member',
          joinedAt: threeDaysAgo,
          shareWeight: false,
          shareNutritionDetails: false,
          sharePhotos: false,
          user: { id: 'u2', name: 'Mili', avatarUrl: null, profileQuote: null, totalXp: 80, level: 1 },
        },
      ],
    };

    mockCorePrisma.squadMember.findFirst.mockResolvedValue({ role: 'owner', squad: squadMock });
    // First findMany (check existing): empty -> triggers settlement. Second findMany (return settled): 2 rows
    mockCorePrisma.squadDailySnapshot.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { userId: 'u2', score: 115, rank: 1 },
        { userId: 'u1', score: 50, rank: 2 },
      ]);
    mockCorePrisma.squadDailySnapshot.upsert.mockResolvedValue({});

    mockCorePrisma.challenge.findMany.mockResolvedValue([
      {
        userId: 'u1',
        currentDay: 4,
        difficulty: 'Hard',
        streak: 3,
        dailyLogs: [
          {
            date: yesterday,
            status: 'pending',
            weight: null,
            photoUrl: null,
            goals: [
              { id: 'g1', title: 'Entrenar', isPrivate: false, completed: true, measurementType: 'boolean', currentValue: 1, targetValue: 1 },
              { id: 'g2', title: 'Leer', isPrivate: false, completed: false, measurementType: 'boolean', currentValue: 0, targetValue: 1 },
            ],
          },
        ],
      },
      {
        userId: 'u2',
        currentDay: 4,
        difficulty: 'Soft',
        streak: 4,
        dailyLogs: [
          {
            date: yesterday,
            status: 'success',
            weight: null,
            photoUrl: null,
            goals: [
              { id: 'g3', title: 'Agua', isPrivate: false, completed: true, measurementType: 'boolean', currentValue: 1, targetValue: 1 },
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

    // Invalid date -> 400
    const resInvalid = makeRes();
    await getCurrentSquad(
      { user: { id: 'u1' }, query: { date: 'not-a-date', timezoneOffset: '0' }, params: {}, headers: {}, body: {} } as any,
      resInvalid
    );
    expect(resInvalid.statusCode).toBe(400);

    // Future date -> clamped to today, settles yesterday and awards XP to u2
    const resFuture = makeRes();
    await getCurrentSquad(
      { user: { id: 'u1' }, query: { date: '2099-01-01', timezoneOffset: '0' }, params: {}, headers: {}, body: {} } as any,
      resFuture
    );
    expect(resFuture.statusCode).toBe(200);
    expect(resFuture.body.squad.selectedDate).toBe(today);
    expect(mockCorePrisma.squadDailySnapshot.upsert).toHaveBeenCalledTimes(2);
    expect(mockSafeAwardXpEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'u2',
        source: 'squad_daily_win',
        sourceKey: `squad_daily_win:sq-settle:${yesterday}`,
      })
    );
    expect(resFuture.body.squad.yesterdayWinner).toMatchObject({
      date: yesterday,
      winnerUserId: 'u2',
      winnerName: 'Mili',
      winnerScore: 115,
    });
    expect(resFuture.body.squad.historyDays).toHaveLength(14);
    const yesterdayHistory = resFuture.body.squad.historyDays.find((d: any) => d.date === yesterday);
    const u1Yesterday = yesterdayHistory.members.find((m: any) => m.userId === 'u1');
    expect(u1Yesterday.status).toBe('fail'); // past pending -> fail

    // Idempotency: if snapshots already exist, no upsert or XP call happens
    vi.clearAllMocks();
    mockCorePrisma.squadMember.findFirst.mockResolvedValueOnce({ role: 'owner', squad: squadMock });
    mockCorePrisma.squadDailySnapshot.findMany.mockResolvedValueOnce([
      { userId: 'u2', score: 115, rank: 1 },
      { userId: 'u1', score: 50, rank: 2 },
    ]);
    mockCorePrisma.challenge.findMany.mockResolvedValue([]);
    mockCorePrisma.sideQuest.findMany.mockResolvedValue([]);
    mockHealthPrisma.userHealthProfile.findMany.mockResolvedValue([]);
    mockHealthPrisma.dailySteps.findMany.mockResolvedValue([]);
    mockHealthPrisma.workoutEntry.findMany.mockResolvedValue([]);
    mockHealthPrisma.mealEntry.findMany.mockResolvedValue([]);

    const resIdempotent = makeRes();
    await getCurrentSquad(
      { user: { id: 'u1' }, query: { timezoneOffset: '0' }, params: {}, headers: {}, body: {} } as any,
      resIdempotent
    );
    expect(resIdempotent.statusCode).toBe(200);
    expect(mockCorePrisma.squadDailySnapshot.upsert).not.toHaveBeenCalled();
    expect(mockSafeAwardXpEvent).not.toHaveBeenCalled();
  });

  it('uses client timezoneOffset when comparing squad.createdAt against yesterday (regression)', async () => {
    vi.useFakeTimers();
    try {
      // 2026-12-06 12:00:00Z -> today is 2026-12-06 and yesterday is 2026-12-05.
      vi.setSystemTime(new Date('2026-12-06T12:00:00.000Z'));

      // Squad created at 2026-12-06T02:00:00Z -> 2026-12-05 23:00 in UTC-3 (yesterday local),
      // whereas in UTC it would be 2026-12-06 (today).
      const createdAt = new Date('2026-12-06T02:00:00.000Z');
      const squadMock = {
        id: 'sq-tz',
        name: 'Duelo TZ',
        inviteCode: 'TZ123456',
        maxMembers: 2,
        status: 'active',
        createdById: 'u1',
        createdAt,
        members: [
          {
            userId: 'u1',
            role: 'owner',
            joinedAt: createdAt,
            shareWeight: false,
            shareNutritionDetails: false,
            sharePhotos: false,
            user: { id: 'u1', name: 'A', avatarUrl: null, profileQuote: null, totalXp: 0, level: 1 },
          },
          {
            userId: 'u2',
            role: 'member',
            joinedAt: createdAt,
            shareWeight: false,
            shareNutritionDetails: false,
            sharePhotos: false,
            user: { id: 'u2', name: 'B', avatarUrl: null, profileQuote: null, totalXp: 0, level: 1 },
          },
        ],
      };

      mockCorePrisma.squadMember.findFirst.mockResolvedValueOnce({ role: 'owner', squad: squadMock });
      mockCorePrisma.squadDailySnapshot.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          { userId: 'u1', score: 100, rank: 1 },
          { userId: 'u2', score: 0, rank: 2 },
        ]);
      mockCorePrisma.squadDailySnapshot.upsert.mockResolvedValue({});
      mockCorePrisma.challenge.findMany.mockResolvedValue([
        {
          userId: 'u1',
          currentDay: 1,
          difficulty: 'Soft',
          streak: 1,
          dailyLogs: [
            {
              date: '2026-12-05',
              status: 'success',
              weight: null,
              photoUrl: null,
              goals: [{ id: 'g1', title: 'Agua', isPrivate: false, completed: true, measurementType: 'boolean', currentValue: 1, targetValue: 1 }],
            },
          ],
        },
      ]);
      mockCorePrisma.sideQuest.findMany.mockResolvedValue([]);
      mockHealthPrisma.userHealthProfile.findMany.mockResolvedValue([]);
      mockHealthPrisma.dailySteps.findMany.mockResolvedValue([]);
      mockHealthPrisma.workoutEntry.findMany.mockResolvedValue([]);
      mockHealthPrisma.mealEntry.findMany.mockResolvedValue([]);

      const res = makeRes();
      await getCurrentSquad(
        { user: { id: 'u1' }, query: { timezoneOffset: '180' }, params: {}, headers: {}, body: {} } as any,
        res
      );

      expect(res.statusCode).toBe(200);
      expect(mockCorePrisma.squadDailySnapshot.upsert).toHaveBeenCalledTimes(2);
      expect(res.body.squad.yesterdayWinner?.date).toBe('2026-12-05');
    } finally {
      vi.useRealTimers();
    }
  });

  it('marks hasActiveChallenge=false and challengeDay=0 when a member has no active challenge', async () => {
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    const squadCreatedAt = subDays(now, 3);

    mockCorePrisma.squadMember.findFirst.mockResolvedValueOnce({
      role: 'owner',
      squad: {
        id: 'sq-no-ch',
        name: 'Duelo Abandono',
        inviteCode: 'ABND1234',
        maxMembers: 2,
        status: 'active',
        createdById: 'u1',
        createdAt: squadCreatedAt,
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

    // Only u1 has an active challenge; u2 abandoned theirs
    mockCorePrisma.challenge.findMany.mockResolvedValue([
      {
        userId: 'u1',
        currentDay: 4,
        difficulty: 'Hard',
        streak: 3,
        dailyLogs: [{ date: today, status: 'pending', weight: null, photoUrl: null, goals: [] }],
      },
    ]);
    mockCorePrisma.sideQuest.findMany.mockResolvedValue([]);
    mockHealthPrisma.userHealthProfile.findMany.mockResolvedValue([]);
    mockHealthPrisma.dailySteps.findMany.mockResolvedValue([]);
    mockHealthPrisma.workoutEntry.findMany.mockResolvedValue([]);
    mockHealthPrisma.mealEntry.findMany.mockResolvedValue([]);

    const res = makeRes();
    await getCurrentSquad(
      { user: { id: 'u1' }, query: { date: today, timezoneOffset: '0' }, params: {}, headers: {}, body: {} } as any,
      res
    );

    expect(res.statusCode).toBe(200);
    const u1 = res.body.squad.members.find((m: any) => m.userId === 'u1');
    const u2 = res.body.squad.members.find((m: any) => m.userId === 'u2');
    expect(u1.hasActiveChallenge).toBe(true);
    expect(u1.challengeDay).toBe(4);
    expect(u2.hasActiveChallenge).toBe(false);
    expect(u2.challengeDay).toBe(0);
    expect(u2.difficulty).toBe('Sin reto');
  });
});
