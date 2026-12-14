import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiAuth } from "@/lib/auth";
import { findAuthorizedClient } from "@/lib/access";
import { recordActivity } from "@/lib/activity";
import { formatDateDO } from "@/lib/constants";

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

    const dueDate = dueDateRaw ? new Date(dueDateRaw) : null;
    if (!dueDate || Number.isNaN(dueDate.getTime())) {
      return NextResponse.json(
        { error: "Debe indicar una fecha válida para el seguimiento." },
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
  } catch {
    return NextResponse.json(
      { error: "No se pudo programar el seguimiento." },
      { status: 500 }
    );
  }
}
