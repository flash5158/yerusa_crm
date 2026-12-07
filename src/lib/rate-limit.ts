import { prisma } from "./db";

const EMAIL_MAX_ATTEMPTS = 5;
const IP_MAX_ATTEMPTS = 20;
const WINDOW_MS = 15 * 60 * 1000; // 15 minutos
const BLOCK_MS = 15 * 60 * 1000; // 15 minutos

/**
 * SEC-03: la IP del cliente no puede tomarse del primer valor de
 * X-Forwarded-For (lo escribe el cliente y es falsificable). Se prefiere
 * `x-real-ip` (lo fija el proxy de borde) y, en su defecto, el ÚLTIMO valor
 * de X-Forwarded-For: el añadido por el proxy más cercano al servidor, que
 * es el que vio la conexión real. El primer valor sigue siendo el que el
 * cliente quiera inventar.
 */
export function getClientIp(request: Request): string {
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    const parts = xff
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    const last = parts[parts.length - 1];
    if (last) return last;
  }
  return "unknown";
}

function getRateLimitKeys(ip: string, email: string): string[] {
  const normalizedIp = ip.trim() || "unknown";
  const normalizedEmail = email.trim().toLowerCase();
  const keys: string[] = [];
  if (normalizedIp !== "unknown") {
    keys.push(`ip:${normalizedIp}`);
  }
  if (normalizedEmail) {
    keys.push(`email:${normalizedEmail}`);
  }
  return keys;
}

function getMaxAttemptsForKey(key: string): number {
  return key.startsWith("ip:") ? IP_MAX_ATTEMPTS : EMAIL_MAX_ATTEMPTS;
}

export async function checkLoginRateLimit(
  ip: string,
  email: string
): Promise<
  | { allowed: true }
  | { allowed: false; retryAfterMinutes: number; message: string }
> {
  const keys = getRateLimitKeys(ip, email);
  if (keys.length === 0) {
    return { allowed: true };
  }
  const records = await prisma.loginAttempt.findMany({
    where: { key: { in: keys } },
  });

  const nowMs = Date.now();
  let maxRemainingMs = 0;

  for (const record of records) {
    if (record.blockedUntil && record.blockedUntil.getTime() > nowMs) {
      const remaining = record.blockedUntil.getTime() - nowMs;
      if (remaining > maxRemainingMs) {
        maxRemainingMs = remaining;
      }
    }
  }

  if (maxRemainingMs > 0) {
    const retryAfterMinutes = Math.max(1, Math.ceil(maxRemainingMs / 60000));
    return {
      allowed: false,
      retryAfterMinutes,
      message: `Demasiados intentos. Inténtalo de nuevo en ${retryAfterMinutes} minutos.`,
    };
  }

  return { allowed: true };
}

export async function recordFailedLoginAttempt(
  ip: string,
  email: string
): Promise<void> {
  const keys = getRateLimitKeys(ip, email);
  if (keys.length === 0) return;
  const now = new Date();
  const nowMs = now.getTime();

  // SEC-03: dos intentos concurrentes podían leer el mismo contador y
  // chocar en el upsert (P2002), perdiendo el incremento. Se reintenta
  // la transacción una vez ante ese conflicto.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await prisma.$transaction(async (tx) => {
    for (const key of keys) {
      const existing = await tx.loginAttempt.findUnique({ where: { key } });
      const windowExpired =
        !existing ||
        nowMs - existing.firstAttemptAt.getTime() >= WINDOW_MS ||
        (existing.blockedUntil !== null &&
          existing.blockedUntil.getTime() <= nowMs);

      if (windowExpired) {
        await tx.loginAttempt.upsert({
          where: { key },
          create: {
            key,
            attempts: 1,
            firstAttemptAt: now,
            blockedUntil: null,
          },
          update: {
            attempts: 1,
            firstAttemptAt: now,
            blockedUntil: null,
          },
        });
      } else {
        const nextAttempts = existing.attempts + 1;
        const maxAttempts = getMaxAttemptsForKey(key);
        const blockedUntil =
          nextAttempts >= maxAttempts
            ? new Date(nowMs + BLOCK_MS)
            : existing.blockedUntil;
        await tx.loginAttempt.update({
          where: { key },
          data: {
            attempts: nextAttempts,
            blockedUntil,
          },
        });
      }
    }
      });
    } catch (err) {
      const code =
        err && typeof err === "object" && "code" in err
          ? (err as { code?: unknown }).code
          : null;
      if (code === "P2002" && attempt === 0) continue;
      throw err;
    }
    return;
  }
}

export async function clearLoginAttempts(
  ip: string,
  email: string
): Promise<void> {
  const keys = getRateLimitKeys(ip, email);
  if (keys.length === 0) return;
  await prisma.loginAttempt.deleteMany({
    where: { key: { in: keys } },
  });
}

/**
 * SEC-03: un inicio de sesión válido solo limpia el contador del correo.
 * Antes se borraba también el contador de IP, de modo que un atacante
 * podía probar claves contra el admin y luego entrar con su propia cuenta
 * desde la misma IP para resetear su penalización.
 */
export async function clearLoginAttemptsForEmail(email: string): Promise<void> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) return;
  await prisma.loginAttempt.deleteMany({
    where: { key: `email:${normalizedEmail}` },
  });
}
