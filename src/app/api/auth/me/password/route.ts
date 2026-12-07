import { NextResponse } from "next/server";
import {
  createSessionCookieHeader,
  hashPassword,
  requireApiAuth,
  verifyGenericPassword,
  verifyPassword,
} from "@/lib/auth";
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
    select: { id: true, passwordHash: true, active: true, role: true },
  });
  if (!dbUser || !dbUser.active) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  // La clave genérica vale como "actual" solo para vendedores que olvidaron
  // la suya. Nunca vale para cuentas ADMIN.
  const currentOk =
    (await verifyPassword(currentPassword, dbUser.passwordHash)) ||
    (dbUser.role !== "ADMIN" && verifyGenericPassword(currentPassword));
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

  const updatedUser = await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await hashPassword(newPassword),
      tokenVersion: { increment: 1 },
    },
    select: { tokenVersion: true },
  });

  // Renueva la cookie de la sesión actual con el nuevo tokenVersion para no
  // expulsar al usuario que acaba de cambiar su propia contraseña; las demás
  // sesiones (otros dispositivos) siguen revocadas por el incremento.
  const forwardedProto = request.headers.get("x-forwarded-proto");
  const isHttps =
    forwardedProto === "https" || request.url.startsWith("https://");
  const cookieHeader = await createSessionCookieHeader(
    user,
    isHttps,
    updatedUser.tokenVersion
  );

  const response = NextResponse.json({ ok: true });
  response.cookies.set(cookieHeader);
  return response;
}
