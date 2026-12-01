import { NextResponse } from "next/server";
import { prisma } from "./db";
import type { SessionUser } from "./auth";

export async function findAuthorizedClient(clientId: string, user: SessionUser) {
  const client = await prisma.client.findUnique({
    where: { id: clientId },
  });
  if (!client) {
    return {
      client: null,
      error: NextResponse.json(
        { error: "Cliente no encontrado." },
        { status: 404 }
      ),
    };
  }
  if (user.role !== "ADMIN" && client.assignedToId !== user.id) {
    return {
      client: null,
      error: NextResponse.json(
        { error: "No tiene autorización para acceder a este cliente." },
        { status: 403 }
      ),
    };
  }
  return { client, error: null };
}

export async function findAuthorizedQuote(quoteId: string, user: SessionUser) {
  const quote = await prisma.quote.findUnique({
    where: { id: quoteId },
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
    return {
      quote: null,
      error: NextResponse.json(
        { error: "Cotización no encontrada." },
        { status: 404 }
      ),
    };
  }

  if (user.role !== "ADMIN" && quote.client.assignedToId !== user.id) {
    return {
      quote: null,
      error: NextResponse.json(
        { error: "No tiene autorización para acceder a esta cotización." },
        { status: 403 }
      ),
    };
  }

  return { quote, error: null };
}

export async function findAuthorizedInvoice(
  invoiceId: string,
  user: SessionUser
) {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: {
      client: true,
      createdBy: { select: { id: true, name: true, email: true } },
      quote: {
        select: {
          id: true,
          quoteNumber: true,
          orderNumber: true,
          status: true,
          currency: true,
          exchangeRate: true,
          total: true,
        },
      },
      sequence: {
        select: {
          id: true,
          series: true,
          ncfType: true,
          description: true,
          expiresAt: true,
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
    return {
      invoice: null,
      error: NextResponse.json(
        { error: "Comprobante fiscal no encontrado." },
        { status: 404 }
      ),
    };
  }

  if (user.role !== "ADMIN" && invoice.client.assignedToId !== user.id) {
    return {
      invoice: null,
      error: NextResponse.json(
        { error: "No tiene autorización para acceder a este comprobante." },
        { status: 403 }
      ),
    };
  }

  return { invoice, error: null };
}
