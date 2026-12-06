import { handleRoute } from '@/lib/server/http';
import { getPublicProfileHandler } from '@/lib/server/controllers/core/publicProfileController';

export async function GET(req: Request, context: any) {
  try {
    return await handleRoute(req, context, getPublicProfileHandler, {
      auth: false,
      rateLimit: 'external',
    });
  } catch (error) {
    console.error('[/api/public/profile/[handle] GET]', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
