import { handleRoute } from '@/lib/server/http';
import { adjustProgression } from '@/lib/server/controllers/core/devController';

export async function POST(req: Request, context: any) {
  try {
    return await handleRoute(req, context, adjustProgression, {
      auth: true,
      devOnly: true,
    });
  } catch (error) {
    console.error('[/api/dev/adjust-progression]', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
