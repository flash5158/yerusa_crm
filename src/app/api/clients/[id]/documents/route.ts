import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiAuth } from "@/lib/auth";
import { findAuthorizedClient } from "@/lib/access";
import { recordActivity } from "@/lib/activity";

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
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const rawUrl = typeof body.url === "string" ? body.url.trim() : "";
    const url = rawUrl
      ? /^https?:\/\//i.test(rawUrl)
        ? rawUrl
        : /^[a-z][a-z0-9+.-]*:/i.test(rawUrl)
          ? rawUrl
          : `https://${rawUrl}`
      : null;
    const note = typeof body.note === "string" ? body.note.trim() || null : null;

    if (!name) {
      return NextResponse.json(
        { error: "El nombre del documento es obligatorio." },
        { status: 400 }
      );
    }

    if (url && !/^https?:\/\//i.test(url)) {
      return NextResponse.json(
        { error: "La URL del documento debe comenzar con http:// o https://." },
        { status: 400 }
      );
    }

    const document = await prisma.document.create({
      data: {
        clientId: client.id,
        name,
        url,
        note,
      },
    });

    await recordActivity({
      actorId: user.id,
      action: "DOCUMENT_ADDED",
      entityType: "DOCUMENT",
      entityId: document.id,
      clientId: client.id,
      detail: `Agregó el documento "${document.name}" en el expediente de "${client.name}".`,
    });

    return NextResponse.json({ document }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "No se pudo registrar el documento." },
      { status: 500 }
    );
  }
}
