import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireApiAuth } from "@/lib/auth";
import { findAuthorizedInvoice } from "@/lib/access";
import { recordActivity } from "@/lib/activity";

const INVOICE_DETAIL_INCLUDE: Prisma.InvoiceInclude = {
  client: true,
  createdBy: { select: { id: true, name: true, email: true } },
  quote: { select: { id: true, quoteNumber: true, status: true } },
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
    include: { createdBy: { select: { id: true, name: true } } },
  },
};

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  const { user, error } = await requireApiAuth("ADMIN");
  if (error) return error;

  const { invoice, error: accessError } = await findAuthorizedInvoice(
    params.id,
    user
  );
  if (accessError || !invoice) return accessError!;

  return NextResponse.json({ invoice });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const { user, error } = await requireApiAuth("ADMIN");
  if (error) return error;

  const { invoice: existing, error: accessError } = await findAuthorizedInvoice(
    params.id,
    user
  );
  if (accessError || !existing) return accessError!;

  try {
    const body = await request.json();
    const action =
      typeof body.action === "string" ? body.action.trim().toUpperCase() : "";

    if (action === "SIMULAR_ENVIO") {
      if (!existing.isElectronic) {
        return NextResponse.json(
          {
            error:
              "Solo los comprobantes electrónicos serie E pueden guardarse como borrador sin envío a la DGII.",
          },
          { status: 400 }
        );
      }
      if (existing.status === "ANULADA") {
        return NextResponse.json(
          { error: "No se puede guardar como borrador un comprobante anulado." },
          { status: 409 }
        );
      }
      if (existing.status === "SIMULADO_ENVIADO") {
        return NextResponse.json({
          invoice: existing,
          notice:
            "Este comprobante ya fue guardado como borrador (sin envío a DGII).",
        });
      }

      const suffix = existing.ncf.slice(-4);
      const trackId = existing.isRfce
        ? `BORRADOR-RFCE-${existing.ncf}`
        : `BORRADOR-TRACK-${existing.ncf}`;
      const securityCode = `DM${suffix}`;

      // N-11: transición condicional atómica. Dos simulaciones concurrentes
      // no pueden duplicar el cambio: solo una gana el updateMany y la otra
      // ve el estado ya cambiado y recibe el aviso de idempotencia.
      const claimed = await prisma.invoice.updateMany({
        where: {
          id: existing.id,
          status: { notIn: ["ANULADA", "SIMULADO_ENVIADO"] },
          isElectronic: true,
        },
        data: {
          status: "SIMULADO_ENVIADO",
          simulatedTrackId: trackId,
          securityCode,
        },
      });

      if (claimed.count !== 1) {
        const fresh = await prisma.invoice.findUnique({
          where: { id: existing.id },
          include: INVOICE_DETAIL_INCLUDE,
        });
        if (fresh?.status === "SIMULADO_ENVIADO") {
          return NextResponse.json({
            invoice: fresh,
            notice:
              "Este comprobante ya fue guardado como borrador (sin envío a DGII).",
          });
        }
        return NextResponse.json(
          { error: "No se pudo guardar este comprobante como borrador." },
          { status: 409 }
        );
      }

      const updated = await prisma.invoice.findUnique({
        where: { id: existing.id },
        include: INVOICE_DETAIL_INCLUDE,
      });
      if (!updated) {
        return NextResponse.json(
          { error: "No se pudo actualizar el comprobante fiscal." },
          { status: 500 }
        );
      }

      await recordActivity({
        actorId: user.id,
        action: "INVOICE_SIMULATED",
        entityType: "INVOICE",
        entityId: updated.id,
        clientId: updated.clientId,
        detail: `Guardó borrador sin envío a DGII de ${updated.invoiceNumber} (${updated.ncf}) · TrackId ${trackId}.`,
      });

      return NextResponse.json({
        invoice: updated,
        notice:
          "Borrador guardado (sin envío a la DGII). Para ir en vivo faltan certificado digital, registro como emisor electrónico y secuencias autorizadas reales.",
      });
    }

    if (action === "ANULAR" || body.status === "ANULADA") {
      // NEW-SEC-01: se eliminó el re-chequeo `role !== "ADMIN"` que era
      // código muerto: el handler ya exige requireApiAuth("ADMIN") arriba.
      if (existing.status === "ANULADA") {
        return NextResponse.json(
          { error: "Este comprobante ya se encuentra anulado." },
          { status: 409 }
        );
      }

      if (existing.creditNotes.length > 0) {
        return NextResponse.json(
          {
            error:
              "No se puede anular un comprobante que ya tiene notas de crédito vinculadas.",
          },
          { status: 409 }
        );
      }

      if (existing.status === "SIMULADO_ENVIADO") {
        return NextResponse.json(
          {
            error:
              "Un comprobante electrónico ya guardado como borrador (sin envío a DGII) no se puede anular directamente; debe emitir una Nota de Crédito (E34).",
          },
          { status: 409 }
        );
      }

      const reason =
        typeof body.reason === "string" ? body.reason.trim() : "";
      if (reason.length < 3) {
        return NextResponse.json(
          {
            error:
              "Debe indicar un motivo de anulación obligatorio de al menos 3 caracteres.",
          },
          { status: 400 }
        );
      }

      const noteLine = `[ANULADA] ${reason}`;
      const nextNotes = existing.notes
        ? `${existing.notes}\n${noteLine}`
        : noteLine;

      // N-11: anulación condicional atómica. Dos anulaciones concurrentes no
      // pueden duplicar la línea "[ANULADA]" en notas ni el log de actividad:
      // solo una gana el updateMany; la perdedora recibe el 409 del estado
      // ya anulado.
      const claimed = await prisma.invoice.updateMany({
        where: {
          id: existing.id,
          status: { notIn: ["ANULADA", "SIMULADO_ENVIADO"] },
          creditNotes: { none: {} },
        },
        data: {
          status: "ANULADA",
          notes: nextNotes,
        },
      });

      if (claimed.count !== 1) {
        const fresh = await prisma.invoice.findUnique({
          where: { id: existing.id },
          select: {
            status: true,
            _count: { select: { creditNotes: true } },
          },
        });
        if (fresh?.status === "ANULADA") {
          return NextResponse.json(
            { error: "Este comprobante ya se encuentra anulado." },
            { status: 409 }
          );
        }
        if (fresh?.status === "SIMULADO_ENVIADO") {
          return NextResponse.json(
            {
              error:
                "Un comprobante electrónico ya guardado como borrador (sin envío a DGII) no se puede anular directamente; debe emitir una Nota de Crédito (E34).",
            },
            { status: 409 }
          );
        }
        if ((fresh?._count.creditNotes ?? 0) > 0) {
          return NextResponse.json(
            {
              error:
                "No se puede anular un comprobante que ya tiene notas de crédito vinculadas.",
            },
            { status: 409 }
          );
        }
        return NextResponse.json(
          { error: "No se pudo anular el comprobante fiscal." },
          { status: 409 }
        );
      }

      const updated = await prisma.invoice.findUnique({
        where: { id: existing.id },
        include: INVOICE_DETAIL_INCLUDE,
      });
      if (!updated) {
        return NextResponse.json(
          { error: "No se pudo anular el comprobante fiscal." },
          { status: 500 }
        );
      }

      await recordActivity({
        actorId: user.id,
        action: "INVOICE_VOIDED",
        entityType: "INVOICE",
        entityId: updated.id,
        clientId: updated.clientId,
        detail: `Anuló el comprobante ${updated.invoiceNumber} (${updated.ncf}). Motivo: ${reason}`,
      });

      return NextResponse.json({
        invoice: updated,
      });
    }

    return NextResponse.json(
      { error: "Acción no reconocida para este comprobante." },
      { status: 400 }
    );
  } catch (err) {
    // AUD-08: un JSON malformado es un 400 del cliente, no un 500.
    if (err instanceof SyntaxError) {
      return NextResponse.json(
        { error: "El cuerpo de la solicitud no es un JSON válido." },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "No se pudo actualizar el comprobante fiscal." },
      { status: 500 }
    );
  }
}
