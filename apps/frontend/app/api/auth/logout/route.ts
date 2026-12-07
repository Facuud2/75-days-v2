import { handleRoute } from '@/lib/server/http';
import { logout } from '@/lib/server/controllers/core/authController';

export async function POST(req: Request, context: any) {
  try {
    return await handleRoute(req, context, logout, { auth: true });
  } catch (error) {
    console.error('[/api/auth/logout]', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
