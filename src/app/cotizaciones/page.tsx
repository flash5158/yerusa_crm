import React, { Suspense } from "react";
import { clientOwnerScope, requirePageUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AppShell } from "@/components/AppShell";
import { QuotesList, type QuoteListRow } from "@/components/QuotesList";
import { convertQuoteLinesForInvoice, formatTravelersSummary } from "@/lib/quotes";

export const dynamic = "force-dynamic";

export default async function QuotesPage() {
  const user = await requirePageUser();

  const scope = clientOwnerScope(user);

  const [quotesRaw, clientsRaw, vendors] = await Promise.all([
    prisma.quote.findMany({
      where: { client: scope },
      orderBy: [{ issueDate: "desc" }, { createdAt: "desc" }],
      include: {
        client: {
          select: {
            id: true,
            name: true,
            contactName: true,
            assignedToId: true,
            assignedTo: { select: { name: true } },
          },
        },
        items: { orderBy: { lineOrder: "asc" } },
        travelers: {
          orderBy: { order: "asc" },
          select: { category: true },
        },
        invoices: {
          where:
            user.role === "ADMIN"
              ? { status: { not: "ANULADA" } }
              : { id: { in: [] } },
          orderBy: { issueDate: "desc" },
          take: 1,
          select: {
            id: true,
            invoiceNumber: true,
            ncf: true,
            ncfType: true,
          },
        },
        _count: { select: { items: true, travelers: true } },
      },
    }),
    prisma.client.findMany({
      where: scope,
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        contactName: true,
        clientType: true,
        rncOrCedula: true,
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

  const initialQuotes: QuoteListRow[] = quotesRaw.map((q) => {
    let dopEquivalent = q.total;
    if (q.currency === "USD" && q.exchangeRate && q.exchangeRate > 0) {
      try {
        dopEquivalent = convertQuoteLinesForInvoice({
          items: q.items,
          travelers: q.travelers,
          currency: q.currency,
          exchangeRate: q.exchangeRate,
        }).total;
      } catch {
        dopEquivalent = q.total * q.exchangeRate;
      }
    }
    return {
      id: q.id,
      quoteNumber: q.quoteNumber,
      orderNumber: q.orderNumber,
      status: q.status,
      currency: q.currency,
      exchangeRate: q.exchangeRate,
      dopEquivalent,
      issueDate: q.issueDate.toISOString(),
      validUntil: q.validUntil ? q.validUntil.toISOString() : null,
      travelDate: q.travelDate ? q.travelDate.toISOString() : null,
      subtotalTaxable: q.subtotalTaxable,
      subtotalExempt: q.subtotalExempt,
      itbisAmount: q.itbisAmount,
      total: q.total,
      notes: q.notes,
      client: {
        id: q.client.id,
        name: q.client.name,
        contactName: q.client.contactName,
        assignedToId: q.client.assignedToId,
        assignedToName: q.client.assignedTo.name,
      },
      itemsCount: q._count.items,
      travelersCount: q._count.travelers,
      travelersSummary:
        q.travelers.length > 0 ? formatTravelersSummary(q.travelers) : null,
      linkedInvoice: q.invoices[0] ?? null,
    };
  });

  return (
    <AppShell user={user}>
      <Suspense fallback={<div className="card card-body">Cargando cotizaciones...</div>}>
        <QuotesList
          initialQuotes={initialQuotes}
          clients={clientsRaw}
          vendors={vendors}
          isAdmin={user.role === "ADMIN"}
        />
      </Suspense>
    </AppShell>
  );
}
