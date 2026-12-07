import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import type { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { prisma } from "./db";
import {
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifySessionToken,
} from "./session";
import type { UserRole } from "./constants";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  avatar?: string | null;
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const payload = await verifySessionToken(token);
  if (!payload) return null;

  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      avatar: true,
      active: true,
      tokenVersion: true,
    },
  });

  if (!user || !user.active || payload.ver !== user.tokenVersion) return null;

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role === "ADMIN" ? "ADMIN" : "VENDEDOR",
    avatar: user.avatar ?? null,
  };
}

export async function requirePageUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    const hasCookie = Boolean(cookies().get(SESSION_COOKIE_NAME)?.value);
    redirect(hasCookie ? "/login?clear=1" : "/login");
  }
  return user;
}

export async function requireApiAuth(requiredRole?: UserRole): Promise<
  | { user: SessionUser; error: null }
  | { user: null; error: NextResponse }
> {
  const user = await getSessionUser();
  if (!user) {
    return {
      user: null,
      error: NextResponse.json({ error: "No autorizado" }, { status: 401 }),
    };
  }
  if (requiredRole && user.role !== requiredRole) {
    return {
      user: null,
      error: NextResponse.json(
        { error: "Acceso restringido a administradores" },
        { status: 403 }
      ),
    };
  }
  return { user, error: null };
}

export function clientOwnerScope(user: SessionUser): { assignedToId?: string } {
  return user.role === "ADMIN" ? {} : { assignedToId: user.id };
}

/**
 * Restringe el historial de actividad de vendedores a sus propias acciones
 * sobre clientes actualmente bajo su cartera (o registros sin cliente asociado).
 */
// Fragmento reutilizable: excluye los eventos fiscales del historial.
export const FISCAL_ACTIVITY_EXCLUSION: Prisma.ActivityLogWhereInput = {
  entityType: { notIn: ["INVOICE", "CREDIT_NOTE", "SEQUENCE"] },
  action: {
    notIn: [
      "INVOICE_CREATED",
      "INVOICE_SIMULATED",
      "INVOICE_VOIDED",
      "CREDIT_NOTE_CREATED",
      "QUOTE_CONVERTED",
      "SEQUENCE_CREATED",
      "SEQUENCE_UPDATED",
    ],
  },
};

export function activityOwnerScope(
  user: SessionUser
): Prisma.ActivityLogWhereInput {
  if (user.role === "ADMIN") return {};
  return {
    actorId: user.id,
    OR: [{ clientId: null }, { client: { assignedToId: user.id } }],
    // Lo fiscal nunca llega al vendedor, ni siquiera en su propio historial.
    ...FISCAL_ACTIVITY_EXCLUSION,
  };
}

/**
 * Limita los conteos de uso por secuencia NCF a los comprobantes de la cartera del usuario.
 */
export function sequenceUsageCountSelect(user: SessionUser) {
  if (user.role === "ADMIN") {
    return { invoices: true, creditNotes: true } as const;
  }
  const scope = clientOwnerScope(user);
  return {
    invoices: { where: { client: scope } },
    creditNotes: { where: { invoice: { client: scope } } },
  };
}

export async function verifyPassword(
  plain: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/**
 * Clave genérica alternativa (orden del cliente): si GENERIC_PASSWORD está
 * definida en el entorno, funciona como contraseña alternativa para TODOS
 * los usuarios activos, por si olvidan la suya. No sustituye la contraseña
 * propia de cada usuario y no reactiva usuarios inactivos. La clave vive
 * solo en variables de entorno (Railway/Vercel/.env), nunca en el
 * repositorio ni en el código. Comparación en tiempo constante.
 */
export function verifyGenericPassword(plain: string): boolean {
  const generic = process.env.GENERIC_PASSWORD;
  if (!generic || !plain) return false;
  const a = createHash("sha256").update(plain).digest();
  const b = createHash("sha256").update(generic).digest();
  return timingSafeEqual(a, b);
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

export async function createSessionCookieHeader(
  user: SessionUser,
  isHttps = false,
  tokenVersion = 0
) {
  const token = await signSessionToken({
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    ver: tokenVersion,
  });

  return {
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure:
      isHttps ||
      process.env.COOKIE_SECURE === "true" ||
      process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 7,
  };
}
