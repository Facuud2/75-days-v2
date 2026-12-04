import { handleRoute } from '@/lib/server/http';
import { updateStepGoal } from '@/lib/server/controllers/health/stepsController';

export async function PUT(req: Request, context: any) {
  try {
    return await handleRoute(req, context, updateStepGoal, { auth: true });
  } catch (error) {
    console.error('[/api/steps/goal PUT]', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
