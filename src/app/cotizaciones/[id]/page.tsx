import { notFound } from "next/navigation";
import { requirePageUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AppShell } from "@/components/AppShell";
import {
  QuoteDetailView,
  type QuoteDetailData,
} from "@/components/QuoteDetailView";

export const dynamic = "force-dynamic";

export default async function QuoteDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const user = await requirePageUser();

  const quote = await prisma.quote.findUnique({
    where: { id: params.id },
    include: {
      client: true,
      createdBy: {
        select: { id: true, name: true, email: true, sellerCode: true },
      },
      items: { orderBy: { lineOrder: "asc" } },
      travelers: { orderBy: { order: "asc" } },
      invoices: {
        orderBy: { issueDate: "desc" },
        select: {
          id: true,
          invoiceNumber: true,
          ncf: true,
          ncfType: true,
          status: true,
          isElectronic: true,
          isRfce: true,
          total: true,
          issueDate: true,
        },
      },
    },
  });

  if (!quote) {
    notFound();
  }

  if (user.role !== "ADMIN" && quote.client.assignedToId !== user.id) {
    notFound();
  }

  const isAdmin = user.role === "ADMIN";
  const hasActiveInvoice = quote.invoices.some(
    (inv) => inv.status !== "ANULADA"
  );

  const initialQuote: QuoteDetailData = {
    id: quote.id,
    quoteNumber: quote.quoteNumber,
    orderNumber: quote.orderNumber,
    status: quote.status,
    issueDate: quote.issueDate.toISOString(),
    validUntil: quote.validUntil ? quote.validUntil.toISOString() : null,
    travelDate: quote.travelDate ? quote.travelDate.toISOString() : null,
    currency: quote.currency,
    exchangeRate: quote.exchangeRate,
    subtotalTaxable: quote.subtotalTaxable,
    subtotalExempt: quote.subtotalExempt,
    itbisAmount: quote.itbisAmount,
    total: quote.total,
    notes: quote.notes,
    terms: quote.terms,
    client: {
      id: quote.client.id,
      name: quote.client.name,
      contactName: quote.client.contactName,
      clientType: quote.client.clientType,
      rncOrCedula: quote.client.rncOrCedula,
      phone: quote.client.phone,
      email: quote.client.email,
      address: quote.client.address,
    },
    createdBy: quote.createdBy,
    travelers: quote.travelers.map((t) => ({
      id: t.id,
      fullName: t.fullName,
      docType: t.docType,
      docNumber: t.docNumber,
      birthDate: t.birthDate ? t.birthDate.toISOString() : null,
      category: t.category,
      relationship: t.relationship,
      order: t.order,
    })),
    items: quote.items.map((item) => ({
      ...item,
      serviceDate: item.serviceDate ? item.serviceDate.toISOString() : null,
    })),
    invoices: isAdmin
      ? quote.invoices.map((inv) => ({
          id: inv.id,
          invoiceNumber: inv.invoiceNumber,
          ncf: inv.ncf,
          ncfType: inv.ncfType,
          status: inv.status,
          isElectronic: inv.isElectronic,
          isRfce: inv.isRfce,
          total: inv.total,
          issueDate: inv.issueDate.toISOString(),
        }))
      : [],
  };

  return (
    <AppShell user={user}>
      <QuoteDetailView
        initialQuote={initialQuote}
        isAdmin={isAdmin}
        hasActiveInvoice={hasActiveInvoice}
      />
    </AppShell>
  );
}
