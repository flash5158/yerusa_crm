import React from "react";
import { redirect } from "next/navigation";
import { clientOwnerScope, requirePageUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AppShell } from "@/components/AppShell";
import {
  NewInvoiceForm,
  type AcceptedQuoteOption,
  type ClientOption,
  type SequenceAvailabilityRow,
} from "@/components/NewInvoiceForm";
import { formatNcf, type TaxTreatment } from "@/lib/constants";
import { computeSequenceHealth } from "@/lib/invoices";
import { convertQuoteLinesForInvoice } from "@/lib/quotes";

export const dynamic = "force-dynamic";

export default async function NewInvoicePage({
  searchParams,
}: {
  searchParams?: { clientId?: string; quoteId?: string };
}) {
  const user = await requirePageUser();
  if (user.role !== "ADMIN") {
    redirect("/");
  }

  const scope = clientOwnerScope(user);

  const [clientsRaw, quotesRaw, sequencesRaw] = await Promise.all([
    prisma.client.findMany({
      where: scope,
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        clientType: true,
        rncOrCedula: true,
      },
    }),
    prisma.quote.findMany({
      where: {
        client: scope,
        status: "ACEPTADA",
      },
      orderBy: { issueDate: "desc" },
      include: {
        client: { select: { id: true, name: true } },
        items: { orderBy: { lineOrder: "asc" } },
        travelers: {
          orderBy: { order: "asc" },
          select: { category: true },
        },
        invoices: {
          where: { status: { not: "ANULADA" } },
          select: { id: true },
        },
      },
    }),
    prisma.ncfSequence.findMany({
      where: { active: true },
      orderBy: [{ ncfType: "asc" }, { createdAt: "asc" }],
    }),
  ]);

  const clients: ClientOption[] = clientsRaw;

  const acceptedQuotes: AcceptedQuoteOption[] = quotesRaw
    .filter((q) => q.invoices.length === 0)
    .map((q) => {
      const canConvert =
        q.currency !== "USD" || (q.exchangeRate !== null && q.exchangeRate > 0);
      const converted = canConvert
        ? convertQuoteLinesForInvoice({
            items: q.items,
            travelers: q.travelers,
            currency: q.currency,
            exchangeRate: q.exchangeRate,
          })
        : null;
      return {
        id: q.id,
        quoteNumber: q.quoteNumber,
        clientId: q.clientId,
        clientName: q.client.name,
        currency: q.currency,
        exchangeRate: q.exchangeRate,
        originalTotal: q.total,
        total: converted ? converted.total : q.total,
        notes: q.notes,
        items: converted
          ? converted.items.map((it) => ({
              description: it.description,
              quantity: it.quantity,
              unitPrice: it.unitPrice,
              taxTreatment: it.taxTreatment as TaxTreatment,
            }))
          : q.items.map((it) => ({
              description: it.description,
              quantity: it.quantity,
              unitPrice: it.unitPrice,
              taxTreatment: (it.taxTreatment === "EXENTO"
                ? "EXENTO"
                : "GRAVADO_18") as TaxTreatment,
            })),
      };
    });

  const now = new Date();
  const sequences: SequenceAvailabilityRow[] = sequencesRaw.map((seq) => {
    const health = computeSequenceHealth(seq, now);
    return {
      id: seq.id,
      series: seq.series,
      ncfType: seq.ncfType,
      description: seq.description,
      rangeStart: seq.rangeStart,
      rangeEnd: seq.rangeEnd,
      nextNumber: seq.nextNumber,
      expiresAt: seq.expiresAt ? seq.expiresAt.toISOString() : null,
      active: seq.active,
      remaining: health.remaining,
      totalRange: health.totalRange,
      percentRemaining: health.percentRemaining,
      isExpired: health.isExpired,
      isExhausted: health.isExhausted,
      isLow: health.isLow,
      canIssue: health.canIssue,
      nextNcfPreview:
        seq.nextNumber <= seq.rangeEnd
          ? formatNcf(seq.ncfType, seq.nextNumber)
          : null,
    };
  });

  return (
    <AppShell user={user}>
      <NewInvoiceForm
        clients={clients}
        acceptedQuotes={acceptedQuotes}
        sequences={sequences}
        initialClientId={searchParams?.clientId}
        initialQuoteId={searchParams?.quoteId}
        isAdmin={user.role === "ADMIN"}
      />
    </AppShell>
  );
}
