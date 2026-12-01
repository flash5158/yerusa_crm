import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiAuth } from "@/lib/auth";
import { findAuthorizedClient } from "@/lib/access";
import { recordActivity } from "@/lib/activity";

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { id: string; docId: string } }
) {
  const { user, error } = await requireApiAuth();
  if (error) return error;

  const { client, error: accessError } = await findAuthorizedClient(
    params.id,
    user
  );
  if (accessError || !client) return accessError!;

  const existing = await prisma.document.findUnique({
    where: { id: params.docId },
  });

  if (!existing || existing.clientId !== client.id) {
    return NextResponse.json(
      { error: "Documento no encontrado." },
      { status: 404 }
    );
  }

  await prisma.document.delete({ where: { id: existing.id } });
  await recordActivity({
    actorId: user.id,
    action: "DOCUMENT_DELETED",
    entityType: "DOCUMENT",
    entityId: existing.id,
    clientId: client.id,
    detail: `Eliminó el documento "${existing.name}" de "${client.name}".`,
  });
  return NextResponse.json({ deleted: true });
}
