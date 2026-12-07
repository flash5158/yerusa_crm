import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import {
  consumeNextNcfSequence,
  generateNextInvoiceNumber,
  prisma,
  runSerializableTransaction,
} from "@/lib/db";
import { clientOwnerScope, requireApiAuth } from "@/lib/auth";
import { findAuthorizedClient, findAuthorizedQuote } from "@/lib/access";
import { recordActivity } from "@/lib/activity";
import {
  COMPANY_INFO,
  formatCurrency,
  formatDOP,
  getRdYear,
  parsePagination,
  todayRdDateString,
  validateRncOrCedula,
} from "@/lib/constants";
import {
  computeQuoteTotals,
  convertQuoteLinesForInvoice,
  formatTravelersSummary,
  type ComputedQuoteTotals,
} from "@/lib/quotes";
import {
  parseOptionalUtcDate,
  validateQuoteItemsPayload,
} from "@/lib/quote-validation";
import {
  INVOICE_STATUSES,
  RFCE_THRESHOLD_DOP,
  buildEcfXmlDocument,
  getTipoeCFCode,
  isValidNcfTypeForSeries,
} from "@/lib/invoices";

export async function GET(request: NextRequest) {
  const { user, error } = await requireApiAuth("ADMIN");
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const ncfTypeParam = (searchParams.get("ncfType") ?? "").trim().toUpperCase();
  const seriesParam = (searchParams.get("series") ?? "").trim().toUpperCase();
  const statusParam = (searchParams.get("status") ?? "").trim().toUpperCase();
  const vendorParam = (searchParams.get("vendorId") ?? "").trim();
  const clientIdParam = (searchParams.get("clientId") ?? "").trim();
  const q = (searchParams.get("q") ?? "").trim();
  const { page, limit, skip } = parsePagination(searchParams);

  const scope = clientOwnerScope(user);
  const clientWhere: Prisma.ClientWhereInput = { ...scope };
  if (user.role === "ADMIN" && vendorParam) {
    clientWhere.assignedToId = vendorParam;
  }

  const where: Prisma.InvoiceWhereInput = {
    client: clientWhere,
  };

  if (ncfTypeParam) {
    where.ncfType = ncfTypeParam;
  }
  if (seriesParam === "B" || seriesParam === "E") {
    where.ncfSeries = seriesParam;
  }
  if (
    statusParam &&
    (INVOICE_STATUSES as readonly string[]).includes(statusParam)
  ) {
    where.status = statusParam;
  }
  if (clientIdParam) {
    where.clientId = clientIdParam;
  }
  if (q) {
    where.OR = [
      { invoiceNumber: { contains: q, mode: "insensitive" } },
      { ncf: { contains: q, mode: "insensitive" } },
      { ncfType: { contains: q, mode: "insensitive" } },
      { buyerName: { contains: q, mode: "insensitive" } },
      { buyerRncOrCedula: { contains: q, mode: "insensitive" } },
      { client: { name: { contains: q, mode: "insensitive" } } },
      { quote: { quoteNumber: { contains: q, mode: "insensitive" } } },
    ];
  }

  const [total, invoices] = await Promise.all([
    prisma.invoice.count({ where }),
    prisma.invoice.findMany({
      where,
      orderBy: [{ issueDate: "desc" }, { createdAt: "desc" }],
      take: limit,
      skip,
      include: {
        client: {
          select: {
            id: true,
            name: true,
            rncOrCedula: true,
            assignedToId: true,
            assignedTo: { select: { id: true, name: true } },
          },
        },
        createdBy: { select: { id: true, name: true } },
        quote: { select: { id: true, quoteNumber: true } },
        _count: {
          select: {
            items: true,
            creditNotes: true,
          },
        },
      },
    }),
  ]);

  return NextResponse.json({ invoices, total, page, limit });
}

export async function POST(request: NextRequest) {
  const { user, error } = await requireApiAuth("ADMIN");
  if (error) return error;

  try {
    const body = await request.json();

    const quoteId =
      typeof body.quoteId === "string" && body.quoteId.trim()
        ? body.quoteId.trim()
        : null;
    const rawClientId =
      typeof body.clientId === "string" ? body.clientId.trim() : "";

    let resolvedClientId = rawClientId;
    let sourceQuote: Awaited<ReturnType<typeof findAuthorizedQuote>>["quote"] =
      null;

    if (quoteId) {
      const { quote, error: quoteAccessError } = await findAuthorizedQuote(
        quoteId,
        user
      );
      if (quoteAccessError || !quote) return quoteAccessError!;

      if (quote.status !== "ACEPTADA") {
        return NextResponse.json(
          {
            error:
              "Solo se pueden facturar cotizaciones que estén en estado Aceptada.",
          },
          { status: 400 }
        );
      }

      const activeInv = quote.invoices.find((inv) => inv.status !== "ANULADA");
      if (activeInv) {
        return NextResponse.json(
          {
            error: `La cotización ${quote.quoteNumber} ya tiene una factura activa (${activeInv.invoiceNumber} · ${activeInv.ncf}).`,
          },
          { status: 409 }
        );
      }

      sourceQuote = quote;
      resolvedClientId = quote.clientId;
    }

    if (!resolvedClientId) {
      return NextResponse.json(
        { error: "Debe seleccionar un cliente o una cotización aceptada." },
        { status: 400 }
      );
    }

    const { client, error: clientAccessError } = await findAuthorizedClient(
      resolvedClientId,
      user
    );
    if (clientAccessError || !client) return clientAccessError!;

    const ncfSeriesRaw =
      typeof body.ncfSeries === "string"
        ? body.ncfSeries.trim().toUpperCase()
        : "";
    const ncfType =
      typeof body.ncfType === "string" ? body.ncfType.trim().toUpperCase() : "";

    const series: "B" | "E" =
      ncfSeriesRaw === "E" || ncfType.startsWith("E") ? "E" : "B";

    if (!ncfType || !isValidNcfTypeForSeries(series, ncfType)) {
      return NextResponse.json(
        {
          error:
            "El tipo de comprobante NCF/e-NCF no es válido para la serie seleccionada. Nota: no existen E42 ni E35–E40.",
        },
        { status: 400 }
      );
    }

    if (ncfType === "B04" || ncfType === "E34") {
      return NextResponse.json(
        {
          error:
            "Las notas de crédito (B04 / E34) deben emitirse desde la factura original indicando el NCF modificado obligatorio.",
        },
        { status: 400 }
      );
    }

    const buyerName =
      typeof body.buyerName === "string" && body.buyerName.trim()
        ? body.buyerName.trim()
        : client.name;

    const rawBuyerRnc =
      typeof body.buyerRncOrCedula === "string"
        ? body.buyerRncOrCedula.trim()
        : client.rncOrCedula ?? "";
    const cleanBuyerRnc = rawBuyerRnc.replace(/[^0-9]/g, "") || null;

    if ((ncfType === "B01" || ncfType === "E31") && !cleanBuyerRnc) {
      return NextResponse.json(
        {
          error:
            "Para emitir Crédito Fiscal (B01 o E31) el RNC o cédula del comprador es obligatorio.",
        },
        { status: 400 }
      );
    }

    const rncCheck = cleanBuyerRnc ? validateRncOrCedula(cleanBuyerRnc) : null;

    const paymentType =
      body.paymentType === "CREDITO" ? "CREDITO" : "CONTADO";

    // N-12: a crédito la fecha límite es obligatoria y no puede ser pasada
    // (antes el servidor aceptaba CREDITO sin dueDate o con dueDate vencida;
    // solo el formulario del cliente lo bloqueaba). Se usa el parser
    // estricto, que además rechaza fechas inexistentes como 2026-02-30.
    let dueDate: Date | null = null;
    if (paymentType === "CREDITO") {
      if (
        typeof body.dueDate !== "string" ||
        !body.dueDate.trim()
      ) {
        return NextResponse.json(
          {
            error:
              "Para ventas a crédito debe indicar la fecha límite de pago.",
          },
          { status: 400 }
        );
      }
      const dueRes = parseOptionalUtcDate(body.dueDate);
      if (dueRes.error || !dueRes.date) {
        return NextResponse.json(
          { error: "La fecha límite de pago no es válida." },
          { status: 400 }
        );
      }
      if (dueRes.date.toISOString().slice(0, 10) < todayRdDateString()) {
        return NextResponse.json(
          {
            error:
              "La fecha límite de pago no puede ser anterior a hoy.",
          },
          { status: 400 }
        );
      }
      dueDate = dueRes.date;
    }

    // Partidas: si viene quoteId, usar siempre los ítems reales de la cotización (ignorar body.items)
    let totals: ComputedQuoteTotals;
    if (sourceQuote) {
      if (sourceQuote.items.length === 0) {
        return NextResponse.json(
          { error: "La cotización seleccionada no tiene partidas para facturar." },
          { status: 400 }
        );
      }
      if (sourceQuote.items.length > 1000) {
        return NextResponse.json(
          { error: "La DGII permite un máximo de 1,000 líneas por comprobante." },
          { status: 400 }
        );
      }
      totals = convertQuoteLinesForInvoice({
        items: sourceQuote.items,
        travelers: sourceQuote.travelers,
        currency: sourceQuote.currency,
        exchangeRate: sourceQuote.exchangeRate,
      });
    } else if (Array.isArray(body.items) && body.items.length > 0) {
      if (body.items.length > 1000) {
        return NextResponse.json(
          { error: "La DGII permite un máximo de 1,000 líneas por comprobante." },
          { status: 400 }
        );
      }
      const hasCategoryPricing = body.items.some(
        (item: Record<string, unknown>) =>
          [item?.priceAdult, item?.priceChild, item?.priceInfant].some(
            (v) => v !== null && v !== undefined && v !== ""
          )
      );
      if (hasCategoryPricing) {
        return NextResponse.json(
          {
            error:
              "Las tarifas por categoría (adulto/niño/infante) solo se pueden facturar desde una cotización con viajeros; en factura manual use cantidad y precio unitario.",
          },
          { status: 400 }
        );
      }
      const itemsRes = validateQuoteItemsPayload(body.items);
      if (itemsRes.error || !itemsRes.items) {
        return NextResponse.json({ error: itemsRes.error }, { status: 400 });
      }
      totals = computeQuoteTotals(itemsRes.items);
    } else {
      return NextResponse.json(
        { error: "Debe agregar al menos una partida a la factura." },
        { status: 400 }
      );
    }

    if (totals.total <= 0) {
      return NextResponse.json(
        { error: "El total de la factura debe ser mayor que cero." },
        { status: 400 }
      );
    }

    if (
      (ncfType === "B14" ||
        ncfType === "E44" ||
        ncfType === "B15" ||
        ncfType === "E45") &&
      (!cleanBuyerRnc || !rncCheck?.validFormat || !rncCheck?.validChecksum)
    ) {
      return NextResponse.json(
        {
          error:
            "Para emitir comprobantes especiales o gubernamentales (B14, E44, B15 o E45) el RNC o cédula del comprador es obligatorio y debe tener formato y dígito verificador válidos.",
        },
        { status: 400 }
      );
    }

    if (
      (ncfType === "B02" || ncfType === "E32") &&
      totals.total >= RFCE_THRESHOLD_DOP &&
      (!cleanBuyerRnc || !rncCheck?.validFormat || !rncCheck?.validChecksum)
    ) {
      return NextResponse.json(
        {
          error:
            "Para facturas de consumo (B02 o E32) iguales o superiores a DOP 250,000 el RNC o cédula del comprador es obligatorio y debe ser válido.",
        },
        { status: 400 }
      );
    }

    const quoteUsdMeta =
      sourceQuote && sourceQuote.currency === "USD" && sourceQuote.exchangeRate
        ? `Original ${formatCurrency(sourceQuote.total, "USD")} @ tasa ${sourceQuote.exchangeRate.toFixed(2)} DOP/USD`
        : null;
    const quoteTravelersMeta =
      sourceQuote && sourceQuote.travelers.length > 0
        ? formatTravelersSummary(sourceQuote.travelers)
        : null;

    const notes =
      typeof body.notes === "string" && body.notes.trim()
        ? body.notes.trim()
        : sourceQuote
          ? [
              `Generada desde cotización ${sourceQuote.quoteNumber} (${ncfType}`,
              quoteUsdMeta,
              quoteTravelersMeta,
              "borrador, sin envío a DGII)",
            ]
              .filter(Boolean)
              .join(" · ")
          : null;

    const now = new Date();

    const result = await runSerializableTransaction(async (tx) => {
      if (sourceQuote) {
        const freshQuote = await tx.quote.findUnique({
          where: { id: sourceQuote.id },
          select: {
            quoteNumber: true,
            status: true,
            invoices: {
              select: { id: true, invoiceNumber: true, ncf: true, status: true },
            },
          },
        });
        if (!freshQuote || freshQuote.status !== "ACEPTADA") {
          throw new Error(
            "BAD_STATUS:Solo se pueden facturar cotizaciones que estén en estado Aceptada."
          );
        }
        const activeInv = freshQuote.invoices.find(
          (inv) => inv.status !== "ANULADA"
        );
        if (activeInv) {
          throw new Error(
            `ALREADY_CONVERTED:La cotización ${freshQuote.quoteNumber} ya tiene una factura activa (${activeInv.invoiceNumber} · ${activeInv.ncf}).`
          );
        }
      }

      const {
        sequence: availableSeq,
        assignedNumber,
        ncf,
      } = await consumeNextNcfSequence(tx, {
        ncfType,
        now,
        checkExpiry: true,
      });

      const invoiceNumber = await generateNextInvoiceNumber(tx, getRdYear(now));
      const isElectronic = series === "E";
      const isRfce = ncfType === "E32" && totals.total < RFCE_THRESHOLD_DOP;
      const status = isElectronic ? "BORRADOR" : "EMITIDA_LOCAL";

      const tipoeCF = getTipoeCFCode(ncfType);
      const xmlContent =
        isElectronic && tipoeCF
          ? buildEcfXmlDocument({
              tipoeCF,
              eNCF: ncf,
              fechaEmision: now,
              fechaVencimientoSecuencia: availableSeq.expiresAt,
              tipoPago: paymentType,
              fechaLimitePago: dueDate,
              rncEmisor: COMPANY_INFO.rnc,
              razonSocialEmisor: COMPANY_INFO.name,
              direccionEmisor: COMPANY_INFO.address,
              rncComprador: cleanBuyerRnc,
              razonSocialComprador: buyerName,
              montoGravado: totals.subtotalTaxable,
              montoExento: totals.subtotalExempt,
              totalItbis: totals.itbisAmount,
              montoTotal: totals.total,
              isRfce,
              items: totals.items.map((item) => ({
                numeroLinea: item.lineOrder,
                nombre: item.description,
                cantidad: item.quantity,
                precioUnitario: item.unitPrice,
                taxTreatment: item.taxTreatment,
                monto: item.lineSubtotal,
              })),
            })
          : null;

      const invoice = await tx.invoice.create({
        data: {
          invoiceNumber,
          ncf,
          ncfSeries: series,
          ncfType,
          sequenceId: availableSeq.id,
          sequenceExpiresAt: availableSeq.expiresAt,
          clientId: client.id,
          quoteId: sourceQuote ? sourceQuote.id : null,
          createdById: user.id,
          issueDate: now,
          paymentType,
          dueDate,
          issuerRnc: COMPANY_INFO.rnc,
          issuerName: COMPANY_INFO.name,
          buyerName,
          buyerRncOrCedula: cleanBuyerRnc,
          currency: "DOP",
          subtotalTaxable: totals.subtotalTaxable,
          subtotalExempt: totals.subtotalExempt,
          itbisAmount: totals.itbisAmount,
          total: totals.total,
          status,
          isElectronic,
          isRfce,
          xmlContent,
          isDemo: true,
          notes,
          items: {
            create: totals.items.map((item) => ({
              lineOrder: item.lineOrder,
              description: item.description,
              article: item.article,
              serviceDate: item.serviceDate,
              serviceSchedule: item.serviceSchedule,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              taxTreatment: item.taxTreatment,
              lineSubtotal: item.lineSubtotal,
              lineItbis: item.lineItbis,
              lineTotal: item.lineTotal,
            })),
          },
        },
        include: {
          client: { select: { id: true, name: true } },
          items: { orderBy: { lineOrder: "asc" } },
        },
      });

      const remainingAfter = Math.max(0, availableSeq.rangeEnd - assignedNumber);
      const totalRange = Math.max(
        1,
        availableSeq.rangeEnd - availableSeq.rangeStart + 1
      );
      const sequenceAlert =
        remainingAfter / totalRange < 0.1 || remainingAfter <= 5
          ? `Atención: quedan solo ${remainingAfter} comprobantes disponibles en la secuencia ${ncfType}.`
          : null;

      return { invoice, sequenceAlert };
    });

    await recordActivity({
      actorId: user.id,
      action: "INVOICE_CREATED",
      entityType: "INVOICE",
      entityId: result.invoice.id,
      clientId: client.id,
      detail: `Emitió comprobante ${result.invoice.invoiceNumber} (${result.invoice.ncf}) para "${client.name}" por ${formatDOP(result.invoice.total)}.`,
    });

    return NextResponse.json(
      {
        invoice: result.invoice,
        rncWarning: rncCheck?.warning ?? null,
        sequenceAlert: result.sequenceAlert,
      },
      { status: 201 }
    );
  } catch (err) {
    // AUD-08: un JSON malformado es un 400 del cliente, no un 500.
    if (err instanceof SyntaxError) {
      return NextResponse.json(
        { error: "El cuerpo de la solicitud no es un JSON válido." },
        { status: 400 }
      );
    }
    const message = err instanceof Error ? err.message : "";
    if (message.startsWith("ALREADY_CONVERTED:")) {
      return NextResponse.json(
        { error: message.slice("ALREADY_CONVERTED:".length) },
        { status: 409 }
      );
    }
    if (message.startsWith("BAD_STATUS:")) {
      return NextResponse.json(
        { error: message.slice("BAD_STATUS:".length) },
        { status: 400 }
      );
    }
    if (message.startsWith("NO_SEQUENCE:")) {
      return NextResponse.json(
        { error: message.slice("NO_SEQUENCE:".length) },
        { status: 400 }
      );
    }
    if (message.startsWith("INVALID_RATE:")) {
      return NextResponse.json(
        { error: message.slice("INVALID_RATE:".length) },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "No se pudo emitir la factura." },
      { status: 500 }
    );
  }
}
