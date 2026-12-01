import { NextResponse } from "next/server";
import { hashPassword, requireApiAuth, verifyGenericPassword, verifyPassword } from "@/lib/auth";
import { prisma } from "@/lib/db";

// POST /api/auth/me/password — el usuario cambia SU propia contraseña.
// Reglas: la actual debe ser correcta, la nueva mínimo 10 caracteres,
// distinta de la actual y coincidir con la confirmación.
export async function POST(request: Request) {
  const { user, error } = await requireApiAuth();
  if (error || !user) return error!;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "El cuerpo de la petición no es JSON válido." },
      { status: 400 }
    );
  }

  const currentPassword =
    typeof (body as Record<string, unknown>)?.currentPassword === "string"
      ? ((body as Record<string, unknown>).currentPassword as string)
      : "";
  const newPassword =
    typeof (body as Record<string, unknown>)?.newPassword === "string"
      ? ((body as Record<string, unknown>).newPassword as string)
      : "";
  const confirmPassword =
    typeof (body as Record<string, unknown>)?.confirmPassword === "string"
      ? ((body as Record<string, unknown>).confirmPassword as string)
      : "";

  if (!currentPassword || !newPassword || !confirmPassword) {
    return NextResponse.json(
      { error: "Completa los tres campos de contraseña." },
      { status: 400 }
    );
  }

  if (newPassword.length < 10) {
    return NextResponse.json(
      { error: "La contraseña nueva debe tener al menos 10 caracteres." },
      { status: 400 }
    );
  }

  if (newPassword !== confirmPassword) {
    return NextResponse.json(
      { error: "La contraseña nueva y su confirmación no coinciden." },
      { status: 400 }
    );
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { id: true, passwordHash: true, active: true },
  });
  if (!dbUser || !dbUser.active) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  // La clave genérica también vale como "actual": quien entró con ella
  // porque olvidó la suya puede poner su contraseña nueva aquí.
  const currentOk =
    (await verifyPassword(currentPassword, dbUser.passwordHash)) ||
    verifyGenericPassword(currentPassword);
  if (!currentOk) {
    return NextResponse.json(
      { error: "La contraseña actual no es correcta." },
      { status: 401 }
    );
  }

  const sameAsCurrent = await verifyPassword(newPassword, dbUser.passwordHash);
  if (sameAsCurrent) {
    return NextResponse.json(
      { error: "La contraseña nueva debe ser distinta de la actual." },
      { status: 400 }
    );
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await hashPassword(newPassword),
      tokenVersion: { increment: 1 },
    },
  });

  return NextResponse.json({ ok: true });
}
