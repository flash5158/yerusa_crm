import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiAuth } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { emitPipelineEvent } from "@/lib/pipeline-events";

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const { user: admin, error } = await requireApiAuth("ADMIN");
  if (error || !admin) return error!;

  const sourceUser = await prisma.user.findUnique({
    where: { id: params.id },
    select: { id: true, name: true, email: true },
  });

  if (!sourceUser) {
    return NextResponse.json(
      { error: "El vendedor origen no existe." },
      { status: 404 }
    );
  }

  try {
    const body = await request.json();
    const targetUserId =
      typeof body.targetUserId === "string" ? body.targetUserId.trim() : "";

    if (!targetUserId) {
      return NextResponse.json(
        { error: "Debe seleccionar el asesor destino." },
        { status: 400 }
      );
    }

    if (targetUserId === sourceUser.id) {
      return NextResponse.json(
        { error: "El asesor destino debe ser distinto al asesor origen." },
        { status: 400 }
      );
    }

    const targetUser = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, name: true, email: true, active: true },
    });

    if (!targetUser || !targetUser.active) {
      return NextResponse.json(
        { error: "El asesor destino no existe o está desactivado." },
        { status: 400 }
      );
    }

    const clientIdsFilter =
      Array.isArray(body.clientIds) && body.clientIds.length > 0
        ? body.clientIds.filter((x: unknown) => typeof x === "string")
        : null;

    const result = await prisma.$transaction(async (tx) => {
      const clientsToMove = await tx.client.findMany({
        where: {
          assignedToId: sourceUser.id,
          ...(clientIdsFilter ? { id: { in: clientIdsFilter } } : {}),
        },
        select: { id: true, name: true },
      });

      if (clientsToMove.length === 0) {
        return { movedCount: 0, clientsToMove: [] };
      }

      await tx.client.updateMany({
        where: { id: { in: clientsToMove.map((c) => c.id) } },
        data: { assignedToId: targetUser.id },
      });

      await recordActivity({
        actorId: admin.id,
        action: "CLIENTS_REASSIGNED",
        entityType: "USER",
        entityId: targetUser.id,
        detail: `Reasignó ${clientsToMove.length} ${
          clientsToMove.length === 1 ? "cliente" : "clientes"
        } de ${sourceUser.name} a ${targetUser.name}.`,
        metadata: {
          fromUserId: sourceUser.id,
          toUserId: targetUser.id,
          count: clientsToMove.length,
        },
        tx,
      });

      // Registrar en la bitácora de cada cliente transferido
      await tx.activityLog.createMany({
        data: clientsToMove.map((c) => ({
          actorId: admin.id,
          action: "CLIENT_UPDATED",
          entityType: "CLIENT",
          entityId: c.id,
          clientId: c.id,
          detail: `Cartera reasignada de ${sourceUser.name} a ${targetUser.name}.`,
          metadata: null,
        })),
      });

      return { movedCount: clientsToMove.length, clientsToMove };
    });

    if (result.movedCount === 0) {
      return NextResponse.json(
        { error: "El asesor origen no tiene clientes para reasignar." },
        { status: 400 }
      );
    }

    emitPipelineEvent({
      type: "clients_reassigned",
      assignedToId: targetUser.id,
      previousAssignedToId: sourceUser.id,
      actorId: admin.id,
      actorName: admin.name,
    });

    return NextResponse.json({
      reassignedCount: result.movedCount,
      fromUser: sourceUser.name,
      toUser: targetUser.name,
    });
  } catch (err) {
    // AUD-08: un JSON malformado es un 400 del cliente, no un 500.
    if (err instanceof SyntaxError) {
      return NextResponse.json(
        { error: "El cuerpo de la solicitud no es un JSON válido." },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "No se pudieron reasignar los clientes." },
      { status: 500 }
    );
  }
}
