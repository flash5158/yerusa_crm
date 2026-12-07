import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiAuth } from "@/lib/auth";
import { findAuthorizedClient } from "@/lib/access";
import { recordActivity } from "@/lib/activity";
import { emitPipelineEvent } from "@/lib/pipeline-events";
import {
  PIPELINE_STAGES,
  STAGE_SHORT_LABELS,
  isAllowedStageTransition,
  type PipelineStage,
} from "@/lib/constants";

async function handleStageChange(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const { user, error } = await requireApiAuth();
  if (error) return error;

  const { client: existing, error: accessError } = await findAuthorizedClient(
    params.id,
    user
  );
  if (accessError || !existing) return accessError!;

  try {
    const body = await request.json();
    const rawStage =
      typeof body.toStage === "string"
        ? body.toStage.trim()
        : typeof body.stage === "string"
          ? body.stage.trim()
          : "";

    if (!(PIPELINE_STAGES as readonly string[]).includes(rawStage)) {
      return NextResponse.json(
        { error: "La etapa destino no es válida." },
        { status: 400 }
      );
    }
    const toStage = rawStage as PipelineStage;

    const reason =
      typeof body.reason === "string" ? body.reason.trim() : "";

    if (toStage === "PERDIDO" && reason.length < 3) {
      return NextResponse.json(
        {
          error:
            "Para mover un cliente a Descartado es obligatorio indicar el motivo de descarte.",
        },
        { status: 400 }
      );
    }

    if (existing.stage === toStage) {
      return NextResponse.json({ client: existing, unchanged: true });
    }

    // N-03: la máquina de estados rechaza transiciones no permitidas
    // (p. ej. CERRADO→SOSPECHOSO o PERDIDO→CERRADO).
    if (
      !isAllowedStageTransition(
        existing.stage as PipelineStage,
        toStage
      )
    ) {
      return NextResponse.json(
        {
          error: `No se puede mover el cliente de ${STAGE_SHORT_LABELS[existing.stage as PipelineStage] ?? existing.stage} a ${STAGE_SHORT_LABELS[toStage] ?? toStage}.`,
        },
        { status: 400 }
      );
    }

    // N-03: CERRADO exige una cotización aceptada o una factura activa del
    // cliente; sin evidencia de venta no se puede cerrar.
    if (toStage === "CERRADO") {
      const [acceptedQuotes, activeInvoices] = await Promise.all([
        prisma.quote.count({
          where: { clientId: existing.id, status: "ACEPTADA" },
        }),
        prisma.invoice.count({
          where: { clientId: existing.id, status: { not: "ANULADA" } },
        }),
      ]);
      if (acceptedQuotes === 0 && activeInvoices === 0) {
        return NextResponse.json(
          {
            error:
              "Para cerrar la venta el cliente debe tener al menos una cotización aceptada o una factura activa.",
          },
          { status: 400 }
        );
      }
    }

    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.client.update({
        where: { id: existing.id },
        data: {
          stage: toStage,
          lossReason: toStage === "PERDIDO" ? reason : null,
        },
        include: {
          assignedTo: { select: { id: true, name: true, email: true } },
        },
      });

      const historyEntry = await tx.stageHistory.create({
        data: {
          clientId: existing.id,
          fromStage: existing.stage,
          toStage,
          reason: reason || null,
          changedById: user.id,
        },
        include: {
          changedBy: { select: { id: true, name: true } },
        },
      });

      const fromLabel =
        STAGE_SHORT_LABELS[existing.stage as PipelineStage] ?? existing.stage;
      const toLabel = STAGE_SHORT_LABELS[toStage] ?? toStage;

      await recordActivity({
        actorId: user.id,
        action: "STAGE_CHANGED",
        entityType: "CLIENT",
        entityId: existing.id,
        clientId: existing.id,
        detail: reason
          ? `Movió a "${existing.name}" de ${fromLabel} a ${toLabel}. Motivo: ${reason}`
          : `Movió a "${existing.name}" de ${fromLabel} a ${toLabel}.`,
        metadata: { fromStage: existing.stage, toStage, reason: reason || null },
        tx,
      });

      return { client: updated, historyEntry };
    });

    emitPipelineEvent({
      type: "stage_changed",
      clientId: existing.id,
      assignedToId: result.client.assignedToId,
      fromStage: existing.stage,
      toStage,
      actorId: user.id,
      actorName: user.name,
    });

    return NextResponse.json(result);
  } catch (err) {
    // AUD-08: un JSON malformado es un 400 del cliente, no un 500.
    if (err instanceof SyntaxError) {
      return NextResponse.json(
        { error: "El cuerpo de la solicitud no es un JSON válido." },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "No se pudo actualizar la etapa del cliente." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: { id: string } }
) {
  return handleStageChange(request, context);
}

export async function POST(
  request: NextRequest,
  context: { params: { id: string } }
) {
  return handleStageChange(request, context);
}
