import { handleRoute } from '@/lib/server/http';
import { purchaseCosmetic } from '@/lib/server/controllers/core/cosmeticsController';

export async function POST(req: Request, context: any) {
  try {
    return await handleRoute(req, context, purchaseCosmetic, { auth: true });
  } catch (error) {
    console.error('[/api/users/cosmetics/purchase POST]', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
