import { handleRoute } from '@/lib/server/http';
import { equipCosmetics } from '@/lib/server/controllers/core/cosmeticsController';

export async function PATCH(req: Request, context: any) {
  try {
    return await handleRoute(req, context, equipCosmetics, { auth: true });
  } catch (error) {
    console.error('[/api/users/cosmetics/equip PATCH]', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
