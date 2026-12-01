import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { clientOwnerScope, requireApiAuth } from "@/lib/auth";
import { findAuthorizedClient, findAuthorizedQuote } from "@/lib/access";
import { recordActivity } from "@/lib/activity";
import {
  COMPANY_INFO,
  formatCurrency,
  formatDOP,
  formatNcf,
  validateRncOrCedula,
} from "@/lib/constants";
import {
  computeQuoteTotals,
  convertQuoteLinesForInvoice,
  countTravelersByCategory,
  formatTravelersSummary,
  type ComputedQuoteTotals,
} from "@/lib/quotes";
import { validateQuoteItemsPayload } from "@/lib/quote-validation";
import {
  INVOICE_STATUSES,
  RFCE_THRESHOLD_DOP,
  buildEcfXmlDocument,
  getTipoeCFCode,
  isValidNcfTypeForSeries,
} from "@/lib/invoices";

async function generateNextInvoiceNumber(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  year: number
): Promise<string> {
  const prefix = `FAC-${year}-`;
  const existing = await tx.invoice.findMany({
    where: { invoiceNumber: { startsWith: prefix } },
    select: { invoiceNumber: true },
  });
  let maxInv = 0;
  for (const row of existing) {
    const parsed = Number.parseInt(row.invoiceNumber.slice(prefix.length), 10);
    if (!Number.isNaN(parsed) && parsed > maxInv) {
      maxInv = parsed;
    }
  }
  return `${prefix}${String(maxInv + 1).padStart(4, "0")}`;
}

export async function GET(request: NextRequest) {
  const { user, error } = await requireApiAuth();
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const ncfTypeParam = (searchParams.get("ncfType") ?? "").trim().toUpperCase();
  const seriesParam = (searchParams.get("series") ?? "").trim().toUpperCase();
  const statusParam = (searchParams.get("status") ?? "").trim().toUpperCase();
  const vendorParam = (searchParams.get("vendorId") ?? "").trim();
  const clientIdParam = (searchParams.get("clientId") ?? "").trim();
  const q = (searchParams.get("q") ?? "").trim().toLowerCase();

  const scope = clientOwnerScope(user);
  const clientWhere: Record<string, unknown> = { ...scope };
  if (user.role === "ADMIN" && vendorParam) {
    clientWhere.assignedToId = vendorParam;
  }

  const where: Record<string, unknown> = {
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

  const invoices = await prisma.invoice.findMany({
    where,
    orderBy: [{ issueDate: "desc" }, { createdAt: "desc" }],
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
  });

  const filtered = q
    ? invoices.filter((inv) => {
        const haystack = [
          inv.invoiceNumber,
          inv.ncf,
          inv.ncfType,
          inv.buyerName,
          inv.buyerRncOrCedula ?? "",
          inv.client.name,
          inv.quote?.quoteNumber ?? "",
        ]
          .join(" ")
          .toLowerCase();
        return haystack.includes(q);
      })
    : invoices;

  return NextResponse.json({ invoices: filtered });
}

export async function POST(request: NextRequest) {
  const { user, error } = await requireApiAuth();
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

    let dueDate: Date | null = null;
    if (
      paymentType === "CREDITO" &&
      typeof body.dueDate === "string" &&
      body.dueDate.trim()
    ) {
      dueDate = new Date(body.dueDate.trim());
      if (Number.isNaN(dueDate.getTime())) {
        return NextResponse.json(
          { error: "La fecha límite de pago no es válida." },
          { status: 400 }
        );
      }
    }

    // Partidas: desde body.items o heredadas de la cotización aceptada
    let totals: ComputedQuoteTotals;
    if (Array.isArray(body.items) && body.items.length > 0) {
      if (body.items.length > 1000) {
        return NextResponse.json(
          { error: "La DGII permite un máximo de 1,000 líneas por comprobante." },
          { status: 400 }
        );
      }
      const itemsRes = validateQuoteItemsPayload(body.items);
      if (itemsRes.error || !itemsRes.items) {
        return NextResponse.json({ error: itemsRes.error }, { status: 400 });
      }
      const travelerCounts = sourceQuote
        ? countTravelersByCategory(sourceQuote.travelers)
        : undefined;
      totals = computeQuoteTotals(itemsRes.items, travelerCounts);
    } else if (sourceQuote && sourceQuote.items.length > 0) {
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
    } else {
      return NextResponse.json(
        { error: "Debe agregar al menos una partida a la factura." },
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
              "DEMO)",
            ]
              .filter(Boolean)
              .join(" · ")
          : null;

    const now = new Date();

    const result = await prisma.$transaction(async (tx) => {
      const candidateSeqs = await tx.ncfSequence.findMany({
        where: { ncfType, active: true },
        orderBy: { createdAt: "asc" },
      });

      if (candidateSeqs.length === 0) {
        throw new Error(
          `NO_SEQUENCE:No existe una secuencia activa para ${ncfType}. Configure un rango autorizado en Secuencias NCF.`
        );
      }

      const availableSeq = candidateSeqs.find(
        (seq) =>
          seq.nextNumber <= seq.rangeEnd &&
          (seq.expiresAt === null || seq.expiresAt.getTime() >= now.getTime())
      );

      if (!availableSeq) {
        const hasExpired = candidateSeqs.some(
          (seq) => seq.expiresAt !== null && seq.expiresAt.getTime() < now.getTime()
        );
        const hasExhausted = candidateSeqs.some(
          (seq) => seq.nextNumber > seq.rangeEnd
        );
        if (hasExpired && !hasExhausted) {
          throw new Error(
            `NO_SEQUENCE:La secuencia activa para ${ncfType} está vencida. Emisión bloqueada hasta registrar una nueva secuencia vigente.`
          );
        }
        throw new Error(
          `NO_SEQUENCE:La secuencia activa para ${ncfType} alcanzó el límite de su rango autorizado (agotada). Emisión bloqueada.`
        );
      }

      const assignedNumber = availableSeq.nextNumber;
      const ncf = formatNcf(ncfType, assignedNumber);

      await tx.ncfSequence.update({
        where: { id: availableSeq.id },
        data: { nextNumber: assignedNumber + 1 },
      });

      const invoiceNumber = await generateNextInvoiceNumber(tx, now.getFullYear());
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
    const message = err instanceof Error ? err.message : "";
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
