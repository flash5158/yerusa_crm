import { isValidCalendarDateString, leadingCalendarDate, round2 } from "./constants";

export const MOVEMENT_TYPES = ["INGRESO", "GASTO"] as const;
export type MovementType = (typeof MOVEMENT_TYPES)[number];

export const MOVEMENT_TYPE_LABELS: Record<MovementType, string> = {
  INGRESO: "Ingreso",
  GASTO: "Gasto",
};

export const MOVEMENT_CURRENCIES = ["DOP", "USD"] as const;
export type MovementCurrency = (typeof MOVEMENT_CURRENCIES)[number];

export const EXPENSE_CATEGORIES = [
  "Alquiler",
  "Nómina",
  "Publicidad",
  "Servicios",
  "Transporte",
  "Impuestos",
  "Otros",
] as const;

export const INCOME_CATEGORIES = ["Ventas", "Comisiones", "Otros"] as const;

export const PAYMENT_METHODS = [
  "Efectivo",
  "Transferencia",
  "Tarjeta",
  "Cheque",
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export interface MoneyMovementRow {
  id: string;
  type: MovementType;
  date: string; // YYYY-MM-DD
  amount: number;
  currency: MovementCurrency;
  category: string | null;
  description: string | null;
  party: string | null;
  paymentMethod: string | null;
  reference: string | null;
  createdById: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface CurrencyTotals {
  income: number;
  expense: number;
  balance: number;
  incomeCount: number;
  expenseCount: number;
}

export interface MonthlySummaryRow {
  month: string; // YYYY-MM
  label: string;
  dop: CurrencyTotals;
  usd: CurrencyTotals;
  totalCount: number;
}

export interface CategorySummaryRow {
  category: string;
  dop: CurrencyTotals;
  usd: CurrencyTotals;
  totalCount: number;
}

export interface AccountingSummary {
  byCurrency: Record<MovementCurrency, CurrencyTotals>;
  byMonth: MonthlySummaryRow[];
  byCategory: CategorySummaryRow[];
}

function emptyCurrencyTotals(): CurrencyTotals {
  return {
    income: 0,
    expense: 0,
    balance: 0,
    incomeCount: 0,
    expenseCount: 0,
  };
}

function accumulateTotals(
  bucket: CurrencyTotals,
  type: MovementType,
  amount: number
) {
  if (type === "INGRESO") {
    bucket.income = round2(bucket.income + amount);
    bucket.incomeCount += 1;
  } else {
    bucket.expense = round2(bucket.expense + amount);
    bucket.expenseCount += 1;
  }
  bucket.balance = round2(bucket.income - bucket.expense);
}

const MONTHS_ES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

/**
 * Convierte una fecha YYYY-MM-DD (o ISO) a una cadena YYYY-MM-DD estable en UTC.
 */
export function toDateOnlyString(input: Date | string): string {
  if (typeof input === "string" && /^\d{4}-\d{2}-\d{2}/.test(input)) {
    return input.slice(0, 10);
  }
  const d = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

/**
 * Formatea una fecha YYYY-MM-DD a DD/MM/YYYY sin desfases por zona horaria.
 */
export function formatMovementDateDO(dateStr: string): string {
  const clean = toDateOnlyString(dateStr);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return dateStr;
  const [y, m, d] = clean.split("-");
  return `${d}/${m}/${y}`;
}

/**
 * Formatea una clave YYYY-MM en español, por ejemplo "Noviembre 2026".
 */
export function formatMonthLabelES(monthKey: string): string {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return monthKey;
  const [y, m] = monthKey.split("-");
  const idx = Number.parseInt(m, 10) - 1;
  const name = MONTHS_ES[idx] ?? m;
  return `${name} ${y}`;
}

/**
 * Parsea una fecha YYYY-MM-DD o ISO a las 12:00:00 UTC para evitar saltos de día.
 * N-04: una fecha inexistente ("2026-02-30") se rechaza (null) en vez de
 * convertirse silenciosamente en 2026-03-02.
 */
export function parseMovementDateInput(val: unknown): Date | null {
  if (typeof val !== "string") return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  const leading = leadingCalendarDate(trimmed);
  if (leading && !isValidCalendarDateString(leading)) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const parsed = new Date(`${trimmed}T12:00:00.000Z`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  const dateOnly = parsed.toISOString().slice(0, 10);
  return new Date(`${dateOnly}T12:00:00.000Z`);
}

export function cleanOptionalText(
  val: unknown,
  maxLength = 250
): string | null {
  if (typeof val !== "string") return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLength);
}

export interface ParsedMovementPayload {
  type: MovementType;
  date: Date;
  amount: number;
  currency: MovementCurrency;
  category: string | null;
  description: string | null;
  party: string | null;
  paymentMethod: PaymentMethod | null;
  reference: string | null;
}

/**
 * Valida y normaliza el payload de creación o edición completa de un movimiento.
 */
export function parseMovementPayload(
  body: Record<string, unknown>,
  fallback?: ParsedMovementPayload
): { data: ParsedMovementPayload; error: null } | { data: null; error: string } {
  const rawType =
    body.type !== undefined
      ? typeof body.type === "string"
        ? body.type.trim().toUpperCase()
        : ""
      : fallback?.type ?? "";

  if (!(MOVEMENT_TYPES as readonly string[]).includes(rawType)) {
    return {
      data: null,
      error: "El tipo de movimiento debe ser INGRESO o GASTO.",
    };
  }
  const type = rawType as MovementType;

  let date: Date | null = null;
  if (body.date !== undefined) {
    date = parseMovementDateInput(body.date);
  } else if (fallback) {
    date = fallback.date;
  }
  if (!date) {
    return {
      data: null,
      error: "Debe indicar una fecha válida para el movimiento.",
    };
  }

  const rawAmount =
    body.amount !== undefined ? Number(body.amount) : fallback?.amount ?? NaN;
  // N-05: validar DESPUÉS de redondear: 0.001 es > 0 pero round2 lo deja en
  // 0.00 y antes se guardaba como movimiento de DOP 0.00.
  if (!Number.isFinite(rawAmount) || round2(rawAmount) <= 0) {
    return {
      data: null,
      error: "El monto debe ser un número mayor que cero.",
    };
  }
  const amount = round2(rawAmount);

  const rawCurrency =
    body.currency !== undefined
      ? typeof body.currency === "string"
        ? body.currency.trim().toUpperCase()
        : ""
      : fallback?.currency ?? "";

  if (!(MOVEMENT_CURRENCIES as readonly string[]).includes(rawCurrency)) {
    return {
      data: null,
      error: "La moneda debe ser DOP o USD.",
    };
  }
  const currency = rawCurrency as MovementCurrency;

  const category =
    body.category !== undefined
      ? cleanOptionalText(body.category, 80)
      : fallback?.category ?? null;

  const description =
    body.description !== undefined
      ? cleanOptionalText(body.description, 500)
      : fallback?.description ?? null;

  const party =
    body.party !== undefined
      ? cleanOptionalText(body.party, 140)
      : fallback?.party ?? null;

  let paymentMethod: PaymentMethod | null = fallback?.paymentMethod ?? null;
  if (body.paymentMethod !== undefined) {
    const cleanedMethod = cleanOptionalText(body.paymentMethod, 40);
    if (!cleanedMethod) {
      paymentMethod = null;
    } else {
      const matched = PAYMENT_METHODS.find(
        (m) => m.toLowerCase() === cleanedMethod.toLowerCase()
      );
      if (!matched) {
        return {
          data: null,
          error:
            "El método de pago debe ser Efectivo, Transferencia, Tarjeta o Cheque.",
        };
      }
      paymentMethod = matched;
    }
  }

  const reference =
    body.reference !== undefined
      ? cleanOptionalText(body.reference, 100)
      : fallback?.reference ?? null;

  return {
    data: {
      type,
      date,
      amount,
      currency,
      category,
      description,
      party,
      paymentMethod,
      reference,
    },
    error: null,
  };
}

/**
 * Calcula los totales por moneda, por mes y por categoría a partir de una lista de movimientos.
 */
export function computeAccountingSummary(
  movements: ReadonlyArray<{
    type: MovementType;
    date: string | Date;
    amount: number;
    currency: MovementCurrency;
    category: string | null;
  }>
): AccountingSummary {
  const byCurrency: Record<MovementCurrency, CurrencyTotals> = {
    DOP: emptyCurrencyTotals(),
    USD: emptyCurrencyTotals(),
  };

  const monthMap = new Map<string, MonthlySummaryRow>();
  const categoryMap = new Map<string, CategorySummaryRow>();

  for (const m of movements) {
    const curr: MovementCurrency = m.currency === "USD" ? "USD" : "DOP";
    const type: MovementType = m.type === "INGRESO" ? "INGRESO" : "GASTO";
    const amount = round2(Number(m.amount) || 0);

    accumulateTotals(byCurrency[curr], type, amount);

    const dateStr = toDateOnlyString(m.date);
    const monthKey = dateStr.slice(0, 7) || "Sin fecha";
    let monthEntry = monthMap.get(monthKey);
    if (!monthEntry) {
      monthEntry = {
        month: monthKey,
        label: formatMonthLabelES(monthKey),
        dop: emptyCurrencyTotals(),
        usd: emptyCurrencyTotals(),
        totalCount: 0,
      };
      monthMap.set(monthKey, monthEntry);
    }
    accumulateTotals(
      curr === "USD" ? monthEntry.usd : monthEntry.dop,
      type,
      amount
    );
    monthEntry.totalCount += 1;

    const categoryKey = m.category?.trim() || "Sin categoría";
    let categoryEntry = categoryMap.get(categoryKey);
    if (!categoryEntry) {
      categoryEntry = {
        category: categoryKey,
        dop: emptyCurrencyTotals(),
        usd: emptyCurrencyTotals(),
        totalCount: 0,
      };
      categoryMap.set(categoryKey, categoryEntry);
    }
    accumulateTotals(
      curr === "USD" ? categoryEntry.usd : categoryEntry.dop,
      type,
      amount
    );
    categoryEntry.totalCount += 1;
  }

  const byMonth = Array.from(monthMap.values()).sort((a, b) =>
    b.month.localeCompare(a.month)
  );

  const byCategory = Array.from(categoryMap.values()).sort((a, b) => {
    if (a.category === "Sin categoría") return 1;
    if (b.category === "Sin categoría") return -1;
    const volA = a.dop.income + a.dop.expense + (a.usd.income + a.usd.expense);
    const volB = b.dop.income + b.dop.expense + (b.usd.income + b.usd.expense);
    if (volB !== volA) return volB - volA;
    return a.category.localeCompare(b.category, "es");
  });

  return { byCurrency, byMonth, byCategory };
}
