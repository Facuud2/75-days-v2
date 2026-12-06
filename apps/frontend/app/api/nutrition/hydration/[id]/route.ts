import { handleRoute } from '@/lib/server/http';
import { deleteHydrationLog } from '@/lib/server/controllers/health/hydrationController';

export async function DELETE(req: Request, context: any) {
  try {
    return await handleRoute(req, context, deleteHydrationLog, {
      auth: true,
      requiredFeature: 'detailedHydration',
    });
  } catch (error) {
    console.error('[/api/nutrition/hydration/[id] DELETE]', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
