import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { hashPassword, requireApiAuth } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const { user: admin, error } = await requireApiAuth("ADMIN");
  if (error || !admin) return error!;

  const target = await prisma.user.findUnique({
    where: { id: params.id },
    select: { id: true, name: true, email: true },
  });
  if (!target) {
    return NextResponse.json(
      { error: "Usuario no encontrado." },
      { status: 404 }
    );
  }

  try {
    const body = await request.json();
    const newPassword =
      typeof body.newPassword === "string"
        ? body.newPassword
        : typeof body.password === "string"
          ? body.password
          : "";

    if (newPassword.length < 10) {
      return NextResponse.json(
        { error: "La nueva contraseña debe tener al menos 10 caracteres." },
        { status: 400 }
      );
    }

    const passwordHash = await hashPassword(newPassword);
    await prisma.user.update({
      where: { id: target.id },
      data: {
        passwordHash,
        tokenVersion: { increment: 1 },
      },
    });

    await recordActivity({
      actorId: admin.id,
      action: "USER_PASSWORD_RESET",
      entityType: "USER",
      entityId: target.id,
      detail: `Restableció la contraseña de ${target.name} (${target.email}).`,
    });

    return NextResponse.json({ reset: true });
  } catch {
    return NextResponse.json(
      { error: "No se pudo restablecer la contraseña." },
      { status: 500 }
    );
  }
}
