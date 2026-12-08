import { handleRoute } from '@/lib/server/http';
import { getCorePrisma } from '@/lib/server/db';
import { getSquadRevision } from '@/lib/server/utils/squadRealtime';

export async function GET(req: Request, context: any) {
  return handleRoute(
    req,
    context,
    async (controllerReq, res) => {
      const prisma = getCorePrisma();
      const membership = await prisma.squadMember.findFirst({
        where: {
          userId: controllerReq.user!.id,
          squad: { status: 'active' },
        },
        select: { squadId: true },
      });

      if (!membership) {
        return res.json({ revision: null });
      }

      const revision = await getSquadRevision(membership.squadId);
      return res.json({ revision });
    },
    { auth: true }
  );
}
