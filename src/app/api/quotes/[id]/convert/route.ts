import { NextRequest, NextResponse } from "next/server";
import {
  consumeNextNcfSequence,
  generateNextInvoiceNumber,
  runSerializableTransaction,
} from "@/lib/db";
import { requireApiAuth } from "@/lib/auth";
import { findAuthorizedQuote } from "@/lib/access";
import { recordActivity } from "@/lib/activity";
import {
  COMPANY_INFO,
  formatCurrency,
  formatDOP,
  getRdYear,
  todayRdDateString,
  validateRncOrCedula,
} from "@/lib/constants";
import {
  convertQuoteLinesForInvoice,
  formatTravelersSummary,
} from "@/lib/quotes";
import { parseOptionalUtcDate } from "@/lib/quote-validation";
import { RFCE_THRESHOLD_DOP, buildEcfXmlDocument } from "@/lib/invoices";

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const { user, error } = await requireApiAuth("ADMIN");
  if (error) return error;

  const { quote, error: accessError } = await findAuthorizedQuote(
    params.id,
    user
  );
  if (accessError || !quote) return accessError!;

  if (quote.status !== "ACEPTADA") {
    return NextResponse.json(
      {
        error:
          "Solo se pueden convertir a factura las cotizaciones en estado Aceptada.",
      },
      { status: 400 }
    );
  }

  try {
    const body = await request.json();
    const ncfType =
      typeof body.ncfType === "string" ? body.ncfType.trim().toUpperCase() : "";

    if (
      ncfType !== "B01" &&
      ncfType !== "B02" &&
      ncfType !== "E31" &&
      ncfType !== "E32"
    ) {
      return NextResponse.json(
        {
          error:
            "Para convertir desde cotización debe elegir comprobante B01, B02 (físico), E31 o E32 (electrónico, borrador).",
        },
        { status: 400 }
      );
    }

    const paymentType =
      body.paymentType === "CREDITO" ? "CREDITO" : "CONTADO";

    // N-12: a crédito la fecha límite es obligatoria y no puede ser pasada.
    // Se usa el parser estricto (rechaza además fechas inexistentes).
    let dueDate: Date | null = null;
    if (paymentType === "CREDITO") {
      if (typeof body.dueDate !== "string" || !body.dueDate.trim()) {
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
          { error: "La fecha de vencimiento de pago no es válida." },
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

    const customNotes =
      typeof body.notes === "string" ? body.notes.trim() || null : null;

    const dopTotals = convertQuoteLinesForInvoice({
      items: quote.items,
      travelers: quote.travelers,
      currency: quote.currency,
      exchangeRate: quote.exchangeRate,
    });

    const travelersSummary =
      quote.travelers.length > 0
        ? formatTravelersSummary(quote.travelers)
        : null;
    const usdOriginNote =
      quote.currency === "USD" && quote.exchangeRate
        ? `Original ${formatCurrency(quote.total, "USD")} @ tasa ${quote.exchangeRate.toFixed(2)} DOP/USD`
        : null;

    const now = new Date();

    // N-20: guardar el RNC/cédula del comprador limpio (solo dígitos), igual
    // que hace POST /api/invoices; antes quedaba el valor crudo del cliente.
    const cleanBuyerRnc =
      (quote.client.rncOrCedula ?? "").replace(/[^0-9]/g, "") || null;
    const rncCheck = cleanBuyerRnc ? validateRncOrCedula(cleanBuyerRnc) : null;

    // BUG-06: Crédito Fiscal (B01/E31) exige RNC o cédula válido del comprador.
    if (
      (ncfType === "B01" || ncfType === "E31") &&
      (!cleanBuyerRnc || !rncCheck?.validFormat || !rncCheck?.validChecksum)
    ) {
      return NextResponse.json(
        {
          error:
            "Para emitir Crédito Fiscal (B01 o E31) el cliente debe tener un RNC o cédula válido.",
        },
        { status: 400 }
      );
    }

    if (quote.items.length === 0) {
      return NextResponse.json(
        { error: "La cotización seleccionada no tiene partidas para facturar." },
        { status: 400 }
      );
    }
    if (quote.items.length > 1000) {
      return NextResponse.json(
        { error: "La DGII permite un máximo de 1,000 líneas por comprobante." },
        { status: 400 }
      );
    }

    if (dopTotals.total <= 0) {
      return NextResponse.json(
        { error: "El total de la factura debe ser mayor que cero." },
        { status: 400 }
      );
    }

    if (
      (ncfType === "B02" || ncfType === "E32") &&
      dopTotals.total >= RFCE_THRESHOLD_DOP &&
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

    const invoice = await runSerializableTransaction(async (tx) => {
      const freshQuote = await tx.quote.findUnique({
        where: { id: quote.id },
        select: {
          status: true,
          invoices: {
            select: { id: true, invoiceNumber: true, ncf: true, status: true },
          },
        },
      });

      if (!freshQuote || freshQuote.status !== "ACEPTADA") {
        throw new Error(
          "BAD_STATUS:Solo se pueden convertir a factura las cotizaciones en estado Aceptada."
        );
      }

      const activeInvoice = freshQuote.invoices.find(
        (inv) => inv.status !== "ANULADA"
      );
      if (activeInvoice) {
        throw new Error(
          `ALREADY_CONVERTED:Esta cotización ya fue convertida en la factura ${activeInvoice.invoiceNumber} (${activeInvoice.ncf}).`
        );
      }

      const { sequence: availableSeq, ncf } = await consumeNextNcfSequence(tx, {
        ncfType,
        now,
        checkExpiry: true,
        noCandidateError: `No hay secuencia activa y vigente disponible para comprobantes ${ncfType}. Revise Secuencias NCF.`,
        exhaustedError: `No hay secuencia activa y vigente disponible para comprobantes ${ncfType}. Revise Secuencias NCF.`,
      });

      const invoiceNumber = await generateNextInvoiceNumber(
        tx,
        getRdYear(now)
      );

      const isElectronic = ncfType === "E31" || ncfType === "E32";
      const isRfce = ncfType === "E32" && dopTotals.total < RFCE_THRESHOLD_DOP;
      const status = isElectronic ? "BORRADOR" : "EMITIDA_LOCAL";

      const xmlContent = isElectronic
        ? buildEcfXmlDocument({
            tipoeCF: ncfType === "E31" ? "31" : "32",
            eNCF: ncf,
            fechaEmision: now,
            fechaVencimientoSecuencia: availableSeq.expiresAt,
            tipoPago: paymentType,
            fechaLimitePago: dueDate,
            isRfce,
            rncEmisor: COMPANY_INFO.rnc,
            razonSocialEmisor: COMPANY_INFO.name,
            direccionEmisor: COMPANY_INFO.address,
            rncComprador: cleanBuyerRnc,
            razonSocialComprador: quote.client.name,
            montoGravado: dopTotals.subtotalTaxable,
            montoExento: dopTotals.subtotalExempt,
            totalItbis: dopTotals.itbisAmount,
            montoTotal: dopTotals.total,
            items: dopTotals.items.map((item) => ({
              numeroLinea: item.lineOrder,
              nombre: item.description,
              cantidad: item.quantity,
              precioUnitario: item.unitPrice,
              taxTreatment: item.taxTreatment,
              monto: item.lineSubtotal,
            })),
          })
        : null;

      const autoNotesParts = [
        `Generada desde cotización ${quote.quoteNumber} (${ncfType}${isRfce ? " · ruta RFCE < DOP 250,000" : ""}`,
        usdOriginNote,
        travelersSummary,
        "borrador, sin envío a DGII)",
      ].filter(Boolean);

      return tx.invoice.create({
        data: {
          invoiceNumber,
          ncf,
          ncfSeries: isElectronic ? "E" : "B",
          ncfType,
          sequenceId: availableSeq.id,
          sequenceExpiresAt: availableSeq.expiresAt,
          clientId: quote.clientId,
          quoteId: quote.id,
          createdById: user.id,
          issueDate: now,
          paymentType,
          dueDate,
          issuerRnc: COMPANY_INFO.rnc,
          issuerName: COMPANY_INFO.name,
          buyerName: quote.client.name,
          buyerRncOrCedula: cleanBuyerRnc,
          currency: "DOP",
          subtotalTaxable: dopTotals.subtotalTaxable,
          subtotalExempt: dopTotals.subtotalExempt,
          itbisAmount: dopTotals.itbisAmount,
          total: dopTotals.total,
          status,
          isElectronic,
          isRfce,
          xmlContent,
          isDemo: true,
          notes:
            customNotes ?? autoNotesParts.join(" · "),
          items: {
            create: dopTotals.items.map((item) => ({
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
          items: { orderBy: { lineOrder: "asc" } },
        },
      });
    });

    await recordActivity({
      actorId: user.id,
      action: "QUOTE_CONVERTED",
      entityType: "INVOICE",
      entityId: invoice.id,
      clientId: quote.clientId,
      detail: `Convirtió cotización ${quote.quoteNumber} en factura ${invoice.invoiceNumber} (${invoice.ncf}) por ${formatDOP(invoice.total)}.`,
    });

    return NextResponse.json({ invoice }, { status: 201 });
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
      { error: "No se pudo convertir la cotización a factura." },
      { status: 500 }
    );
  }
}
