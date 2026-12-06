import { handleRoute } from '@/lib/server/http';
import { updatePublicProfileSettings } from '@/lib/server/controllers/core/publicProfileController';

export async function PATCH(req: Request, context: any) {
  try {
    return await handleRoute(req, context, updatePublicProfileSettings, {
      auth: true,
    });
  } catch (error) {
    console.error('[/api/users/profile/public PATCH]', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
