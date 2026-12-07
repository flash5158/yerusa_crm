import React from "react";
import { redirect } from "next/navigation";
import { clientOwnerScope, requirePageUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AppShell } from "@/components/AppShell";
import {
  InvoicesList,
  type InvoiceListRow,
  type SequenceAlertSummary,
} from "@/components/InvoicesList";
import { computeSequenceHealth } from "@/lib/invoices";

export const dynamic = "force-dynamic";

export default async function InvoicesPage() {
  const user = await requirePageUser();
  if (user.role !== "ADMIN") {
    redirect("/");
  }

  const scope = clientOwnerScope(user);

  const [invoicesRaw, vendors, sequences] = await Promise.all([
    prisma.invoice.findMany({
      where: { client: scope },
      orderBy: [{ issueDate: "desc" }, { createdAt: "desc" }],
      include: {
        client: {
          select: {
            id: true,
            name: true,
            assignedToId: true,
            assignedTo: { select: { name: true } },
          },
        },
        quote: { select: { quoteNumber: true } },
        _count: { select: { creditNotes: true } },
      },
    }),
    user.role === "ADMIN"
      ? prisma.user.findMany({
          where: { active: true },
          orderBy: { name: "asc" },
          select: { id: true, name: true },
        })
      : Promise.resolve([]),
    user.role === "ADMIN"
      ? prisma.ncfSequence.findMany({
          where: { active: true },
          orderBy: { ncfType: "asc" },
        })
      : Promise.resolve([]),
  ]);

  const initialInvoices: InvoiceListRow[] = invoicesRaw.map((inv) => ({
    id: inv.id,
    invoiceNumber: inv.invoiceNumber,
    ncf: inv.ncf,
    ncfSeries: inv.ncfSeries,
    ncfType: inv.ncfType,
    status: inv.status,
    isElectronic: inv.isElectronic,
    isRfce: inv.isRfce,
    issueDate: inv.issueDate.toISOString(),
    total: inv.total,
    itbisAmount: inv.itbisAmount,
    buyerName: inv.buyerName,
    buyerRncOrCedula: inv.buyerRncOrCedula,
    simulatedTrackId: inv.simulatedTrackId,
    client: {
      id: inv.client.id,
      name: inv.client.name,
      assignedToId: inv.client.assignedToId,
      assignedToName: inv.client.assignedTo.name,
    },
    quoteNumber: inv.quote?.quoteNumber ?? null,
    creditNotesCount: inv._count.creditNotes,
  }));

  const now = new Date();
  const isAdmin = user.role === "ADMIN";
  const sequenceAlerts: SequenceAlertSummary[] = isAdmin
    ? sequences
        .map((seq) => {
          const health = computeSequenceHealth(seq, now);
          return {
            id: seq.id,
            ncfType: seq.ncfType,
            remaining: health.remaining,
            totalRange: health.totalRange,
            isExpired: health.isExpired,
            isExhausted: health.isExhausted,
            isLow: health.isLow,
          };
        })
        .filter((s) => s.isLow || s.isExpired || s.isExhausted)
        .map(
          ({ id, ncfType, remaining, totalRange, isExpired, isExhausted }) => ({
            id,
            ncfType,
            remaining,
            totalRange,
            isExpired,
            isExhausted,
          })
        )
    : [];

  return (
    <AppShell user={user}>
      <InvoicesList
        initialInvoices={initialInvoices}
        vendors={vendors}
        sequenceAlerts={sequenceAlerts}
        isAdmin={isAdmin}
      />
    </AppShell>
  );
}
