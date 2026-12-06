import { handleRoute } from '@/lib/server/http';
import { createSquad, getCurrentSquad } from '@/lib/server/controllers/core/squadController';

export async function GET(req: Request, context: any) {
  try {
    return await handleRoute(req, context, getCurrentSquad, { auth: true });
  } catch (error) {
    console.error('[/api/squad GET]', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: Request, context: any) {
  try {
    return await handleRoute(req, context, createSquad, { auth: true });
  } catch (error) {
    console.error('[/api/squad POST]', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
