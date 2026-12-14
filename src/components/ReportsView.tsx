"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  COMPANY_INFO,
  STAGE_LABELS,
  type PipelineStage,
  type QuoteStatus,
  formatCurrency,
  formatDOP,
  formatDateDO,
  formatDateTimeDO,
  round2,
} from "@/lib/constants";
import { BRAND_LOGO } from "@/lib/brand";
import type { FinancialProjection } from "@/lib/dashboard";
import { INVOICE_STATUS_LABELS, type InvoiceStatus } from "@/lib/invoices";
import { QUOTE_STATUS_LABELS } from "@/lib/quotes";
import { ProjectionSection } from "./ProjectionSection";

export interface ReportClientRow {
  id: string;
  name: string;
  contactName: string | null;
  clientType: string;
  rncOrCedula: string | null;
  stage: string;
  estimatedValue: number;
  assignedToId: string;
  assignedToName: string;
  createdAt: string;
}

export interface ReportQuoteRow {
  id: string;
  quoteNumber: string;
  orderNumber: string | null;
  issueDate: string;
  status: string;
  currency: string;
  exchangeRate: number | null;
  dopEquivalent: number;
  total: number;
  itbisAmount: number;
  clientName: string;
  assignedToId: string;
  assignedToName: string;
}

export interface ReportInvoiceRow {
  id: string;
  invoiceNumber: string;
  ncf: string;
  ncfType: string;
  issueDate: string;
  status: string;
  isRfce: boolean;
  buyerName: string;
  itbisAmount: number;
  total: number;
  assignedToId: string;
  assignedToName: string;
}

interface ReportsViewProps {
  clients: ReportClientRow[];
  quotes: ReportQuoteRow[];
  invoices: ReportInvoiceRow[];
  vendors: Array<{ id: string; name: string; email: string }>;
  isAdmin: boolean;
  currentUser: { id: string; name: string };
  generatedAt: string;
  teamProjection?: FinancialProjection | null;
}

type ReportPeriodKey = "ALL" | "THIS_MONTH" | "LAST_30_DAYS" | "PREV_MONTH" | "THIS_YEAR";

function toIsoDateOnly(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function getPeriodRange(period: ReportPeriodKey): { from: string | null; to: string | null; label: string } {
  const now = new Date();
  if (period === "THIS_MONTH") {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return { from: toIsoDateOnly(start), to: toIsoDateOnly(now), label: "Este mes" };
  }
  if (period === "LAST_30_DAYS") {
    const start = new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000);
    return { from: toIsoDateOnly(start), to: toIsoDateOnly(now), label: "Últimos 30 días" };
  }
  if (period === "PREV_MONTH") {
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const end = new Date(now.getFullYear(), now.getMonth(), 0);
    return { from: toIsoDateOnly(start), to: toIsoDateOnly(end), label: "Mes anterior" };
  }
  if (period === "THIS_YEAR") {
    const start = new Date(now.getFullYear(), 0, 1);
    return { from: toIsoDateOnly(start), to: toIsoDateOnly(now), label: `Año ${now.getFullYear()}` };
  }
  return { from: null, to: null, label: "Todo el histórico" };
}

function isInDateRange(isoDate: string, from: string | null, to: string | null): boolean {
  if (!from && !to) return true;
  const day = isoDate.slice(0, 10);
  if (from && day < from) return false;
  if (to && day > to) return false;
  return true;
}

export function ReportsView({
  clients,
  quotes,
  invoices,
  vendors,
  isAdmin,
  currentUser,
  generatedAt,
  teamProjection = null,
}: ReportsViewProps) {
  const [selectedVendorId, setSelectedVendorId] = useState<string>(
    isAdmin ? "ALL" : currentUser.id
  );
  const [period, setPeriod] = useState<ReportPeriodKey>("ALL");

  const periodRange = useMemo(() => getPeriodRange(period), [period]);

  const scopedClients = useMemo(
    () =>
      clients.filter((c) => {
        if (selectedVendorId !== "ALL" && c.assignedToId !== selectedVendorId) {
          return false;
        }
        return isInDateRange(c.createdAt, periodRange.from, periodRange.to);
      }),
    [clients, selectedVendorId, periodRange]
  );

  const scopedQuotes = useMemo(
    () =>
      quotes.filter((q) => {
        if (selectedVendorId !== "ALL" && q.assignedToId !== selectedVendorId) {
          return false;
        }
        return isInDateRange(q.issueDate, periodRange.from, periodRange.to);
      }),
    [quotes, selectedVendorId, periodRange]
  );

  const scopedInvoices = useMemo(
    () =>
      invoices.filter((inv) => {
        if (selectedVendorId !== "ALL" && inv.assignedToId !== selectedVendorId) {
          return false;
        }
        return isInDateRange(inv.issueDate, periodRange.from, periodRange.to);
      }),
    [invoices, selectedVendorId, periodRange]
  );

  const activePipelineDop = useMemo(
    () =>
      round2(
        scopedClients
          .filter((c) => c.stage !== "CERRADO" && c.stage !== "PERDIDO")
          .reduce((s, c) => s + c.estimatedValue, 0)
      ),
    [scopedClients]
  );

  const closedClients = useMemo(
    () => scopedClients.filter((c) => c.stage === "CERRADO"),
    [scopedClients]
  );

  const activeInvoices = useMemo(
    () => scopedInvoices.filter((inv) => inv.status !== "ANULADA"),
    [scopedInvoices]
  );

  const totalInvoicedDop = useMemo(
    () => round2(activeInvoices.reduce((s, inv) => s + inv.total, 0)),
    [activeInvoices]
  );

  const acceptedQuotes = useMemo(
    () => scopedQuotes.filter((q) => q.status === "ACEPTADA"),
    [scopedQuotes]
  );

  const exportUrl = useMemo(() => {
    const params = new URLSearchParams();
    params.set("formato", "csv");
    if (!isAdmin) {
      params.set("scope", "vendedor");
      params.set("userId", currentUser.id);
    } else if (selectedVendorId === "ALL") {
      params.set("scope", "equipo");
    } else {
      params.set("scope", "vendedor");
      params.set("userId", selectedVendorId);
    }
    if (periodRange.from) params.set("from", periodRange.from);
    if (periodRange.to) params.set("to", periodRange.to);
    return `/api/reports/export?${params.toString()}`;
  }, [isAdmin, currentUser.id, selectedVendorId, periodRange]);

  const scopeTitle = useMemo(() => {
    if (!isAdmin) return `Cartera personal de ${currentUser.name}`;
    if (selectedVendorId === "ALL") return "Consolidado del equipo completo";
    const found = vendors.find((v) => v.id === selectedVendorId);
    return found ? `Asesor: ${found.name}` : "Asesor seleccionado";
  }, [isAdmin, currentUser.name, selectedVendorId, vendors]);

  return (
    <div>
      <div className="page-header no-print">
        <div>
          <div className="page-eyebrow">
            {isAdmin ? "Reportes comerciales y fiscales · Exportación" : "Reportes comerciales · Exportación"}
          </div>
          <h1 className="page-title">Reportes en CSV e impresión PDF</h1>
          <p className="page-subtitle">
            Descarga los registros en CSV compatible con Excel o genera un PDF
            listo para presentar a dirección desde tu navegador.
          </p>
        </div>

        <div className="toolbar-actions">
          <a href={exportUrl} className="btn btn-outline">
            Descargar CSV (Excel)
          </a>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => window.print()}
          >
            Imprimir / Guardar PDF
          </button>
        </div>
      </div>

      <div className="filter-bar card no-print">
        <div className="filter-bar-inner">
          {isAdmin && (
            <div className="field-group" style={{ minWidth: 260 }}>
              <label htmlFor="rep-vendor" className="field-label">
                Alcance del reporte
              </label>
              <select
                id="rep-vendor"
                className="field-input"
                value={selectedVendorId}
                onChange={(e) => setSelectedVendorId(e.target.value)}
              >
                <option value="ALL">Todo el equipo (consolidado)</option>
                {vendors.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.email})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="field-group" style={{ minWidth: 200 }}>
            <label htmlFor="rep-period" className="field-label">
              Período
            </label>
            <select
              id="rep-period"
              className="field-input"
              value={period}
              onChange={(e) => setPeriod(e.target.value as ReportPeriodKey)}
            >
              <option value="ALL">Todo el histórico</option>
              <option value="THIS_MONTH">Este mes</option>
              <option value="LAST_30_DAYS">Últimos 30 días</option>
              <option value="PREV_MONTH">Mes anterior</option>
              <option value="THIS_YEAR">Este año</option>
            </select>
          </div>

          {(period !== "ALL" || (isAdmin && selectedVendorId !== "ALL")) && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              style={{ alignSelf: "flex-end" }}
              onClick={() => {
                setPeriod("ALL");
                if (isAdmin) setSelectedVendorId("ALL");
              }}
            >
              Limpiar filtros
            </button>
          )}

          <div className="filter-summary">
            <span>
              El archivo CSV y la vista PDF respetan exactamente este alcance y período.
            </span>
          </div>
        </div>
      </div>

      {/* Hoja imprimible elegante con membrete Yerusa Traveler's */}
      <article className="quote-document-sheet">
        <header className="quote-doc-header">
          <div className="quote-doc-brand">
            <img
              src={BRAND_LOGO}
              alt="Yerusa Traveler's"
              className="quote-doc-logo"
            />
            <div>
              <div className="quote-doc-company">{COMPANY_INFO.name}</div>
              <div className="quote-doc-tagline">
                Si tiras la toalla, que sea en la playa
              </div>
              <div className="quote-doc-meta-lines">
                <div>
                  RNC Emisor: <strong className="tabular">{COMPANY_INFO.rncFormatted}</strong> ·{" "}
                  {COMPANY_INFO.address}
                </div>
                <div>
                  {COMPANY_INFO.phone} · {COMPANY_INFO.websiteHost}
                </div>
              </div>
            </div>
          </div>

          <div className="quote-doc-number-box">
            <div className="quote-doc-type">Reporte Ejecutivo</div>
            <div className="quote-doc-id" style={{ fontSize: 20 }}>
              {scopeTitle}
            </div>
            <div className="quote-doc-dates">
              <div>
                <strong>Emitido:</strong> {formatDateTimeDO(generatedAt)}
              </div>
              <div>
                <strong>Responsable:</strong> {currentUser.name}
              </div>
              <div>
                <strong>Período:</strong> {periodRange.label}
              </div>
              <div>
                <strong>Moneda:</strong> DOP / USD · ITBIS 18%
              </div>
            </div>
          </div>
        </header>

        <div className="quote-doc-gold-rule" />

        <section
          className="kpi-grid"
          style={{ marginBottom: 24 }}
          aria-label="Resumen del reporte"
        >
          <div className="kpi-card">
            <div className="kpi-label">Clientes y prospectos</div>
            <div className="kpi-value tabular">{scopedClients.length}</div>
            <div className="kpi-note">
              {closedClients.length} cerrados en total
            </div>
          </div>
          <div className="kpi-card accent-gold">
            <div className="kpi-label">Túnel activo</div>
            <div className="kpi-value tabular">
              {formatDOP(activePipelineDop)}
            </div>
            <div className="kpi-note">Oportunidades en seguimiento</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Cotizaciones aceptadas</div>
            <div className="kpi-value tabular">
              {acceptedQuotes.length} / {scopedQuotes.length}
            </div>
            <div className="kpi-note">Aprobadas sobre el total</div>
          </div>
          {isAdmin && (
            <div className="kpi-card accent-gold">
              <div className="kpi-label">Facturación neta DOP</div>
              <div className="kpi-value tabular">
                {formatDOP(totalInvoicedDop)}
              </div>
              <div className="kpi-note">
                {activeInvoices.length} comprobantes activos (DEMO)
              </div>
            </div>
          )}
        </section>

        <section style={{ marginBottom: 26 }}>
          <div className="quote-doc-section-label">
            1. Cartera de clientes y prospectos ({scopedClients.length})
          </div>
          <div className="table-wrap desktop-table-only">
          <table className="quote-doc-table">
            <thead>
              <tr>
                <th>Cliente</th>
                <th>Etapa</th>
                <th>RNC / Cédula</th>
                <th>Asesor</th>
                <th>Alta</th>
                <th className="num">Valor est. DOP</th>
              </tr>
            </thead>
            <tbody>
              {scopedClients.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ color: "var(--ink-muted)" }}>
                    Sin clientes registrados en este alcance.
                  </td>
                </tr>
              ) : (
                scopedClients.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <Link
                        href={`/clientes/${c.id}`}
                        style={{ fontWeight: 600, color: "var(--ink-navy)" }}
                      >
                        {c.name}
                      </Link>
                      {c.contactName && (
                        <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                          {c.contactName}
                        </div>
                      )}
                    </td>
                    <td>{STAGE_LABELS[c.stage as PipelineStage] ?? c.stage}</td>
                    <td className="tabular">{c.rncOrCedula || "—"}</td>
                    <td>{c.assignedToName}</td>
                    <td className="tabular">{formatDateDO(c.createdAt)}</td>
                    <td className="num tabular" style={{ fontWeight: 600 }}>
                      {formatDOP(c.estimatedValue)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          </div>
          <div className="mobile-cards-only">
            <div className="list-stack">
              {scopedClients.length === 0 ? (
                <p className="empty-inline-note">
                  Sin clientes registrados en este alcance.
                </p>
              ) : (
                scopedClients.map((c) => (
                  <div key={c.id} className="mobile-data-card">
                    <div className="mobile-data-card-head">
                      <Link
                        href={`/clientes/${c.id}`}
                        className="mobile-data-card-title"
                      >
                        {c.name}
                      </Link>
                      <span className="badge badge-info">
                        {STAGE_LABELS[c.stage as PipelineStage] ?? c.stage}
                      </span>
                    </div>
                    <div className="mobile-card-grid">
                      <div className="mobile-card-kv">
                        <div className="mobile-card-k">Valor est. DOP</div>
                        <div className="mobile-card-v tabular" style={{ fontWeight: 700 }}>
                          {formatDOP(c.estimatedValue)}
                        </div>
                      </div>
                      <div className="mobile-card-kv">
                        <div className="mobile-card-k">Asesor</div>
                        <div className="mobile-card-v">{c.assignedToName}</div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>

        <section style={{ marginBottom: 26 }}>
          <div className="quote-doc-section-label">
            2. Cotizaciones emitidas ({scopedQuotes.length})
          </div>
          <div className="table-wrap desktop-table-only">
          <table className="quote-doc-table">
            <thead>
              <tr>
                <th>Cotización</th>
                <th>Fecha</th>
                <th>Cliente</th>
                <th>Estado</th>
                <th>Moneda</th>
                <th className="num">ITBIS 18%</th>
                <th className="num">Total</th>
              </tr>
            </thead>
            <tbody>
              {scopedQuotes.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ color: "var(--ink-muted)" }}>
                    Sin cotizaciones emitidas en este alcance.
                  </td>
                </tr>
              ) : (
                scopedQuotes.map((q) => (
                  <tr key={q.id}>
                    <td style={{ fontWeight: 600 }}>
                      <Link href={`/cotizaciones/${q.id}`} className="tabular">
                        {q.orderNumber ?? q.quoteNumber}
                      </Link>
                      {q.orderNumber && (
                        <div style={{ fontSize: 11, color: "var(--ink-muted)", fontWeight: 400 }} className="tabular">
                          {q.quoteNumber}
                        </div>
                      )}
                    </td>
                    <td className="tabular">{formatDateDO(q.issueDate)}</td>
                    <td>{q.clientName}</td>
                    <td>
                      {QUOTE_STATUS_LABELS[q.status as QuoteStatus] ?? q.status}
                    </td>
                    <td className="tabular">
                      {q.currency}
                      {q.currency === "USD" && q.exchangeRate
                        ? ` @ ${q.exchangeRate.toFixed(2)}`
                        : ""}
                    </td>
                    <td className="num tabular">
                      {formatCurrency(q.itbisAmount, q.currency)}
                    </td>
                    <td className="num tabular" style={{ fontWeight: 600 }}>
                      <div>{formatCurrency(q.total, q.currency)}</div>
                      {q.currency === "USD" && q.exchangeRate && (
                        <div style={{ fontSize: 11, color: "var(--ink-muted)", fontWeight: 400 }}>
                          ≈ {formatDOP(q.dopEquivalent)}
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          </div>
          <div className="mobile-cards-only">
            <div className="list-stack">
              {scopedQuotes.length === 0 ? (
                <p className="empty-inline-note">
                  Sin cotizaciones emitidas en este alcance.
                </p>
              ) : (
                scopedQuotes.map((q) => (
                  <div key={q.id} className="mobile-data-card">
                    <div className="mobile-data-card-head">
                      <Link
                        href={`/cotizaciones/${q.id}`}
                        className="mobile-data-card-title tabular"
                      >
                        {q.orderNumber ?? q.quoteNumber}
                      </Link>
                      <span className="badge badge-info">
                        {QUOTE_STATUS_LABELS[q.status as QuoteStatus] ?? q.status}
                      </span>
                    </div>
                    <div className="mobile-data-card-sub">
                      {q.clientName} · {formatDateDO(q.issueDate)}
                    </div>
                    <div className="mobile-card-grid">
                      <div className="mobile-card-kv">
                        <div className="mobile-card-k">Moneda / ITBIS</div>
                        <div className="mobile-card-v tabular">
                          {q.currency} · {formatCurrency(q.itbisAmount, q.currency)}
                        </div>
                      </div>
                      <div className="mobile-card-kv">
                        <div className="mobile-card-k">Total ({q.currency})</div>
                        <div className="mobile-card-v tabular" style={{ fontWeight: 700 }}>
                          {formatCurrency(q.total, q.currency)}
                        </div>
                        {q.currency === "USD" && q.exchangeRate && (
                          <div style={{ fontSize: 11, color: "var(--ink-muted)" }} className="tabular">
                            ≈ {formatDOP(q.dopEquivalent)} (@ {q.exchangeRate.toFixed(2)})
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>

        {isAdmin && (
          <section style={{ marginBottom: 18 }}>
            <div className="quote-doc-section-label">
              3. Comprobantes fiscales DGII — DEMO ({scopedInvoices.length})
            </div>
          <div className="table-wrap desktop-table-only">
          <table className="quote-doc-table">
            <thead>
              <tr>
                <th>Factura</th>
                <th>NCF / e-NCF</th>
                <th>Tipo</th>
                <th>Comprador</th>
                <th>Estado</th>
                <th className="num">Total DOP</th>
              </tr>
            </thead>
            <tbody>
              {scopedInvoices.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ color: "var(--ink-muted)" }}>
                    Sin comprobantes emitidos en este alcance.
                  </td>
                </tr>
              ) : (
                scopedInvoices.map((inv) => (
                  <tr key={inv.id}>
                    <td style={{ fontWeight: 600 }}>
                      <Link href={`/facturacion/${inv.id}`}>
                        {inv.invoiceNumber}
                      </Link>
                    </td>
                    <td className="tabular">{inv.ncf}</td>
                    <td>
                      {inv.ncfType}
                      {inv.isRfce ? " · RFCE" : ""}
                    </td>
                    <td>{inv.buyerName}</td>
                    <td>
                      {INVOICE_STATUS_LABELS[inv.status as InvoiceStatus] ??
                        inv.status}
                    </td>
                    <td className="num tabular" style={{ fontWeight: 600 }}>
                      {formatDOP(inv.total)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          </div>
          <div className="mobile-cards-only">
            <div className="list-stack">
              {scopedInvoices.length === 0 ? (
                <p className="empty-inline-note">
                  Sin comprobantes emitidos en este alcance.
                </p>
              ) : (
                scopedInvoices.map((inv) => (
                  <div key={inv.id} className="mobile-data-card">
                    <div className="mobile-data-card-head">
                      <Link
                        href={`/facturacion/${inv.id}`}
                        className="mobile-data-card-title tabular"
                      >
                        {inv.ncf}
                      </Link>
                      <span className="badge badge-gold">{inv.ncfType}</span>
                    </div>
                    <div className="mobile-data-card-sub">
                      {inv.invoiceNumber} · {inv.buyerName}
                    </div>
                    <div className="mobile-card-grid">
                      <div className="mobile-card-kv">
                        <div className="mobile-card-k">Estado</div>
                        <div className="mobile-card-v">
                          {INVOICE_STATUS_LABELS[inv.status as InvoiceStatus] ??
                            inv.status}
                        </div>
                      </div>
                      <div className="mobile-card-kv">
                        <div className="mobile-card-k">Total DOP</div>
                        <div className="mobile-card-v tabular" style={{ fontWeight: 700 }}>
                          {formatDOP(inv.total)}
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
          </section>
        )}

        <footer className="quote-doc-footer">
          <div className="quote-doc-motto">
            <strong>{COMPANY_INFO.name}</strong> · RNC Emisor{" "}
            <span className="tabular">{COMPANY_INFO.rncFormatted}</span> ·
            Reporte generado desde datos reales del sistema.
            {isAdmin &&
              " Los e-CF serie E mostrados son borradores simulados sin envío real a la DGII."}
          </div>
        </footer>
      </article>

      {isAdmin && selectedVendorId === "ALL" && teamProjection && (
        <div style={{ marginTop: 22 }}>
          <ProjectionSection projection={teamProjection} compact />
        </div>
      )}
    </div>
  );
}
