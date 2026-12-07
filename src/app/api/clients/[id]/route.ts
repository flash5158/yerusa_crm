import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { FISCAL_ACTIVITY_EXCLUSION, requireApiAuth } from "@/lib/auth";
import { findAuthorizedClient } from "@/lib/access";
import { recordActivity } from "@/lib/activity";
import { emitPipelineEvent } from "@/lib/pipeline-events";
import { round2, validateRncOrCedula, isValidEmail } from "@/lib/constants";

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
        take: 100,
        include: {
          changedBy: { select: { id: true, name: true } },
        },
      },
      followUps: {
        orderBy: [{ done: "asc" }, { dueDate: "asc" }],
        take: 100,
        include: {
          user: { select: { id: true, name: true } },
        },
      },
      documents: {
        orderBy: { createdAt: "desc" },
        take: 100,
      },
      quotes: {
        orderBy: { issueDate: "desc" },
        take: 100,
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
      if (!Number.isFinite(parsed) || parsed < 0) {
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

    // N-06: validar formato de email y duplicados por RNC/cédula o email
    // contra otros clientes (409). La unicidad real en base de datos
    // (índices únicos en Client.email y Client.rncOrCedula) respalda esta
    // comprobación; si una carrera choca en P2002, el catch responde 409.
    const rawEmail =
      body.email !== undefined
        ? cleanOptString(body.email)
        : existing.email;
    const email = rawEmail ? rawEmail.toLowerCase() : null;
    if (email && !isValidEmail(email)) {
      return NextResponse.json(
        { error: "El correo electrónico no tiene un formato válido." },
        { status: 400 }
      );
    }
    if (
      normalizedRnc &&
      normalizedRnc !== existing.rncOrCedula
    ) {
      const dupRnc = await prisma.client.findFirst({
        where: { rncOrCedula: normalizedRnc, id: { not: existing.id } },
        select: { id: true, name: true },
      });
      if (dupRnc) {
        return NextResponse.json(
          {
            error: `Ya existe otro cliente con ese RNC o cédula ("${dupRnc.name}").`,
          },
          { status: 409 }
        );
      }
    }
    if (email && email !== (existing.email ?? "").toLowerCase()) {
      const dupEmail = await prisma.client.findFirst({
        where: {
          email: { equals: email, mode: "insensitive" },
          id: { not: existing.id },
        },
        select: { id: true, name: true },
      });
      if (dupEmail) {
        return NextResponse.json(
          {
            error: `Ya existe otro cliente con ese correo electrónico ("${dupEmail.name}").`,
          },
          { status: 409 }
        );
      }
    }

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
        email,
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
  } catch (err) {
    // AUD-08: un JSON malformado es un 400 del cliente, no un 500.
    if (err instanceof SyntaxError) {
      return NextResponse.json(
        { error: "El cuerpo de la solicitud no es un JSON válido." },
        { status: 400 }
      );
    }
    // N-06: la unicidad real en base de datos cierra la ventana de
    // carrera; si dos peticiones concurrentes pasan la comprobación
    // previa, Prisma devuelve P2002 y se responde 409, no 500.
    if (
      err &&
      typeof err === "object" &&
      "code" in err &&
      (err as { code?: unknown }).code === "P2002"
    ) {
      return NextResponse.json(
        {
          error:
            "Ya existe otro cliente con ese RNC, cédula o correo electrónico.",
        },
        { status: 409 }
      );
    }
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
