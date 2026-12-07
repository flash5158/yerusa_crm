"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  COMPANY_INFO,
  formatCurrency,
  formatDOP,
  formatDateDO,
  formatRnc,
  round2,
  validateRncOrCedula,
} from "@/lib/constants";
import { BRAND_LOGO } from "@/lib/brand";
import { redirectToLoginIfUnauthorized } from "@/lib/client-api";
import {
  CREDIT_NOTE_ITBIS_DAYS_LIMIT,
  CREDIT_NOTE_MODIFICATION_CODES,
  INVOICE_STATUS_BADGE,
  INVOICE_STATUS_LABELS,
  type InvoiceStatus,
  getNcfTypeInfo,
  isNeverExpiringNcfType,
} from "@/lib/invoices";

export interface CreditNoteRow {
  id: string;
  ncf: string;
  ncfType: string;
  modifiedNcf: string;
  modificationCode: number;
  reason: string;
  issueDate: string;
  daysSinceInvoice: number;
  itbisReturned: boolean;
  amountWithoutItbis: number;
  itbisAmount: number;
  totalAmount: number;
  status: string;
  simulatedTrackId: string | null;
  createdBy: { id: string; name: string };
}

export interface InvoiceDetailData {
  id: string;
  invoiceNumber: string;
  ncf: string;
  ncfSeries: string;
  ncfType: string;
  sequenceExpiresAt: string | null;
  issueDate: string;
  paymentType: string;
  dueDate: string | null;
  issuerRnc: string;
  issuerName: string;
  buyerName: string;
  buyerRncOrCedula: string | null;
  currency: string;
  subtotalTaxable: number;
  subtotalExempt: number;
  itbisAmount: number;
  total: number;
  status: string;
  isElectronic: boolean;
  isRfce: boolean;
  simulatedTrackId: string | null;
  securityCode: string | null;
  xmlContent: string | null;
  notes: string | null;
  client: {
    id: string;
    name: string;
    contactName: string | null;
    rncOrCedula: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
  };
  quote: {
    id: string;
    quoteNumber: string;
    status: string;
    currency?: string;
    exchangeRate?: number | null;
    total?: number;
  } | null;
  createdBy: {
    id: string;
    name: string;
    email: string;
  };
  items: Array<{
    id: string;
    lineOrder: number;
    description: string;
    article: string | null;
    serviceDate: string | null;
    serviceSchedule: string | null;
    quantity: number;
    unitPrice: number;
    taxTreatment: string;
    lineSubtotal: number;
    lineItbis: number;
    lineTotal: number;
  }>;
  creditNotes: CreditNoteRow[];
}

interface InvoiceDetailViewProps {
  initialInvoice: InvoiceDetailData;
  initialDaysSinceInvoice: number;
  isAdmin: boolean;
}

export function InvoiceDetailView({
  initialInvoice,
  initialDaysSinceInvoice,
  isAdmin,
}: InvoiceDetailViewProps) {
  const router = useRouter();
  const [invoice, setInvoice] = useState<InvoiceDetailData>(initialInvoice);
  const [showXml, setShowXml] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Modal de Nota de Crédito (B04 / E34)
  const [cnOpen, setCnOpen] = useState(false);
  const [cnType, setCnType] = useState<"E34" | "B04">(
    initialInvoice.isElectronic ? "E34" : "B04"
  );
  const [cnModifiedNcf, setCnModifiedNcf] = useState(initialInvoice.ncf);
  const [cnModCode, setCnModCode] = useState<1 | 2>(1);
  const [cnReason, setCnReason] = useState("");
  const [cnBaseAmount, setCnBaseAmount] = useState<string>(
    String(round2(initialInvoice.subtotalTaxable + initialInvoice.subtotalExempt))
  );
  const [cnSaving, setCnSaving] = useState(false);
  const [cnError, setCnError] = useState<string | null>(null);

  // Modal de Anulación de comprobante
  const [annulOpen, setAnnulOpen] = useState(false);
  const [annulReason, setAnnulReason] = useState("Anulación solicitada por el cliente");
  const [annulError, setAnnulError] = useState<string | null>(null);

  const ncfInfo = getNcfTypeInfo(invoice.ncfType);
  const neverExpires = isNeverExpiringNcfType(invoice.ncfType);
  const buyerRncCheck = invoice.buyerRncOrCedula
    ? validateRncOrCedula(invoice.buyerRncOrCedula)
    : null;

  const daysSince = initialDaysSinceInvoice;
  const within30Days = daysSince <= CREDIT_NOTE_ITBIS_DAYS_LIMIT;
  const originalBase = round2(
    invoice.subtotalTaxable + invoice.subtotalExempt
  );
  const alreadyCreditedBase = round2(
    invoice.creditNotes.reduce((sum, cn) => sum + cn.amountWithoutItbis, 0)
  );
  const alreadyCreditedTotal = round2(
    invoice.creditNotes.reduce((sum, cn) => sum + cn.totalAmount, 0)
  );
  const remainingBase = within30Days
    ? Math.max(0, round2(originalBase - alreadyCreditedBase))
    : Math.max(
        0,
        Math.min(
          round2(originalBase - alreadyCreditedBase),
          round2(originalBase - alreadyCreditedTotal)
        )
      );

  const cnPreview = useMemo(() => {
    if (cnModCode === 2) {
      return { base: 0, itbis: 0, total: 0, itbisReturned: false };
    }
    const baseNum = Number(cnBaseAmount);
    if (Number.isNaN(baseNum) || baseNum <= 0) {
      return { base: 0, itbis: 0, total: 0, itbisReturned: false };
    }
    const base = round2(Math.min(baseNum, remainingBase));
    if (within30Days && originalBase > 0) {
      const itbis =
        Math.abs(base - originalBase) < 0.01
          ? round2(invoice.itbisAmount)
          : round2((base * invoice.itbisAmount) / originalBase);
      return {
        base,
        itbis,
        total: round2(base + itbis),
        itbisReturned: true,
      };
    }
    return {
      base,
      itbis: 0,
      total: base,
      itbisReturned: false,
    };
  }, [cnModCode, cnBaseAmount, originalBase, remainingBase, within30Days, invoice.itbisAmount]);

  async function refreshInvoice() {
    const res = await fetch(`/api/invoices/${invoice.id}`);
    if (!res.ok) {
      redirectToLoginIfUnauthorized(res, router);
      return;
    }
    const data = await res.json().catch(() => null);
    if (!data || !data.invoice) return;
    const inv = data.invoice;
    setInvoice({
      ...inv,
      sequenceExpiresAt: inv.sequenceExpiresAt ?? null,
      issueDate: inv.issueDate,
      dueDate: inv.dueDate ?? null,
      creditNotes: (inv.creditNotes ?? []).map((cn: CreditNoteRow) => ({
        ...cn,
        issueDate: cn.issueDate,
      })),
    });
    router.refresh();
  }

  async function handleSimulateSend() {
    setBusyAction(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/invoices/${invoice.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "SIMULAR_ENVIO" }),
      });
      if (redirectToLoginIfUnauthorized(res, router)) return;
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "No se pudo guardar el borrador.");
      } else {
        setNotice(data.notice);
        await refreshInvoice();
      }
    } catch {
      setError("Error de conexión al guardar el borrador.");
    } finally {
      setBusyAction(false);
    }
  }

  async function handleConfirmAnnul(e: React.FormEvent) {
    e.preventDefault();
    const reason = annulReason.trim();
    if (reason.length < 3) {
      setAnnulError("Indique el motivo de anulación (mínimo 3 caracteres).");
      return;
    }

    setBusyAction(true);
    setAnnulError(null);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/invoices/${invoice.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "ANULAR", reason }),
      });
      if (redirectToLoginIfUnauthorized(res, router)) return;
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAnnulError(data.error || "No se pudo anular el comprobante.");
      } else {
        setAnnulOpen(false);
        setNotice(
          data.dgiiNote ||
            `Comprobante ${invoice.ncf} marcado como ANULADO (borrador, sin envío a DGII).`
        );
        await refreshInvoice();
      }
    } catch {
      setAnnulError("Error de conexión al anular el comprobante.");
    } finally {
      setBusyAction(false);
    }
  }

  async function handleCreateCreditNote(e: React.FormEvent) {
    e.preventDefault();
    setCnError(null);
    setError(null);

    const trimmedReason = cnReason.trim();
    if (trimmedReason.length < 3) {
      setCnError("Indique el motivo de la nota de crédito (mínimo 3 caracteres).");
      return;
    }

    if (cnModCode === 1) {
      const parsedBase = Number(cnBaseAmount);
      if (!Number.isFinite(parsedBase) || parsedBase <= 0) {
        setCnError("Para anulación o devolución, el monto base debe ser mayor que cero.");
        return;
      }
      if (parsedBase > remainingBase + 0.01) {
        setCnError(
          `El monto base supera el saldo restante por acreditar (${formatDOP(remainingBase)}).`
        );
        return;
      }
    }

    setCnSaving(true);

    try {
      const res = await fetch(`/api/invoices/${invoice.id}/credit-note`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ncfType: cnType,
          modifiedNcf: cnModifiedNcf.trim(),
          modificationCode: cnModCode,
          reason: trimmedReason,
          amountWithoutItbis: cnModCode === 2 ? 0 : Number(cnBaseAmount),
        }),
      });
      if (redirectToLoginIfUnauthorized(res, router)) {
        setCnSaving(false);
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCnError(data.error || "No se pudo emitir la nota de crédito.");
        setCnSaving(false);
        return;
      }

      setCnSaving(false);
      setCnOpen(false);
      setCnReason("");
      setNotice(
        data.rule30DaysWarning
          ? `Nota de crédito ${data.creditNote.ncf} emitida. ${data.rule30DaysWarning}`
          : `Nota de crédito ${data.creditNote.ncf} guardada como borrador (sin envío a DGII).`
      );
      await refreshInvoice();
    } catch {
      setCnError("Error de conexión al emitir la nota de crédito.");
      setCnSaving(false);
    }
  }

  return (
    <div>
      {/* Barra de control (oculta al imprimir) */}
      <div className="no-print">
        <div className="breadcrumb-row">
          <Link href="/facturacion" className="breadcrumb-link">
            Facturación
          </Link>
          <span>/</span>
          <span>{invoice.invoiceNumber}</span>
        </div>

        <div className="page-header">
          <div>
            <div className="page-eyebrow">
              {invoice.isElectronic
                ? "Comprobante Fiscal Electrónico (e-CF — borrador)"
                : "Comprobante Fiscal Serie B (borrador)"}
            </div>
            <h1 className="page-title tabular">
              {invoice.ncf}{" "}
              <span
                style={{
                  fontSize: 18,
                  color: "var(--ink-muted)",
                  fontWeight: 400,
                }}
              >
                · {invoice.invoiceNumber}
              </span>
            </h1>
            <div className="dossier-subline">
              <span
                className={`badge ${
                  INVOICE_STATUS_BADGE[invoice.status as InvoiceStatus] ??
                  "badge-info"
                }`}
              >
                {INVOICE_STATUS_LABELS[invoice.status as InvoiceStatus] ??
                  invoice.status}
              </span>
              <span className="badge badge-info">{invoice.ncfType}</span>
              {invoice.isRfce && (
                <span className="badge badge-gold">
                  Ruta RFCE (Resumen &lt; DOP 250,000)
                </span>
              )}
              <span>Cliente:</span>
              <Link
                href={`/clientes/${invoice.client.id}`}
                style={{ fontWeight: 600, color: "var(--ink-navy)" }}
              >
                {invoice.client.name}
              </Link>
              {invoice.quote && (
                <>
                  <span>·</span>
                  <Link
                    href={`/cotizaciones/${invoice.quote.id}`}
                    className="breadcrumb-link"
                  >
                    Cotización {invoice.quote.quoteNumber}
                  </Link>
                </>
              )}
            </div>
          </div>

          <div className="toolbar-actions">
            {invoice.isElectronic && invoice.status === "BORRADOR" && (
              <button
                type="button"
                className="btn btn-primary"
                disabled={busyAction}
                onClick={handleSimulateSend}
              >
                {busyAction ? "Procesando..." : "Guardar como borrador (sin envío a DGII)"}
              </button>
            )}

            {invoice.isElectronic && (
              <>
                <a
                  href={`/api/invoices/${invoice.id}/xml`}
                  className="btn btn-outline"
                  download={`${invoice.ncf}.xml`}
                >
                  Descargar XML e-CF
                </a>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setShowXml((v) => !v)}
                >
                  {showXml ? "Ocultar XML" : "Ver XML e-CF"}
                </button>
              </>
            )}

            <button
              type="button"
              className="btn btn-gold"
              onClick={() => window.print()}
            >
              Imprimir / Guardar PDF
            </button>

            {invoice.status !== "ANULADA" && (
              <>
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={remainingBase <= 0}
                  title={
                    remainingBase <= 0
                      ? "Sin saldo restante por acreditar en esta factura"
                      : undefined
                  }
                  onClick={() => {
                    setCnError(null);
                    setCnModifiedNcf(invoice.ncf);
                    setCnType(invoice.isElectronic ? "E34" : "B04");
                    setCnBaseAmount(String(remainingBase));
                    setCnOpen(true);
                  }}
                >
                  Nota de crédito (E34 / B04)
                </button>
                {isAdmin &&
                  invoice.status !== "SIMULADO_ENVIADO" &&
                  invoice.creditNotes.length === 0 && (
                    <button
                      type="button"
                      className="btn btn-outline"
                      disabled={busyAction}
                      onClick={() => {
                        setAnnulError(null);
                        setAnnulReason("Anulación solicitada por el cliente");
                        setAnnulOpen(true);
                      }}
                    >
                      Anular
                    </button>
                  )}
              </>
            )}
          </div>
        </div>

        {/* Avisos de cumplimiento DGII */}
        <div className="alert-banner" role="status">
          <div>
            <strong>Documento borrador (sin envío a DGII):</strong>{" "}
            {invoice.isElectronic ? (
              <>
                Estado interno actual:{" "}
                <strong>
                  {INVOICE_STATUS_LABELS[invoice.status as InvoiceStatus] ??
                    invoice.status}
                </strong>{" "}
                (nunca se marca &ldquo;Aceptado por DGII&rdquo; sin envío real).
                {invoice.simulatedTrackId && (
                  <>
                    {" "}
                    TrackId asignado:{" "}
                    <code className="tabular">{invoice.simulatedTrackId}</code>.
                  </>
                )}{" "}
                Para ir en vivo faltan: certificado digital para procedimiento
                tributario, registro como emisor electrónico y secuencias
                autorizadas reales.
              </>
            ) : (
              <>
                Comprobante serie B emitido localmente con RNC{" "}
                {COMPANY_INFO.rnc}. Para operar en vivo se requieren secuencias
                autorizadas en la OFV de la DGII.
              </>
            )}
          </div>
          <Link
            href="/configuracion"
            className="badge badge-gold"
            style={{ whiteSpace: "nowrap", flexShrink: 0 }}
          >
            Ver qué falta para ir en vivo
          </Link>
        </div>

        {error && (
          <div className="error-box" style={{ marginBottom: 16 }}>
            {error}
          </div>
        )}

        {notice && (
          <div
            className="alert-banner"
            style={{
              backgroundColor: "var(--status-ok-bg)",
              borderColor: "rgba(29, 89, 66, 0.35)",
            }}
            role="status"
          >
            <div>
              <strong>Actualización:</strong> {notice}
            </div>
          </div>
        )}

        {buyerRncCheck && !buyerRncCheck.validChecksum && (
          <div className="rnc-warn" style={{ padding: "10px 14px", borderRadius: 4, marginBottom: 18 }}>
            <strong>Advertencia local de RNC/Cédula del comprador:</strong>{" "}
            {buyerRncCheck.warning}
          </div>
        )}

        {showXml && invoice.isElectronic && invoice.xmlContent && (
          <section className="card" style={{ marginBottom: 24 }}>
            <div className="card-header">
              <h2 className="card-title">
                Vista previa XML e-CF v1.0 (borrador)
              </h2>
              <a
                href={`/api/invoices/${invoice.id}/xml`}
                className="btn btn-primary btn-sm"
                download={`${invoice.ncf}.xml`}
              >
                Descargar {invoice.ncf}.xml
              </a>
            </div>
            <div className="card-body">
              <pre className="xml-preview-box">{invoice.xmlContent}</pre>
            </div>
          </section>
        )}
      </div>

      {/* Documento físico imprimible / Representación Impresa (RI) */}
      <article
        className="quote-document-sheet"
        aria-label="Factura fiscal imprimible"
      >
        {invoice.status === "ANULADA" && (
          <div className="invoice-void-banner">
            COMPROBANTE ANULADO (BORRADOR) — SIN VALOR FISCAL
          </div>
        )}

        <header className="quote-doc-header">
          <div className="quote-doc-brand">
            <img
              src={BRAND_LOGO}
              alt="Logo oficial Yerusa Traveler's"
              className="quote-doc-logo"
            />
            <div>
              <div className="quote-doc-company">{invoice.issuerName}</div>
              <div className="quote-doc-tagline">
                Agencia de Viajes · República Dominicana
              </div>
              <div className="quote-doc-meta-lines">
                <div>
                  <strong>RNC Emisor:</strong>{" "}
                  <span className="tabular">{formatRnc(invoice.issuerRnc)}</span>
                </div>
                <div>{COMPANY_INFO.address}</div>
                <div>
                  {COMPANY_INFO.phone} · {COMPANY_INFO.websiteHost}
                </div>
              </div>
            </div>
          </div>

          <div className="quote-doc-number-box">
            <div className="quote-doc-type">
              {ncfInfo?.name ?? `Comprobante ${invoice.ncfType}`}
            </div>
            <div className="quote-doc-id tabular" style={{ fontSize: 22 }}>
              {invoice.ncf}
            </div>
            <div className="quote-doc-dates">
              <div>
                <span>No. Interno:</span>{" "}
                <strong className="tabular">{invoice.invoiceNumber}</strong>
              </div>
              <div>
                <span>Fecha de emisión:</span>{" "}
                <strong className="tabular">
                  {formatDateDO(invoice.issueDate)}
                </strong>
              </div>
              <div>
                <span>Vencimiento secuencia:</span>{" "}
                <strong className="tabular">
                  {neverExpires || !invoice.sequenceExpiresAt
                    ? "No vence"
                    : formatDateDO(invoice.sequenceExpiresAt)}
                </strong>
              </div>
              <div>
                <span>Condición de pago:</span>{" "}
                <strong>
                  {invoice.paymentType === "CREDITO" ? "Crédito" : "Contado"}
                </strong>
              </div>
              {invoice.paymentType === "CREDITO" && invoice.dueDate && (
                <div>
                  <span>Fecha límite pago:</span>{" "}
                  <strong className="tabular">
                    {formatDateDO(invoice.dueDate)}
                  </strong>
                </div>
              )}
              {invoice.isRfce && (
                <div style={{ marginTop: 4 }}>
                  <span className="badge badge-gold">
                    RFCE · Consumo &lt; DOP 250,000
                  </span>
                </div>
              )}
            </div>
          </div>
        </header>

        <div className="quote-doc-gold-rule" />

        <section className="quote-doc-client-band">
          <div>
            <div className="quote-doc-section-label">Datos del comprador</div>
            <div className="quote-doc-client-name">{invoice.buyerName}</div>
            <div className="quote-doc-client-line tabular">
              RNC / Cédula:{" "}
              <strong>{invoice.buyerRncOrCedula || "Consumidor final"}</strong>
            </div>
            {invoice.client.address && (
              <div className="quote-doc-client-line">
                {invoice.client.address}
              </div>
            )}
          </div>

          <div className="quote-doc-advisor-box">
            <div className="quote-doc-section-label">Referencia comercial</div>
            {invoice.client.phone && (
              <div className="quote-doc-client-line">
                Tel.: {invoice.client.phone}
              </div>
            )}
            {invoice.client.email && (
              <div className="quote-doc-client-line">{invoice.client.email}</div>
            )}
            <div className="quote-doc-client-line" style={{ marginTop: 4 }}>
              Asesor: <strong>{invoice.createdBy.name}</strong>
            </div>
            <div className="quote-doc-client-line">
              Estado (borrador):{" "}
              <strong>
                {INVOICE_STATUS_LABELS[invoice.status as InvoiceStatus] ??
                  invoice.status}
              </strong>
            </div>
          </div>
        </section>

        <section className="quote-doc-items-wrap">
          <div className="desktop-table-only">
            <table className="quote-doc-table">
              <thead>
                <tr>
                  <th style={{ width: "6%" }}>#</th>
                  <th style={{ width: "44%" }}>
                    Descripción del bien o servicio turístico
                  </th>
                  <th className="num" style={{ width: "8%" }}>
                    Cant.
                  </th>
                  <th className="num" style={{ width: "14%" }}>
                    Precio unit.
                  </th>
                  <th style={{ width: "12%" }}>ITBIS</th>
                  <th className="num" style={{ width: "16%" }}>
                    Valor (DOP)
                  </th>
                </tr>
              </thead>
              <tbody>
                {invoice.items.map((item) => (
                  <tr key={item.id}>
                    <td className="tabular">{item.lineOrder}</td>
                    <td>
                      <div>{item.description}</div>
                      {item.article && (
                        <div className="category-breakdown-hint">
                          Artículo: {item.article}
                        </div>
                      )}
                      {(item.serviceDate || item.serviceSchedule) && (
                        <div className="category-breakdown-hint tabular">
                          {item.serviceDate
                            ? formatDateDO(item.serviceDate)
                            : ""}
                          {item.serviceDate && item.serviceSchedule
                            ? " · "
                            : ""}
                          {item.serviceSchedule ?? ""}
                        </div>
                      )}
                    </td>
                    <td className="num tabular">{item.quantity}</td>
                    <td className="num tabular">{formatDOP(item.unitPrice)}</td>
                    <td>
                      <span
                        className={`badge ${
                          item.taxTreatment === "GRAVADO_18"
                            ? "badge-info"
                            : "badge-gold"
                        }`}
                      >
                        {item.taxTreatment === "GRAVADO_18"
                          ? "Gravado 18%"
                          : "Exento"}
                      </span>
                    </td>
                    <td className="num tabular" style={{ fontWeight: 600 }}>
                      {formatDOP(item.lineSubtotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mobile-cards-only">
            <div className="list-stack">
              {invoice.items.map((item) => (
                <div key={item.id} className="mobile-data-card">
                  <div className="mobile-data-card-head">
                    <div className="mobile-data-card-title">
                      #{item.lineOrder} · {item.description}
                    </div>
                    <span
                      className={`badge ${
                        item.taxTreatment === "GRAVADO_18"
                          ? "badge-info"
                          : "badge-gold"
                      }`}
                    >
                      {item.taxTreatment === "GRAVADO_18" ? "Gravado 18%" : "Exento"}
                    </span>
                  </div>
                  {(item.article ||
                    item.serviceDate ||
                    item.serviceSchedule) && (
                    <div style={{ fontSize: 13, color: "var(--ink-body)", lineHeight: 1.45 }}>
                      {item.article && <div>Artículo: {item.article}</div>}
                      {(item.serviceDate || item.serviceSchedule) && (
                        <div className="tabular">
                          {item.serviceDate
                            ? formatDateDO(item.serviceDate)
                            : ""}
                          {item.serviceDate && item.serviceSchedule
                            ? " · "
                            : ""}
                          {item.serviceSchedule ?? ""}
                        </div>
                      )}
                    </div>
                  )}
                  <div className="mobile-card-grid">
                    <div className="mobile-card-kv">
                      <div className="mobile-card-k">Cant. × Precio</div>
                      <div className="mobile-card-v tabular">
                        {item.quantity} × {formatDOP(item.unitPrice)}
                      </div>
                    </div>
                    <div className="mobile-card-kv">
                      <div className="mobile-card-k">Valor DOP</div>
                      <div className="mobile-card-v tabular" style={{ fontWeight: 700 }}>
                        {formatDOP(item.lineSubtotal)}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="quote-doc-summary-row">
          <div className="quote-doc-notes-col">
            {invoice.notes && (
              <div className="quote-doc-note-block">
                <div className="quote-doc-section-label">Observaciones</div>
                <p style={{ whiteSpace: "pre-line" }}>{invoice.notes}</p>
              </div>
            )}

            {invoice.isElectronic && (
              <div className="ri-verification-box">
                <div className="ri-qr-placeholder" aria-hidden="true">
                  <span>QR (borrador)</span>
                </div>
                <div style={{ fontSize: 12, lineHeight: 1.5 }}>
                  <div className="quote-doc-section-label">
                    Representación Impresa e-CF (borrador)
                  </div>
                  <div>
                    Código de seguridad:{" "}
                    <strong className="tabular">
                      {invoice.securityCode ?? "BORRADOR-SIN-FIRMA"}
                    </strong>
                  </div>
                  <div>
                    TrackId:{" "}
                    <strong className="tabular">
                      {invoice.simulatedTrackId ?? "BORRADOR PENDIENTE"}
                    </strong>
                  </div>
                  <div style={{ color: "var(--ink-muted)", marginTop: 2 }}>
                    Documento borrador sin firma digital ni validación ante la
                    DGII.
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="quote-doc-totals">
            <div className="quote-doc-total-line">
              <span>Subtotal gravado (18%)</span>
              <span className="tabular">
                {formatDOP(invoice.subtotalTaxable)}
              </span>
            </div>
            <div className="quote-doc-total-line">
              <span>Subtotal exento</span>
              <span className="tabular">
                {formatDOP(invoice.subtotalExempt)}
              </span>
            </div>
            <div className="quote-doc-total-line">
              <span>ITBIS 18%</span>
              <span className="tabular">{formatDOP(invoice.itbisAmount)}</span>
            </div>
              <div className="quote-doc-total-line grand">
                <span>Total factura (DOP)</span>
                <span className="tabular">{formatDOP(invoice.total)}</span>
              </div>
              {invoice.quote?.currency === "USD" &&
                invoice.quote.exchangeRate &&
                typeof invoice.quote.total === "number" && (
                  <div
                    className="quote-doc-total-line"
                    style={{
                      marginTop: 6,
                      paddingTop: 6,
                      borderTop: "1px dashed var(--border)",
                      fontSize: 12,
                      color: "var(--ink-muted)",
                    }}
                  >
                    <span>Referencia cotización USD</span>
                    <span className="tabular">
                      {formatCurrency(invoice.quote.total, "USD")} @{" "}
                      {invoice.quote.exchangeRate.toFixed(2)} DOP/USD
                    </span>
                  </div>
                )}
            </div>
        </section>

        <footer className="quote-doc-footer">
          <div className="quote-doc-motto">
            <strong>{COMPANY_INFO.name}</strong> · &ldquo;Si tiras la toalla,
            que sea en la playa&rdquo; · RNC {COMPANY_INFO.rncFormatted} ·
            Moneda {invoice.currency} (borrador)
          </div>
        </footer>
      </article>

      {/* Notas de Crédito asociadas (no-print) */}
      <section className="card no-print" style={{ marginTop: 24 }}>
        <div className="card-header">
          <div>
            <h2 className="card-title">Notas de crédito vinculadas (B04 / E34)</h2>
          </div>
          <span
            className={`badge ${within30Days ? "badge-ok" : "badge-warn"}`}
          >
            {daysSince} {daysSince === 1 ? "día" : "días"} desde la emisión{" "}
            {within30Days
              ? "(≤ 30 días: devuelve ITBIS)"
              : "(> 30 días: solo precio sin ITBIS)"}
          </span>
        </div>
        <div className="table-wrap desktop-table-only">
          <table className="data-table data-table-compact">
            <thead>
              <tr>
                <th>NCF Nota / Modifica</th>
                <th>Motivo / Código</th>
                <th>Fecha</th>
                <th>Regla 30 días / ITBIS</th>
                <th className="num">Total devuelto</th>
                <th className="num">XML</th>
              </tr>
            </thead>
            <tbody>
              {invoice.creditNotes.length === 0 ? (
                <tr>
                  <td colSpan={6} className="empty-table-cell">
                    No se han emitido notas de crédito para este comprobante.
                  </td>
                </tr>
              ) : (
                invoice.creditNotes.map((cn) => (
                  <tr key={cn.id}>
                    <td className="tabular">
                      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                        <strong style={{ color: "var(--ink-navy)" }}>{cn.ncf}</strong>
                        <span className="badge badge-info">{cn.ncfType}</span>
                      </div>
                      <div style={{ fontSize: 11.5, color: "var(--ink-muted)", marginTop: 2 }}>
                        Modifica: {cn.modifiedNcf}
                      </div>
                    </td>
                    <td>
                      <div>{cn.reason}</div>
                      <div style={{ marginTop: 3 }}>
                        <span className="badge badge-gold">
                          Cód. {cn.modificationCode} (
                          {cn.modificationCode === 1 ? "Anula" : "Corrige texto"})
                        </span>
                      </div>
                    </td>
                    <td className="tabular" style={{ whiteSpace: "nowrap" }}>
                      {formatDateDO(cn.issueDate)}
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          cn.itbisReturned ? "badge-ok" : "badge-warn"
                        }`}
                      >
                        {cn.itbisReturned
                          ? `Con ITBIS (${cn.daysSinceInvoice}d)`
                          : `Sin ITBIS (${cn.daysSinceInvoice}d)`}
                      </span>
                    </td>
                    <td className="num tabular" style={{ fontWeight: 600 }}>
                      {formatDOP(cn.totalAmount)}
                      <div
                        style={{
                          fontSize: 11,
                          color: "var(--ink-muted)",
                          fontWeight: 400,
                        }}
                      >
                        Base: {formatDOP(cn.amountWithoutItbis)} · ITBIS:{" "}
                        {formatDOP(cn.itbisAmount)}
                      </div>
                    </td>
                    <td className="num">
                      {cn.ncfType === "E34" ? (
                        <a
                          href={`/api/invoices/${invoice.id}/xml?creditNoteId=${cn.id}`}
                          className="btn btn-outline btn-sm"
                          download={`${cn.ncf}.xml`}
                        >
                          XML E34
                        </a>
                      ) : (
                        <span style={{ color: "var(--ink-muted)", fontSize: 12 }}>
                          Serie B
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="mobile-cards-only">
          {invoice.creditNotes.length === 0 ? (
            <div className="empty-table-cell">
              No se han emitido notas de crédito para este comprobante.
            </div>
          ) : (
            <div className="mobile-card-list">
              {invoice.creditNotes.map((cn) => (
                <article key={cn.id} className="mobile-data-card">
                  <div className="mobile-data-card-head">
                    <div>
                      <div className="mobile-data-card-title tabular">{cn.ncf}</div>
                      <div className="mobile-data-card-sub tabular">
                        Modifica: {cn.modifiedNcf} · {formatDateDO(cn.issueDate)}
                      </div>
                    </div>
                    <span className="badge badge-info">{cn.ncfType}</span>
                  </div>
                  <p className="list-item-note">{cn.reason}</p>
                  <div className="mobile-card-grid">
                    <div className="mobile-card-kv">
                      <div className="mobile-card-k">Regla 30 días</div>
                      <div className="mobile-card-v">
                        {cn.itbisReturned
                          ? `Con ITBIS (${cn.daysSinceInvoice}d)`
                          : `Sin ITBIS (${cn.daysSinceInvoice}d)`}
                      </div>
                    </div>
                    <div className="mobile-card-kv">
                      <div className="mobile-card-k">Total devuelto</div>
                      <div className="mobile-card-v tabular" style={{ fontWeight: 700 }}>
                        {formatDOP(cn.totalAmount)}
                      </div>
                    </div>
                  </div>
                  {cn.ncfType === "E34" && (
                    <div className="mobile-card-actions">
                      <a
                        href={`/api/invoices/${invoice.id}/xml?creditNoteId=${cn.id}`}
                        className="btn btn-outline btn-sm"
                        download={`${cn.ncf}.xml`}
                      >
                        Descargar XML E34
                      </a>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Modal Emitir Nota de Crédito */}
      {cnOpen && (
        <div
          className="modal-backdrop no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cn-modal-title"
        >
          <div className="modal-card modal-card-wide">
            <div className="modal-header">
              <div>
                <div className="page-eyebrow">Modificación fiscal DGII</div>
                <h2 id="cn-modal-title" className="modal-title">
                  Emitir Nota de Crédito (E34 / B04)
                </h2>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setCnOpen(false)}
                disabled={cnSaving}
              >
                Cancelar
              </button>
            </div>

            <form onSubmit={handleCreateCreditNote} className="modal-body">
              <div
                className="alert-banner"
                style={{
                  backgroundColor: within30Days
                    ? "var(--status-ok-bg)"
                    : "var(--status-warn-bg)",
                  borderColor: within30Days
                    ? "rgba(29, 89, 66, 0.35)"
                    : "rgba(133, 86, 19, 0.4)",
                  marginBottom: 16,
                }}
              >
                <div>
                  <strong>Regla DGII de 30 días:</strong> Han transcurrido{" "}
                  <strong>{daysSince}</strong>{" "}
                  {daysSince === 1 ? "día" : "días"} desde la emisión de{" "}
                  <span className="tabular">{invoice.ncf}</span> (
                  {formatDateDO(invoice.issueDate)}).{" "}
                  {within30Days
                    ? "Está dentro del plazo de 30 días: la nota de crédito devuelve el precio más el ITBIS proporcional (18%)."
                    : "Pasaron más de 30 días desde la factura original: conforme al Art. 338 del Código Tributario y Reglamento 293-11, solo se devuelve el precio sin ITBIS."}
                </div>
              </div>

              {cnError && (
                <div className="error-box" style={{ marginBottom: 14 }}>
                  {cnError}
                </div>
              )}

              <div className="form-grid-2">
                <div className="field-group">
                  <label htmlFor="cn-type" className="field-label">
                    Tipo de Nota de Crédito *
                  </label>
                  <select
                    id="cn-type"
                    className="field-input"
                    value={cnType}
                    onChange={(e) =>
                      setCnType(e.target.value === "B04" ? "B04" : "E34")
                    }
                  >
                    <option value="E34">
                      E34 — Nota de Crédito Electrónica (No vence)
                    </option>
                    <option value="B04" disabled={invoice.isElectronic}>
                      B04 — Nota de Crédito Serie B{" "}
                      {invoice.isElectronic
                        ? "(No válida para modificar serie E)"
                        : "(No vence)"}
                    </option>
                  </select>
                </div>

                <div className="field-group">
                  <label htmlFor="cn-modified" className="field-label">
                    NCF Modificado (obligatorio) *
                  </label>
                  <input
                    id="cn-modified"
                    type="text"
                    required
                    readOnly
                    className="field-input tabular"
                    value={cnModifiedNcf}
                  />
                </div>
              </div>

              <div className="form-grid-2" style={{ marginTop: 14 }}>
                <div className="field-group">
                  <label htmlFor="cn-code" className="field-label">
                    Código de modificación DGII *
                  </label>
                  <select
                    id="cn-code"
                    className="field-input"
                    value={cnModCode}
                    onChange={(e) =>
                      setCnModCode(Number(e.target.value) === 2 ? 2 : 1)
                    }
                  >
                    {CREDIT_NOTE_MODIFICATION_CODES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field-group">
                  <label htmlFor="cn-base" className="field-label">
                    Monto base a devolver sin ITBIS (DOP)
                  </label>
                  <input
                    id="cn-base"
                    type="number"
                    step="0.01"
                    min={cnModCode === 1 ? "0.01" : "0"}
                    max={remainingBase}
                    disabled={cnModCode === 2}
                    required={cnModCode === 1}
                    className="field-input tabular"
                    value={cnModCode === 2 ? "0.00" : cnBaseAmount}
                    onChange={(e) => setCnBaseAmount(e.target.value)}
                  />
                  {alreadyCreditedTotal > 0 && (
                    <span style={{ fontSize: 11.5, color: "var(--ink-muted)" }}>
                      Ya acreditado: {formatDOP(alreadyCreditedTotal)} · Restante
                      sin ITBIS: {formatDOP(remainingBase)}
                    </span>
                  )}
                </div>
              </div>

              <div className="field-group" style={{ marginTop: 14 }}>
                <label htmlFor="cn-reason" className="field-label">
                  Motivo / Razón de modificación *
                </label>
                <textarea
                  id="cn-reason"
                  rows={2}
                  required
                  minLength={3}
                  className="field-input"
                  placeholder="Ej.: Cancelación de reserva por cambio de fechas del pasajero..."
                  value={cnReason}
                  onChange={(e) => setCnReason(e.target.value)}
                />
              </div>

              <div
                className="quote-totals-box"
                style={{ marginTop: 16, maxWidth: "100%" }}
              >
                <div className="quote-total-row">
                  <span>Base a restituir (sin ITBIS)</span>
                  <span className="tabular">{formatDOP(cnPreview.base)}</span>
                </div>
                <div className="quote-total-row">
                  <span>
                    ITBIS devuelto{" "}
                    {within30Days ? "(18% proporcional)" : "(0% — >30 días)"}
                  </span>
                  <span className="tabular">{formatDOP(cnPreview.itbis)}</span>
                </div>
                <div className="quote-total-row grand">
                  <span>Total Nota de Crédito (DOP)</span>
                  <span className="tabular">{formatDOP(cnPreview.total)}</span>
                </div>
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setCnOpen(false)}
                  disabled={cnSaving}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={cnSaving}
                >
                  {cnSaving ? "Emitiendo..." : `Emitir Nota de Crédito ${cnType}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal Anular Comprobante */}
      {annulOpen && (
        <div
          className="modal-backdrop no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="annul-modal-title"
        >
          <div className="modal-card">
            <div className="modal-header">
              <div>
                <div className="page-eyebrow">Anulación de comprobante</div>
                <h2 id="annul-modal-title" className="modal-title">
                  Anular {invoice.ncf}
                </h2>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setAnnulOpen(false)}
                disabled={busyAction}
              >
                Cancelar
              </button>
            </div>

            <form onSubmit={handleConfirmAnnul} className="modal-body">
              <p className="modal-lead">
                ¿Confirma anular el comprobante{" "}
                <strong className="tabular">{invoice.ncf}</strong> (
                {invoice.invoiceNumber})? Esta acción quedará registrada en la
                bitácora de auditoría.
              </p>

              {annulError && (
                <div className="error-box" style={{ marginBottom: 14 }}>
                  {annulError}
                </div>
              )}

              <div className="field-group">
                <label htmlFor="annul-reason" className="field-label">
                  Motivo de anulación *
                </label>
                <textarea
                  id="annul-reason"
                  rows={2}
                  required
                  className="field-input"
                  placeholder="Ej.: Anulación solicitada por el cliente o error de emisión"
                  value={annulReason}
                  onChange={(e) => setAnnulReason(e.target.value)}
                />
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setAnnulOpen(false)}
                  disabled={busyAction}
                >
                  Volver
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={busyAction}
                >
                  {busyAction ? "Anulando..." : "Confirmar anulación"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
