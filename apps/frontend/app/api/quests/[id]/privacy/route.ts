import { handleRoute } from '@/lib/server/http';
import { updateQuestPrivacy } from '@/lib/server/controllers/core/questController';

export async function PATCH(req: Request, context: any) {
  try {
    return await handleRoute(req, context, updateQuestPrivacy, { auth: true });
  } catch (error) {
    console.error('[/api/quests/[questId]/privacy PATCH]', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
