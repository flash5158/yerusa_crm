import React, { Suspense } from "react";
import { clientOwnerScope, requirePageUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AppShell } from "@/components/AppShell";
import {
  ClientsDirectory,
  type DirectoryClientRow,
} from "@/components/ClientsDirectory";

export const dynamic = "force-dynamic";

export default async function ClientsPage() {
  const user = await requirePageUser();

  const scope = clientOwnerScope(user);

  const [clientsRaw, vendors] = await Promise.all([
    prisma.client.findMany({
      where: scope,
      orderBy: { updatedAt: "desc" },
      include: {
        assignedTo: { select: { id: true, name: true } },
        followUps: {
          where: { done: false },
          orderBy: { dueDate: "asc" },
          take: 1,
          select: { id: true, dueDate: true, note: true },
        },
        _count: {
          select: { quotes: true },
        },
      },
    }),
    user.role === "ADMIN"
      ? prisma.user.findMany({
          where: { active: true },
          orderBy: { name: "asc" },
          select: { id: true, name: true },
        })
      : Promise.resolve([]),
  ]);

  const initialClients: DirectoryClientRow[] = clientsRaw.map((c) => ({
    id: c.id,
    name: c.name,
    contactName: c.contactName,
    rncOrCedula: c.rncOrCedula,
    clientType: c.clientType,
    phone: c.phone,
    email: c.email,
    source: c.source,
    stage: c.stage,
    estimatedValue: c.estimatedValue,
    requestSummary: c.requestSummary,
    assignedToId: c.assignedToId,
    assignedTo: c.assignedTo,
    nextFollowUp: c.followUps[0]
      ? {
          id: c.followUps[0].id,
          dueDate: c.followUps[0].dueDate.toISOString(),
          note: c.followUps[0].note,
        }
      : null,
    quotesCount: c._count.quotes,
  }));

  return (
    <AppShell user={user}>
      <Suspense fallback={<div className="card card-body">Cargando cartera...</div>}>
        <ClientsDirectory
          initialClients={initialClients}
          vendors={vendors}
          isAdmin={user.role === "ADMIN"}
          currentUserId={user.id}
        />
      </Suspense>
    </AppShell>
  );
}
