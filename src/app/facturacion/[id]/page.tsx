import { notFound, redirect } from "next/navigation";
import { requirePageUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AppShell } from "@/components/AppShell";
import {
  InvoiceDetailView,
  type InvoiceDetailData,
} from "@/components/InvoiceDetailView";
import { computeDaysSinceInvoice } from "@/lib/invoices";

export const dynamic = "force-dynamic";

export default async function InvoiceDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const user = await requirePageUser();
  if (user.role !== "ADMIN") {
    redirect("/");
  }

  const invoice = await prisma.invoice.findUnique({
    where: { id: params.id },
    include: {
      client: true,
      createdBy: { select: { id: true, name: true, email: true } },
      quote: {
        select: {
          id: true,
          quoteNumber: true,
          status: true,
          currency: true,
          exchangeRate: true,
          total: true,
        },
      },
      items: { orderBy: { lineOrder: "asc" } },
      creditNotes: {
        orderBy: [{ issueDate: "desc" }, { createdAt: "desc" }],
        include: {
          createdBy: { select: { id: true, name: true } },
        },
      },
    },
  });

  if (!invoice) {
    notFound();
  }

  if (user.role !== "ADMIN" && invoice.client.assignedToId !== user.id) {
    notFound();
  }

  const initialInvoice: InvoiceDetailData = {
    id: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    ncf: invoice.ncf,
    ncfSeries: invoice.ncfSeries,
    ncfType: invoice.ncfType,
    sequenceExpiresAt: invoice.sequenceExpiresAt
      ? invoice.sequenceExpiresAt.toISOString()
      : null,
    issueDate: invoice.issueDate.toISOString(),
    paymentType: invoice.paymentType,
    dueDate: invoice.dueDate ? invoice.dueDate.toISOString() : null,
    issuerRnc: invoice.issuerRnc,
    issuerName: invoice.issuerName,
    buyerName: invoice.buyerName,
    buyerRncOrCedula: invoice.buyerRncOrCedula,
    currency: invoice.currency,
    subtotalTaxable: invoice.subtotalTaxable,
    subtotalExempt: invoice.subtotalExempt,
    itbisAmount: invoice.itbisAmount,
    total: invoice.total,
    status: invoice.status,
    isElectronic: invoice.isElectronic,
    isRfce: invoice.isRfce,
    simulatedTrackId: invoice.simulatedTrackId,
    securityCode: invoice.securityCode,
    xmlContent: invoice.xmlContent,
    notes: invoice.notes,
    client: {
      id: invoice.client.id,
      name: invoice.client.name,
      contactName: invoice.client.contactName,
      rncOrCedula: invoice.client.rncOrCedula,
      phone: invoice.client.phone,
      email: invoice.client.email,
      address: invoice.client.address,
    },
    quote: invoice.quote,
    createdBy: invoice.createdBy,
    // N-19: InvoiceDetailView espera article/serviceDate/serviceSchedule
    // como string|null; serviceDate llega de Prisma como Date|null.
    // El cast es necesario porque el cliente Prisma generado en local es
    // anterior al esquema con estos campos (Railway lo regenera al construir).
    items: invoice.items.map((item) => {
      const structured = item as unknown as {
        article: string | null;
        serviceDate: Date | string | null;
        serviceSchedule: string | null;
      };
      return {
        ...item,
        article: structured.article ?? null,
        serviceDate:
          structured.serviceDate instanceof Date
            ? structured.serviceDate.toISOString()
            : (structured.serviceDate ?? null),
        serviceSchedule: structured.serviceSchedule ?? null,
      };
    }),
    creditNotes: invoice.creditNotes.map((cn) => ({
      id: cn.id,
      ncf: cn.ncf,
      ncfType: cn.ncfType,
      modifiedNcf: cn.modifiedNcf,
      modificationCode: cn.modificationCode,
      reason: cn.reason,
      issueDate: cn.issueDate.toISOString(),
      daysSinceInvoice: cn.daysSinceInvoice,
      itbisReturned: cn.itbisReturned,
      amountWithoutItbis: cn.amountWithoutItbis,
      itbisAmount: cn.itbisAmount,
      totalAmount: cn.totalAmount,
      status: cn.status,
      simulatedTrackId: cn.simulatedTrackId,
      createdBy: cn.createdBy,
    })),
  };

  const daysSince = computeDaysSinceInvoice(invoice.issueDate);

  return (
    <AppShell user={user}>
      <InvoiceDetailView
        initialInvoice={initialInvoice}
        initialDaysSinceInvoice={daysSince}
        isAdmin={user.role === "ADMIN"}
      />
    </AppShell>
  );
}
