import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { createSessionCookieHeader, verifyGenericPassword, verifyPassword } from "@/lib/auth";
import {
  checkLoginRateLimit,
  clearLoginAttempts,
  getClientIp,
  recordFailedLoginAttempt,
} from "@/lib/rate-limit";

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
      await recordFailedLoginAttempt(clientIp, email);
      return NextResponse.json(
        { error: "Credenciales inválidas o usuario inactivo." },
        { status: 401 }
      );
    }

    const ownValid = await verifyPassword(password, user.passwordHash);
    // La clave genérica nunca vale para cuentas ADMIN: quien la conozca no
    // puede entrar como Carlos Lahoz ni tomar su cuenta.
    const genericValid =
      user.role !== "ADMIN" && !ownValid && verifyGenericPassword(password);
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

    await clearLoginAttempts(clientIp, email);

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
