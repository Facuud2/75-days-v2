import { handleRoute } from '@/lib/server/http';
import { getFastingOverview } from '@/lib/server/controllers/health/fastingController';

export async function GET(req: Request, context: any) {
  try {
    return await handleRoute(req, context, getFastingOverview, { auth: true });
  } catch (error) {
    console.error('[/api/nutrition/fasting GET]', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
