// DATOS REALES DE LA EMPRESA — Yerusa Traveler's (30-nov-2026).
// Nota: la emisión e-CF es un borrador sin envío a la DGII hasta completar
// certificado .p12, certificación como emisor, secuencias NCF autorizadas y clave
// OFV. Ver docs/datos-reales-vs-demo.md.
export const COMPANY_INFO = {
  name: "Yerusa Traveler's",
  rnc: "133068372",
  rncFormatted: "133-06837-2",
  address:
    "C/ Penetración Norte, Edificio E-25, Res. Jardines del arroyo, Santo Domingo Norte",
  phone: "849-459-8092 / 829-594-3158",
  phoneWhatsappLabel: "849-459-8092 / 829-594-3158 (WhatsApp)",
  website: "https://yerusatravelers.com",
  websiteHost: "yerusatravelers.com",
  slogan: "SI TIRAS LA TOALLA, QUE SEA EN LA PLAYA",
  currency: "DOP",
  itbisRate: 0.18,
  isDemo: true, // Envío e-CF simulado (sin transmisión real DGII)
} as const;

export const QUOTE_TERMS_PRESETS = [
  "Contra Entrega",
  "50% al confirmar, 50% antes del viaje",
  "Pago anticipado 100%",
  "Tarifas sujetas a disponibilidad al momento de confirmar la reserva.",
] as const;

export function formatRnc(rnc: string | null | undefined): string {
  const digits = (rnc ?? "").replace(/[^0-9]/g, "");
  if (digits.length === 9) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 8)}-${digits.slice(8)}`;
  }
  return rnc ?? "";
}

export const USER_ROLES = ["ADMIN", "VENDEDOR"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const PIPELINE_STAGES = [
  "SOSPECHOSO",
  "DENTRO",
  "CONTRATO_ENVIADO",
  "CERRADO",
  "PERDIDO",
] as const;
export type PipelineStage = (typeof PIPELINE_STAGES)[number];

/**
 * Máquina de estados del túnel (N-03). CERRADO es casi terminal: solo puede
 * pasar a PERDIDO (venta cancelada). PERDIDO es terminal salvo reactivación
 * a SOSPECHOSO o DENTRO; nunca puede saltar directo a CERRADO.
 * El resto de etapas permite avanzar, retroceder y descartar.
 */
export const STAGE_TRANSITIONS: Record<PipelineStage, readonly PipelineStage[]> = {
  SOSPECHOSO: ["DENTRO", "CONTRATO_ENVIADO", "CERRADO", "PERDIDO"],
  DENTRO: ["SOSPECHOSO", "CONTRATO_ENVIADO", "CERRADO", "PERDIDO"],
  CONTRATO_ENVIADO: ["SOSPECHOSO", "DENTRO", "CERRADO", "PERDIDO"],
  CERRADO: ["PERDIDO"],
  PERDIDO: ["SOSPECHOSO", "DENTRO"],
};

export function isAllowedStageTransition(
  from: PipelineStage,
  to: PipelineStage
): boolean {
  if (from === to) return true;
  return STAGE_TRANSITIONS[from].includes(to);
}

export const STAGE_LABELS: Record<PipelineStage, string> = {
  SOSPECHOSO: "Nuevo contacto",
  PERDIDO: "Descartado",
  DENTRO: "En negociación",
  CONTRATO_ENVIADO: "Propuesta enviada",
  CERRADO: "Venta cerrada",
};

export const STAGE_SHORT_LABELS: Record<PipelineStage, string> = {
  SOSPECHOSO: "Nuevo contacto",
  PERDIDO: "Descartado",
  DENTRO: "En negociación",
  CONTRATO_ENVIADO: "Propuesta enviada",
  CERRADO: "Venta cerrada",
};

export const QUOTE_STATUSES = [
  "BORRADOR",
  "ENVIADA",
  "ACEPTADA",
  "RECHAZADA",
  "VENCIDA",
] as const;
export type QuoteStatus = (typeof QUOTE_STATUSES)[number];

/**
 * Máquina de estados de cotización (N-02). ACEPTADA es terminal (solo se
 * sale de ella anulando la factura vinculada, no por cambio de estado).
 * RECHAZADA y VENCIDA solo pueden reabrirse como BORRADOR.
 */
export const QUOTE_STATUS_TRANSITIONS: Record<QuoteStatus, readonly QuoteStatus[]> = {
  BORRADOR: ["ENVIADA", "RECHAZADA", "VENCIDA"],
  ENVIADA: ["BORRADOR", "ACEPTADA", "RECHAZADA", "VENCIDA"],
  ACEPTADA: [],
  RECHAZADA: ["BORRADOR"],
  VENCIDA: ["BORRADOR"],
};

export function isAllowedQuoteStatusTransition(
  from: QuoteStatus,
  to: QuoteStatus
): boolean {
  if (from === to) return true;
  return QUOTE_STATUS_TRANSITIONS[from].includes(to);
}

export const TAX_TREATMENTS = ["GRAVADO_18", "EXENTO"] as const;
export type TaxTreatment = (typeof TAX_TREATMENTS)[number];

export const QUOTE_CURRENCIES = ["DOP", "USD"] as const;
export type QuoteCurrency = (typeof QUOTE_CURRENCIES)[number];

export const TRAVELER_DOC_TYPES = ["CEDULA", "PASAPORTE"] as const;
export type TravelerDocType = (typeof TRAVELER_DOC_TYPES)[number];

export const TRAVELER_CATEGORIES = ["ADULTO", "NINO", "INFANTE"] as const;
export type TravelerCategory = (typeof TRAVELER_CATEGORIES)[number];

export const TRAVELER_RELATIONSHIPS = [
  "TITULAR",
  "CONYUGE",
  "HIJO",
  "PADRE_MADRE",
  "OTRO",
] as const;
export type TravelerRelationship = (typeof TRAVELER_RELATIONSHIPS)[number];

export interface NcfTypeInfo {
  code: string;
  series: "B" | "E";
  name: string;
  neverExpires: boolean;
  electronicPair?: string;
}

// Catálogo estricto según docs/investigacion-dgii.md §2.2 y §2.3
// PROHIBIDO ofrecer E42 o E35–E40 (no existen). B12 no tiene par electrónico.
export const NCF_TYPES: NcfTypeInfo[] = [
  { code: "B01", series: "B", name: "Factura de Crédito Fiscal", neverExpires: false, electronicPair: "E31" },
  { code: "B02", series: "B", name: "Factura de Consumo", neverExpires: true, electronicPair: "E32" },
  { code: "B03", series: "B", name: "Nota de Débito", neverExpires: false, electronicPair: "E33" },
  { code: "B04", series: "B", name: "Nota de Crédito", neverExpires: true, electronicPair: "E34" },
  { code: "B11", series: "B", name: "Comprobante de Compras", neverExpires: false, electronicPair: "E41" },
  { code: "B12", series: "B", name: "Registro Único de Ingresos", neverExpires: true },
  { code: "B13", series: "B", name: "Gastos Menores", neverExpires: false, electronicPair: "E43" },
  { code: "B14", series: "B", name: "Regímenes Especiales", neverExpires: false, electronicPair: "E44" },
  { code: "B15", series: "B", name: "Comprobante Gubernamental", neverExpires: false, electronicPair: "E45" },
  { code: "B16", series: "B", name: "Comprobante para Exportaciones", neverExpires: false, electronicPair: "E46" },
  { code: "B17", series: "B", name: "Pagos al Exterior", neverExpires: false, electronicPair: "E47" },
  { code: "E31", series: "E", name: "Factura de Crédito Fiscal Electrónica", neverExpires: false },
  { code: "E32", series: "E", name: "Factura de Consumo Electrónica", neverExpires: true },
  { code: "E33", series: "E", name: "Nota de Débito Electrónica", neverExpires: false },
  { code: "E34", series: "E", name: "Nota de Crédito Electrónica", neverExpires: true },
  { code: "E41", series: "E", name: "Comprobante Electrónico de Compras", neverExpires: false },
  { code: "E43", series: "E", name: "Comprobante Electrónico para Gastos Menores", neverExpires: false },
  { code: "E44", series: "E", name: "Comprobante Electrónico para Regímenes Especiales", neverExpires: false },
  { code: "E45", series: "E", name: "Comprobante Electrónico Gubernamental", neverExpires: false },
  { code: "E46", series: "E", name: "Comprobante Electrónico para Exportaciones", neverExpires: false },
  { code: "E47", series: "E", name: "Comprobante Electrónico para Pagos al Exterior", neverExpires: false },
];

export const VALID_E_TYPES = new Set([
  "E31", "E32", "E33", "E34", "E41", "E43", "E44", "E45", "E46", "E47",
]);

export const VALID_B_TYPES = new Set([
  "B01", "B02", "B03", "B04", "B11", "B12", "B13", "B14", "B15", "B16", "B17",
]);

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatCurrency(amount: number, currency: string = "DOP"): string {
  const curr = currency === "USD" ? "USD" : "DOP";
  const formatted = new Intl.NumberFormat("es-DO", {
    style: "currency",
    currency: curr,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
  if (curr === "USD" && !formatted.includes("US")) {
    return formatted.replace("$", "US$");
  }
  return formatted;
}

export function formatDOP(amount: number): string {
  return formatCurrency(amount, "DOP");
}

export function getUserInitials(name: string): string {
  const clean = name.replace(/\(.*?\)/g, "").trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "YT";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function formatDateDO(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("es-DO", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: RD_TIME_ZONE,
  }).format(d);
}

export function formatDateTimeDO(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("es-DO", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: RD_TIME_ZONE,
  }).format(d);
}

export function formatNcf(ncfType: string, number: number): string {
  if (ncfType.startsWith("E")) {
    return `${ncfType}${String(number).padStart(10, "0")}`;
  }
  return `${ncfType}${String(number).padStart(8, "0")}`;
}

export interface RncValidationResult {
  clean: string;
  validFormat: boolean;
  validChecksum: boolean;
  kind: "RNC_9" | "CEDULA_11" | "INVALIDO";
  warning?: string;
}

/**
 * Validación local de RNC (9 dígitos, módulo 11) y Cédula (11 dígitos, Luhn).
 * Según investigacion-dgii.md §7.3, sirve como advertencia al usuario, no bloqueo absoluto.
 */
export function validateRncOrCedula(input: string | null | undefined): RncValidationResult {
  const clean = (input ?? "").replace(/[^0-9]/g, "");
  if (clean.length === 9) {
    const weights = [7, 9, 8, 6, 5, 4, 3, 2];
    let sum = 0;
    for (let i = 0; i < 8; i++) {
      sum += Number(clean[i]) * weights[i];
    }
    const remainder = sum % 11;
    const expected = remainder === 0 ? 2 : remainder === 1 ? 1 : 11 - remainder;
    const actual = Number(clean[8]);
    const validChecksum = expected === actual;
    return {
      clean,
      validFormat: true,
      validChecksum,
      kind: "RNC_9",
      warning: validChecksum
        ? undefined
        : "El dígito verificador del RNC no coincide (advertencia local; verificar en padrón DGII).",
    };
  }

  if (clean.length === 11) {
    let sum = 0;
    for (let i = 0; i < 10; i++) {
      const factor = i % 2 === 0 ? 1 : 2;
      let prod = Number(clean[i]) * factor;
      if (prod > 9) {
        prod = Math.floor(prod / 10) + (prod % 10);
      }
      sum += prod;
    }
    const expected = (10 - (sum % 10)) % 10;
    const actual = Number(clean[10]);
    const validChecksum = expected === actual;
    return {
      clean,
      validFormat: true,
      validChecksum,
      kind: "CEDULA_11",
      warning: validChecksum
        ? undefined
        : "El dígito verificador de la cédula no coincide (advertencia local; verificar en padrón DGII).",
    };
  }

  return {
    clean,
    validFormat: false,
    validChecksum: false,
    kind: "INVALIDO",
    warning: "El RNC debe tener 9 dígitos o la cédula 11 dígitos (sin guiones).",
  };
}

export function parsePagination(
  searchParams: URLSearchParams,
  defaultLimit = 50,
  maxLimit = 100
): { page: number; limit: number; skip: number } {
  const rawPage = Number.parseInt(searchParams.get("page") ?? "1", 10);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;
  const rawLimit = Number.parseInt(
    searchParams.get("limit") ?? String(defaultLimit),
    10
  );
  const limit =
    Number.isFinite(rawLimit) && rawLimit >= 1
      ? Math.min(maxLimit, rawLimit)
      : defaultLimit;
  return { page, limit, skip: (page - 1) * limit };
}

// ---------------------------------------------------------------------------
// Zona horaria de República Dominicana (America/Santo_Domingo, UTC-4 fijo,
// sin horario de verano). Toda fecha "de negocio" (año de numeración,
// cortes mensuales, "hoy") se calcula aquí, nunca en la TZ del servidor.
// ---------------------------------------------------------------------------

export const RD_TIME_ZONE = "America/Santo_Domingo";

const rdDatePartsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: RD_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function getRdDateParts(date: Date): {
  year: number;
  month: number;
  day: number;
} {
  const parts = rdDatePartsFormatter.formatToParts(date);
  const get = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { year: get("year"), month: get("month"), day: get("day") };
}

export function getRdYear(date: Date): number {
  return getRdDateParts(date).year;
}

/** Fecha "hoy" en RD como YYYY-MM-DD. */
export function todayRdDateString(date: Date = new Date()): string {
  const { year, month, day } = getRdDateParts(date);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * Medianoche de un día RD expresada en UTC. RD es UTC-4 todo el año, así
 * que las 00:00 RD son siempre las 04:00 UTC.
 */
export function rdMidnightUtc(year: number, month: number, day: number): Date {
  return new Date(Date.UTC(year, month - 1, day, 4, 0, 0, 0));
}

/**
 * Valida que una cadena YYYY-MM-DD sea una fecha de calendario real
 * (N-04): "2026-02-30" no existe; `new Date()` la convertiría en 2026-03-02
 * sin avisar. Devuelve false si el día no existe en ese mes/año.
 */
export function isValidCalendarDateString(dateStr: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1) return false;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day <= daysInMonth;
}

/** Extrae el prefijo YYYY-MM-DD inicial de una cadena, si lo tiene. */
export function leadingCalendarDate(value: string): string | null {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(value.trim());
  return m ? m[1] : null;
}

/** Validación de formato de email para clientes (N-06). */
export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}
