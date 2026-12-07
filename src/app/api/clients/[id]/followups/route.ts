import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiAuth } from "@/lib/auth";
import { findAuthorizedClient } from "@/lib/access";
import { recordActivity } from "@/lib/activity";
import {
  formatDateDO,
  isValidCalendarDateString,
  leadingCalendarDate,
  todayRdDateString,
} from "@/lib/constants";

const FOLLOWUP_NOTE_MAX_LENGTH = 1000;

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const { user, error } = await requireApiAuth();
  if (error) return error;

  const { client, error: accessError } = await findAuthorizedClient(
    params.id,
    user
  );
  if (accessError || !client) return accessError!;

  try {
    const body = await request.json();
    const note = typeof body.note === "string" ? body.note.trim() : "";
    const dueDateRaw =
      typeof body.dueDate === "string" ? body.dueDate.trim() : "";

    if (!note) {
      return NextResponse.json(
        { error: "Debe escribir el detalle del seguimiento." },
        { status: 400 }
      );
    }

    // N-23: la nota tiene tope (antes no tenía ninguno).
    if (note.length > FOLLOWUP_NOTE_MAX_LENGTH) {
      return NextResponse.json(
        {
          error: `El detalle del seguimiento no puede superar los ${FOLLOWUP_NOTE_MAX_LENGTH} caracteres.`,
        },
        { status: 400 }
      );
    }

    // N-23: no se agenda un seguimiento en una fecha pasada (ni inexistente
    // como 2026-02-30, que antes hacía rollover silencioso).
    const leading = leadingCalendarDate(dueDateRaw);
    if (leading && !isValidCalendarDateString(leading)) {
      return NextResponse.json(
        { error: "La fecha indicada no es una fecha real." },
        { status: 400 }
      );
    }
    const dueDate = dueDateRaw ? new Date(dueDateRaw) : null;
    if (!dueDate || Number.isNaN(dueDate.getTime())) {
      return NextResponse.json(
        { error: "Debe indicar una fecha válida para el seguimiento." },
        { status: 400 }
      );
    }
    if (dueDate.toISOString().slice(0, 10) < todayRdDateString()) {
      return NextResponse.json(
        {
          error:
            "La fecha del seguimiento no puede ser anterior a hoy.",
        },
        { status: 400 }
      );
    }

    const followUp = await prisma.followUp.create({
      data: {
        clientId: client.id,
        userId: user.id,
        dueDate,
        note,
        done: false,
      },
      include: {
        user: { select: { id: true, name: true } },
      },
    });

    await recordActivity({
      actorId: user.id,
      action: "FOLLOWUP_CREATED",
      entityType: "FOLLOWUP",
      entityId: followUp.id,
      clientId: client.id,
      detail: `Agendó seguimiento con "${client.name}" para ${formatDateDO(dueDate)}: ${note}`,
    });

    return NextResponse.json({ followUp }, { status: 201 });
  } catch (err) {
    // AUD-08: un JSON malformado es un 400 del cliente, no un 500.
    if (err instanceof SyntaxError) {
      return NextResponse.json(
        { error: "El cuerpo de la solicitud no es un JSON válido." },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "No se pudo programar el seguimiento." },
      { status: 500 }
    );
  }
}
