import { activityOwnerScope, requirePageUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AppShell } from "@/components/AppShell";
import {
  ActivityLogView,
  type ActivityLogRow,
} from "@/components/ActivityLogView";

export const dynamic = "force-dynamic";

export default async function ActivityPage() {
  const user = await requirePageUser();
  const isAdmin = user.role === "ADMIN";

  const [logsRaw, actors] = await Promise.all([
    prisma.activityLog.findMany({
      where: activityOwnerScope(user),
      orderBy: { createdAt: "desc" },
      take: 250,
      include: {
        actor: { select: { id: true, name: true, role: true } },
        client: { select: { id: true, name: true } },
      },
    }),
    isAdmin
      ? prisma.user.findMany({
          orderBy: { name: "asc" },
          select: { id: true, name: true },
        })
      : Promise.resolve([]),
  ]);

  const initialActivities: ActivityLogRow[] = logsRaw.map((a) => ({
    id: a.id,
    actorId: a.actorId,
    actorName: a.actor.name,
    actorRole: a.actor.role,
    action: a.action,
    entityType: a.entityType,
    entityId: a.entityId,
    clientId: a.clientId,
    clientName: a.client?.name ?? null,
    detail: a.detail,
    createdAt: a.createdAt.toISOString(),
  }));

  return (
    <AppShell user={user}>
      <ActivityLogView
        initialActivities={initialActivities}
        actors={actors}
        isAdmin={isAdmin}
      />
    </AppShell>
  );
}
