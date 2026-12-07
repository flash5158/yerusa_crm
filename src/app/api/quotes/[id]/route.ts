import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiAuth } from "@/lib/auth";
import { findAuthorizedQuote } from "@/lib/access";
import { recordActivity } from "@/lib/activity";
import {
  formatCurrency,
  isAllowedQuoteStatusTransition,
  todayRdDateString,
  type QuoteStatus,
  type TaxTreatment,
} from "@/lib/constants";
import {
  QUOTE_STATUS_LABELS,
  computeQuoteTotals,
  countTravelersByCategory,
  isValidQuoteCurrency,
  isValidQuoteStatus,
  type QuoteItemInput,
} from "@/lib/quotes";
import {
  parseOptionalUtcDate,
  validateQuoteItemsPayload,
  validateQuoteTravelersPayload,
} from "@/lib/quote-validation";

const QUOTE_DETAIL_INCLUDE = {
  client: true,
  createdBy: { select: { id: true, name: true, email: true, sellerCode: true } },
  items: { orderBy: { lineOrder: "asc" as const } },
  travelers: { orderBy: { order: "asc" as const } },
  invoices: {
    orderBy: { issueDate: "desc" as const },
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
};

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  const { user, error } = await requireApiAuth();
  if (error) return error;

  const { quote, error: accessError } = await findAuthorizedQuote(
    params.id,
    user
  );
  if (accessError || !quote) return accessError!;

  // Las facturas se consultan en el servidor para el bloqueo de edición,
  // pero nunca se envían al vendedor.
  return NextResponse.json({
    quote: user.role === "ADMIN" ? quote : { ...quote, invoices: [] },
  });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const { user, error } = await requireApiAuth();
  if (error) return error;

  const { quote: existing, error: accessError } = await findAuthorizedQuote(
    params.id,
    user
  );
  if (accessError || !existing) return accessError!;

  try {
    const body = await request.json();

    const hasActiveInvoice = existing.invoices.some(
      (inv) => inv.status !== "ANULADA"
    );

    let nextStatus = existing.status;
    if (body.status !== undefined) {
      if (
        typeof body.status !== "string" ||
        !isValidQuoteStatus(body.status.trim())
      ) {
        return NextResponse.json(
          { error: "El estado de cotización indicado no es válido." },
          { status: 400 }
        );
      }
      nextStatus = body.status.trim();
      // N-02: la máquina de estados rechaza transiciones no permitidas
      // (p. ej. RECHAZADA→ACEPTADA o VENCIDA→ACEPTADA).
      if (
        !isAllowedQuoteStatusTransition(
          existing.status as QuoteStatus,
          nextStatus as QuoteStatus
        )
      ) {
        return NextResponse.json(
          {
            error: `No se puede cambiar el estado de la cotización de ${QUOTE_STATUS_LABELS[existing.status as QuoteStatus] ?? existing.status} a ${QUOTE_STATUS_LABELS[nextStatus as QuoteStatus] ?? nextStatus}.`,
          },
          { status: 400 }
        );
      }
      if (nextStatus !== existing.status && hasActiveInvoice) {
        return NextResponse.json(
          {
            error:
              user.role === "ADMIN"
                ? "No se puede cambiar el estado porque esta cotización ya fue convertida en una factura activa."
                : "No se puede cambiar el estado de esta cotización.",
          },
          { status: 409 }
        );
      }
    }

    let validUntil = existing.validUntil;
    if (body.validUntil !== undefined) {
      const parsedValid = parseOptionalUtcDate(body.validUntil);
      if (parsedValid.error) {
        return NextResponse.json(
          { error: "La fecha de vigencia no es válida." },
          { status: 400 }
        );
      }
      validUntil = parsedValid.date ?? null;
    }

    let travelDate = existing.travelDate;
    if (body.travelDate !== undefined) {
      const parsedTravel = parseOptionalUtcDate(body.travelDate);
      if (parsedTravel.error) {
        return NextResponse.json(
          { error: "La fecha de viaje no es válida." },
          { status: 400 }
        );
      }
      travelDate = parsedTravel.date ?? null;
    }

    // N-21: vigencia y viaje no pueden ser anteriores a la emisión.
    // La emisión se compara en fecha RD: en UTC una cotización de las
    // 20:00–23:59 RD ya es el día siguiente y rechazaría el mismo día RD.
    const issueDateStr = todayRdDateString(existing.issueDate);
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

    const notes =
      body.notes !== undefined
        ? typeof body.notes === "string"
          ? body.notes.trim() || null
          : null
        : existing.notes;
    const terms =
      body.terms !== undefined
        ? typeof body.terms === "string"
          ? body.terms.trim() || null
          : null
        : existing.terms;

    const hasStructuralUpdate =
      body.items !== undefined ||
      body.travelers !== undefined ||
      body.currency !== undefined ||
      body.exchangeRate !== undefined;

    if (hasStructuralUpdate) {
      if (hasActiveInvoice) {
        return NextResponse.json(
          {
            error:
              user.role === "ADMIN"
                ? "No se pueden editar las partidas ni los viajeros porque esta cotización ya fue convertida en factura."
                : "No se pueden editar las partidas ni los viajeros de esta cotización.",
          },
          { status: 409 }
        );
      }

      let nextCurrency = existing.currency;
      if (body.currency !== undefined) {
        const currRaw =
          typeof body.currency === "string"
            ? body.currency.trim().toUpperCase()
            : "";
        if (!isValidQuoteCurrency(currRaw)) {
          return NextResponse.json(
            { error: "La moneda debe ser DOP o USD." },
            { status: 400 }
          );
        }
        nextCurrency = currRaw;
      }

      let nextExchangeRate = existing.exchangeRate;
      if (nextCurrency === "DOP") {
        nextExchangeRate = null;
      } else if (body.exchangeRate !== undefined || body.currency !== undefined) {
        const rateCandidate =
          body.exchangeRate !== undefined
            ? Number(body.exchangeRate)
            : Number(existing.exchangeRate ?? 0);
        if (!Number.isFinite(rateCandidate) || rateCandidate <= 0) {
          return NextResponse.json(
            {
              error:
                "Para cotizaciones en USD debe indicar la tasa de cambio del día (DOP por 1 USD) mayor que cero.",
            },
            { status: 400 }
          );
        }
        nextExchangeRate = rateCandidate;
      }

      let nextTravelersPayload = null;
      if (body.travelers !== undefined) {
        const rawTravelers = Array.isArray(body.travelers)
          ? body.travelers
          : [];
        const travelersRes = validateQuoteTravelersPayload(rawTravelers);
        if (travelersRes.error || !travelersRes.travelers) {
          return NextResponse.json(
            { error: travelersRes.error },
            { status: 400 }
          );
        }
        nextTravelersPayload = travelersRes.travelers;
      }

      let nextItemsInput: QuoteItemInput[];
      if (body.items !== undefined) {
        const rawItems = Array.isArray(body.items) ? body.items : [];
        const itemsRes = validateQuoteItemsPayload(rawItems);
        if (itemsRes.error || !itemsRes.items) {
          return NextResponse.json(
            { error: itemsRes.error },
            { status: 400 }
          );
        }
        nextItemsInput = itemsRes.items;
      } else {
        nextItemsInput = existing.items.map((it) => ({
          article: it.article,
          description: it.description,
          serviceDate: it.serviceDate,
          serviceSchedule: it.serviceSchedule,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          priceAdult: it.priceAdult,
          priceChild: it.priceChild,
          priceInfant: it.priceInfant,
          taxTreatment: (it.taxTreatment === "EXENTO"
            ? "EXENTO"
            : "GRAVADO_18") as TaxTreatment,
        }));
      }

      const effectiveTravelers = nextTravelersPayload ?? existing.travelers;
      const counts = countTravelersByCategory(effectiveTravelers);
      const totals = computeQuoteTotals(nextItemsInput, counts);

      const updated = await prisma.$transaction(async (tx) => {
        // AUD-04: re-comprobar dentro de la transacción que no haya aparecido
        // una factura activa entre la lectura inicial y esta escritura.
        const activeInvoiceCount = await tx.invoice.count({
          where: { quoteId: existing.id, status: { not: "ANULADA" } },
        });
        if (activeInvoiceCount > 0) {
          throw new Error("HAS_ACTIVE_INVOICE");
        }

        if (nextTravelersPayload !== null) {
          await tx.quoteTraveler.deleteMany({
            where: { quoteId: existing.id },
          });
        }
        await tx.quoteItem.deleteMany({ where: { quoteId: existing.id } });

        return tx.quote.update({
          where: { id: existing.id },
          data: {
            status: nextStatus,
            validUntil,
            travelDate,
            currency: nextCurrency,
            exchangeRate: nextExchangeRate,
            notes,
            terms,
            subtotalTaxable: totals.subtotalTaxable,
            subtotalExempt: totals.subtotalExempt,
            itbisAmount: totals.itbisAmount,
            total: totals.total,
            items: { create: totals.items },
            ...(nextTravelersPayload !== null
              ? { travelers: { create: nextTravelersPayload } }
              : {}),
          },
          include: QUOTE_DETAIL_INCLUDE,
        });
      });

      await recordActivity({
        actorId: user.id,
        action: "QUOTE_UPDATED",
        entityType: "QUOTE",
        entityId: updated.id,
        clientId: updated.clientId,
        detail: `Actualizó cotización ${updated.quoteNumber} (${QUOTE_STATUS_LABELS[updated.status as QuoteStatus] ?? updated.status} · ${updated.currency}) por ${formatCurrency(updated.total, updated.currency)}.`,
      });

      return NextResponse.json({
        quote:
          user.role === "ADMIN" ? updated : { ...updated, invoices: [] },
      });
    }

    // AUD-04: la comprobación de factura activa también se repite dentro de
    // la transacción, para que una factura creada entre la lectura y la
    // escritura no se cuele.
    const updated = await prisma.$transaction(async (tx) => {
      if (nextStatus !== existing.status) {
        const activeInvoiceCount = await tx.invoice.count({
          where: { quoteId: existing.id, status: { not: "ANULADA" } },
        });
        if (activeInvoiceCount > 0) {
          throw new Error("HAS_ACTIVE_INVOICE");
        }
      }
      return tx.quote.update({
        where: { id: existing.id },
        data: {
          status: nextStatus,
          validUntil,
          travelDate,
          notes,
          terms,
        },
        include: QUOTE_DETAIL_INCLUDE,
      });
    });

    await recordActivity({
      actorId: user.id,
      action: "QUOTE_UPDATED",
      entityType: "QUOTE",
      entityId: updated.id,
      clientId: updated.clientId,
      detail:
        nextStatus !== existing.status
          ? `Cambió estado de cotización ${updated.quoteNumber} a ${QUOTE_STATUS_LABELS[nextStatus as QuoteStatus] ?? nextStatus}.`
          : `Actualizó notas/vigencia de cotización ${updated.quoteNumber}.`,
    });

    return NextResponse.json({
      quote:
        user.role === "ADMIN" ? updated : { ...updated, invoices: [] },
    });
  } catch (err) {
    // AUD-08: un JSON malformado es un 400 del cliente, no un 500.
    if (err instanceof SyntaxError) {
      return NextResponse.json(
        { error: "El cuerpo de la solicitud no es un JSON válido." },
        { status: 400 }
      );
    }
    if (err instanceof Error && err.message === "HAS_ACTIVE_INVOICE") {
      return NextResponse.json(
        {
          error:
            user.role === "ADMIN"
              ? "No se puede cambiar el estado porque esta cotización ya fue convertida en una factura activa."
              : "No se puede cambiar el estado de esta cotización.",
        },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: "No se pudo actualizar la cotización." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  const { user, error } = await requireApiAuth();
  if (error) return error;

  const { quote: existing, error: accessError } = await findAuthorizedQuote(
    params.id,
    user
  );
  if (accessError || !existing) return accessError!;

  if (existing.invoices.length > 0) {
    return NextResponse.json(
      {
        error:
          user.role === "ADMIN"
            ? "No se puede eliminar una cotización que ya tiene facturas vinculadas."
            : "No se puede eliminar esta cotización.",
      },
      { status: 409 }
    );
  }

  // AUD-04: re-comprobar dentro de la transacción que no haya aparecido una
  // factura entre la lectura inicial y el borrado.
  try {
    await prisma.$transaction(async (tx) => {
      const invoiceCount = await tx.invoice.count({
        where: { quoteId: existing.id },
      });
      if (invoiceCount > 0) {
        throw new Error("HAS_INVOICES");
      }
      await tx.quote.delete({ where: { id: existing.id } });
    });
  } catch (err) {
    if (err instanceof Error && err.message === "HAS_INVOICES") {
      return NextResponse.json(
        {
          error:
            user.role === "ADMIN"
              ? "No se puede eliminar una cotización que ya tiene facturas vinculadas."
              : "No se puede eliminar esta cotización.",
        },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: "No se pudo eliminar la cotización." },
      { status: 500 }
    );
  }

  await recordActivity({
    actorId: user.id,
    action: "QUOTE_DELETED",
    entityType: "QUOTE",
    entityId: existing.id,
    clientId: existing.clientId,
    detail: `Eliminó la cotización ${existing.quoteNumber}.`,
  });
  return NextResponse.json({ deleted: true });
}
