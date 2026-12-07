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
