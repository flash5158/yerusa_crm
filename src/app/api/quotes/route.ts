import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma, runSerializableTransaction } from "@/lib/db";
import { clientOwnerScope, requireApiAuth } from "@/lib/auth";
import { findAuthorizedClient } from "@/lib/access";
import { recordActivity } from "@/lib/activity";
import {
  QUOTE_STATUSES,
  formatCurrency,
  getRdYear,
  isValidCalendarDateString,
  leadingCalendarDate,
  parsePagination,
  todayRdDateString,
} from "@/lib/constants";
import {
  computeQuoteTotals,
  countTravelersByCategory,
  formatTravelersSummary,
  isValidQuoteCurrency,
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
  const year = getRdYear(new Date());
  const prefix = `COT-${year}-`;
  const latest = await db.quote.findFirst({
    where: { quoteNumber: { startsWith: prefix } },
    orderBy: { quoteNumber: "desc" },
    select: { quoteNumber: true },
  });

  let nextNum = 1;
  if (latest) {
    const suffix = latest.quoteNumber.slice(prefix.length);
    const parsed = Number.parseInt(suffix, 10);
    if (!Number.isNaN(parsed)) {
      nextNum = parsed + 1;
    }
  }
  return `${prefix}${String(nextNum).padStart(4, "0")}`;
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

    const rawTravelers = Array.isArray(body.travelers) ? body.travelers : [];
    const travelersResult = validateQuoteTravelersPayload(rawTravelers);
    if (travelersResult.error || !travelersResult.travelers) {
      return NextResponse.json(
        { error: travelersResult.error },
        { status: 400 }
      );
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

    // N-02: toda cotización nace en BORRADOR; el `status` del body se ignora
    // (antes se podía crear directamente en ACEPTADA).
    const status = "BORRADOR";

    // N-21: la fecha de emisión no puede ser futura ni una fecha inexistente.
    let issueDate = new Date();
    if (typeof body.issueDate === "string" && body.issueDate.trim()) {
      const rawIssue = body.issueDate.trim();
      const leading = leadingCalendarDate(rawIssue);
      if (leading && !isValidCalendarDateString(leading)) {
        return NextResponse.json(
          { error: "La fecha de emisión no es una fecha real." },
          { status: 400 }
        );
      }
      issueDate = new Date(rawIssue);
    }
    if (Number.isNaN(issueDate.getTime())) {
      return NextResponse.json(
        { error: "La fecha de emisión no es válida." },
        { status: 400 }
      );
    }
    const issueDateStr = todayRdDateString(issueDate);
    if (issueDateStr > todayRdDateString()) {
      return NextResponse.json(
        { error: "La fecha de emisión no puede ser futura." },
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
    // N-21: la vigencia no puede ser anterior a la emisión.
    if (
      validUntil &&
      validUntil.toISOString().slice(0, 10) < issueDateStr
    ) {
      return NextResponse.json(
        {
          error:
            "La fecha de vigencia no puede ser anterior a la fecha de emisión.",
        },
        { status: 400 }
      );
    }

    const travelDateRes = parseOptionalUtcDate(body.travelDate);
    if (travelDateRes.error) {
      return NextResponse.json(
        { error: "La fecha de viaje no es válida." },
        { status: 400 }
      );
    }
    const travelDate = travelDateRes.date ?? null;
    // N-21: la fecha de viaje no puede ser anterior a la emisión.
    if (
      travelDate &&
      travelDate.toISOString().slice(0, 10) < issueDateStr
    ) {
      return NextResponse.json(
        {
          error:
            "La fecha de viaje no puede ser anterior a la fecha de emisión.",
        },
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
  } catch (err) {
    // AUD-08: un JSON malformado es un 400 del cliente, no un 500.
    if (err instanceof SyntaxError) {
      return NextResponse.json(
        { error: "El cuerpo de la solicitud no es un JSON válido." },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "No se pudo crear la cotización." },
      { status: 500 }
    );
  }
}
