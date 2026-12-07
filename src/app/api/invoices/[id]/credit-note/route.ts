import { NextRequest, NextResponse } from "next/server";
import { consumeNextNcfSequence, runSerializableTransaction } from "@/lib/db";
import { requireApiAuth } from "@/lib/auth";
import { findAuthorizedInvoice } from "@/lib/access";
import { recordActivity } from "@/lib/activity";
import { COMPANY_INFO, formatDOP, round2 } from "@/lib/constants";
import {
  CREDIT_NOTE_ITBIS_DAYS_LIMIT,
  buildEcfXmlDocument,
  computeDaysSinceInvoice,
} from "@/lib/invoices";

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const { user, error } = await requireApiAuth("ADMIN");
  if (error) return error;

  const { invoice, error: accessError } = await findAuthorizedInvoice(
    params.id,
    user
  );
  if (accessError || !invoice) return accessError!;

  if (invoice.status === "ANULADA") {
    return NextResponse.json(
      {
        error:
          "No se puede emitir una nota de crédito sobre un comprobante anulado.",
      },
      { status: 409 }
    );
  }

  try {
    const body = await request.json();

    const ncfType =
      typeof body.ncfType === "string"
        ? body.ncfType.trim().toUpperCase()
        : invoice.isElectronic
          ? "E34"
          : "B04";

    if (ncfType !== "B04" && ncfType !== "E34") {
      return NextResponse.json(
        {
          error:
            "El tipo de comprobante para Nota de Crédito debe ser B04 (serie B) o E34 (electrónica).",
        },
        { status: 400 }
      );
    }

    if (invoice.isElectronic && ncfType === "B04") {
      return NextResponse.json(
        {
          error:
            "Según la normativa DGII, una nota de crédito serie B (B04) no puede modificar un comprobante electrónico serie E. Debe emitir una E34.",
        },
        { status: 400 }
      );
    }

    const modifiedNcf =
      typeof body.modifiedNcf === "string" ? body.modifiedNcf.trim().toUpperCase() : "";
    if (!modifiedNcf) {
      return NextResponse.json(
        {
          error:
            "El NCF modificado es obligatorio para emitir una nota de crédito (B04 / E34).",
        },
        { status: 400 }
      );
    }

    if (modifiedNcf !== invoice.ncf) {
      return NextResponse.json(
        {
          error: `El NCF modificado (${modifiedNcf}) debe coincidir con el NCF del comprobante afectado (${invoice.ncf}).`,
        },
        { status: 400 }
      );
    }

    const modificationCode = Number(body.modificationCode);
    if (modificationCode !== 1 && modificationCode !== 2) {
      return NextResponse.json(
        {
          error:
            "El código de modificación debe ser 1 (Anula comprobante) o 2 (Corrige texto).",
        },
        { status: 400 }
      );
    }

    const reason =
      typeof body.reason === "string" ? body.reason.trim() : "";
    if (reason.length < 3) {
      return NextResponse.json(
        { error: "Debe indicar el motivo de la nota de crédito." },
        { status: 400 }
      );
    }

    const now = new Date();
    const daysSinceInvoice = computeDaysSinceInvoice(invoice.issueDate, now);
    const within30Days = daysSinceInvoice <= CREDIT_NOTE_ITBIS_DAYS_LIMIT;

    const originalBase = round2(invoice.subtotalTaxable + invoice.subtotalExempt);

    let amountWithoutItbis = 0;
    let itbisAmount = 0;
    let itbisReturned = within30Days;

    if (modificationCode === 2) {
      // Código 2: corrige texto, por defecto sin cambio de monto (o monto 0)
      const requestedBase =
        body.amountWithoutItbis !== undefined
          ? Number(body.amountWithoutItbis)
          : 0;
      if (!Number.isFinite(requestedBase) || requestedBase < 0) {
        return NextResponse.json(
          { error: "El monto base indicado no es válido." },
          { status: 400 }
        );
      }
      // BUG-03: el código 2 tampoco verificaba el tope contra la base original.
      if (round2(requestedBase) > originalBase) {
        return NextResponse.json(
          {
            error:
              "El monto base a corregir no puede superar el subtotal de la factura original.",
          },
          { status: 400 }
        );
      }
      amountWithoutItbis = round2(requestedBase);
      if (amountWithoutItbis === 0) {
        itbisAmount = 0;
        itbisReturned = false;
      } else if (within30Days && originalBase > 0) {
        itbisAmount = round2(
          (amountWithoutItbis * invoice.itbisAmount) / originalBase
        );
        itbisReturned = true;
      } else {
        itbisAmount = 0;
        itbisReturned = false;
      }
    } else {
      // Código 1: anula o devuelve total/parcial
      const requestedBase =
        body.amountWithoutItbis !== undefined &&
        body.amountWithoutItbis !== "" &&
        body.amountWithoutItbis !== null
          ? Number(body.amountWithoutItbis)
          : originalBase;

      if (!Number.isFinite(requestedBase) || requestedBase <= 0) {
        return NextResponse.json(
          {
            error:
              "Para una anulación/devolución (código 1), el monto base sin ITBIS debe ser mayor que cero.",
          },
          { status: 400 }
        );
      }
      if (round2(requestedBase) > originalBase) {
        return NextResponse.json(
          {
            error:
              "El monto base a devolver no puede superar el subtotal de la factura original.",
          },
          { status: 400 }
        );
      }

      amountWithoutItbis = round2(requestedBase);

      if (within30Days && originalBase > 0) {
        itbisReturned = true;
        itbisAmount =
          Math.abs(amountWithoutItbis - originalBase) < 0.01
            ? round2(invoice.itbisAmount)
            : round2((amountWithoutItbis * invoice.itbisAmount) / originalBase);
      } else {
        // Regla DGII de 30 días: fuera de plazo solo se restituye el precio sin ITBIS
        itbisReturned = false;
        itbisAmount = 0;
      }
    }

    const totalAmount = round2(amountWithoutItbis + itbisAmount);

    const rule30DaysWarning = !within30Days
      ? `Han transcurrido ${daysSinceInvoice} días desde la factura original (>30 días). Conforme a la regla DGII (Arts. 8 y 28 Reglamento 293-11), solo se devuelve el precio sin ITBIS.`
      : null;

    const creditNote = await runSerializableTransaction(async (tx) => {
      const freshInvoice = await tx.invoice.findUnique({
        where: { id: invoice.id },
        select: {
          id: true,
          status: true,
          total: true,
          itbisAmount: true,
          subtotalTaxable: true,
          subtotalExempt: true,
          notes: true,
          creditNotes: {
            select: { totalAmount: true, amountWithoutItbis: true, itbisAmount: true },
          },
        },
      });

      if (!freshInvoice) {
        throw new Error("NOT_FOUND:Factura no encontrada.");
      }

      if (freshInvoice.status === "ANULADA") {
        throw new Error(
          "VOIDED_INVOICE:No se puede emitir una nota de crédito sobre un comprobante anulado."
        );
      }

      // BUG-03: el tope acumulado mezclaba ITBIS con base. Antes se sumaba
      // cn.totalAmount (base + ITBIS de notas dentro de 30 días) y se
      // comparaba contra la base sin ITBIS pasados 30 días, bloqueando
      // devoluciones parciales válidas. Ahora base se compara con base e
      // ITBIS con ITBIS, por separado.
      const freshOriginalBase = round2(
        freshInvoice.subtotalTaxable + freshInvoice.subtotalExempt
      );
      const alreadyCreditedBase = round2(
        freshInvoice.creditNotes.reduce(
          (sum, cn) => sum + cn.amountWithoutItbis,
          0
        )
      );
      const alreadyCreditedItbis = round2(
        freshInvoice.creditNotes.reduce((sum, cn) => sum + cn.itbisAmount, 0)
      );

      if (round2(alreadyCreditedBase + amountWithoutItbis) > freshOriginalBase) {
        throw new Error(
          "EXCEEDS_TOTAL:La suma de las notas de crédito superaría el subtotal sin ITBIS de la factura original."
        );
      }
      if (
        round2(alreadyCreditedItbis + itbisAmount) >
        round2(freshInvoice.itbisAmount)
      ) {
        throw new Error(
          "EXCEEDS_TOTAL:La suma de las notas de crédito superaría el ITBIS de la factura original."
        );
      }

      const { sequence: availableSeq, ncf } = await consumeNextNcfSequence(tx, {
        ncfType,
        now,
        checkExpiry: false,
        noCandidateError: `No hay secuencia activa con números disponibles para notas de crédito ${ncfType}. Revise Secuencias NCF.`,
        exhaustedError: `No hay secuencia activa con números disponibles para notas de crédito ${ncfType}. Revise Secuencias NCF.`,
      });

      const isElectronic = ncfType === "E34";
      const xmlContent = isElectronic
        ? buildEcfXmlDocument({
            tipoeCF: "34",
            eNCF: ncf,
            fechaEmision: now,
            fechaVencimientoSecuencia: null,
            tipoPago: invoice.paymentType,
            rncEmisor: invoice.issuerRnc || COMPANY_INFO.rnc,
            razonSocialEmisor: invoice.issuerName || COMPANY_INFO.name,
            direccionEmisor: COMPANY_INFO.address,
            rncComprador: invoice.buyerRncOrCedula,
            razonSocialComprador: invoice.buyerName,
            montoGravado: itbisReturned ? amountWithoutItbis : 0,
            montoExento: itbisReturned ? 0 : amountWithoutItbis,
            totalItbis: itbisAmount,
            montoTotal: totalAmount,
            items: [
              {
                numeroLinea: 1,
                nombre: reason,
                cantidad: 1,
                precioUnitario: amountWithoutItbis,
                taxTreatment: itbisReturned ? "GRAVADO_18" : "EXENTO",
                monto: amountWithoutItbis,
              },
            ],
            referencia: {
              ncfModificado: modifiedNcf,
              fechaNcfModificado: invoice.issueDate,
              codigoModificacion: modificationCode,
              razonModificacion: reason,
            },
          })
        : null;

      const created = await tx.creditNote.create({
        data: {
          ncf,
          ncfType,
          sequenceId: availableSeq.id,
          invoiceId: invoice.id,
          modifiedNcf,
          modificationCode,
          reason,
          issueDate: now,
          daysSinceInvoice,
          itbisReturned,
          amountWithoutItbis,
          itbisAmount,
          totalAmount,
          status: isElectronic ? "BORRADOR" : "EMITIDA_LOCAL",
          xmlContent,
          createdById: user.id,
          isDemo: true,
        },
        include: {
          createdBy: { select: { id: true, name: true } },
        },
      });

      // Si es anulación total (código 1 cubriendo toda la base), marcar la factura original como ANULADA
      if (
        modificationCode === 1 &&
        originalBase > 0 &&
        amountWithoutItbis >= originalBase &&
        freshInvoice.status !== "ANULADA"
      ) {
        const noteLine = `[ANULADA CON NOTA DE CRÉDITO ${ncf}] ${reason}`;
        await tx.invoice.update({
          where: { id: freshInvoice.id },
          data: {
            status: "ANULADA",
            notes: freshInvoice.notes
              ? `${freshInvoice.notes}\n${noteLine}`
              : noteLine,
          },
        });
      }

      return created;
    });

    await recordActivity({
      actorId: user.id,
      action: "CREDIT_NOTE_CREATED",
      entityType: "CREDIT_NOTE",
      entityId: creditNote.id,
      clientId: invoice.clientId,
      detail: `Emitió Nota de Crédito ${creditNote.ncf} sobre ${invoice.ncf} por ${formatDOP(creditNote.totalAmount)}.`,
    });

    return NextResponse.json(
      {
        creditNote,
        daysSinceInvoice,
        within30Days,
        rule30DaysWarning,
      },
      { status: 201 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    if (message.startsWith("NOT_FOUND:")) {
      return NextResponse.json(
        { error: message.slice("NOT_FOUND:".length) },
        { status: 404 }
      );
    }
    if (message.startsWith("VOIDED_INVOICE:")) {
      return NextResponse.json(
        { error: message.slice("VOIDED_INVOICE:".length) },
        { status: 409 }
      );
    }
    if (message.startsWith("EXCEEDS_TOTAL:")) {
      return NextResponse.json(
        { error: message.slice("EXCEEDS_TOTAL:".length) },
        { status: 409 }
      );
    }
    if (message.startsWith("NO_SEQUENCE:")) {
      return NextResponse.json(
        { error: message.slice("NO_SEQUENCE:".length) },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "No se pudo emitir la nota de crédito." },
      { status: 500 }
    );
  }
}
