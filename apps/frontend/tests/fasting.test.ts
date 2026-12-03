import { describe, expect, it } from 'vitest';
import {
  computeFastingClock,
  computeFastingStats,
  formatClockHHMMSS,
  formatDurationShort,
  getFastingPhase,
  MAX_FASTING_HOURS,
  MAX_FASTING_MINUTES,
  MAX_FASTING_MS,
  type FastingSessionLike,
} from '../lib/utils/fasting';

describe('fasting domain utilities', () => {
  it('enforces the 48h hard cap on computeFastingClock', () => {
    const start = new Date('2026-12-01T10:00:00Z');
    const sixtyHoursLater = start.getTime() + 60 * 3600 * 1000;

    const clock = computeFastingClock(
      {
        startedAt: start.toISOString(),
        mode: 'countup',
        targetHours: null,
      },
      sixtyHoursLater
    );

    expect(clock.isCappedAt48h).toBe(true);
    expect(clock.elapsedMs).toBe(MAX_FASTING_MS);
    expect(clock.elapsedMinutes).toBe(MAX_FASTING_MINUTES);
    expect(clock.formattedElapsed).toBe('48:00:00');
    expect(clock.progressPct).toBe(100);
  });

  it('computes countdown remaining, progress, and overtime after goal is met', () => {
    const start = new Date('2026-12-01T21:00:00Z');

    // At 12h elapsed of a 16h fast
    const mid = computeFastingClock(
      { startedAt: start.toISOString(), mode: 'countdown', targetHours: 16 },
      start.getTime() + 12 * 3600 * 1000
    );
    expect(mid.isGoalMet).toBe(false);
    expect(mid.formattedElapsed).toBe('12:00:00');
    expect(mid.formattedRemaining).toBe('04:00:00');
    expect(mid.progressPct).toBe(75);
    expect(mid.overtimeMs).toBe(0);

    // At 18h30m elapsed of a 16h fast
    const over = computeFastingClock(
      { startedAt: start.toISOString(), mode: 'countdown', targetHours: 16 },
      start.getTime() + (18 * 3600 + 30 * 60) * 1000
    );
    expect(over.isGoalMet).toBe(true);
    expect(over.remainingMs).toBe(0);
    expect(over.formattedOvertime).toBe('02:30:00');
    expect(over.progressPct).toBe(100);
  });

  it('maps metabolic phases across 0-48h boundaries', () => {
    expect(getFastingPhase(30).label).toBe('Digestión');
    expect(getFastingPhase(6 * 60).label).toBe('Post-absorción');
    expect(getFastingPhase(13 * 60).label).toBe('Quema de grasa');
    expect(getFastingPhase(18 * 60).label).toBe('Cetosis ligera');
    expect(getFastingPhase(30 * 60).label).toBe('Autofagia profunda');
    expect(getFastingPhase(MAX_FASTING_HOURS * 60).nextMilestoneHours).toBeNull();
  });

  it('formats durations and HH:MM:SS clocks accurately', () => {
    expect(formatClockHHMMSS(0)).toBe('00:00:00');
    expect(formatClockHHMMSS((16 * 3600 + 5 * 60 + 9) * 1000)).toBe('16:05:09');
    expect(formatDurationShort(45)).toBe('45m');
    expect(formatDurationShort(16 * 60)).toBe('16h');
    expect(formatDurationShort(16 * 60 + 20)).toBe('16h 20m');
  });

  it('computes fasting statistics, streak, 7-day series, and weekday breakdown', () => {
    const today = '2026-12-02';
    const sessions: FastingSessionLike[] = [
      {
        id: '1',
        date: '2026-12-02',
        mode: 'countdown',
        targetHours: 16,
        startedAt: new Date(2026, 11, 1, 21, 0, 0).toISOString(),
        endedAt: new Date(2026, 11, 2, 13, 0, 0).toISOString(),
        durationMin: 16 * 60,
        status: 'completed',
      },
      {
        id: '2',
        date: '2026-12-01',
        mode: 'countdown',
        targetHours: 18,
        startedAt: new Date(2026, 10, 30, 21, 0, 0).toISOString(),
        endedAt: new Date(2026, 11, 1, 15, 0, 0).toISOString(),
        durationMin: 18 * 60,
        status: 'completed',
      },
      {
        id: 'cancelled',
        date: '2026-11-30',
        mode: 'countdown',
        targetHours: 16,
        startedAt: new Date(2026, 10, 30, 10, 0, 0).toISOString(),
        endedAt: new Date(2026, 10, 30, 10, 5, 0).toISOString(),
        durationMin: 5,
        status: 'cancelled',
      },
    ];

    const stats = computeFastingStats(sessions, today);
    expect(stats.totalCompleted).toBe(2);
    expect(stats.totalHours).toBe(34);
    expect(stats.avgDurationHours).toBe(17);
    expect(stats.longestDurationHours).toBe(18);
    expect(stats.currentStreakDays).toBe(2);
    expect(stats.typicalStartTime).toBe('21:00');
    expect(stats.typicalEndTime).toBe('14:00');
    expect(stats.last7Days).toHaveLength(7);
    expect(stats.last7Days[6].date).toBe(today);
    expect(stats.last7Days[6].hours).toBe(16);
    expect(stats.weekdayBreakdown).toHaveLength(7);
  });
});
