import { handleRoute } from '@/lib/server/http';
import { getChallengeHistory } from '@/lib/server/controllers/core/challengeController';

export async function GET(req: Request, context: any) {
  try {
    return await handleRoute(req, context, getChallengeHistory, { auth: true });
  } catch (error) {
    console.error('[/api/challenges/history]', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
