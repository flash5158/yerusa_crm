import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiAuth } from "@/lib/auth";
import { findAuthorizedClient } from "@/lib/access";
import { recordActivity } from "@/lib/activity";
import {
  isValidCalendarDateString,
  leadingCalendarDate,
  todayRdDateString,
} from "@/lib/constants";

// Mismo tope que en POST /followups (N-23).
const FOLLOWUP_NOTE_MAX_LENGTH = 1000;

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string; followUpId: string } }
) {
  const { user, error } = await requireApiAuth();
  if (error) return error;

  const { client, error: accessError } = await findAuthorizedClient(
    params.id,
    user
  );
  if (accessError || !client) return accessError!;

  const existing = await prisma.followUp.findUnique({
    where: { id: params.followUpId },
  });

  if (!existing || existing.clientId !== client.id) {
    return NextResponse.json(
      { error: "Seguimiento no encontrado." },
      { status: 404 }
    );
  }

  try {
    const body = await request.json();
    const done =
      typeof body.done === "boolean" ? body.done : existing.done;
    const note =
      typeof body.note === "string" && body.note.trim()
        ? body.note.trim()
        : existing.note;

    // N-23: mismo tope de nota que al crear el seguimiento.
    if (note.length > FOLLOWUP_NOTE_MAX_LENGTH) {
      return NextResponse.json(
        {
          error: `El detalle del seguimiento no puede superar los ${FOLLOWUP_NOTE_MAX_LENGTH} caracteres.`,
        },
        { status: 400 }
      );
    }

    let dueDate = existing.dueDate;
    if (typeof body.dueDate === "string" && body.dueDate.trim()) {
      const rawDue = body.dueDate.trim();
      // N-23: fecha inexistente o pasada al reprogramar.
      const leading = leadingCalendarDate(rawDue);
      if (leading && !isValidCalendarDateString(leading)) {
        return NextResponse.json(
          { error: "La fecha indicada no es una fecha real." },
          { status: 400 }
        );
      }
      const parsed = new Date(rawDue);
      if (Number.isNaN(parsed.getTime())) {
        return NextResponse.json(
          { error: "La fecha indicada no es válida." },
          { status: 400 }
        );
      }
      if (parsed.toISOString().slice(0, 10) < todayRdDateString()) {
        return NextResponse.json(
          {
            error:
              "La fecha del seguimiento no puede ser anterior a hoy.",
          },
          { status: 400 }
        );
      }
      dueDate = parsed;
    }

    const updated = await prisma.followUp.update({
      where: { id: existing.id },
      data: {
        done,
        // N-14: al completar (también al recompletar) se registra la fecha de
        // ESTA finalización; antes conservaba la primera y el dato mentía.
        completedAt: done ? new Date() : null,
        note,
        dueDate,
      },
      include: {
        user: { select: { id: true, name: true } },
      },
    });

    if (done !== existing.done) {
      await recordActivity({
        actorId: user.id,
        action: done ? "FOLLOWUP_COMPLETED" : "FOLLOWUP_REOPENED",
        entityType: "FOLLOWUP",
        entityId: updated.id,
        clientId: client.id,
        detail: done
          ? `Completó el seguimiento con "${client.name}": ${updated.note}`
          : `Reabrió el seguimiento con "${client.name}": ${updated.note}`,
      });
    }

    return NextResponse.json({ followUp: updated });
  } catch (err) {
    // AUD-08: un JSON malformado es un 400 del cliente, no un 500.
    if (err instanceof SyntaxError) {
      return NextResponse.json(
        { error: "El cuerpo de la solicitud no es un JSON válido." },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "No se pudo actualizar el seguimiento." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { id: string; followUpId: string } }
) {
  const { user, error } = await requireApiAuth();
  if (error) return error;

  const { client, error: accessError } = await findAuthorizedClient(
    params.id,
    user
  );
  if (accessError || !client) return accessError!;

  const existing = await prisma.followUp.findUnique({
    where: { id: params.followUpId },
  });

  if (!existing || existing.clientId !== client.id) {
    return NextResponse.json(
      { error: "Seguimiento no encontrado." },
      { status: 404 }
    );
  }

  await prisma.followUp.delete({ where: { id: existing.id } });
  await recordActivity({
    actorId: user.id,
    action: "FOLLOWUP_DELETED",
    entityType: "FOLLOWUP",
    entityId: existing.id,
    clientId: client.id,
    detail: `Eliminó seguimiento de "${client.name}": ${existing.note}`,
  });
  return NextResponse.json({ deleted: true });
}
