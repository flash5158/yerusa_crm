import "server-only";
import { Prisma, PrismaClient } from "@prisma/client";
import { formatNcf } from "./constants";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

/**
 * Ejecuta una transacción con aislamiento Serializable y reintento ante
 * conflictos de serialización (P2034) para evitar condiciones de carrera.
 */
export async function runSerializableTransaction<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
  maxRetries = 5
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await prisma.$transaction(fn, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
    } catch (err) {
      const code =
        err && typeof err === "object" && "code" in err
          ? (err as { code?: unknown }).code
          : null;
      if (code === "P2034" && attempt < maxRetries) {
        continue;
      }
      throw err;
    }
  }
}

export async function generateNextInvoiceNumber(
  tx: Prisma.TransactionClient,
  year: number
): Promise<string> {
  const prefix = `FAC-${year}-`;
  const latest = await tx.invoice.findFirst({
    where: { invoiceNumber: { startsWith: prefix } },
    orderBy: { invoiceNumber: "desc" },
    select: { invoiceNumber: true },
  });
  let nextNum = 1;
  if (latest) {
    const parsed = Number.parseInt(
      latest.invoiceNumber.slice(prefix.length),
      10
    );
    if (!Number.isNaN(parsed)) {
      nextNum = parsed + 1;
    }
  }
  return `${prefix}${String(nextNum).padStart(4, "0")}`;
}

export async function consumeNextNcfSequence(
  tx: Prisma.TransactionClient,
  params: {
    ncfType: string;
    now: Date;
    checkExpiry?: boolean;
    noCandidateError?: string;
    expiredError?: string;
    exhaustedError?: string;
  }
) {
  const { ncfType, now, checkExpiry = true } = params;
  const candidateSeqs = await tx.ncfSequence.findMany({
    where: { ncfType, active: true },
    orderBy: { createdAt: "asc" },
  });

  if (candidateSeqs.length === 0) {
    throw new Error(
      `NO_SEQUENCE:${
        params.noCandidateError ??
        `No existe una secuencia activa para ${ncfType}. Configure un rango autorizado en Secuencias NCF.`
      }`
    );
  }

  const availableSeq = candidateSeqs.find(
    (seq) =>
      seq.nextNumber <= seq.rangeEnd &&
      (!checkExpiry ||
        seq.expiresAt === null ||
        seq.expiresAt.getTime() >= now.getTime())
  );

  if (!availableSeq) {
    if (checkExpiry) {
      const hasExpired = candidateSeqs.some(
        (seq) => seq.expiresAt !== null && seq.expiresAt.getTime() < now.getTime()
      );
      const hasExhausted = candidateSeqs.some(
        (seq) => seq.nextNumber > seq.rangeEnd
      );
      if (hasExpired && !hasExhausted) {
        throw new Error(
          `NO_SEQUENCE:${
            params.expiredError ??
            `La secuencia activa para ${ncfType} está vencida. Emisión bloqueada hasta registrar una nueva secuencia vigente.`
          }`
        );
      }
    }
    throw new Error(
      `NO_SEQUENCE:${
        params.exhaustedError ??
        `La secuencia activa para ${ncfType} alcanzó el límite de su rango autorizado (agotada). Emisión bloqueada.`
      }`
    );
  }

  const assignedNumber = availableSeq.nextNumber;
  const updated = await tx.ncfSequence.updateMany({
    where: { id: availableSeq.id, nextNumber: assignedNumber },
    data: { nextNumber: assignedNumber + 1 },
  });
  if (updated.count !== 1) {
    const conflictErr = new Error("Conflicto de concurrencia en secuencia NCF.");
    (conflictErr as { code?: string }).code = "P2034";
    throw conflictErr;
  }

  return {
    sequence: availableSeq,
    assignedNumber,
    ncf: formatNcf(ncfType, assignedNumber),
  };
}
