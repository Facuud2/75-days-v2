import { handleRoute } from '@/lib/server/http';
import { startFasting } from '@/lib/server/controllers/health/fastingController';

export async function POST(req: Request, context: any) {
  try {
    return await handleRoute(req, context, startFasting, {
      auth: true,
      requiredFeature: 'intermittentFasting',
    });
  } catch (error) {
    console.error('[/api/nutrition/fasting/start POST]', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
