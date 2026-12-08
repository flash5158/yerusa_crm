import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiAuth } from "@/lib/auth";

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  const { user, error } = await requireApiAuth();
  if (error) return error;

  if (user.role !== "ADMIN") {
    return NextResponse.json(
      {
        error:
          "Solo un administrador puede eliminar entradas del registro de actividad.",
      },
      { status: 403 }
    );
  }

  const existing = await prisma.activityLog.findUnique({
    where: { id: params.id },
  });

  if (!existing) {
    return NextResponse.json(
      { error: "Entrada del registro no encontrada." },
      { status: 404 }
    );
  }

  await prisma.activityLog.delete({ where: { id: params.id } });
  return NextResponse.json({ deletedId: params.id });
}
