import { NextResponse } from "next/server";
import { clientOwnerScope, requireApiAuth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET() {
  const { user, error } = await requireApiAuth();
  if (error) return error;

  const scope = clientOwnerScope(user);

  const [clientsRaw, historyRaw] = await Promise.all([
    prisma.client.findMany({
      where: scope,
      orderBy: { updatedAt: "desc" },
      include: {
        assignedTo: { select: { id: true, name: true, email: true } },
        followUps: {
          where: { done: false },
          orderBy: { dueDate: "asc" },
          take: 1,
          select: { id: true, dueDate: true, note: true },
        },
      },
    }),
    prisma.stageHistory.findMany({
      where: { client: scope },
      orderBy: { createdAt: "desc" },
      take: 25,
      include: {
        client: { select: { id: true, name: true } },
        changedBy: { select: { id: true, name: true } },
      },
    }),
  ]);

  const clients = clientsRaw.map((c) => ({
    id: c.id,
    name: c.name,
    contactName: c.contactName,
    clientType: c.clientType,
    source: c.source,
    stage: c.stage,
    lossReason: c.lossReason,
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
    updatedAt: c.updatedAt.toISOString(),
  }));

  const history = historyRaw.map((h) => ({
    id: h.id,
    clientId: h.client.id,
    clientName: h.client.name,
    fromStage: h.fromStage,
    toStage: h.toStage,
    reason: h.reason,
    changedByName: h.changedBy.name,
    createdAt: h.createdAt.toISOString(),
  }));

  return NextResponse.json({ clients, history });
}
