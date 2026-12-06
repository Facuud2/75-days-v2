import { handleRoute } from '@/lib/server/http';
import { updateGoalPrivacy } from '@/lib/server/controllers/core/logController';

export async function PATCH(req: Request, context: any) {
  try {
    return await handleRoute(req, context, updateGoalPrivacy, { auth: true });
  } catch (error) {
    console.error('[/api/logs/goals/[goalId]/privacy PATCH]', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
