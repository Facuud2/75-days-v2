import { handleRoute } from '@/lib/server/http';
import { updateActiveFasting } from '@/lib/server/controllers/health/fastingController';

export async function PATCH(req: Request, context: any) {
  try {
    return await handleRoute(req, context, updateActiveFasting, {
      auth: true,
      requiredFeature: 'intermittentFasting',
    });
  } catch (error) {
    console.error('[/api/nutrition/fasting/active PATCH]', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
