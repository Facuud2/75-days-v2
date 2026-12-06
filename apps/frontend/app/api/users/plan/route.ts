import { handleRoute } from '@/lib/server/http';
import { getUserPlan, updateUserPlan } from '@/lib/server/controllers/core/userController';

export async function GET(req: Request, context: any) {
  try {
    return await handleRoute(req, context, getUserPlan, { auth: true });
  } catch (error) {
    console.error('[/api/users/plan GET]', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(req: Request, context: any) {
  try {
    return await handleRoute(req, context, updateUserPlan, { auth: true, devOnly: true });
  } catch (error) {
    console.error('[/api/users/plan PATCH]', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
