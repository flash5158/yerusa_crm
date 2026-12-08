import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireChatApiAuth } from "@/lib/chat";

export const dynamic = "force-dynamic";

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { id: string; messageId: string } }
) {
  const { user, error } = await requireChatApiAuth();
  if (error || !user) return error!;

  if (user.role !== "ADMIN") {
    return NextResponse.json(
      { error: "Solo un administrador puede eliminar mensajes del chat." },
      { status: 403 }
    );
  }

  const existing = await prisma.chatMessage.findUnique({
    where: { id: params.messageId },
  });

  if (!existing || existing.threadId !== params.id) {
    return NextResponse.json(
      { error: "Mensaje no encontrado." },
      { status: 404 }
    );
  }

  await prisma.chatMessage.delete({ where: { id: params.messageId } });
  return NextResponse.json({ deletedId: params.messageId });
}
