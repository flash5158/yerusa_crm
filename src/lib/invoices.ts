import {
  COMPANY_INFO,
  NCF_TYPES,
  VALID_B_TYPES,
  VALID_E_TYPES,
  type NcfTypeInfo,
  round2,
} from "./constants";
import { toDgiiDate } from "./quotes";

export const INVOICE_STATUSES = [
  "EMITIDA_LOCAL",
  "BORRADOR",
  "SIMULADO_ENVIADO",
  "ANULADA",
] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const INVOICE_STATUS_LABELS: Record<InvoiceStatus, string> = {
  EMITIDA_LOCAL: "Emitida local (Serie B)",
  BORRADOR: "Borrador e-CF",
  SIMULADO_ENVIADO: "Simulado enviado (DEMO)",
  ANULADA: "Anulada",
};

export const INVOICE_STATUS_BADGE: Record<InvoiceStatus, string> = {
  EMITIDA_LOCAL: "badge-ok",
  BORRADOR: "badge-info",
  SIMULADO_ENVIADO: "badge-gold",
  ANULADA: "badge-danger",
};

export const NEVER_EXPIRING_NCF_TYPES = new Set([
  "B02",
  "E32",
  "B04",
  "E34",
  "B12",
]);

export const CREDIT_NOTE_MODIFICATION_CODES = [
  {
    code: 1,
    label: "1 — Anula el comprobante modificado",
    description:
      "Anulación total o devolución de la operación facturada originalmente.",
  },
  {
    code: 2,
    label: "2 — Corrige texto del comprobante",
    description:
      "Corrección de datos textuales sin alterar la naturaleza fiscal del documento.",
  },
] as const;

export const RFCE_THRESHOLD_DOP = 250000;
export const CREDIT_NOTE_ITBIS_DAYS_LIMIT = 30;

export function getNcfTypeInfo(code: string): NcfTypeInfo | undefined {
  return NCF_TYPES.find((t) => t.code === code);
}

export function isValidNcfType(code: string): boolean {
  return VALID_B_TYPES.has(code) || VALID_E_TYPES.has(code);
}

export function isValidNcfTypeForSeries(
  series: "B" | "E",
  ncfType: string
): boolean {
  if (series === "B") return VALID_B_TYPES.has(ncfType);
  return VALID_E_TYPES.has(ncfType);
}

export function isNeverExpiringNcfType(ncfType: string): boolean {
  return NEVER_EXPIRING_NCF_TYPES.has(ncfType);
}

export function getTipoeCFCode(ncfType: string): string | null {
  if (!VALID_E_TYPES.has(ncfType)) return null;
  return ncfType.slice(1); // "31" | "32" | "33" | "34" | "41" | "43" | "44" | "45" | "46" | "47"
}

export function computeDaysSinceInvoice(
  invoiceIssueDate: Date,
  referenceDate: Date = new Date()
): number {
  const diffMs = referenceDate.getTime() - invoiceIssueDate.getTime();
  return Math.max(0, Math.floor(diffMs / (24 * 60 * 60 * 1000)));
}

export interface SequenceHealth {
  totalRange: number;
  usedCount: number;
  remaining: number;
  percentRemaining: number;
  isExhausted: boolean;
  isExpired: boolean;
  isLow: boolean;
  canIssue: boolean;
}

export function computeSequenceHealth(
  seq: {
    rangeStart: number;
    rangeEnd: number;
    nextNumber: number;
    expiresAt: Date | null;
    active: boolean;
  },
  now: Date = new Date()
): SequenceHealth {
  const totalRange = Math.max(1, seq.rangeEnd - seq.rangeStart + 1);
  const usedCount = Math.max(0, seq.nextNumber - seq.rangeStart);
  const remaining = Math.max(0, seq.rangeEnd - seq.nextNumber + 1);
  const percentRemaining = Math.round((remaining / totalRange) * 100);
  const isExhausted = seq.nextNumber > seq.rangeEnd;
  const isExpired = seq.expiresAt
    ? seq.expiresAt.getTime() < now.getTime()
    : false;
  const isLow = !isExhausted && (remaining / totalRange < 0.1 || remaining <= 5);
  const canIssue = seq.active && !isExhausted && !isExpired;

  return {
    totalRange,
    usedCount,
    remaining,
    percentRemaining,
    isExhausted,
    isExpired,
    isLow,
    canIssue,
  };
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export interface EcfXmlBuildParams {
  tipoeCF: string;
  eNCF: string;
  fechaEmision: Date;
  fechaVencimientoSecuencia?: Date | null;
  tipoPago?: string;
  fechaLimitePago?: Date | null;
  rncEmisor: string;
  razonSocialEmisor: string;
  direccionEmisor: string;
  rncComprador?: string | null;
  razonSocialComprador: string;
  montoGravado: number;
  montoExento: number;
  totalItbis: number;
  montoTotal: number;
  isRfce?: boolean;
  items: Array<{
    numeroLinea: number;
    nombre: string;
    cantidad: number;
    precioUnitario: number;
    taxTreatment: string;
    monto: number;
  }>;
  referencia?: {
    ncfModificado: string;
    fechaNcfModificado: Date;
    codigoModificacion: number;
    razonModificacion?: string;
  } | null;
}

export function buildEcfXmlDocument(params: EcfXmlBuildParams): string {
  const itemsXml = params.items
    .map((item) => {
      const indicadorFacturacion = item.taxTreatment === "GRAVADO_18" ? "1" : "4";
      return `    <Item>
      <NumeroLinea>${item.numeroLinea}</NumeroLinea>
      <IndicadorFacturacion>${indicadorFacturacion}</IndicadorFacturacion>
      <NombreItem>${escapeXml(item.nombre)}</NombreItem>
      <CantidadItem>${Number(item.cantidad).toFixed(2)}</CantidadItem>
      <PrecioUnitarioItem>${round2(Number(item.precioUnitario)).toFixed(2)}</PrecioUnitarioItem>
      <MontoItem>${round2(Number(item.monto)).toFixed(2)}</MontoItem>
    </Item>`;
    })
    .join("\n");

  const expiryTag = params.fechaVencimientoSecuencia
    ? `\n      <FechaVencimientoSecuencia>${toDgiiDate(params.fechaVencimientoSecuencia)}</FechaVencimientoSecuencia>`
    : "";

  const tipoPagoCode = params.tipoPago === "CREDITO" ? "2" : "1";
  const fechaLimitePagoTag =
    tipoPagoCode === "2" && params.fechaLimitePago
      ? `\n      <FechaLimitePago>${toDgiiDate(params.fechaLimitePago)}</FechaLimitePago>`
      : "";

  const cleanBuyerRnc = (params.rncComprador ?? "").replace(/[^0-9]/g, "");
  const compradorRncTag = cleanBuyerRnc
    ? `\n      <RNCComprador>${escapeXml(cleanBuyerRnc)}</RNCComprador>`
    : "";

  const rfceComment = params.isRfce
    ? "\n<!-- RUTA RFCE (Resumen Factura de Consumo Electrónica < DOP 250,000) — DEMO -->"
    : "";

  const referenciaSection = params.referencia
    ? `\n  <InformacionReferencia>
    <NCFModificado>${escapeXml(params.referencia.ncfModificado)}</NCFModificado>
    <FechaNCFModificado>${toDgiiDate(params.referencia.fechaNcfModificado)}</FechaNCFModificado>
    <CodigoModificacion>${params.referencia.codigoModificacion}</CodigoModificacion>${
        params.referencia.razonModificacion
          ? `\n    <RazonModificacion>${escapeXml(params.referencia.razonModificacion)}</RazonModificacion>`
          : ""
      }
  </InformacionReferencia>`
    : "";

  return `<?xml version="1.0" encoding="UTF-8"?>
<!-- BORRADOR SIMULADO DEMO — NO VÁLIDO ANTE LA DGII (RNC emisor ${escapeXml(COMPANY_INFO.rnc)}) -->${rfceComment}
<ECF>
  <Encabezado>
    <Version>1.0</Version>
    <IdDoc>
      <TipoeCF>${escapeXml(params.tipoeCF)}</TipoeCF>
      <eNCF>${escapeXml(params.eNCF)}</eNCF>${expiryTag}
      <TipoIngresos>01</TipoIngresos>
      <TipoPago>${tipoPagoCode}</TipoPago>${fechaLimitePagoTag}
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
      <MontoGravadoTotal>${round2(params.montoGravado).toFixed(2)}</MontoGravadoTotal>
      <MontoGravadoI1>${round2(params.montoGravado).toFixed(2)}</MontoGravadoI1>
      <MontoExento>${round2(params.montoExento).toFixed(2)}</MontoExento>
      <ITBIS1>18</ITBIS1>
      <TotalITBIS>${round2(params.totalItbis).toFixed(2)}</TotalITBIS>
      <TotalITBIS1>${round2(params.totalItbis).toFixed(2)}</TotalITBIS1>
      <MontoTotal>${round2(params.montoTotal).toFixed(2)}</MontoTotal>
    </Totales>
  </Encabezado>
  <DetallesItems>
${itemsXml}
  </DetallesItems>${referenciaSection}
</ECF>`;
}
