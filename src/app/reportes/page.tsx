import { clientOwnerScope, requirePageUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AppShell } from "@/components/AppShell";
import {
  ReportsView,
  type ReportClientRow,
  type ReportInvoiceRow,
  type ReportQuoteRow,
} from "@/components/ReportsView";
import { convertQuoteLinesForInvoice } from "@/lib/quotes";
import { computeFinancialProjection } from "@/lib/dashboard";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const user = await requirePageUser();
  const isAdmin = user.role === "ADMIN";
  const scope = clientOwnerScope(user);

  const [clientsRaw, quotesRaw, invoicesRaw, vendors] = await Promise.all([
    prisma.client.findMany({
      where: scope,
      orderBy: [{ stage: "asc" }, { name: "asc" }],
      include: { assignedTo: { select: { name: true } } },
    }),
    prisma.quote.findMany({
      where: { client: scope },
      orderBy: [{ issueDate: "desc" }, { quoteNumber: "desc" }],
      include: {
        items: { orderBy: { lineOrder: "asc" } },
        travelers: {
          orderBy: { order: "asc" },
          select: { category: true },
        },
        client: {
          select: {
            name: true,
            assignedToId: true,
            assignedTo: { select: { name: true } },
          },
        },
      },
    }),
    prisma.invoice.findMany({
      where: { client: scope },
      orderBy: [{ issueDate: "desc" }, { invoiceNumber: "desc" }],
      include: {
        client: {
          select: {
            assignedToId: true,
            assignedTo: { select: { name: true } },
          },
        },
      },
    }),
    isAdmin
      ? prisma.user.findMany({
          orderBy: { name: "asc" },
          select: { id: true, name: true, email: true },
        })
      : Promise.resolve([]),
  ]);

  const clients: ReportClientRow[] = clientsRaw.map((c) => ({
    id: c.id,
    name: c.name,
    contactName: c.contactName,
    clientType: c.clientType,
    rncOrCedula: c.rncOrCedula,
    stage: c.stage,
    estimatedValue: c.estimatedValue,
    assignedToId: c.assignedToId,
    assignedToName: c.assignedTo.name,
    createdAt: c.createdAt.toISOString(),
  }));

  const quotes: ReportQuoteRow[] = quotesRaw.map((q) => {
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
      issueDate: q.issueDate.toISOString(),
      status: q.status,
      currency: q.currency,
      exchangeRate: q.exchangeRate,
      dopEquivalent,
      total: q.total,
      itbisAmount: q.itbisAmount,
      clientName: q.client.name,
      assignedToId: q.client.assignedToId,
      assignedToName: q.client.assignedTo.name,
    };
  });

  const invoices: ReportInvoiceRow[] = invoicesRaw.map((inv) => ({
    id: inv.id,
    invoiceNumber: inv.invoiceNumber,
    ncf: inv.ncf,
    ncfType: inv.ncfType,
    issueDate: inv.issueDate.toISOString(),
    status: inv.status,
    isRfce: inv.isRfce,
    buyerName: inv.buyerName,
    itbisAmount: inv.itbisAmount,
    total: inv.total,
    assignedToId: inv.client.assignedToId,
    assignedToName: inv.client.assignedTo.name,
  }));

  const teamProjection = isAdmin
    ? computeFinancialProjection({
        invoices: invoicesRaw.map((inv) => ({
          total: inv.total,
          status: inv.status,
          isDemo: inv.isDemo,
          issueDate: inv.issueDate,
        })),
        clients: clientsRaw.map((c) => ({
          stage: c.stage,
          estimatedValue: c.estimatedValue,
        })),
      })
    : null;

  return (
    <AppShell user={user}>
      <ReportsView
        clients={clients}
        quotes={quotes}
        invoices={invoices}
        vendors={vendors}
        isAdmin={isAdmin}
        currentUser={{ id: user.id, name: user.name }}
        generatedAt={new Date().toISOString()}
        teamProjection={teamProjection}
      />
    </AppShell>
  );
}
