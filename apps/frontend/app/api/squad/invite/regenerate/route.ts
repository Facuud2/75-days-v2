import { handleRoute } from '@/lib/server/http';
import { regenerateInviteCode } from '@/lib/server/controllers/core/squadController';

export async function POST(req: Request, context: any) {
  try {
    return await handleRoute(req, context, regenerateInviteCode, { auth: true });
  } catch (error) {
    console.error('[/api/squad/invite/regenerate POST]', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
