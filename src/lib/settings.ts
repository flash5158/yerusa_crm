import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "./db";

export const SETTING_KEYS = {
  QUOTE_ORDER_PREFIX: "quote_order_prefix",
  QUOTE_ORDER_NEXT_NUMBER: "quote_order_next_number",
} as const;

export const DEFAULT_QUOTE_ORDER_PREFIX = "SO";
export const DEFAULT_QUOTE_ORDER_NEXT_NUMBER = 8113;

export interface QuoteOrderSettings {
  prefix: string;
  nextNumber: number;
  preview: string;
}

export function normalizeOrderPrefix(raw: string | null | undefined): string {
  const cleaned = (raw ?? "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "");
  return cleaned || DEFAULT_QUOTE_ORDER_PREFIX;
}

export function formatOrderNumber(prefix: string, num: number): string {
  const safePrefix = normalizeOrderPrefix(prefix);
  const safeNum = Number.isFinite(num) && num >= 1 ? Math.floor(num) : 1;
  return `${safePrefix}-${String(safeNum).padStart(4, "0")}`;
}

export async function getQuoteOrderSettings(
  db: PrismaClient | Prisma.TransactionClient = prisma
): Promise<QuoteOrderSettings> {
  const rows = await db.setting.findMany({
    where: {
      key: {
        in: [
          SETTING_KEYS.QUOTE_ORDER_PREFIX,
          SETTING_KEYS.QUOTE_ORDER_NEXT_NUMBER,
        ],
      },
    },
  });

  const map = new Map(rows.map((r) => [r.key, r.value]));
  const prefix = normalizeOrderPrefix(map.get(SETTING_KEYS.QUOTE_ORDER_PREFIX));
  const rawNext = Number.parseInt(
    map.get(SETTING_KEYS.QUOTE_ORDER_NEXT_NUMBER) ?? "",
    10
  );
  const nextNumber =
    Number.isFinite(rawNext) && rawNext >= 1
      ? rawNext
      : DEFAULT_QUOTE_ORDER_NEXT_NUMBER;

  return {
    prefix,
    nextNumber,
    preview: formatOrderNumber(prefix, nextNumber),
  };
}

/**
 * Reserva y avanza el próximo número de orden SO-#### dentro de una transacción
 * para garantizar secuencialidad sin duplicados.
 */
export async function allocateNextOrderNumber(
  tx: Prisma.TransactionClient
): Promise<string> {
  const current = await getQuoteOrderSettings(tx);
  let candidate = current.nextNumber;
  let assigned = formatOrderNumber(current.prefix, candidate);

  for (let i = 0; i < 200; i++) {
    const existing = await tx.quote.findUnique({
      where: { orderNumber: assigned },
      select: { id: true },
    });
    if (!existing) break;
    candidate += 1;
    assigned = formatOrderNumber(current.prefix, candidate);
  }

  await tx.setting.upsert({
    where: { key: SETTING_KEYS.QUOTE_ORDER_PREFIX },
    create: { key: SETTING_KEYS.QUOTE_ORDER_PREFIX, value: current.prefix },
    update: { value: current.prefix },
  });

  await tx.setting.upsert({
    where: { key: SETTING_KEYS.QUOTE_ORDER_NEXT_NUMBER },
    create: {
      key: SETTING_KEYS.QUOTE_ORDER_NEXT_NUMBER,
      value: String(candidate + 1),
    },
    update: { value: String(candidate + 1) },
  });

  return assigned;
}
