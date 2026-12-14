"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  NCF_TYPES,
  digitsOnly,
  formatDOP,
  formatDateDO,
  normalizeSearchText,
} from "@/lib/constants";
import {
  INVOICE_STATUSES,
  INVOICE_STATUS_BADGE,
  INVOICE_STATUS_LABELS,
  type InvoiceStatus,
} from "@/lib/invoices";

export interface InvoiceListRow {
  id: string;
  invoiceNumber: string;
  ncf: string;
  ncfSeries: string;
  ncfType: string;
  status: string;
  isElectronic: boolean;
  isRfce: boolean;
  issueDate: string;
  total: number;
  itbisAmount: number;
  buyerName: string;
  buyerRncOrCedula: string | null;
  simulatedTrackId: string | null;
  client: {
    id: string;
    name: string;
    assignedToId: string;
    assignedToName: string;
  };
  quoteNumber: string | null;
  creditNotesCount: number;
}

export interface SequenceAlertSummary {
  id: string;
  ncfType: string;
  remaining: number;
  totalRange: number;
  isExpired: boolean;
  isExhausted: boolean;
}

interface InvoicesListProps {
  initialInvoices: InvoiceListRow[];
  vendors: Array<{ id: string; name: string }>;
  sequenceAlerts: SequenceAlertSummary[];
  isAdmin: boolean;
}

export function InvoicesList({
  initialInvoices,
  vendors,
  sequenceAlerts,
  isAdmin,
}: InvoicesListProps) {
  const [search, setSearch] = useState("");
  const [seriesFilter, setSeriesFilter] = useState<string>("ALL");
  const [typeFilter, setTypeFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [vendorFilter, setVendorFilter] = useState<string>("ALL");

  const hasActiveFilters = Boolean(
    search.trim() ||
      seriesFilter !== "ALL" ||
      typeFilter !== "ALL" ||
      statusFilter !== "ALL" ||
      vendorFilter !== "ALL"
  );

  const filtered = useMemo(() => {
    const q = normalizeSearchText(search);
    const qDigits = digitsOnly(search);
    return initialInvoices.filter((inv) => {
      if (seriesFilter !== "ALL" && inv.ncfSeries !== seriesFilter) {
        return false;
      }
      if (typeFilter !== "ALL" && inv.ncfType !== typeFilter) {
        return false;
      }
      if (statusFilter !== "ALL" && inv.status !== statusFilter) {
        return false;
      }
      if (isAdmin && vendorFilter !== "ALL" && inv.client.assignedToId !== vendorFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = normalizeSearchText(
        [
          inv.invoiceNumber,
          inv.ncf,
          inv.ncfType,
          inv.buyerName,
          inv.buyerRncOrCedula ?? "",
          inv.client.name,
          inv.quoteNumber ?? "",
        ].join(" ")
      );
      if (haystack.includes(q)) return true;
      if (qDigits.length >= 3 && digitsOnly(inv.buyerRncOrCedula).includes(qDigits)) {
        return true;
      }
      return false;
    });
  }, [
    initialInvoices,
    search,
    seriesFilter,
    typeFilter,
    statusFilter,
    vendorFilter,
    isAdmin,
  ]);

  const activeTotal = useMemo(
    () =>
      filtered
        .filter((inv) => inv.status !== "ANULADA")
        .reduce((sum, inv) => sum + inv.total, 0),
    [filtered]
  );

  const electronicCount = useMemo(
    () => filtered.filter((inv) => inv.isElectronic).length,
    [filtered]
  );

  const rfceCount = useMemo(
    () => filtered.filter((inv) => inv.isRfce).length,
    [filtered]
  );

  const availableNcfTypes = useMemo(() => {
    if (seriesFilter === "B") {
      return NCF_TYPES.filter((t) => t.series === "B");
    }
    if (seriesFilter === "E") {
      return NCF_TYPES.filter((t) => t.series === "E");
    }
    return NCF_TYPES;
  }, [seriesFilter]);

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-eyebrow">Comprobantes fiscales · DGII DEMO</div>
          <h1 className="page-title">Facturación y e-CF</h1>
          <p className="page-subtitle">
            Emisión de comprobantes serie B y borradores electrónicos serie E con
            cálculo de ITBIS por línea y exportación XML v1.0.
          </p>
        </div>

        <div className="toolbar-actions">
          {isAdmin && (
            <Link href="/facturacion/secuencias" className="btn btn-outline">
              Secuencias NCF
            </Link>
          )}
          <Link href="/facturacion/nueva" className="btn btn-primary">
            + Nueva factura
          </Link>
        </div>
      </div>

      <div className="alert-banner" role="status">
        <div>
          <strong>Modo DEMO sin conexión DGII en vivo:</strong> Los comprobantes
          electrónicos se emiten como <strong>BORRADOR</strong> o{" "}
          <strong>SIMULADO_ENVIADO</strong> (nunca &ldquo;Aceptado por DGII&rdquo;).
          Para operar en vivo faltan certificado digital para procedimiento
          tributario, registro como emisor electrónico y secuencias autorizadas reales.
        </div>
        <Link href="/configuracion" className="badge badge-gold">
          Checklist para ir en vivo
        </Link>
      </div>

      {isAdmin && sequenceAlerts.length > 0 && (
        <div
          className="alert-banner"
          style={{
            backgroundColor: "var(--status-warn-bg)",
            borderColor: "rgba(133, 86, 19, 0.35)",
          }}
          role="status"
        >
          <div>
            <strong>Alerta en secuencias NCF (&lt;10% o vencida):</strong>{" "}
            {sequenceAlerts
              .map(
                (a) =>
                  `${a.ncfType} (${
                    a.isExpired
                      ? "vencida"
                      : a.isExhausted
                        ? "agotada"
                        : `${a.remaining} restantes de ${a.totalRange}`
                  })`
              )
              .join(" · ")}
          </div>
          <Link href="/facturacion/secuencias" className="badge badge-warn">
            Gestionar secuencias
          </Link>
        </div>
      )}

      <section className="kpi-grid kpi-grid-3" style={{ marginBottom: 20 }}>
        <div className="kpi-card">
          <div className="kpi-label">Facturación visible (sin anuladas)</div>
          <div className="kpi-value tabular">{formatDOP(activeTotal)}</div>
          <div className="kpi-note">
            {filtered.length}{" "}
            {filtered.length === 1 ? "comprobante listado" : "comprobantes listados"}
          </div>
        </div>

        <div className="kpi-card accent-gold">
          <div className="kpi-label">Comprobantes electrónicos (e-CF)</div>
          <div className="kpi-value tabular">{electronicCount}</div>
          <div className="kpi-note">
            {rfceCount} en ruta RFCE (E32 &lt; DOP 250,000)
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Emisor DEMO</div>
          <div className="kpi-value tabular" style={{ fontSize: 22 }}>
            RNC 133-06837-2
          </div>
          <div className="kpi-note">
            Yerusa Traveler&apos;s · ITBIS 18% · Moneda DOP
          </div>
        </div>
      </section>

      <section className="card filter-bar">
        <div className="filter-bar-inner">
          <div className="field-group" style={{ flex: "1 1 230px" }}>
            <label htmlFor="inv-search" className="field-label">
              Buscar comprobante
            </label>
            <input
              id="inv-search"
              type="search"
              className="field-input field-input-compact"
              placeholder="NCF, FAC-2026..., cliente o RNC..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="field-group" style={{ minWidth: 150 }}>
            <label htmlFor="inv-series" className="field-label">
              Serie
            </label>
            <select
              id="inv-series"
              className="field-input field-input-compact"
              value={seriesFilter}
              onChange={(e) => {
                setSeriesFilter(e.target.value);
                setTypeFilter("ALL");
              }}
            >
              <option value="ALL">Todas (B y E)</option>
              <option value="E">Serie E (e-CF)</option>
              <option value="B">Serie B (Física)</option>
            </select>
          </div>

          <div className="field-group" style={{ minWidth: 190 }}>
            <label htmlFor="inv-type" className="field-label">
              Tipo NCF
            </label>
            <select
              id="inv-type"
              className="field-input field-input-compact"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
            >
              <option value="ALL">Todos los tipos</option>
              {availableNcfTypes.map((t) => (
                <option key={t.code} value={t.code}>
                  {t.code} · {t.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group" style={{ minWidth: 185 }}>
            <label htmlFor="inv-status" className="field-label">
              Estado
            </label>
            <select
              id="inv-status"
              className="field-input field-input-compact"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">Todos los estados</option>
              {INVOICE_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {INVOICE_STATUS_LABELS[st]}
                </option>
              ))}
            </select>
          </div>

          {isAdmin && (
            <div className="field-group" style={{ minWidth: 185 }}>
              <label htmlFor="inv-vendor" className="field-label">
                Vendedor
              </label>
              <select
                id="inv-vendor"
                className="field-input field-input-compact"
                value={vendorFilter}
                onChange={(e) => setVendorFilter(e.target.value)}
              >
                <option value="ALL">Todos los asesores</option>
                {vendors.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              style={{ alignSelf: "flex-end" }}
              onClick={() => {
                setSearch("");
                setSeriesFilter("ALL");
                setTypeFilter("ALL");
                setStatusFilter("ALL");
                setVendorFilter("ALL");
              }}
            >
              Limpiar filtros
            </button>
          )}
        </div>
      </section>

      <section className="card">
        <div className="table-wrap desktop-table-only">
          <table className="data-table data-table-compact">
            <thead>
              <tr>
                <th>Factura / Fecha</th>
                <th>NCF / Tipo</th>
                <th>Cliente / Comprador</th>
                <th>Estado</th>
                <th className="num">Total DOP</th>
                <th className="num">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="empty-table-cell">
                    No hay comprobantes fiscales que coincidan con los filtros
                    actuales.{" "}
                    <Link
                      href="/facturacion/nueva"
                      style={{ fontWeight: 600, textDecoration: "underline" }}
                    >
                      Emitir una factura DEMO
                    </Link>
                    .
                  </td>
                </tr>
              ) : (
                filtered.map((inv) => (
                  <tr key={inv.id}>
                    <td>
                      <Link
                        href={`/facturacion/${inv.id}`}
                        style={{
                          fontWeight: 600,
                          color: "var(--ink-navy)",
                          textDecoration: "underline",
                          textDecorationColor: "var(--gold-light)",
                          textUnderlineOffset: "3px",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {inv.invoiceNumber}
                      </Link>
                      <div className="tabular" style={{ fontSize: 11.5, color: "var(--ink-muted)", whiteSpace: "nowrap" }}>
                        {formatDateDO(inv.issueDate)}
                        {inv.quoteNumber ? ` · ${inv.quoteNumber}` : ""}
                      </div>
                    </td>
                    <td className="tabular" style={{ fontWeight: 600 }}>
                      <div style={{ whiteSpace: "nowrap" }}>{inv.ncf}</div>
                      <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 3 }}>
                        <span className="badge badge-info">{inv.ncfType}</span>
                        {inv.isRfce && (
                          <span
                            className="badge badge-gold"
                            title="Factura de Consumo Electrónica < DOP 250,000 (resumen RFCE)"
                          >
                            RFCE
                          </span>
                        )}
                      </div>
                      {inv.creditNotesCount > 0 && (
                        <div style={{ fontSize: 11, color: "var(--gold)", marginTop: 2 }}>
                          {inv.creditNotesCount}{" "}
                          {inv.creditNotesCount === 1
                            ? "nota de crédito"
                            : "notas de crédito"}
                        </div>
                      )}
                    </td>
                    <td>
                      <Link
                        href={`/clientes/${inv.client.id}`}
                        style={{ fontWeight: 500, color: "var(--ink-navy)" }}
                      >
                        {inv.buyerName}
                      </Link>
                      <div
                        className="tabular"
                        style={{ fontSize: 11.5, color: "var(--ink-muted)" }}
                      >
                        {inv.buyerRncOrCedula ? `RNC/Cédula: ${inv.buyerRncOrCedula}` : "Consumidor final"}
                        {isAdmin ? ` · ${inv.client.assignedToName}` : ""}
                      </div>
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          INVOICE_STATUS_BADGE[inv.status as InvoiceStatus] ??
                          "badge-info"
                        }`}
                      >
                        {INVOICE_STATUS_LABELS[inv.status as InvoiceStatus] ??
                          inv.status}
                      </span>
                    </td>
                    <td className="num tabular" style={{ fontWeight: 600 }}>
                      {formatDOP(inv.total)}
                      <div
                        style={{
                          fontSize: 11,
                          color: "var(--ink-muted)",
                          fontWeight: 400,
                        }}
                      >
                        ITBIS: {formatDOP(inv.itbisAmount)}
                      </div>
                    </td>
                    <td className="num">
                      <div
                        style={{
                          display: "inline-flex",
                          gap: 6,
                          alignItems: "center",
                        }}
                      >
                        <Link
                          href={`/facturacion/${inv.id}`}
                          className="btn btn-outline btn-sm"
                        >
                          Abrir
                        </Link>
                        {inv.isElectronic && (
                          <a
                            href={`/api/invoices/${inv.id}/xml`}
                            className="btn btn-outline btn-sm"
                            title="Descargar XML e-CF v1.0 (DEMO)"
                          >
                            XML
                          </a>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="mobile-cards-only">
          {filtered.length === 0 ? (
            <div className="empty-table-cell">
              No hay comprobantes fiscales que coincidan con los filtros
              actuales.{" "}
              <Link
                href="/facturacion/nueva"
                style={{ fontWeight: 600, textDecoration: "underline" }}
              >
                Emitir una factura DEMO
              </Link>
              .
            </div>
          ) : (
            <div className="mobile-card-list">
              {filtered.map((inv) => (
                <article key={inv.id} className="mobile-data-card">
                  <div className="mobile-data-card-head">
                    <div style={{ minWidth: 0 }}>
                      <Link
                        href={`/facturacion/${inv.id}`}
                        className="mobile-data-card-title tabular"
                        style={{ textDecoration: "underline", textDecorationColor: "var(--gold-light)" }}
                      >
                        {inv.ncf}
                      </Link>
                      <div className="mobile-data-card-sub tabular">
                        {inv.invoiceNumber} · {formatDateDO(inv.issueDate)}
                      </div>
                    </div>
                    <span
                      className={`badge ${
                        INVOICE_STATUS_BADGE[inv.status as InvoiceStatus] ??
                        "badge-info"
                      }`}
                    >
                      {INVOICE_STATUS_LABELS[inv.status as InvoiceStatus] ??
                        inv.status}
                    </span>
                  </div>

                  <div>
                    <Link
                      href={`/clientes/${inv.client.id}`}
                      style={{ fontWeight: 600, color: "var(--ink-navy)", fontSize: 13.5 }}
                    >
                      {inv.buyerName}
                    </Link>
                    <div className="mobile-data-card-sub tabular">
                      {inv.buyerRncOrCedula ? `RNC/Cédula: ${inv.buyerRncOrCedula}` : "Consumidor final"}
                      {isAdmin ? ` · ${inv.client.assignedToName}` : ""}
                    </div>
                  </div>

                  <div className="mobile-card-grid">
                    <div className="mobile-card-kv">
                      <div className="mobile-card-k">Tipo NCF</div>
                      <div className="mobile-card-v" style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                        <span className="badge badge-info">{inv.ncfType}</span>
                        {inv.isRfce && <span className="badge badge-gold">RFCE</span>}
                      </div>
                    </div>
                    <div className="mobile-card-kv">
                      <div className="mobile-card-k">Total DOP</div>
                      <div className="mobile-card-v tabular" style={{ fontWeight: 700 }}>
                        {formatDOP(inv.total)}
                      </div>
                      <div style={{ fontSize: 11, color: "var(--ink-muted)" }} className="tabular">
                        ITBIS: {formatDOP(inv.itbisAmount)}
                      </div>
                    </div>
                  </div>

                  <div className="mobile-card-actions">
                    <Link
                      href={`/facturacion/${inv.id}`}
                      className="btn btn-primary btn-sm"
                    >
                      Ver factura
                    </Link>
                    {inv.isElectronic && (
                      <a
                        href={`/api/invoices/${inv.id}/xml`}
                        className="btn btn-outline btn-sm"
                      >
                        Descargar XML
                      </a>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
