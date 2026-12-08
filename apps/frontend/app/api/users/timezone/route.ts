import { handleRoute } from '@/lib/server/http';
import { updateTimezone } from '@/lib/server/controllers/core/userController';

export async function PATCH(req: Request, context: any) {
  try {
    return await handleRoute(req, context, updateTimezone, { auth: true });
  } catch (error) {
    console.error('[/api/users/timezone PATCH]', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
