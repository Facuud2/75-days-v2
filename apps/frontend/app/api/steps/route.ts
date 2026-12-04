import { handleRoute } from '@/lib/server/http';
import { getSteps, upsertDailySteps } from '@/lib/server/controllers/health/stepsController';

export async function GET(req: Request, context: any) {
  try {
    return await handleRoute(req, context, getSteps, { auth: true });
  } catch (error) {
    console.error('[/api/steps GET]', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function PUT(req: Request, context: any) {
  try {
    return await handleRoute(req, context, upsertDailySteps, { auth: true });
  } catch (error) {
    console.error('[/api/steps PUT]', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
