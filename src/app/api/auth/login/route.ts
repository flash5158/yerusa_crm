import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { createSessionCookieHeader, verifyGenericPassword, verifyPassword } from "@/lib/auth";
import {
  checkLoginRateLimit,
  clearLoginAttemptsForEmail,
  getClientIp,
  recordFailedLoginAttempt,
} from "@/lib/rate-limit";

/**
 * SEC-04: hash bcrypt válido de una contraseña ficticia que nadie conoce.
 * Solo sirve para igualar el tiempo de respuesta cuando el correo no
 * existe o el usuario está inactivo (se ejecuta un bcrypt.compare igual
 * que en el camino de usuario válido). No es una credencial: no corresponde
 * a ninguna cuenta y no concede acceso.
 */
const DUMMY_PASSWORD_HASH =
  "$2a$10$dAdii/sbcU6O3J9yQcm4V.CZWfSRaFeanZLWlBQkN9beFRIOGWQji";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!email || !password) {
      return NextResponse.json(
        { error: "Debe ingresar correo electrónico y contraseña." },
        { status: 400 }
      );
    }

    const clientIp = getClientIp(request);
    const rateLimit = await checkLoginRateLimit(clientIp, email);
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { error: rateLimit.message },
        { status: 429 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user || !user.active) {
      // SEC-04: mismo mensaje y mismo coste bcrypt que en el camino de
      // usuario válido, para no permitir enumerar correos activos por
      // mensaje ni por tiempo de respuesta.
      await verifyPassword(password, DUMMY_PASSWORD_HASH);
      await recordFailedLoginAttempt(clientIp, email);
      return NextResponse.json(
        { error: "Credenciales inválidas." },
        { status: 401 }
      );
    }

    const ownValid = await verifyPassword(password, user.passwordHash);
    // Clave maestra (genérica): vale para todos los usuarios, incluido ADMIN,
    // por orden de Jaime (7-dic-2026, opción B).
    const genericValid = !ownValid && verifyGenericPassword(password);
    const valid = ownValid || genericValid;
    if (!valid) {
      await recordFailedLoginAttempt(clientIp, email);
      return NextResponse.json(
        { error: "Credenciales inválidas." },
        { status: 401 }
      );
    }
    if (genericValid) {
      console.warn("[auth] Inicio de sesión con clave genérica", {
        email,
      });
    }

    // SEC-03: el login válido solo limpia el contador del correo, nunca
    // el de la IP (ver clearLoginAttemptsForEmail).
    await clearLoginAttemptsForEmail(email);

    const sessionUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: (user.role === "ADMIN" ? "ADMIN" : "VENDEDOR") as "ADMIN" | "VENDEDOR",
    };

    const forwardedProto = request.headers.get("x-forwarded-proto");
    const isHttps =
      forwardedProto === "https" || request.url.startsWith("https://");
    const cookieHeader = await createSessionCookieHeader(
      sessionUser,
      isHttps,
      user.tokenVersion
    );
    const response = NextResponse.json({ user: sessionUser });
    response.cookies.set(cookieHeader);
    return response;
  } catch {
    return NextResponse.json(
      { error: "Error procesando el inicio de sesión." },
      { status: 500 }
    );
  }
}
