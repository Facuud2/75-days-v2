import { handleRoute } from '@/lib/server/http';
import { joinSquad } from '@/lib/server/controllers/core/squadController';

export async function POST(req: Request, context: any) {
  try {
    return await handleRoute(req, context, joinSquad, { auth: true });
  } catch (error) {
    console.error('[/api/squad/join POST]', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
