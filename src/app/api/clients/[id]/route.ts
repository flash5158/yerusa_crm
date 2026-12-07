import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { FISCAL_ACTIVITY_EXCLUSION, requireApiAuth } from "@/lib/auth";
import { findAuthorizedClient } from "@/lib/access";
import { recordActivity } from "@/lib/activity";
import { emitPipelineEvent } from "@/lib/pipeline-events";
import { round2, validateRncOrCedula } from "@/lib/constants";

function cleanOptString(val: unknown): string | null {
  if (typeof val !== "string") return null;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  const { user, error } = await requireApiAuth();
  if (error) return error;

  const { error: accessError } = await findAuthorizedClient(params.id, user);
  if (accessError) return accessError;

  const client = await prisma.client.findUnique({
    where: { id: params.id },
    include: {
      assignedTo: { select: { id: true, name: true, email: true, role: true } },
      stageHistory: {
        orderBy: { createdAt: "desc" },
        include: {
          changedBy: { select: { id: true, name: true } },
        },
      },
      followUps: {
        orderBy: [{ done: "asc" }, { dueDate: "asc" }],
        include: {
          user: { select: { id: true, name: true } },
        },
      },
      documents: {
        orderBy: { createdAt: "desc" },
      },
      quotes: {
        orderBy: { issueDate: "desc" },
        include: {
          createdBy: { select: { id: true, name: true } },
          _count: {
            select:
              user.role === "ADMIN"
                ? { items: true, invoices: true }
                : { items: true },
          },
        },
      },
      invoices: {
        // El vendedor no recibe facturas: la condición vacía devuelve [].
        where: user.role === "ADMIN" ? {} : { id: { in: [] } },
        orderBy: { issueDate: "desc" },
        select: {
          id: true,
          invoiceNumber: true,
          ncf: true,
          ncfType: true,
          status: true,
          total: true,
          issueDate: true,
        },
      },
      activityLogs: {
        where: user.role === "ADMIN" ? {} : FISCAL_ACTIVITY_EXCLUSION,
        orderBy: { createdAt: "desc" },
        take: 100,
        include: {
          actor: { select: { id: true, name: true, role: true } },
        },
      },
    },
  });

  return NextResponse.json({ client });
}

export async function PATCH(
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

    // Los cambios de etapa deben pasar por /api/clients/[id]/stage para registrar StageHistory
    if (body.stage !== undefined && body.stage !== existing.stage) {
      return NextResponse.json(
        {
          error:
            "Los cambios de etapa deben realizarse mediante /api/clients/[id]/stage.",
        },
        { status: 400 }
      );
    }

    const name =
      body.name !== undefined
        ? typeof body.name === "string"
          ? body.name.trim()
          : ""
        : existing.name;

    if (!name) {
      return NextResponse.json(
        { error: "El nombre del cliente no puede estar vacío." },
        { status: 400 }
      );
    }

    let estimatedValue = existing.estimatedValue;
    if (body.estimatedValue !== undefined) {
      const parsed = Number(body.estimatedValue);
      if (Number.isNaN(parsed) || parsed < 0) {
        return NextResponse.json(
          { error: "El valor estimado debe ser un monto válido en DOP." },
          { status: 400 }
        );
      }
      estimatedValue = round2(parsed);
    }

    let assignedToId = existing.assignedToId;
    if (
      user.role === "ADMIN" &&
      typeof body.assignedToId === "string" &&
      body.assignedToId.trim() &&
      body.assignedToId.trim() !== existing.assignedToId
    ) {
      const targetUser = await prisma.user.findUnique({
        where: { id: body.assignedToId.trim() },
        select: { id: true, active: true },
      });
      if (!targetUser || !targetUser.active) {
        return NextResponse.json(
          { error: "El vendedor seleccionado no existe o está inactivo." },
          { status: 400 }
        );
      }
      assignedToId = targetUser.id;
    }

    const rawRnc =
      body.rncOrCedula !== undefined
        ? cleanOptString(body.rncOrCedula)
        : existing.rncOrCedula;
    const normalizedRnc = rawRnc
      ? rawRnc.replace(/[^0-9]/g, "") || rawRnc
      : null;
    const rncCheck = normalizedRnc ? validateRncOrCedula(normalizedRnc) : null;

    const updated = await prisma.client.update({
      where: { id: existing.id },
      data: {
        name,
        contactName:
          body.contactName !== undefined
            ? cleanOptString(body.contactName)
            : existing.contactName,
        rncOrCedula: normalizedRnc,
        clientType:
          body.clientType === "EMPRESA"
            ? "EMPRESA"
            : body.clientType === "PERSONA"
              ? "PERSONA"
              : existing.clientType,
        phone:
          body.phone !== undefined
            ? cleanOptString(body.phone)
            : existing.phone,
        email:
          body.email !== undefined
            ? cleanOptString(body.email)
            : existing.email,
        address:
          body.address !== undefined
            ? cleanOptString(body.address)
            : existing.address,
        source:
          body.source !== undefined
            ? cleanOptString(body.source)
            : existing.source,
        estimatedValue,
        requestSummary:
          body.requestSummary !== undefined
            ? cleanOptString(body.requestSummary)
            : existing.requestSummary,
        notes:
          body.notes !== undefined
            ? cleanOptString(body.notes)
            : existing.notes,
        assignedToId,
      },
      include: {
        assignedTo: { select: { id: true, name: true, email: true } },
      },
    });

    const isNotesOnlyEdit =
      body.name === undefined &&
      body.contactName === undefined &&
      body.phone === undefined &&
      body.email === undefined &&
      body.estimatedValue === undefined &&
      (body.notes !== undefined || body.requestSummary !== undefined);

    await recordActivity({
      actorId: user.id,
      action: isNotesOnlyEdit ? "NOTE_UPDATED" : "CLIENT_UPDATED",
      entityType: "CLIENT",
      entityId: updated.id,
      clientId: updated.id,
      detail: isNotesOnlyEdit
        ? `Actualizó la bitácora y solicitud de viaje de "${updated.name}".`
        : assignedToId !== existing.assignedToId
          ? `Actualizó la ficha de "${updated.name}" y la asignó a ${updated.assignedTo.name}.`
          : `Actualizó los datos de "${updated.name}".`,
    });

    emitPipelineEvent({
      type: "client_updated",
      clientId: updated.id,
      assignedToId: updated.assignedToId,
      previousAssignedToId: existing.assignedToId,
      actorId: user.id,
      actorName: user.name,
    });

    return NextResponse.json({
      client: updated,
      rncWarning: rncCheck?.warning ?? null,
    });
  } catch {
    return NextResponse.json(
      { error: "No se pudo actualizar la ficha del cliente." },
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

  if (user.role !== "ADMIN") {
    return NextResponse.json(
      { error: "Solo un administrador puede eliminar clientes." },
      { status: 403 }
    );
  }

  const { client: existing, error: accessError } = await findAuthorizedClient(
    params.id,
    user
  );
  if (accessError || !existing) return accessError!;

  const [invoiceCount, quoteCount, followUpCount, documentCount] =
    await Promise.all([
      prisma.invoice.count({ where: { clientId: existing.id } }),
      prisma.quote.count({ where: { clientId: existing.id } }),
      prisma.followUp.count({ where: { clientId: existing.id } }),
      prisma.document.count({ where: { clientId: existing.id } }),
    ]);

  const blockers: string[] = [];
  if (invoiceCount > 0) blockers.push("facturas emitidas");
  if (quoteCount > 0) blockers.push("cotizaciones");
  if (followUpCount > 0) blockers.push("seguimientos");
  if (documentCount > 0) blockers.push("documentos");

  if (blockers.length > 0) {
    return NextResponse.json(
      {
        error: `No se puede eliminar un cliente con ${blockers.join(", ")} asociados. Puede moverlo a Perdido para conservar el historial.`,
      },
      { status: 409 }
    );
  }

  await prisma.client.delete({ where: { id: existing.id } });
  await recordActivity({
    actorId: user.id,
    action: "CLIENT_DELETED",
    entityType: "CLIENT",
    entityId: existing.id,
    clientId: null,
    detail: `Eliminó la ficha del cliente "${existing.name}".`,
  });
  emitPipelineEvent({
    type: "client_deleted",
    clientId: existing.id,
    assignedToId: existing.assignedToId,
    actorId: user.id,
    actorName: user.name,
  });
  return NextResponse.json({ deleted: true });
}
