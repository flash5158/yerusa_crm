import {
  COMPANY_INFO,
  QUOTE_CURRENCIES,
  QUOTE_STATUSES,
  TAX_TREATMENTS,
  TRAVELER_CATEGORIES,
  TRAVELER_DOC_TYPES,
  TRAVELER_RELATIONSHIPS,
  type QuoteCurrency,
  type QuoteStatus,
  type TaxTreatment,
  type TravelerCategory,
  type TravelerDocType,
  type TravelerRelationship,
  formatCurrency,
  getRdDateParts,
  isValidCalendarDateString,
  round2,
} from "./constants";

export const QUOTE_STATUS_LABELS: Record<QuoteStatus, string> = {
  BORRADOR: "Borrador",
  ENVIADA: "Enviada",
  ACEPTADA: "Aceptada",
  RECHAZADA: "Rechazada",
  VENCIDA: "Vencida",
};

export const QUOTE_STATUS_BADGE: Record<QuoteStatus, string> = {
  BORRADOR: "badge-info",
  ENVIADA: "badge-gold",
  ACEPTADA: "badge-ok",
  RECHAZADA: "badge-danger",
  VENCIDA: "badge-warn",
};

export const TRAVELER_CATEGORY_LABELS: Record<TravelerCategory, string> = {
  ADULTO: "Adulto",
  NINO: "Niño",
  INFANTE: "Infante",
};

export const TRAVELER_DOC_TYPE_LABELS: Record<TravelerDocType, string> = {
  CEDULA: "Cédula",
  PASAPORTE: "Pasaporte",
};

export const TRAVELER_RELATIONSHIP_LABELS: Record<TravelerRelationship, string> = {
  TITULAR: "Titular",
  CONYUGE: "Cónyuge",
  HIJO: "Hijo/a",
  PADRE_MADRE: "Padre / Madre",
  OTRO: "Otro",
};

export function isValidQuoteStatus(value: string): value is QuoteStatus {
  return (QUOTE_STATUSES as readonly string[]).includes(value);
}

export function isValidTaxTreatment(value: string): value is TaxTreatment {
  return (TAX_TREATMENTS as readonly string[]).includes(value);
}

export function isValidQuoteCurrency(value: string): value is QuoteCurrency {
  return (QUOTE_CURRENCIES as readonly string[]).includes(value);
}

export function isValidTravelerDocType(value: string): value is TravelerDocType {
  return (TRAVELER_DOC_TYPES as readonly string[]).includes(value);
}

export function isValidTravelerCategory(value: string): value is TravelerCategory {
  return (TRAVELER_CATEGORIES as readonly string[]).includes(value);
}

export function isValidTravelerRelationship(
  value: string
): value is TravelerRelationship {
  return (TRAVELER_RELATIONSHIPS as readonly string[]).includes(value);
}

export interface TravelerCategoryCounts {
  adults: number;
  children: number;
  infants: number;
  total: number;
}

export function countTravelersByCategory(
  travelers: Array<{ category: string }>
): TravelerCategoryCounts {
  let adults = 0;
  let children = 0;
  let infants = 0;
  for (const t of travelers) {
    if (t.category === "NINO") children += 1;
    else if (t.category === "INFANTE") infants += 1;
    else adults += 1;
  }
  return {
    adults,
    children,
    infants,
    total: adults + children + infants,
  };
}

export function formatTravelersSummary(
  travelers: Array<{ category: string }>
): string {
  const counts = countTravelersByCategory(travelers);
  if (counts.total === 0) return "Sin viajeros registrados";
  const parts: string[] = [];
  if (counts.adults > 0) {
    parts.push(`${counts.adults} ${counts.adults === 1 ? "adulto" : "adultos"}`);
  }
  if (counts.children > 0) {
    parts.push(`${counts.children} ${counts.children === 1 ? "niño" : "niños"}`);
  }
  if (counts.infants > 0) {
    parts.push(
      `${counts.infants} ${counts.infants === 1 ? "infante" : "infantes"}`
    );
  }
  return `${counts.total} ${counts.total === 1 ? "viajero" : "viajeros"}: ${parts.join(", ")}`;
}

export function parseDateOnlyParts(
  date: Date | string | null | undefined
): { year: number; month: number; day: number } | null {
  if (!date) return null;
  if (typeof date === "string") {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date.trim());
    if (m) {
      // N-04: una fecha inexistente ("2026-02-30") no es válida; antes se
      // devolvían sus partes y el Date.UTC posterior hacía rollover a marzo.
      if (!isValidCalendarDateString(`${m[1]}-${m[2]}-${m[3]}`)) return null;
      return {
        year: Number(m[1]),
        month: Number(m[2]),
        day: Number(m[3]),
      };
    }
    const parsed = new Date(date);
    if (Number.isNaN(parsed.getTime())) return null;
    return {
      year: parsed.getUTCFullYear(),
      month: parsed.getUTCMonth() + 1,
      day: parsed.getUTCDate(),
    };
  }
  if (Number.isNaN(date.getTime())) return null;
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  };
}

export function calculateAgeAtDate(
  birthDate: Date | string | null | undefined,
  referenceDate: Date | string | null | undefined
): number | null {
  const b = parseDateOnlyParts(birthDate);
  if (!b) return null;
  // AUD-07: sin fecha de referencia, "hoy" es hoy en RD, no en UTC.
  const r =
    referenceDate === null || referenceDate === undefined
      ? getRdDateParts(new Date())
      : parseDateOnlyParts(referenceDate);
  if (!r) return null;
  let age = r.year - b.year;
  if (r.month < b.month || (r.month === b.month && r.day < b.day)) {
    age -= 1;
  }
  return age >= 0 ? age : null;
}

export function suggestCategoryFromAge(age: number): TravelerCategory {
  if (age >= 12) return "ADULTO";
  if (age >= 2) return "NINO";
  return "INFANTE";
}

export interface QuoteItemInput {
  article?: string | null;
  description: string;
  serviceDate?: Date | string | null;
  serviceSchedule?: string | null;
  quantity: number;
  unitPrice: number;
  priceAdult?: number | null;
  priceChild?: number | null;
  priceInfant?: number | null;
  taxTreatment: TaxTreatment;
}

export interface ComputedQuoteItem extends QuoteItemInput {
  lineOrder: number;
  article: string | null;
  serviceDate: Date | null;
  serviceSchedule: string | null;
  priceAdult: number | null;
  priceChild: number | null;
  priceInfant: number | null;
  lineSubtotal: number;
  lineItbis: number;
  lineTotal: number;
}

export interface ComputedQuoteTotals {
  items: ComputedQuoteItem[];
  subtotalTaxable: number;
  subtotalExempt: number;
  itbisAmount: number;
  total: number;
}

export function hasCategoryPricing(item: {
  priceAdult?: number | null;
  priceChild?: number | null;
  priceInfant?: number | null;
}): boolean {
  return (
    (typeof item.priceAdult === "number" && Number.isFinite(item.priceAdult)) ||
    (typeof item.priceChild === "number" && Number.isFinite(item.priceChild)) ||
    (typeof item.priceInfant === "number" && Number.isFinite(item.priceInfant))
  );
}

export function formatCategoryQuantityLabel(
  counts: TravelerCategoryCounts
): string {
  const parts: string[] = [];
  if (counts.adults > 0) {
    parts.push(`${counts.adults} ${counts.adults === 1 ? "adulto" : "adultos"}`);
  }
  if (counts.children > 0) {
    parts.push(`${counts.children} ${counts.children === 1 ? "niño" : "niños"}`);
  }
  if (counts.infants > 0) {
    parts.push(
      `${counts.infants} ${counts.infants === 1 ? "infante" : "infantes"}`
    );
  }
  return parts.length > 0 ? parts.join(", ") : "0 viajeros";
}

export function formatServiceDateLongDO(
  date: Date | string | null | undefined
): string {
  const parts = parseDateOnlyParts(date);
  if (!parts) return "";
  const utcDate = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  return new Intl.DateTimeFormat("es-DO", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(utcDate);
}

export function formatItemFullDescription(item: {
  description: string;
  serviceDate?: Date | string | null;
  serviceSchedule?: string | null;
}): string {
  const parts: string[] = [item.description.trim()];
  const dateText = formatServiceDateLongDO(item.serviceDate);
  if (dateText) parts.push(dateText);
  const scheduleText = item.serviceSchedule?.trim();
  if (scheduleText) parts.push(scheduleText);
  return parts.filter(Boolean).join(", ");
}

export function getPrintableItemQuantityAndUnitPrice(
  item: {
    quantity: number;
    unitPrice: number;
    priceAdult?: number | null;
    priceChild?: number | null;
    priceInfant?: number | null;
  },
  counts: TravelerCategoryCounts,
  currency: string = "DOP"
): {
  quantityDisplay: string;
  unitPriceDisplay: string;
  isCategory: boolean;
} {
  if (!hasCategoryPricing(item)) {
    return {
      quantityDisplay: String(item.quantity),
      unitPriceDisplay: formatCurrency(item.unitPrice, currency),
      isCategory: false,
    };
  }

  const quantityDisplay = formatCategoryQuantityLabel(counts);
  const onlyAdults =
    counts.adults > 0 &&
    counts.children === 0 &&
    counts.infants === 0 &&
    item.priceAdult !== null &&
    item.priceAdult !== undefined;
  const onlyChildren =
    counts.children > 0 &&
    counts.adults === 0 &&
    counts.infants === 0 &&
    item.priceChild !== null &&
    item.priceChild !== undefined;
  const onlyInfants =
    counts.infants > 0 &&
    counts.adults === 0 &&
    counts.children === 0 &&
    item.priceInfant !== null &&
    item.priceInfant !== undefined;

  let unitPriceDisplay = "Por categoría";
  if (onlyAdults) {
    unitPriceDisplay = formatCurrency(item.priceAdult!, currency);
  } else if (onlyChildren) {
    unitPriceDisplay = formatCurrency(item.priceChild!, currency);
  } else if (onlyInfants) {
    unitPriceDisplay = formatCurrency(item.priceInfant!, currency);
  }

  return {
    quantityDisplay,
    unitPriceDisplay,
    isCategory: true,
  };
}

export function formatItemCategoryBreakdown(
  item: {
    priceAdult?: number | null;
    priceChild?: number | null;
    priceInfant?: number | null;
  },
  counts: TravelerCategoryCounts,
  currency: string = "DOP"
): string {
  if (!hasCategoryPricing(item)) return "";
  const parts: string[] = [];
  if (counts.adults > 0 && item.priceAdult !== null && item.priceAdult !== undefined) {
    parts.push(
      `${counts.adults} ${counts.adults === 1 ? "adulto" : "adultos"} × ${formatCurrency(item.priceAdult, currency)}`
    );
  }
  if (counts.children > 0 && item.priceChild !== null && item.priceChild !== undefined) {
    parts.push(
      `${counts.children} ${counts.children === 1 ? "niño" : "niños"} × ${formatCurrency(item.priceChild, currency)}`
    );
  }
  if (counts.infants > 0 && item.priceInfant !== null && item.priceInfant !== undefined) {
    parts.push(
      `${counts.infants} ${counts.infants === 1 ? "infante" : "infantes"} × ${formatCurrency(item.priceInfant, currency)}`
    );
  }
  return parts.join(" + ");
}

export function computeQuoteTotals(
  rawItems: QuoteItemInput[],
  travelerCounts?: Partial<TravelerCategoryCounts>
): ComputedQuoteTotals {
  let subtotalTaxable = 0;
  let subtotalExempt = 0;
  let itbisAmount = 0;

  const adults = Math.max(0, travelerCounts?.adults ?? 0);
  const children = Math.max(0, travelerCounts?.children ?? 0);
  const infants = Math.max(0, travelerCounts?.infants ?? 0);

  const items: ComputedQuoteItem[] = rawItems.map((item, idx) => {
    const usesCategory = hasCategoryPricing(item);
    const priceAdult =
      typeof item.priceAdult === "number" && Number.isFinite(item.priceAdult)
        ? round2(item.priceAdult)
        : null;
    const priceChild =
      typeof item.priceChild === "number" && Number.isFinite(item.priceChild)
        ? round2(item.priceChild)
        : null;
    const priceInfant =
      typeof item.priceInfant === "number" && Number.isFinite(item.priceInfant)
        ? round2(item.priceInfant)
        : null;

    let quantity: number;
    let unitPrice: number;
    let lineSubtotal: number;

    if (usesCategory) {
      lineSubtotal = round2(
        adults * (priceAdult ?? 0) +
          children * (priceChild ?? 0) +
          infants * (priceInfant ?? 0)
      );
      // Para consistencia con factura y XML e-CF (CantidadItem × PrecioUnitarioItem = MontoItem)
      quantity = 1;
      unitPrice = lineSubtotal;
    } else {
      quantity = Number(item.quantity);
      unitPrice = round2(Number(item.unitPrice));
      lineSubtotal = round2(quantity * unitPrice);
    }

    const lineItbis =
      item.taxTreatment === "GRAVADO_18"
        ? round2(lineSubtotal * COMPANY_INFO.itbisRate)
        : 0;
    const lineTotal = round2(lineSubtotal + lineItbis);

    if (item.taxTreatment === "GRAVADO_18") {
      subtotalTaxable = round2(subtotalTaxable + lineSubtotal);
    } else {
      subtotalExempt = round2(subtotalExempt + lineSubtotal);
    }
    itbisAmount = round2(itbisAmount + lineItbis);

    let normalizedServiceDate: Date | null = null;
    if (item.serviceDate instanceof Date) {
      normalizedServiceDate = Number.isNaN(item.serviceDate.getTime())
        ? null
        : item.serviceDate;
    } else if (typeof item.serviceDate === "string" && item.serviceDate.trim()) {
      const p = parseDateOnlyParts(item.serviceDate);
      normalizedServiceDate = p
        ? new Date(Date.UTC(p.year, p.month - 1, p.day))
        : null;
    }

    return {
      lineOrder: idx + 1,
      article:
        typeof item.article === "string" && item.article.trim()
          ? item.article.trim()
          : null,
      description: item.description.trim(),
      serviceDate: normalizedServiceDate,
      serviceSchedule:
        typeof item.serviceSchedule === "string" && item.serviceSchedule.trim()
          ? item.serviceSchedule.trim()
          : null,
      quantity,
      unitPrice,
      priceAdult,
      priceChild,
      priceInfant,
      taxTreatment: item.taxTreatment,
      lineSubtotal,
      lineItbis,
      lineTotal,
    };
  });

  const total = round2(subtotalTaxable + subtotalExempt + itbisAmount);

  return {
    items,
    subtotalTaxable,
    subtotalExempt,
    itbisAmount,
    total,
  };
}

/**
 * Regla de redondeo USD -> DOP al convertir cotizaciones a facturas (norma fiscal DGII):
 * 1. Cada línea se convierte multiplicando su subtotal en USD por la tasa de cambio
 *    congelada en la cotización y redondeando a 2 decimales: round2(lineSubtotalUsd * rate).
 * 2. El ITBIS en DOP de cada línea gravada es el 18% del subtotal gravado ya convertido
 *    a DOP y redondeado a 2 decimales: round2(lineSubtotalDop * 0.18). Esto garantiza que
 *    el ITBIS convertido cuadre exactamente con la base gravada en DOP y en el XML e-CF.
 * 3. Los totales de la factura (subtotalTaxable, subtotalExempt, itbisAmount, total) son
 *    la suma exacta de las líneas convertidas y redondeadas.
 * 4. Cuando la partida tiene precios por categoría (o si cantidad × precioUnitarioDop
 *    difiere del subtotal convertido por redondeo), se usa cantidad = 1 y
 *    unitPrice = lineSubtotalDop, incluyendo el desglose por categoría en la descripción.
 */
export function convertQuoteLinesForInvoice(params: {
  items: Array<{
    lineOrder: number;
    article?: string | null;
    description: string;
    serviceDate?: Date | string | null;
    serviceSchedule?: string | null;
    quantity: number;
    unitPrice: number;
    priceAdult?: number | null;
    priceChild?: number | null;
    priceInfant?: number | null;
    taxTreatment: string;
    lineSubtotal: number;
  }>;
  travelers: Array<{ category: string }>;
  currency: string;
  exchangeRate: number | null | undefined;
}): ComputedQuoteTotals {
  const counts = countTravelersByCategory(params.travelers);
  const isUsd = params.currency === "USD";
  const rate = isUsd ? Number(params.exchangeRate ?? 0) : 1;
  if (isUsd && (!Number.isFinite(rate) || rate <= 0)) {
    throw new Error(
      "INVALID_RATE:La cotización en USD requiere una tasa de cambio válida para facturar en DOP."
    );
  }

  let subtotalTaxable = 0;
  let subtotalExempt = 0;
  let itbisAmount = 0;

  const convertedItems: ComputedQuoteItem[] = params.items.map((item, idx) => {
    const taxTreatment: TaxTreatment =
      item.taxTreatment === "EXENTO" ? "EXENTO" : "GRAVADO_18";
    const usesCategory = hasCategoryPricing(item);
    const breakdown = usesCategory
      ? formatItemCategoryBreakdown(item, counts, params.currency)
      : "";
    const baseText = formatItemFullDescription(item);
    const fullWithArticle =
      item.article && !baseText.toLowerCase().includes(item.article.toLowerCase())
        ? `${item.article.trim()} — ${baseText}`
        : baseText;
    const description =
      breakdown && !fullWithArticle.includes(breakdown)
        ? `${fullWithArticle} (${breakdown})`
        : fullWithArticle;

    const lineSubtotal = isUsd
      ? round2(item.lineSubtotal * rate)
      : round2(item.lineSubtotal);

    let quantity = item.quantity;
    let unitPrice = isUsd ? round2(item.unitPrice * rate) : round2(item.unitPrice);

    if (usesCategory || round2(quantity * unitPrice) !== lineSubtotal) {
      quantity = 1;
      unitPrice = lineSubtotal;
    }

    const lineItbis =
      taxTreatment === "GRAVADO_18"
        ? round2(lineSubtotal * COMPANY_INFO.itbisRate)
        : 0;
    const lineTotal = round2(lineSubtotal + lineItbis);

    if (taxTreatment === "GRAVADO_18") {
      subtotalTaxable = round2(subtotalTaxable + lineSubtotal);
    } else {
      subtotalExempt = round2(subtotalExempt + lineSubtotal);
    }
    itbisAmount = round2(itbisAmount + lineItbis);

    // N-19: conservar los campos estructurados de la partida en vez de
    // dejarlos solo incrustados en `description`; la factura guarda así
    // article, serviceDate y serviceSchedule como dato consultable.
    // La normalización de serviceDate es la misma que en computeQuoteTotals.
    let normalizedServiceDate: Date | null = null;
    if (item.serviceDate instanceof Date) {
      normalizedServiceDate = Number.isNaN(item.serviceDate.getTime())
        ? null
        : item.serviceDate;
    } else if (typeof item.serviceDate === "string" && item.serviceDate.trim()) {
      const p = parseDateOnlyParts(item.serviceDate);
      normalizedServiceDate = p
        ? new Date(Date.UTC(p.year, p.month - 1, p.day))
        : null;
    }

    return {
      lineOrder: idx + 1,
      article:
        typeof item.article === "string" && item.article.trim()
          ? item.article.trim()
          : null,
      description,
      serviceDate: normalizedServiceDate,
      serviceSchedule:
        typeof item.serviceSchedule === "string" && item.serviceSchedule.trim()
          ? item.serviceSchedule.trim()
          : null,
      quantity,
      unitPrice,
      priceAdult: null,
      priceChild: null,
      priceInfant: null,
      taxTreatment,
      lineSubtotal,
      lineItbis,
      lineTotal,
    };
  });

  const total = round2(subtotalTaxable + subtotalExempt + itbisAmount);

  return {
    items: convertedItems,
    subtotalTaxable,
    subtotalExempt,
    itbisAmount,
    total,
  };
}

export function toDgiiDate(d: Date): string {
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function buildSimulatedEcfXml(params: {
  tipoeCF: string;
  eNCF: string;
  fechaEmision: Date;
  fechaVencimientoSecuencia?: Date | null;
  tipoPago?: string;
  rncEmisor: string;
  razonSocialEmisor: string;
  direccionEmisor: string;
  rncComprador?: string | null;
  razonSocialComprador: string;
  montoGravado: number;
  montoExento: number;
  totalItbis: number;
  montoTotal: number;
  items: Array<{
    numeroLinea: number;
    nombre: string;
    cantidad: number;
    precioUnitario: number;
    taxTreatment: string;
    monto: number;
  }>;
}): string {
  const itemsXml = params.items
    .map((item) => {
      const indicadorFacturacion = item.taxTreatment === "GRAVADO_18" ? "1" : "4";
      return `    <Item>
      <NumeroLinea>${item.numeroLinea}</NumeroLinea>
      <IndicadorFacturacion>${indicadorFacturacion}</IndicadorFacturacion>
      <NombreItem>${escapeXml(item.nombre)}</NombreItem>
      <CantidadItem>${item.cantidad.toFixed(2)}</CantidadItem>
      <PrecioUnitarioItem>${item.precioUnitario.toFixed(2)}</PrecioUnitarioItem>
      <MontoItem>${item.monto.toFixed(2)}</MontoItem>
    </Item>`;
    })
    .join("\n");

  const expiryTag = params.fechaVencimientoSecuencia
    ? `\n      <FechaVencimientoSecuencia>${toDgiiDate(params.fechaVencimientoSecuencia)}</FechaVencimientoSecuencia>`
    : "";

  const cleanBuyerRnc = (params.rncComprador ?? "").replace(/[^0-9]/g, "");
  const compradorRncTag = cleanBuyerRnc
    ? `\n      <RNCComprador>${escapeXml(cleanBuyerRnc)}</RNCComprador>`
    : "";

  const tipoPagoCode = params.tipoPago === "CREDITO" ? "2" : "1";

  return `<!-- BORRADOR — SIN ENVÍO A LA DGII — NO VÁLIDO ANTE LA DGII -->
<ECF>
  <Encabezado>
    <Version>1.0</Version>
    <IdDoc>
      <TipoeCF>${escapeXml(params.tipoeCF)}</TipoeCF>
      <eNCF>${escapeXml(params.eNCF)}</eNCF>${expiryTag}
      <TipoIngresos>01</TipoIngresos>
      <TipoPago>${tipoPagoCode}</TipoPago>
    </IdDoc>
    <Emisor>
      <RNCEmisor>${escapeXml(params.rncEmisor)}</RNCEmisor>
      <RazonSocialEmisor>${escapeXml(params.razonSocialEmisor)}</RazonSocialEmisor>
      <DireccionEmisor>${escapeXml(params.direccionEmisor)}</DireccionEmisor>
      <FechaEmision>${toDgiiDate(params.fechaEmision)}</FechaEmision>
    </Emisor>
    <Comprador>${compradorRncTag}
      <RazonSocialComprador>${escapeXml(params.razonSocialComprador)}</RazonSocialComprador>
    </Comprador>
    <Totales>
      <MontoGravadoTotal>${params.montoGravado.toFixed(2)}</MontoGravadoTotal>
      <MontoGravadoI1>${params.montoGravado.toFixed(2)}</MontoGravadoI1>
      <MontoExento>${params.montoExento.toFixed(2)}</MontoExento>
      <ITBIS1>18</ITBIS1>
      <TotalITBIS>${params.totalItbis.toFixed(2)}</TotalITBIS>
      <TotalITBIS1>${params.totalItbis.toFixed(2)}</TotalITBIS1>
      <MontoTotal>${params.montoTotal.toFixed(2)}</MontoTotal>
    </Totales>
  </Encabezado>
  <DetallesItems>
${itemsXml}
  </DetallesItems>
</ECF>`;
}
