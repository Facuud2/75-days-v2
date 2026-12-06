import { handleRoute } from '@/lib/server/http';
import { simulateDay } from '@/lib/server/controllers/core/devController';

export async function POST(req: Request, context: any) {
  try {
    return await handleRoute(req, context, simulateDay, {
      auth: true,
      devOnly: true,
    });
  } catch (error) {
    console.error('[/api/dev/simulate-day]', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
