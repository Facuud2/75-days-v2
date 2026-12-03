import { handleRoute } from '@/lib/server/http';
import { endFasting } from '@/lib/server/controllers/health/fastingController';

export async function POST(req: Request, context: any) {
  try {
    return await handleRoute(req, context, endFasting, { auth: true });
  } catch (error) {
    console.error('[/api/nutrition/fasting/end POST]', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
