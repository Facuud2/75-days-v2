import { handleRoute } from '@/lib/server/http';
import { leaveSquad } from '@/lib/server/controllers/core/squadController';

export async function POST(req: Request, context: any) {
  try {
    return await handleRoute(req, context, leaveSquad, { auth: true });
  } catch (error) {
    console.error('[/api/squad/leave POST]', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
