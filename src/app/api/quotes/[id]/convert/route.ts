import { NextRequest, NextResponse } from "next/server";
import {
  consumeNextNcfSequence,
  generateNextInvoiceNumber,
  runSerializableTransaction,
} from "@/lib/db";
import { requireApiAuth } from "@/lib/auth";
import { findAuthorizedQuote } from "@/lib/access";
import { recordActivity } from "@/lib/activity";
import { COMPANY_INFO, formatCurrency, formatDOP } from "@/lib/constants";
import {
  buildSimulatedEcfXml,
  convertQuoteLinesForInvoice,
  formatTravelersSummary,
} from "@/lib/quotes";
import { RFCE_THRESHOLD_DOP } from "@/lib/invoices";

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

    if (ncfType !== "B02" && ncfType !== "E32") {
      return NextResponse.json(
        {
          error:
            "Para convertir desde cotización debe elegir comprobante B02 (físico) o E32 (electrónico DEMO).",
        },
        { status: 400 }
      );
    }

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
          { error: "La fecha de vencimiento de pago no es válida." },
          { status: 400 }
        );
      }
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
        now.getFullYear()
      );

      const isElectronic = ncfType === "E32";
      const isRfce = isElectronic && dopTotals.total < RFCE_THRESHOLD_DOP;
      const status = isElectronic ? "BORRADOR" : "EMITIDA_LOCAL";

      const xmlContent = isElectronic
        ? buildSimulatedEcfXml({
            tipoeCF: "32",
            eNCF: ncf,
            fechaEmision: now,
            fechaVencimientoSecuencia: availableSeq.expiresAt,
            tipoPago: paymentType,
            rncEmisor: COMPANY_INFO.rnc,
            razonSocialEmisor: COMPANY_INFO.name,
            direccionEmisor: COMPANY_INFO.address,
            rncComprador: quote.client.rncOrCedula,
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
        "DEMO)",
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
          buyerRncOrCedula: quote.client.rncOrCedula,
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
