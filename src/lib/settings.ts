import "server-only";
import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "./db";
import {
  DEFAULT_QUOTE_ORDER_PREFIX,
  DEFAULT_QUOTE_ORDER_NEXT_NUMBER,
  normalizeOrderPrefix,
  formatOrderNumber,
  type QuoteOrderSettings,
} from "./order-format";

export {
  DEFAULT_QUOTE_ORDER_PREFIX,
  DEFAULT_QUOTE_ORDER_NEXT_NUMBER,
  normalizeOrderPrefix,
  formatOrderNumber,
  type QuoteOrderSettings,
};

export const SETTING_KEYS = {
  QUOTE_ORDER_PREFIX: "quote_order_prefix",
  QUOTE_ORDER_NEXT_NUMBER: "quote_order_next_number",
} as const;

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
  const existingQuotes = await tx.quote.findMany({
    where: { orderNumber: { startsWith: `${current.prefix}-` } },
    select: { orderNumber: true },
    orderBy: { orderNumber: "desc" },
    take: 200,
  });

  const prefixWithDash = `${current.prefix}-`;
  let maxExisting = 0;
  for (const row of existingQuotes) {
    if (!row.orderNumber || !row.orderNumber.startsWith(prefixWithDash)) continue;
    const suffix = row.orderNumber.slice(prefixWithDash.length);
    const parsed = Number.parseInt(suffix, 10);
    if (Number.isFinite(parsed) && parsed > maxExisting) {
      maxExisting = parsed;
    }
  }

  const candidate = Math.max(current.nextNumber, maxExisting + 1);
  const assigned = formatOrderNumber(current.prefix, candidate);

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
