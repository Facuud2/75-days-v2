import { subMinutes } from 'date-fns';
import { getCorePrisma } from '../db';

export const TIMEZONE_CHANGE_COOLDOWN_MS = 24 * 60 * 60 * 1000;

export function localChallengeDate(timezoneOffset?: unknown, now: Date = new Date()): string {
  const offset =
    typeof timezoneOffset === 'number' && Number.isFinite(timezoneOffset)
      ? timezoneOffset
      : 0;
  return subMinutes(now, offset).toISOString().slice(0, 10);
}

export function parseTimezoneOffset(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const offset = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(offset)) return undefined;
  const rounded = Math.trunc(offset);
  if (rounded < -840 || rounded > 720) return undefined;
  return rounded;
}

/**
 * Resolves the authoritative timezone offset (in minutes, JS `getTimezoneOffset`
 * convention) for a user. Once locked on `User.timezoneOffset`, subsequent
 * requests ignore client-supplied offsets so changing a device's clock/timezone
 * (or using an emulator in UTC) cannot shift day boundaries or bypass daily reset.
 */
export async function resolveUserTimezoneOffset(
  userId: string,
  clientTimezoneOffset?: unknown
): Promise<number> {
  const parsedClient = parseTimezoneOffset(clientTimezoneOffset);

  try {
    const prisma = getCorePrisma() as any;
    if (!userId || typeof prisma?.user?.findUnique !== 'function') {
      return parsedClient ?? 0;
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { timezoneOffset: true },
    });

    if (typeof user?.timezoneOffset === 'number' && Number.isFinite(user.timezoneOffset)) {
      return user.timezoneOffset;
    }

    if (typeof parsedClient === 'number') {
      if (typeof prisma.user.updateMany === 'function') {
        await prisma.user.updateMany({
          where: { id: userId, timezoneOffset: null },
          data: {
            timezoneOffset: parsedClient,
            timezoneUpdatedAt: new Date(),
          },
        });
      }
      return parsedClient;
    }
  } catch {
    // Fall back gracefully if DB lookup fails in constrained/mocked contexts
  }

  return 0;
}

export interface TimezoneUpdateResult {
  updated: boolean;
  timezoneOffset: number;
  cooldownRemainingMs: number;
  nextAllowedAt: string | null;
}

/**
 * Explicitly updates a user's locked timezone offset (e.g. when traveling or
 * correcting an initial emulator timezone) with a 24h anti-cheat cooldown.
 */
export async function updateUserTimezoneOffset(
  userId: string,
  rawNextOffset: unknown
): Promise<TimezoneUpdateResult> {
  const nextOffset = parseTimezoneOffset(rawNextOffset);
  if (typeof nextOffset !== 'number') {
    throw new Error('Invalid timezoneOffset');
  }

  const prisma = getCorePrisma() as any;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { timezoneOffset: true, timezoneUpdatedAt: true },
  });

  if (!user) {
    throw new Error('User not found');
  }

  if (user.timezoneOffset === nextOffset) {
    return {
      updated: false,
      timezoneOffset: nextOffset,
      cooldownRemainingMs: 0,
      nextAllowedAt: null,
    };
  }

  if (typeof user.timezoneOffset === 'number' && user.timezoneUpdatedAt) {
    const elapsed = Date.now() - new Date(user.timezoneUpdatedAt).getTime();
    if (elapsed < TIMEZONE_CHANGE_COOLDOWN_MS) {
      const cooldownRemainingMs = TIMEZONE_CHANGE_COOLDOWN_MS - elapsed;
      return {
        updated: false,
        timezoneOffset: user.timezoneOffset,
        cooldownRemainingMs,
        nextAllowedAt: new Date(Date.now() + cooldownRemainingMs).toISOString(),
      };
    }
  }

  await prisma.user.update({
    where: { id: userId },
    data: {
      timezoneOffset: nextOffset,
      timezoneUpdatedAt: new Date(),
    },
  });

  return {
    updated: true,
    timezoneOffset: nextOffset,
    cooldownRemainingMs: 0,
    nextAllowedAt: null,
  };
}
