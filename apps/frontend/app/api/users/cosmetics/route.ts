import { handleRoute } from '@/lib/server/http';
import { getUserCosmetics } from '@/lib/server/controllers/core/cosmeticsController';

export async function GET(req: Request, context: any) {
  try {
    return await handleRoute(req, context, getUserCosmetics, { auth: true });
  } catch (error) {
    console.error('[/api/users/cosmetics GET]', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
