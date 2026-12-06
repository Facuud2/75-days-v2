import { handleRoute } from '@/lib/server/http';
import { updateHydrationGoal } from '@/lib/server/controllers/health/hydrationController';

export async function PUT(req: Request, context: any) {
  try {
    return await handleRoute(req, context, updateHydrationGoal, {
      auth: true,
      requiredFeature: 'detailedHydration',
    });
  } catch (error) {
    console.error('[/api/nutrition/hydration/goal PUT]', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
