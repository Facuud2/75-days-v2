import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockUserFindUnique = vi.fn();
const mockUserUpdateMany = vi.fn();
const mockUserUpdate = vi.fn();

vi.mock('../lib/server/db', () => ({
  getCorePrisma: () => ({
    user: {
      findUnique: mockUserFindUnique,
      updateMany: mockUserUpdateMany,
      update: mockUserUpdate,
    },
  }),
  getHealthPrisma: () => ({}),
}));

import {
  TIMEZONE_CHANGE_COOLDOWN_MS,
  localChallengeDate,
  resolveUserTimezoneOffset,
  updateUserTimezoneOffset,
} from '../lib/server/utils/challengeDate';
import {
  getAuthoritativeDateString,
  msUntilNextAuthoritativeMidnight,
} from '../lib/utils/date';
import { useSquadStore } from '../store/useSquadStore';
import { squadService } from '../lib/api/squad';

describe('timezone lock and anti-cheat cooldown', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('ignores client-supplied timezoneOffset once user timezone is locked in DB', async () => {
    mockUserFindUnique.mockResolvedValue({ timezoneOffset: 180 }); // UTC-3

    // Emulator in UTC (0) or attacker spoofing UTC+14 (-840)
    const resolvedFromEmulator = await resolveUserTimezoneOffset('u1', 0);
    const resolvedFromAttacker = await resolveUserTimezoneOffset('u1', -840);

    expect(resolvedFromEmulator).toBe(180);
    expect(resolvedFromAttacker).toBe(180);
    expect(mockUserUpdateMany).not.toHaveBeenCalled();
  });

  it('locks initial timezoneOffset atomically when user has none', async () => {
    mockUserFindUnique.mockResolvedValue({ timezoneOffset: null });
    mockUserUpdateMany.mockResolvedValue({ count: 1 });

    const resolved = await resolveUserTimezoneOffset('u1', 180);

    expect(resolved).toBe(180);
    expect(mockUserUpdateMany).toHaveBeenCalledWith({
      where: { id: 'u1', timezoneOffset: null },
      data: expect.objectContaining({ timezoneOffset: 180 }),
    });
  });

  it('rejects timezone change within 24h cooldown', async () => {
    mockUserFindUnique.mockResolvedValue({
      timezoneOffset: 180,
      timezoneUpdatedAt: new Date(Date.now() - 2 * 60 * 60 * 1000), // 2h ago
    });

    const result = await updateUserTimezoneOffset('u1', -840);

    expect(result.updated).toBe(false);
    expect(result.timezoneOffset).toBe(180);
    expect(result.cooldownRemainingMs).toBeGreaterThan(0);
    expect(mockUserUpdate).not.toHaveBeenCalled();
  });

  it('allows timezone change after 24h cooldown expires', async () => {
    mockUserFindUnique.mockResolvedValue({
      timezoneOffset: 0,
      timezoneUpdatedAt: new Date(Date.now() - TIMEZONE_CHANGE_COOLDOWN_MS - 1000),
    });
    mockUserUpdate.mockResolvedValue({ timezoneOffset: 180 });

    const result = await updateUserTimezoneOffset('u1', 180);

    expect(result.updated).toBe(true);
    expect(result.timezoneOffset).toBe(180);
    expect(result.cooldownRemainingMs).toBe(0);
    expect(mockUserUpdate).toHaveBeenCalledTimes(1);
  });
});

describe('authoritative client date & rollover', () => {
  it('computes the locked UTC-3 date even on a UTC device after 21:00 ART', () => {
    // 2026-12-08T01:30:00Z == 2026-12-07 22:30 in UTC-3 (offset 180)
    const utcInstant = Date.parse('2026-12-08T01:30:00.000Z');
    expect(localChallengeDate(180, new Date(utcInstant))).toBe('2026-12-07');
    expect(getAuthoritativeDateString(180, 0, utcInstant)).toBe('2026-12-07');

    // After 00:00 ART (03:00Z), rolls over to 2026-12-08
    const afterMidnightArt = Date.parse('2026-12-08T03:00:01.000Z');
    expect(getAuthoritativeDateString(180, 0, afterMidnightArt)).toBe('2026-12-08');
  });

  it('calculates remaining ms until next authoritative midnight', () => {
    // 23:59:00 ART = 02:59:00Z
    const oneMinBeforeMidnight = Date.parse('2026-12-08T02:59:00.000Z');
    const ms = msUntilNextAuthoritativeMidnight(180, 0, oneMinBeforeMidnight);
    expect(ms).toBe(61_000);
  });
});

describe('useSquadStore day rollover', () => {
  beforeEach(() => {
    useSquadStore.getState().reset();
    vi.restoreAllMocks();
  });

  it('does not pin yesterday selectedDate across day rollover when user did not pick a historical date', async () => {
    const spy = vi
      .spyOn(squadService, 'getCurrentSquad')
      .mockResolvedValueOnce({
        squad: {
          id: 'sq1',
          name: 'Duelo',
          inviteCode: 'ABC123',
          maxMembers: 2,
          status: 'active',
          createdById: 'u1',
          createdAt: '2026-12-01T00:00:00.000Z',
          today: '2026-12-07',
          selectedDate: '2026-12-07',
          metric: 'score',
          myRole: 'owner',
          members: [],
          historyDays: [],
          yesterdayWinner: null,
        },
      })
      .mockResolvedValueOnce({
        squad: {
          id: 'sq1',
          name: 'Duelo',
          inviteCode: 'ABC123',
          maxMembers: 2,
          status: 'active',
          createdById: 'u1',
          createdAt: '2026-12-01T00:00:00.000Z',
          today: '2026-12-08',
          selectedDate: '2026-12-08',
          metric: 'score',
          myRole: 'owner',
          members: [],
          historyDays: [],
          yesterdayWinner: null,
        },
      });

    await useSquadStore.getState().fetchSquad();
    expect(useSquadStore.getState().selectedDate).toBe('2026-12-07');

    // Next day silent refresh without passing date must send undefined (not '2026-12-07')
    await useSquadStore.getState().fetchSquad(undefined, undefined, { silent: true });
    expect(spy).toHaveBeenNthCalledWith(2, { date: undefined, metric: 'score' });
    expect(useSquadStore.getState().selectedDate).toBe('2026-12-08');
  });

  it('preserves manual historical date navigation when user explicitly selects a past date', async () => {
    const spy = vi.spyOn(squadService, 'getCurrentSquad').mockResolvedValue({
      squad: {
        id: 'sq1',
        name: 'Duelo',
        inviteCode: 'ABC123',
        maxMembers: 2,
        status: 'active',
        createdById: 'u1',
        createdAt: '2026-12-01T00:00:00.000Z',
        today: '2026-12-08',
        selectedDate: '2026-12-06',
        metric: 'score',
        myRole: 'owner',
        members: [],
        historyDays: [],
        yesterdayWinner: null,
      },
    });

    await useSquadStore.getState().fetchSquad();
    await useSquadStore.getState().setSelectedDate('2026-12-06');
    await useSquadStore.getState().fetchSquad(undefined, undefined, { silent: true });

    expect(spy).toHaveBeenLastCalledWith({ date: '2026-12-06', metric: 'score' });
  });
});
