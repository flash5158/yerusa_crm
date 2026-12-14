import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma, runSerializableTransaction } from "@/lib/db";
import { clientOwnerScope, requireApiAuth } from "@/lib/auth";
import { findAuthorizedClient } from "@/lib/access";
import { recordActivity } from "@/lib/activity";
import { QUOTE_STATUSES, formatCurrency, parsePagination } from "@/lib/constants";
import {
  computeQuoteTotals,
  countTravelersByCategory,
  formatTravelersSummary,
  isValidQuoteCurrency,
  isValidQuoteStatus,
} from "@/lib/quotes";
import {
  parseOptionalUtcDate,
  validateQuoteItemsPayload,
  validateQuoteTravelersPayload,
} from "@/lib/quote-validation";
import { allocateNextOrderNumber } from "@/lib/settings";

async function generateNextQuoteNumber(
  db: Prisma.TransactionClient | typeof prisma = prisma
): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `COT-${year}-`;
  const existing = await db.quote.findMany({
    where: { quoteNumber: { startsWith: prefix } },
    select: { quoteNumber: true },
  });

  let maxNum = 0;
  for (const row of existing) {
    const suffix = row.quoteNumber.slice(prefix.length);
    const parsed = Number.parseInt(suffix, 10);
    if (!Number.isNaN(parsed) && parsed > maxNum) {
      maxNum = parsed;
    }
  }
  return `${prefix}${String(maxNum + 1).padStart(4, "0")}`;
}

export async function GET(request: NextRequest) {
  const { user, error } = await requireApiAuth();
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const statusParam = (searchParams.get("status") ?? "").trim();
  const clientIdParam = (searchParams.get("clientId") ?? "").trim();
  const vendorParam = (searchParams.get("vendorId") ?? "").trim();
  const q = (searchParams.get("q") ?? "").trim();
  const { page, limit, skip } = parsePagination(searchParams);

  const scope = clientOwnerScope(user);
  const clientWhere: Prisma.ClientWhereInput = { ...scope };
  if (user.role === "ADMIN" && vendorParam) {
    clientWhere.assignedToId = vendorParam;
  }

  const where: Prisma.QuoteWhereInput = {
    client: clientWhere,
  };

  if (statusParam && (QUOTE_STATUSES as readonly string[]).includes(statusParam)) {
    where.status = statusParam;
  }
  if (clientIdParam) {
    where.clientId = clientIdParam;
  }
  if (q) {
    where.OR = [
      { orderNumber: { contains: q, mode: "insensitive" } },
      { quoteNumber: { contains: q, mode: "insensitive" } },
      { notes: { contains: q, mode: "insensitive" } },
      { client: { name: { contains: q, mode: "insensitive" } } },
      { client: { contactName: { contains: q, mode: "insensitive" } } },
    ];
  }

  const [total, quotes] = await Promise.all([
    prisma.quote.count({ where }),
    prisma.quote.findMany({
      where,
      orderBy: [{ issueDate: "desc" }, { createdAt: "desc" }],
      take: limit,
      skip,
      include: {
        client: {
          select: {
            id: true,
            name: true,
            contactName: true,
            rncOrCedula: true,
            stage: true,
            assignedToId: true,
            assignedTo: { select: { id: true, name: true } },
          },
        },
        createdBy: { select: { id: true, name: true } },
        travelers: {
          orderBy: { order: "asc" },
          select: {
            id: true,
            fullName: true,
            docType: true,
            docNumber: true,
            birthDate: true,
            category: true,
            relationship: true,
            order: true,
          },
        },
        invoices: {
          // El vendedor no recibe facturas: la condición vacía devuelve [].
          where: user.role === "ADMIN" ? {} : { id: { in: [] } },
          select: {
            id: true,
            invoiceNumber: true,
            ncf: true,
            ncfType: true,
            status: true,
          },
        },
        _count: { select: { items: true, travelers: true } },
      },
    }),
  ]);

  return NextResponse.json({ quotes, total, page, limit });
}

export async function POST(request: NextRequest) {
  const { user, error } = await requireApiAuth();
  if (error) return error;

  try {
    const body = await request.json();
    const clientId =
      typeof body.clientId === "string" ? body.clientId.trim() : "";

    if (!clientId) {
      return NextResponse.json(
        { error: "Debe seleccionar un cliente para la cotización." },
        { status: 400 }
      );
    }

    const { client, error: accessError } = await findAuthorizedClient(
      clientId,
      user
    );
    if (accessError || !client) return accessError!;

    const rawItems = Array.isArray(body.items) ? body.items : [];
    const itemsResult = validateQuoteItemsPayload(rawItems);
    if (itemsResult.error || !itemsResult.items) {
      return NextResponse.json({ error: itemsResult.error }, { status: 400 });
    }

    const currencyRaw =
      typeof body.currency === "string"
        ? body.currency.trim().toUpperCase()
        : "DOP";
    if (!isValidQuoteCurrency(currencyRaw)) {
      return NextResponse.json(
        { error: "La moneda debe ser DOP o USD." },
        { status: 400 }
      );
    }

    let exchangeRate: number | null = null;
    if (currencyRaw === "USD") {
      const rateNum = Number(body.exchangeRate);
      if (!Number.isFinite(rateNum) || rateNum <= 0) {
        return NextResponse.json(
          {
            error:
              "Para cotizaciones en USD debe indicar la tasa de cambio del día (DOP por 1 USD) mayor que cero.",
          },
          { status: 400 }
        );
      }
      exchangeRate = rateNum;
    }

    const status =
      typeof body.status === "string" && isValidQuoteStatus(body.status.trim())
        ? body.status.trim()
        : "BORRADOR";

    const issueDate =
      typeof body.issueDate === "string" && body.issueDate.trim()
        ? new Date(body.issueDate.trim())
        : new Date();
    if (Number.isNaN(issueDate.getTime())) {
      return NextResponse.json(
        { error: "La fecha de emisión no es válida." },
        { status: 400 }
      );
    }

    const validUntilRes = parseOptionalUtcDate(body.validUntil);
    if (validUntilRes.error) {
      return NextResponse.json(
        { error: "La fecha de vigencia no es válida." },
        { status: 400 }
      );
    }
    const validUntil = validUntilRes.date ?? null;

    const travelDateRes = parseOptionalUtcDate(body.travelDate);
    if (travelDateRes.error) {
      return NextResponse.json(
        { error: "La fecha de viaje no es válida." },
        { status: 400 }
      );
    }
    const travelDate = travelDateRes.date ?? null;

    const rawTravelers = Array.isArray(body.travelers) ? body.travelers : [];
    const travelersResult = validateQuoteTravelersPayload(rawTravelers, {
      referenceDate: travelDate ?? issueDate,
    });
    if (travelersResult.error || !travelersResult.travelers) {
      return NextResponse.json(
        { error: travelersResult.error },
        { status: 400 }
      );
    }

    const travelerCounts = countTravelersByCategory(travelersResult.travelers);
    const totals = computeQuoteTotals(itemsResult.items, travelerCounts);

    const quote = await runSerializableTransaction(async (tx) => {
      const quoteNumber = await generateNextQuoteNumber(tx);
      const orderNumber = await allocateNextOrderNumber(tx);

      return tx.quote.create({
        data: {
          quoteNumber,
          orderNumber,
          clientId: client.id,
          createdById: user.id,
          status,
          issueDate,
          validUntil,
          travelDate,
          currency: currencyRaw,
          exchangeRate,
          subtotalTaxable: totals.subtotalTaxable,
          subtotalExempt: totals.subtotalExempt,
          itbisAmount: totals.itbisAmount,
          total: totals.total,
          notes:
            typeof body.notes === "string" ? body.notes.trim() || null : null,
          terms:
            typeof body.terms === "string" ? body.terms.trim() || null : null,
          items: {
            create: totals.items,
          },
          travelers: {
            create: travelersResult.travelers,
          },
        },
        include: {
          client: { select: { id: true, name: true } },
          items: { orderBy: { lineOrder: "asc" } },
          travelers: { orderBy: { order: "asc" } },
        },
      });
    });

    await recordActivity({
      actorId: user.id,
      action: "QUOTE_CREATED",
      entityType: "QUOTE",
      entityId: quote.id,
      clientId: client.id,
      detail: `Creó cotización ${quote.orderNumber ?? quote.quoteNumber} (${quote.quoteNumber} · ${status} · ${currencyRaw}) para "${client.name}" (${formatTravelersSummary(quote.travelers)}) por ${formatCurrency(quote.total, currencyRaw)}.`,
    });

    return NextResponse.json({ quote }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "No se pudo crear la cotización." },
      { status: 500 }
    );
  }
}
