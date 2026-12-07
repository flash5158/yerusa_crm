import { notFound } from "next/navigation";
import { FISCAL_ACTIVITY_EXCLUSION, requirePageUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AppShell } from "@/components/AppShell";
import {
  ClientDossier,
  type ClientDossierData,
} from "@/components/ClientDossier";

export const dynamic = "force-dynamic";

export default async function ClientDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const user = await requirePageUser();

  const [client, vendors] = await Promise.all([
    prisma.client.findUnique({
      where: { id: params.id },
      include: {
        assignedTo: { select: { id: true, name: true, email: true } },
        stageHistory: {
          orderBy: { createdAt: "desc" },
          include: { changedBy: { select: { name: true } } },
        },
        followUps: {
          orderBy: [{ done: "asc" }, { dueDate: "asc" }],
          include: { user: { select: { name: true } } },
        },
        documents: {
          orderBy: { createdAt: "desc" },
        },
        quotes: {
          orderBy: { issueDate: "desc" },
          include: {
            _count: { select: { items: true } },
          },
        },
        invoices: {
          // El vendedor no recibe facturas: la condición vacía devuelve [].
          where: user.role === "ADMIN" ? {} : { id: { in: [] } },
          orderBy: { issueDate: "desc" },
          select: {
            id: true,
            invoiceNumber: true,
            ncf: true,
            ncfType: true,
            status: true,
            total: true,
            issueDate: true,
          },
        },
        activityLogs: {
          where: user.role === "ADMIN" ? {} : FISCAL_ACTIVITY_EXCLUSION,
          orderBy: { createdAt: "desc" },
          take: 100,
          include: {
            actor: { select: { id: true, name: true, role: true } },
          },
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

  if (!client) {
    notFound();
  }

  if (user.role !== "ADMIN" && client.assignedToId !== user.id) {
    notFound();
  }

  const initialClient: ClientDossierData = {
    id: client.id,
    name: client.name,
    contactName: client.contactName,
    rncOrCedula: client.rncOrCedula,
    clientType: client.clientType,
    phone: client.phone,
    email: client.email,
    address: client.address,
    source: client.source,
    stage: client.stage,
    lossReason: client.lossReason,
    estimatedValue: client.estimatedValue,
    requestSummary: client.requestSummary,
    notes: client.notes,
    assignedToId: client.assignedToId,
    assignedTo: client.assignedTo,
    createdAt: client.createdAt.toISOString(),
    updatedAt: client.updatedAt.toISOString(),
    stageHistory: client.stageHistory.map((h) => ({
      id: h.id,
      fromStage: h.fromStage,
      toStage: h.toStage,
      reason: h.reason,
      changedByName: h.changedBy.name,
      createdAt: h.createdAt.toISOString(),
    })),
    followUps: client.followUps.map((f) => ({
      id: f.id,
      dueDate: f.dueDate.toISOString(),
      note: f.note,
      done: f.done,
      completedAt: f.completedAt ? f.completedAt.toISOString() : null,
      userName: f.user.name,
    })),
    documents: client.documents.map((d) => ({
      id: d.id,
      name: d.name,
      url: d.url,
      note: d.note,
      createdAt: d.createdAt.toISOString(),
    })),
    quotes: client.quotes.map((q) => ({
      id: q.id,
      quoteNumber: q.quoteNumber,
      status: q.status,
      currency: q.currency,
      exchangeRate: q.exchangeRate,
      issueDate: q.issueDate.toISOString(),
      validUntil: q.validUntil ? q.validUntil.toISOString() : null,
      total: q.total,
      itemsCount: q._count.items,
    })),
    invoices: client.invoices.map((inv) => ({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      ncf: inv.ncf,
      ncfType: inv.ncfType,
      status: inv.status,
      total: inv.total,
      issueDate: inv.issueDate.toISOString(),
    })),
    activityLogs: client.activityLogs.map((a) => ({
      id: a.id,
      action: a.action,
      entityType: a.entityType,
      detail: a.detail,
      actorName: a.actor.name,
      createdAt: a.createdAt.toISOString(),
    })),
  };

  return (
    <AppShell user={user}>
      <ClientDossier
        initialClient={initialClient}
        vendors={vendors}
        isAdmin={user.role === "ADMIN"}
        currentUserId={user.id}
      />
    </AppShell>
  );
}
