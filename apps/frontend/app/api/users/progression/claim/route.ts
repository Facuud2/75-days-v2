import { handleRoute } from '@/lib/server/http';
import { claimProgressionRewardHandler } from '@/lib/server/controllers/core/userController';

export async function POST(req: Request, context: any) {
  try {
    return await handleRoute(req, context, claimProgressionRewardHandler, { auth: true });
  } catch (error) {
    console.error('[/api/users/progression/claim POST]', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
