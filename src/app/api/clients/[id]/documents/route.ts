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
    const url = typeof body.url === "string" ? body.url.trim() || null : null;
    const note = typeof body.note === "string" ? body.note.trim() || null : null;

    if (!name) {
      return NextResponse.json(
        { error: "El nombre del documento es obligatorio." },
        { status: 400 }
      );
    }

    if (name.length > 200) {
      return NextResponse.json(
        { error: "El nombre del documento no puede superar los 200 caracteres." },
        { status: 400 }
      );
    }

    // N-23: solo URLs https (no http sin cifrar ni cualquier esquema) y con
    // tope de longitud; antes se aceptaba cualquier URL http(s) sin límite.
    if (url) {
      if (!/^https:\/\//i.test(url)) {
        return NextResponse.json(
          { error: "La URL del documento debe comenzar con https://." },
          { status: 400 }
        );
      }
      if (url.length > 2048) {
        return NextResponse.json(
          { error: "La URL del documento no puede superar los 2,048 caracteres." },
          { status: 400 }
        );
      }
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
  } catch (err) {
    // AUD-08: un JSON malformado es un 400 del cliente, no un 500.
    if (err instanceof SyntaxError) {
      return NextResponse.json(
        { error: "El cuerpo de la solicitud no es un JSON válido." },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "No se pudo registrar el documento." },
      { status: 500 }
    );
  }
}
