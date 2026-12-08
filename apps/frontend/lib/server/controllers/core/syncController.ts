import { getCorePrisma } from '../../db';
import { ControllerRequest, ControllerResponse } from '../../http';
import { reportServerError } from '../../logger';
import { reconcileAndGetActiveChallenge } from '../../utils/dailyReset';
import { localChallengeDate, resolveUserTimezoneOffset } from '../../utils/challengeDate';
import {
  deduplicateSerializedQuests,
  fetchCachedAvailableQuestTemplates,
  questInclude,
  serializeQuest,
} from './questController';
import { buildUserProfilePayload } from './userController';

export const getCoreSync = async (
  req: ControllerRequest,
  res: ControllerResponse
) => {
  try {
    const prisma = getCorePrisma();
    const userId = req.user!.id;
    const includeProfile = String(req.query?.includeProfile) === 'true';
    const tzOffset = await resolveUserTimezoneOffset(
      userId,
      req.query?.timezoneOffset ?? req.headers?.['x-timezone-offset']
    );
    const now = new Date();
    const todayStr = localChallengeDate(tzOffset, now);

    const [challenge, rawQuests, availableQuests, profile] = await Promise.all([
      reconcileAndGetActiveChallenge(userId, tzOffset),
      prisma.sideQuest.findMany({
        where: { userId },
        orderBy: { startedAt: 'desc' },
        include: questInclude,
      }),
      fetchCachedAvailableQuestTemplates(),
      includeProfile ? buildUserProfilePayload(userId, todayStr) : Promise.resolve(null),
    ]);

    return res.json({
      syncVersion: 1,
      serverNow: now.toISOString(),
      serverToday: todayStr,
      timezoneOffset: tzOffset,
      challenge,
      quests: deduplicateSerializedQuests(
        rawQuests.map((q) => serializeQuest(q, tzOffset))
      ),
      availableQuests,
      profile,
    });
  } catch (error) {
    reportServerError(error, {
      source: 'syncController.getCoreSync',
      requestId: req.headers?.['x-request-id'],
      userId: req.user?.id,
    });
    return res.status(500).json({ error: 'Internal server error' });
  }
};
