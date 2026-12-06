import { handleRoute } from '@/lib/server/http';
import {
  getHydrationForDay,
  logHydration,
} from '@/lib/server/controllers/health/hydrationController';

export async function GET(req: Request, context: any) {
  try {
    return await handleRoute(req, context, getHydrationForDay, { auth: true });
  } catch (error) {
    console.error('[/api/nutrition/hydration GET]', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: Request, context: any) {
  try {
    return await handleRoute(req, context, logHydration, {
      auth: true,
      requiredFeature: 'detailedHydration',
    });
  } catch (error) {
    console.error('[/api/nutrition/hydration POST]', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
