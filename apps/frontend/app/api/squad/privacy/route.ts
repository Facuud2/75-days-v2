import { handleRoute } from '@/lib/server/http';
import { updateMemberPrivacy } from '@/lib/server/controllers/core/squadController';

export async function PATCH(req: Request, context: any) {
  try {
    return await handleRoute(req, context, updateMemberPrivacy, { auth: true });
  } catch (error) {
    console.error('[/api/squad/privacy PATCH]', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
