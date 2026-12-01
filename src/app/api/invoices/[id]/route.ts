import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiAuth } from "@/lib/auth";
import { findAuthorizedInvoice } from "@/lib/access";
import { recordActivity } from "@/lib/activity";

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  const { user, error } = await requireApiAuth();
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
  const { user, error } = await requireApiAuth();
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
              "Solo los comprobantes electrónicos serie E pueden simular envío a la DGII.",
          },
          { status: 400 }
        );
      }
      if (existing.status === "ANULADA") {
        return NextResponse.json(
          { error: "No se puede simular envío de un comprobante anulado." },
          { status: 409 }
        );
      }
      if (existing.status === "SIMULADO_ENVIADO") {
        return NextResponse.json({
          invoice: existing,
          notice:
            "Este comprobante ya fue marcado como SIMULADO_ENVIADO en modo DEMO.",
        });
      }

      const suffix = existing.ncf.slice(-4);
      const trackId = existing.isRfce
        ? `SIMULADO-RFCE-${existing.ncf}`
        : `SIMULADO-TRACK-${existing.ncf}`;
      const securityCode = `DM${suffix}`;

      const updated = await prisma.invoice.update({
        where: { id: existing.id },
        data: {
          status: "SIMULADO_ENVIADO",
          simulatedTrackId: trackId,
          securityCode,
        },
        include: {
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
        },
      });

      await recordActivity({
        actorId: user.id,
        action: "INVOICE_SIMULATED",
        entityType: "INVOICE",
        entityId: updated.id,
        clientId: updated.clientId,
        detail: `Simuló envío DGII de ${updated.invoiceNumber} (${updated.ncf}) · TrackId ${trackId}.`,
      });

      return NextResponse.json({
        invoice: updated,
        notice:
          "Envío simulado en entorno DEMO (NO enviado a la DGII real). Para ir en vivo faltan certificado digital, registro como emisor electrónico y secuencias autorizadas reales.",
      });
    }

    if (action === "ANULAR" || body.status === "ANULADA") {
      if (user.role !== "ADMIN") {
        return NextResponse.json(
          {
            error:
              "Solo los administradores pueden anular comprobantes fiscales.",
          },
          { status: 403 }
        );
      }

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
              "Un comprobante electrónico ya enviado (SIMULADO_ENVIADO) no se puede anular directamente; debe emitir una Nota de Crédito (E34).",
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

      const updated = await prisma.invoice.update({
        where: { id: existing.id },
        data: {
          status: "ANULADA",
          notes: nextNotes,
        },
        include: {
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
        },
      });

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
        dgiiNote:
          existing.isElectronic && existing.status === "SIMULADO_ENVIADO"
            ? "Nota normativa DGII: en producción, un e-CF ya enviado a la DGII se corrige o anula emitiendo una Nota de Crédito Electrónica (E34)."
            : null,
      });
    }

    return NextResponse.json(
      { error: "Acción no reconocida para este comprobante." },
      { status: 400 }
    );
  } catch {
    return NextResponse.json(
      { error: "No se pudo actualizar el comprobante fiscal." },
      { status: 500 }
    );
  }
}
