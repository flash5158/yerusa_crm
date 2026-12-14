"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  QUOTE_STATUSES,
  type QuoteStatus,
  formatCurrency,
  formatDOP,
  formatDateDO,
  normalizeSearchText,
  round2,
} from "@/lib/constants";
import { QUOTE_STATUS_BADGE, QUOTE_STATUS_LABELS } from "@/lib/quotes";
import { QuoteFormModal, type QuoteClientOption } from "./QuoteFormModal";

export interface QuoteListRow {
  id: string;
  quoteNumber: string;
  orderNumber: string | null;
  status: string;
  currency: string;
  exchangeRate: number | null;
  dopEquivalent: number;
  issueDate: string;
  validUntil: string | null;
  travelDate: string | null;
  subtotalTaxable: number;
  subtotalExempt: number;
  itbisAmount: number;
  total: number;
  notes: string | null;
  client: {
    id: string;
    name: string;
    contactName: string | null;
    assignedToId: string;
    assignedToName: string;
  };
  itemsCount: number;
  travelersCount: number;
  travelersSummary: string | null;
  linkedInvoice: {
    id: string;
    invoiceNumber: string;
    ncf: string;
    ncfType: string;
  } | null;
}

interface QuotesListProps {
  initialQuotes: QuoteListRow[];
  clients: QuoteClientOption[];
  vendors: Array<{ id: string; name: string }>;
  isAdmin: boolean;
}

function summarizeCurrencyBucket(rows: QuoteListRow[]) {
  let dop = 0;
  let usd = 0;
  let dopEquivTotal = 0;
  for (const r of rows) {
    if (r.currency === "USD") {
      usd = round2(usd + r.total);
    } else {
      dop = round2(dop + r.total);
    }
    dopEquivTotal = round2(dopEquivTotal + r.dopEquivalent);
  }
  return { dop, usd, dopEquivTotal };
}

export function QuotesList({
  initialQuotes,
  clients,
  vendors,
  isAdmin,
}: QuotesListProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const quotes = initialQuotes;
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [currencyFilter, setCurrencyFilter] = useState("");
  const [vendorFilter, setVendorFilter] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [preselectedClientId, setPreselectedClientId] = useState<
    string | undefined
  >(undefined);

  const lastUsdRate = useMemo(() => {
    const found = quotes.find(
      (q) => q.currency === "USD" && q.exchangeRate && q.exchangeRate > 0
    );
    return found?.exchangeRate ?? null;
  }, [quotes]);

  const hasActiveFilters = Boolean(
    search.trim() || statusFilter || currencyFilter || vendorFilter
  );

  useEffect(() => {
    if (searchParams.get("new") === "1") {
      const cid = searchParams.get("clientId") ?? undefined;
      setPreselectedClientId(cid);
      setModalOpen(true);
    }
  }, [searchParams]);

  const filtered = useMemo(() => {
    const q = normalizeSearchText(search);
    return quotes.filter((item) => {
      if (statusFilter && item.status !== statusFilter) return false;
      if (currencyFilter && item.currency !== currencyFilter) return false;
      if (isAdmin && vendorFilter && item.client.assignedToId !== vendorFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = normalizeSearchText(
        [
          item.orderNumber ?? "",
          item.quoteNumber,
          item.client.name,
          item.client.contactName ?? "",
          item.notes ?? "",
          item.travelersSummary ?? "",
        ].join(" ")
      );
      return haystack.includes(q);
    });
  }, [quotes, search, statusFilter, currencyFilter, vendorFilter, isAdmin]);

  const acceptedSummary = useMemo(
    () =>
      summarizeCurrencyBucket(
        filtered.filter((q) => q.status === "ACEPTADA")
      ),
    [filtered]
  );

  const openSummary = useMemo(
    () =>
      summarizeCurrencyBucket(
        filtered.filter((q) => q.status === "BORRADOR" || q.status === "ENVIADA")
      ),
    [filtered]
  );

  const dopCount = useMemo(
    () => filtered.filter((q) => q.currency !== "USD").length,
    [filtered]
  );
  const usdCount = useMemo(
    () => filtered.filter((q) => q.currency === "USD").length,
    [filtered]
  );

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-eyebrow">Propuestas y tarifas · DOP / USD</div>
          <h1 className="page-title">Cotizaciones</h1>
          <p className="page-subtitle">
            {isAdmin
              ? "Tarifas por categoría de viajero, cotizaciones en pesos (DOP) o dólares (USD) con tasa congelada y conversión directa a factura."
              : "Tarifas por categoría de viajero, cotizaciones en pesos (DOP) o dólares (USD) con tasa congelada."}
          </p>
        </div>

        <div className="toolbar-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setPreselectedClientId(undefined);
              setModalOpen(true);
            }}
          >
            + Nueva cotización
          </button>
        </div>
      </div>

      <section className="kpi-grid kpi-grid-3" aria-label="Resumen de cotizaciones">
        <div className="kpi-card">
          <div className="kpi-label">Cotizaciones mostradas</div>
          <div className="kpi-value tabular">{filtered.length}</div>
          <div className="kpi-note tabular">
            {dopCount} en DOP · {usdCount} en USD
          </div>
        </div>
        <div className="kpi-card accent-gold">
          <div className="kpi-label">Abiertas (Borrador / Enviada)</div>
          <div className="kpi-value tabular">
            {formatDOP(openSummary.dop)}
          </div>
          <div className="kpi-note tabular">
            {openSummary.usd > 0
              ? `+ ${formatCurrency(openSummary.usd, "USD")} · Eq. DOP: ${formatDOP(
                  openSummary.dopEquivTotal
                )}`
              : "Pendientes de aprobación del cliente"}
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Aceptadas</div>
          <div className="kpi-value tabular">
            {formatDOP(acceptedSummary.dop)}
          </div>
          <div className="kpi-note tabular">
            {acceptedSummary.usd > 0
              ? `+ ${formatCurrency(
                  acceptedSummary.usd,
                  "USD"
                )} · Eq. DOP: ${formatDOP(acceptedSummary.dopEquivTotal)}`
              : isAdmin ? "Listas para facturar B02 o E32" : "Aprobadas por el cliente"}
          </div>
        </div>
      </section>

      <div className="filter-bar card">
        <div className="filter-bar-inner">
          <div className="field-group" style={{ flex: 1.4, minWidth: 220 }}>
            <label htmlFor="quotes-search" className="field-label">
              Buscar cotización
            </label>
            <input
              id="quotes-search"
              type="search"
              className="field-input"
              placeholder="Orden SO-..., COT-..., cliente o nota..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="field-group" style={{ minWidth: 165 }}>
            <label htmlFor="quotes-status" className="field-label">
              Estado
            </label>
            <select
              id="quotes-status"
              className="field-input"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">Todos los estados</option>
              {QUOTE_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {QUOTE_STATUS_LABELS[st]}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group" style={{ minWidth: 140 }}>
            <label htmlFor="quotes-currency" className="field-label">
              Moneda
            </label>
            <select
              id="quotes-currency"
              className="field-input"
              value={currencyFilter}
              onChange={(e) => setCurrencyFilter(e.target.value)}
            >
              <option value="">Todas</option>
              <option value="DOP">DOP (RD$)</option>
              <option value="USD">USD (US$)</option>
            </select>
          </div>

          {isAdmin && (
            <div className="field-group" style={{ minWidth: 185 }}>
              <label htmlFor="quotes-vendor" className="field-label">
                Asesor
              </label>
              <select
                id="quotes-vendor"
                className="field-input"
                value={vendorFilter}
                onChange={(e) => setVendorFilter(e.target.value)}
              >
                <option value="">Todos los asesores</option>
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
                setStatusFilter("");
                setCurrencyFilter("");
                setVendorFilter("");
              }}
            >
              Limpiar filtros
            </button>
          )}
        </div>
      </div>

      <section className="card">
        <div className="table-wrap desktop-table-only">
          <table className="data-table data-table-compact">
            <thead>
              <tr>
                <th>Orden #</th>
                <th>Cliente / Viajeros</th>
                <th>Emisión</th>
                <th>{isAdmin ? "Estado / NCF" : "Estado"}</th>
                <th className="num">Base / ITBIS</th>
                <th className="num">Total</th>
                <th className="num">Acción</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="empty-table-cell">
                    {quotes.length === 0
                      ? "Todavía no has creado cotizaciones. Pulsa «+ Nueva cotización» para preparar la primera propuesta de viaje."
                      : "No hay cotizaciones que coincidan con los filtros seleccionados."}
                  </td>
                </tr>
              ) : (
                filtered.map((q) => {
                  const isUsd = q.currency === "USD";
                  return (
                    <tr key={q.id}>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                          <Link
                            href={`/cotizaciones/${q.id}`}
                            className="tabular"
                            style={{ fontWeight: 600, color: "var(--ink-navy)", whiteSpace: "nowrap" }}
                          >
                            {q.orderNumber ?? q.quoteNumber}
                          </Link>
                          <span
                            className={`badge ${isUsd ? "badge-gold" : "badge-info"}`}
                          >
                            {q.currency}
                          </span>
                        </div>
                        <div style={{ fontSize: 11.5, color: "var(--ink-muted)" }} className="tabular">
                          {q.orderNumber ? `${q.quoteNumber} · ` : ""}
                          {q.itemsCount}{" "}
                          {q.itemsCount === 1 ? "partida" : "partidas"}
                        </div>
                      </td>
                      <td>
                        <Link
                          href={`/clientes/${q.client.id}`}
                          style={{ fontWeight: 500, color: "var(--ink-navy)" }}
                        >
                          {q.client.name}
                        </Link>
                        <div style={{ fontSize: 11.5, color: "var(--ink-muted)" }}>
                          {q.travelersSummary ?? `${q.travelersCount} viajeros`}
                          {isAdmin ? ` · ${q.client.assignedToName}` : ""}
                        </div>
                      </td>
                      <td className="tabular" style={{ whiteSpace: "nowrap" }}>
                        <div>{formatDateDO(q.issueDate)}</div>
                        {q.travelDate && (
                          <div style={{ fontSize: 11, color: "var(--ink-muted)" }}>
                            Viaje: {formatDateDO(q.travelDate)}
                          </div>
                        )}
                      </td>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
                          <span
                            className={`badge ${
                              QUOTE_STATUS_BADGE[q.status as QuoteStatus] ??
                              "badge-info"
                            }`}
                          >
                            {QUOTE_STATUS_LABELS[q.status as QuoteStatus] ??
                              q.status}
                          </span>
                          {isAdmin && q.linkedInvoice ? (
                            <span className="badge badge-ok">
                              {q.linkedInvoice.ncfType}
                            </span>
                          ) : isAdmin && q.status === "ACEPTADA" ? (
                            <span className="badge badge-gold">P/ facturar</span>
                          ) : null}
                        </div>
                        {isAdmin && q.linkedInvoice && (
                          <div
                            className="tabular"
                            style={{ fontSize: 11, color: "var(--ink-muted)", marginTop: 2 }}
                          >
                            {q.linkedInvoice.ncf}
                          </div>
                        )}
                      </td>
                      <td className="num tabular">
                        <div>{formatCurrency(q.subtotalTaxable, q.currency)}</div>
                        <div style={{ fontSize: 11, color: "var(--ink-muted)" }}>
                          ITBIS: {formatCurrency(q.itbisAmount, q.currency)}
                        </div>
                        {q.subtotalExempt > 0 && (
                          <div style={{ fontSize: 11, color: "var(--ink-muted)" }}>
                            Ex: {formatCurrency(q.subtotalExempt, q.currency)}
                          </div>
                        )}
                      </td>
                      <td className="num tabular" style={{ fontWeight: 600 }}>
                        <div>{formatCurrency(q.total, q.currency)}</div>
                        {isUsd && q.exchangeRate && (
                          <div
                            style={{
                              fontSize: 11,
                              color: "var(--ink-muted)",
                              fontWeight: 400,
                            }}
                          >
                            ≈ {formatDOP(q.dopEquivalent)} (@ {q.exchangeRate.toFixed(2)})
                          </div>
                        )}
                      </td>
                      <td className="num">
                        <Link
                          href={`/cotizaciones/${q.id}`}
                          className="btn btn-outline btn-sm"
                        >
                          Abrir
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="mobile-cards-only">
          {filtered.length === 0 ? (
            <div className="empty-table-cell">
              {quotes.length === 0
                ? "Todavía no has creado cotizaciones. Pulsa «+ Nueva cotización» para preparar la primera propuesta de viaje."
                : "No hay cotizaciones que coincidan con los filtros seleccionados."}
            </div>
          ) : (
            <div className="mobile-card-list">
              {filtered.map((q) => {
                const isUsd = q.currency === "USD";
                return (
                  <article key={q.id} className="mobile-data-card">
                    <div className="mobile-data-card-head">
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                          <Link
                            href={`/cotizaciones/${q.id}`}
                            className="mobile-data-card-title tabular"
                          >
                            {q.orderNumber ?? q.quoteNumber}
                          </Link>
                          <span
                            className={`badge ${isUsd ? "badge-gold" : "badge-info"}`}
                          >
                            {q.currency}
                          </span>
                        </div>
                        <div className="mobile-data-card-sub tabular">
                          {q.orderNumber ? `${q.quoteNumber} · ` : ""}
                          {q.itemsCount} {q.itemsCount === 1 ? "partida" : "partidas"} ·{" "}
                          {formatDateDO(q.issueDate)}
                        </div>
                      </div>
                      <span
                        className={`badge ${
                          QUOTE_STATUS_BADGE[q.status as QuoteStatus] ?? "badge-info"
                        }`}
                      >
                        {QUOTE_STATUS_LABELS[q.status as QuoteStatus] ?? q.status}
                      </span>
                    </div>

                    <div>
                      <Link
                        href={`/clientes/${q.client.id}`}
                        style={{ fontWeight: 600, color: "var(--ink-navy)", fontSize: 13.5 }}
                      >
                        {q.client.name}
                      </Link>
                      <div className="mobile-data-card-sub">
                        {q.travelersSummary ?? `${q.travelersCount} viajeros`}
                        {isAdmin ? ` · ${q.client.assignedToName}` : ""}
                      </div>
                    </div>

                    <div className="mobile-card-grid">
                      <div className="mobile-card-kv">
                        <div className="mobile-card-k">Base / ITBIS 18%</div>
                        <div className="mobile-card-v tabular">
                          {formatCurrency(q.subtotalTaxable, q.currency)}
                        </div>
                        <div style={{ fontSize: 11, color: "var(--ink-muted)" }} className="tabular">
                          ITBIS: {formatCurrency(q.itbisAmount, q.currency)}
                        </div>
                      </div>
                      <div className="mobile-card-kv">
                        <div className="mobile-card-k">Total ({q.currency})</div>
                        <div className="mobile-card-v tabular" style={{ fontWeight: 700 }}>
                          {formatCurrency(q.total, q.currency)}
                        </div>
                        {isUsd && q.exchangeRate && (
                          <div style={{ fontSize: 11, color: "var(--ink-muted)" }} className="tabular">
                            ≈ {formatDOP(q.dopEquivalent)} (@ {q.exchangeRate.toFixed(2)})
                          </div>
                        )}
                        {isAdmin && q.linkedInvoice && (
                          <div style={{ marginTop: 2 }}>
                            <span className="badge badge-ok">{q.linkedInvoice.ncf}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="mobile-card-actions">
                      <Link
                        href={`/cotizaciones/${q.id}`}
                        className="btn btn-outline btn-sm"
                      >
                        Abrir cotización
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <QuoteFormModal
        open={modalOpen}
        clients={clients}
        defaultClientId={preselectedClientId}
        lastUsdRate={lastUsdRate}
        onClose={() => setModalOpen(false)}
        onCreated={(newId) => {
          setModalOpen(false);
          router.push(`/cotizaciones/${newId}`);
          router.refresh();
        }}
      />
    </div>
  );
}
