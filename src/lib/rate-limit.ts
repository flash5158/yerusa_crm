import { prisma } from "./db";

const EMAIL_MAX_ATTEMPTS = 5;
const IP_MAX_ATTEMPTS = 20;
const WINDOW_MS = 15 * 60 * 1000; // 15 minutos
const BLOCK_MS = 15 * 60 * 1000; // 15 minutos

export function getClientIp(request: Request): string {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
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
