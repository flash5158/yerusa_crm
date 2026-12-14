"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type {
  DashboardScopeMetrics,
  DashboardSummary,
  EvolutionPoint,
} from "@/lib/dashboard";
import type { SessionUser } from "@/lib/auth";
import {
  COMPANY_INFO,
  STAGE_LABELS,
  STAGE_SHORT_LABELS,
  type QuoteStatus,
  formatCurrency,
  formatDOP,
  formatDateDO,
  formatDateTimeDO,
} from "@/lib/constants";
import { ACTIVITY_ACTION_BADGE, ACTIVITY_ACTION_LABELS } from "@/lib/activity";
import { QUOTE_STATUS_LABELS } from "@/lib/quotes";
import { ProjectionSection } from "./ProjectionSection";

interface DashboardViewProps {
  user: SessionUser;
  summary: DashboardSummary;
}

function ScopeDashboardContent({
  scope,
  isTeamView,
  isAdmin,
}: {
  scope: DashboardScopeMetrics;
  isTeamView: boolean;
  isAdmin: boolean;
}) {
  const router = useRouter();
  const [periodMode, setPeriodMode] = useState<"weekly" | "monthly">("weekly");
  const [chartMetric, setChartMetric] = useState<"invoiced" | "volume">(
    isAdmin ? "invoiced" : "volume"
  );
  const [doneFollowUpIds, setDoneFollowUpIds] = useState<string[]>([]);
  const [busyFollowUpId, setBusyFollowUpId] = useState<string | null>(null);

  const visiblePendingFollowUps = useMemo(
    () => scope.pendingFollowUps.filter((f) => !doneFollowUpIds.includes(f.id)),
    [scope.pendingFollowUps, doneFollowUpIds]
  );

  async function handleQuickCompleteFollowUp(clientId: string, followUpId: string) {
    setBusyFollowUpId(followUpId);
    try {
      const res = await fetch(`/api/clients/${clientId}/followups/${followUpId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ done: true }),
      });
      if (res.ok) {
        setDoneFollowUpIds((prev) =>
          prev.includes(followUpId) ? prev : [...prev, followUpId]
        );
        router.refresh();
      }
    } finally {
      setBusyFollowUpId(null);
    }
  }

  const evolutionPoints: EvolutionPoint[] = useMemo(
    () =>
      periodMode === "weekly" ? scope.weeklyEvolution : scope.monthlyEvolution,
    [periodMode, scope.weeklyEvolution, scope.monthlyEvolution]
  );

  const maxStageCount = Math.max(
    1,
    ...scope.stageMetrics.map((m) => m.count)
  );

  const maxInvoiced = Math.max(
    1,
    ...evolutionPoints.map((p) => p.invoicedDop)
  );
  const maxVolume = Math.max(
    1,
    ...evolutionPoints.map((p) => Math.max(p.newClients, p.closedClients, p.quotesCount))
  );

  return (
    <>
      <section className="kpi-grid" aria-label="Indicadores principales">
        <div className="kpi-card">
          <div className="kpi-label">
            {isTeamView ? "Cartera total del equipo" : "Mi cartera comercial"}
          </div>
          <div className="kpi-value tabular">{scope.totalClients}</div>
          <div className="kpi-note">
            {scope.activePipelineCount} en túnel activo · {scope.contractsCount}{" "}
            en propuesta enviada
          </div>
        </div>

        <div className="kpi-card accent-gold">
          <div className="kpi-label">Valor del túnel activo</div>
          <div className="kpi-value tabular">
            {formatDOP(scope.pipelineValue)}
          </div>
          <div className="kpi-note">
            Cerrado: {formatDOP(scope.closedValue)} ({scope.closedCount}{" "}
            {scope.closedCount === 1 ? "cierre" : "cierres"} ·{" "}
            {scope.conversionRates.overallWinPct}%)
          </div>
        </div>

        {isAdmin && (
          <div className="kpi-card">
            <div className="kpi-label">Ingresos facturados del mes</div>
            <div className="kpi-value tabular">
              {formatDOP(scope.monthlySales)}
            </div>
            <div className="kpi-note">
              {scope.monthlyInvoiceCount}{" "}
              {scope.monthlyInvoiceCount === 1 ? "comprobante" : "comprobantes"}{" "}
              este mes · Acumulado {formatDOP(scope.totalInvoiced)}
            </div>
          </div>
        )}

        <div className="kpi-card accent-gold">
          <div className="kpi-label">Cotizaciones y seguimientos</div>
          <div className="kpi-value tabular">
            {scope.quotesAcceptedCount} / {scope.quotesSentCount + scope.quotesAcceptedCount}
          </div>
          <div className="kpi-note">
            Aceptadas / enviadas · {scope.pendingFollowUpsCount}{" "}
            {scope.pendingFollowUpsCount === 1
              ? "seguimiento pendiente"
              : "seguimientos pendientes"}
          </div>
        </div>
      </section>

      {/* Embudo comercial + Evolución semanal/mensual */}
      <div className="dashboard-grid">
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Embudo comercial y conversión</h2>
            </div>
            <span className="badge badge-info">
              Cierre global: {scope.conversionRates.overallWinPct}%
            </span>
          </div>
          <div className="card-body">
            <div className="funnel-list">
              {scope.stageMetrics.map((item) => {
                const widthPct = Math.max(
                  item.count > 0 ? 8 : 0,
                  Math.round((item.count / maxStageCount) * 100)
                );
                const fillClass =
                  item.stage === "CERRADO"
                    ? "stage-cerrado"
                    : item.stage === "CONTRATO_ENVIADO"
                      ? "stage-contrato"
                      : item.stage === "PERDIDO"
                        ? "stage-perdido"
                        : "";
                return (
                  <Link
                    key={item.stage}
                    href={`/clientes?stage=${item.stage}`}
                    className="funnel-row funnel-row-link"
                    title={`Ver clientes en etapa ${STAGE_LABELS[item.stage]}`}
                  >
                    <div className="funnel-meta">
                      <span className="funnel-name">
                        {STAGE_LABELS[item.stage]}
                      </span>
                      <span className="funnel-stats tabular">
                        {item.count} {item.count === 1 ? "cliente" : "clientes"}{" "}
                        · {formatDOP(item.value)}
                      </span>
                    </div>
                    <div className="funnel-track">
                      <div
                        className={`funnel-fill ${fillClass}`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </Link>
                );
              })}
            </div>

            <div className="conversion-strip" aria-label="Tasas de conversión por etapa">
              <div className="conversion-pill">
                <span className="conversion-label">Nuevo contacto → En negociación</span>
                <strong className="conversion-pct tabular">
                  {scope.conversionRates.toDentroPct}%
                </strong>
              </div>
              <div className="conversion-pill">
                <span className="conversion-label">En negociación → Propuesta enviada</span>
                <strong className="conversion-pct tabular">
                  {scope.conversionRates.toContratoPct}%
                </strong>
              </div>
              <div className="conversion-pill">
                <span className="conversion-label">Propuesta enviada → Venta cerrada</span>
                <strong className="conversion-pct tabular">
                  {scope.conversionRates.toCerradoPct}%
                </strong>
              </div>
            </div>
          </div>
        </section>

        <section className="card">
          <div className="card-header" style={{ flexWrap: "wrap" }}>
            <div>
              <h2 className="card-title">
                {periodMode === "weekly"
                  ? "Evolución últimas 12 semanas"
                  : "Evolución últimos 6 meses"}
              </h2>
            </div>
            <div className="toolbar-actions">
              <div className="segmented-control" role="tablist" aria-label="Período">
                <button
                  type="button"
                  role="tab"
                  aria-selected={periodMode === "weekly"}
                  className={`segmented-btn ${periodMode === "weekly" ? "active" : ""}`}
                  onClick={() => setPeriodMode("weekly")}
                >
                  12 semanas
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={periodMode === "monthly"}
                  className={`segmented-btn ${periodMode === "monthly" ? "active" : ""}`}
                  onClick={() => setPeriodMode("monthly")}
                >
                  Mensual
                </button>
              </div>
              <div className="segmented-control" role="tablist" aria-label="Métrica del gráfico">
                {isAdmin && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={chartMetric === "invoiced"}
                    className={`segmented-btn ${chartMetric === "invoiced" ? "active" : ""}`}
                    onClick={() => setChartMetric("invoiced")}
                  >
                    DOP
                  </button>
                )}
                <button
                  type="button"
                  role="tab"
                  aria-selected={chartMetric === "volume"}
                  className={`segmented-btn ${chartMetric === "volume" ? "active" : ""}`}
                  onClick={() => setChartMetric("volume")}
                >
                  Actividad
                </button>
              </div>
            </div>
          </div>

          <div className="card-body">
            {chartMetric === "invoiced" ? (
              <div>
                <div className="css-chart-grid" role="img" aria-label="Gráfico de evolución de ingresos facturados en DOP">
                  {evolutionPoints.map((pt) => {
                    const heightPct =
                      pt.invoicedDop > 0
                        ? Math.max(8, Math.round((pt.invoicedDop / maxInvoiced) * 100))
                        : 2;
                    return (
                      <div
                        key={pt.key}
                        className="css-chart-col"
                        title={`${pt.rangeHint}: ${formatDOP(pt.invoicedDop)} · ${pt.closedClients} cierres`}
                      >
                        <div className="css-chart-val tabular">
                          {pt.invoicedDop > 0
                            ? `${Math.round(pt.invoicedDop / 1000)}k`
                            : "—"}
                        </div>
                        <div className="css-chart-bar-wrap">
                          <div
                            className={`css-chart-bar ${
                              pt.invoicedDop > 0 ? "is-gold" : "is-empty"
                            }`}
                            style={{ height: `${heightPct}%` }}
                          />
                        </div>
                        <div className="css-chart-label">
                          {pt.label.replace(/-/g, " ")}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="chart-legend-row">
                  <span>
                    <span className="legend-dot dot-gold" /> Facturación neta DOP
                    (sin anuladas)
                  </span>
                  <span className="tabular" style={{ color: "var(--ink-navy)", fontWeight: 600 }}>
                    Total período:{" "}
                    {formatDOP(
                      evolutionPoints.reduce((s, p) => s + p.invoicedDop, 0)
                    )}
                  </span>
                </div>
              </div>
            ) : (
              <div>
                <div className="css-chart-grid" role="img" aria-label="Gráfico de oportunidades, cotizaciones y cierres">
                  {evolutionPoints.map((pt) => {
                    const newH =
                      pt.newClients > 0
                        ? Math.max(10, Math.round((pt.newClients / maxVolume) * 100))
                        : 2;
                    const quoteH =
                      pt.quotesCount > 0
                        ? Math.max(10, Math.round((pt.quotesCount / maxVolume) * 100))
                        : 2;
                    const closedH =
                      pt.closedClients > 0
                        ? Math.max(10, Math.round((pt.closedClients / maxVolume) * 100))
                        : 2;
                    return (
                      <div
                        key={pt.key}
                        className="css-chart-col"
                        title={`${pt.rangeHint}: ${pt.newClients} nuevos, ${pt.quotesCount} cotizaciones, ${pt.closedClients} cierres`}
                      >
                        <div className="css-chart-val tabular">
                          {pt.newClients + pt.quotesCount + pt.closedClients > 0
                            ? `${pt.newClients}/${pt.quotesCount}/${pt.closedClients}`
                            : "—"}
                        </div>
                        <div className="css-chart-bar-cluster">
                          <div
                            className={`css-chart-bar ${
                              pt.newClients > 0 ? "is-navy" : "is-empty"
                            }`}
                            style={{ height: `${newH}%` }}
                          />
                          <div
                            className={`css-chart-bar ${
                              pt.quotesCount > 0 ? "is-gold" : "is-empty"
                            }`}
                            style={{ height: `${quoteH}%` }}
                          />
                          <div
                            className={`css-chart-bar ${
                              pt.closedClients > 0 ? "is-ok" : "is-empty"
                            }`}
                            style={{ height: `${closedH}%` }}
                          />
                        </div>
                        <div className="css-chart-label">
                          {pt.label.replace(/-/g, " ")}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="chart-legend-row">
                  <span>
                    <span className="legend-dot dot-navy" /> Nuevos clientes
                  </span>
                  <span>
                    <span className="legend-dot dot-gold" /> Cotizaciones
                  </span>
                  <span>
                    <span className="legend-dot dot-ok" /> Cierres
                  </span>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Seguimientos pendientes + Próximos vencimientos */}
      <div className="dashboard-grid">
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Seguimientos pendientes</h2>
            <span className="badge badge-gold">
              {visiblePendingFollowUps.length} próximos
            </span>
          </div>
          <div className="card-body">
            {visiblePendingFollowUps.length === 0 ? (
              <p className="empty-inline-note">
                Estás al día: no tienes seguimientos pendientes en tu agenda.
                Agenda el próximo contacto desde la ficha de cada cliente.
              </p>
            ) : (
              <div className="list-stack">
                {visiblePendingFollowUps.map((f) => (
                  <div key={f.id} className="list-item">
                    <div className="list-item-head">
                      <Link
                        href={`/clientes/${f.clientId}`}
                        className="list-item-title"
                        style={{
                          textDecoration: "underline",
                          textDecorationColor: "var(--gold-light)",
                          textUnderlineOffset: "3px",
                        }}
                      >
                        {f.clientName}
                      </Link>
                      <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                        <span
                          className={`badge ${
                            f.isOverdue ? "badge-danger" : "badge-info"
                          }`}
                        >
                          {f.isOverdue ? "Atrasado · " : ""}
                          {formatDateDO(f.dueDate)}
                        </span>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          style={{ padding: "3px 9px", fontSize: 11.5 }}
                          disabled={busyFollowUpId === f.id}
                          onClick={() =>
                            handleQuickCompleteFollowUp(f.clientId, f.id)
                          }
                          title="Marcar seguimiento como hecho"
                        >
                          {busyFollowUpId === f.id ? "..." : "✓ Hecho"}
                        </button>
                      </div>
                    </div>
                    <p className="list-item-note">{f.note}</p>
                    <div className="list-item-meta">
                      Etapa:{" "}
                      {STAGE_SHORT_LABELS[f.clientStage as keyof typeof STAGE_SHORT_LABELS] ??
                        f.clientStage}{" "}
                      · Responsable: {f.assignedName}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Próximos vencimientos de cotizaciones</h2>
            <span className="badge badge-info">
              {scope.expiringQuotes.length} por vencer
            </span>
          </div>
          <div className="card-body">
            {scope.expiringQuotes.length === 0 ? (
              <p className="empty-inline-note">
                No hay cotizaciones abiertas con fecha límite dentro de los
                próximos 14 días.
              </p>
            ) : (
              <div className="list-stack">
                {scope.expiringQuotes.map((q) => (
                  <div key={q.id} className="list-item">
                    <div className="list-item-head">
                      <Link
                        href={`/cotizaciones/${q.id}`}
                        className="list-item-title"
                        style={{
                          textDecoration: "underline",
                          textDecorationColor: "var(--gold-light)",
                          textUnderlineOffset: "3px",
                        }}
                      >
                        {q.quoteNumber} · {q.clientName}
                      </Link>
                      <span
                        className={`badge ${
                          q.daysLeft < 0
                            ? "badge-danger"
                            : q.daysLeft <= 3
                              ? "badge-warn"
                              : "badge-gold"
                        }`}
                      >
                        {q.daysLeft < 0
                          ? `Venció hace ${Math.abs(q.daysLeft)} d`
                          : q.daysLeft === 0
                            ? "Vence hoy"
                            : `En ${q.daysLeft} d · ${formatDateDO(q.validUntil)}`}
                      </span>
                    </div>
                    <div className="list-item-meta tabular">
                      Estado:{" "}
                      {QUOTE_STATUS_LABELS[q.status as QuoteStatus] ?? q.status}{" "}
                      · Monto:{" "}
                      {formatCurrency(q.total, q.currency)}
                      {q.currency === "USD" && q.exchangeRate
                        ? ` (≈ ${formatDOP(q.dopEquivalent)})`
                        : ""}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </>
  );
}

export function DashboardView({ user, summary }: DashboardViewProps) {
  const isAdmin = user.role === "ADMIN" && summary.team !== null;
  const [activeTab, setActiveTab] = useState<"personal" | "team">(
    isAdmin ? "team" : "personal"
  );

  const currentScope: DashboardScopeMetrics =
    isAdmin && activeTab === "team" && summary.team
      ? summary.team
      : summary.personal;

  const isTeamView = isAdmin && activeTab === "team";

  const visibleRecentActivity = useMemo(
    () =>
      user.role === "ADMIN"
        ? currentScope.recentActivity
        : currentScope.recentActivity.filter(
            (act) =>
              act.entityType !== "INVOICE" &&
              act.entityType !== "CREDIT_NOTE" &&
              act.entityType !== "SEQUENCE"
          ),
    [currentScope.recentActivity, user.role]
  );

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-eyebrow">
            Panel ejecutivo ·{" "}
            {isTeamView
              ? "Equipo completo de ventas"
              : `Progreso personal de ${user.name}`}
          </div>
          <h1 className="page-title">Resumen ejecutivo</h1>
          <p className="page-subtitle">
            {user.role === "ADMIN"
              ? `Cartera activa, avance del túnel de ventas, evolución semanal y facturación en DOP de ${COMPANY_INFO.name}.`
              : `Cartera activa, avance del túnel de ventas y evolución semanal de ${COMPANY_INFO.name}.`}
          </p>
        </div>

        <div className="toolbar-actions">
          {isAdmin && (
            <div
              className="segmented-control"
              role="tablist"
              aria-label="Alcance del panel"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "personal"}
                className={`segmented-btn ${activeTab === "personal" ? "active" : ""}`}
                onClick={() => setActiveTab("personal")}
              >
                Mi progreso
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "team"}
                className={`segmented-btn ${activeTab === "team" ? "active" : ""}`}
                onClick={() => setActiveTab("team")}
              >
                Equipo
              </button>
            </div>
          )}
          <Link href="/clientes?new=1" className="btn btn-outline btn-sm">
            + Nuevo cliente
          </Link>
          <Link href="/cotizaciones?new=1" className="btn btn-primary btn-sm">
            + Nueva cotización
          </Link>
          <Link href="/reportes" className="btn btn-outline btn-sm">
            Reportes y PDF
          </Link>
        </div>
      </div>

      {summary.role === "ADMIN" && summary.sequenceAlerts.length > 0 && (
        <div className="alert-banner" role="status">
          <div>
            <strong>Alerta operativa de secuencias NCF:</strong>{" "}
            {summary.sequenceAlerts
              .map(
                (a) =>
                  `${a.ncfType} (${
                    a.isExpired
                      ? "vencida"
                      : `${a.remaining} restantes de ${a.totalRange}`
                  })`
              )
              .join(" · ")}
          </div>
          <Link href="/facturacion/secuencias" className="badge badge-warn">
            Revisar secuencias
          </Link>
        </div>
      )}

      <ScopeDashboardContent scope={currentScope} isTeamView={isTeamView} isAdmin={user.role === "ADMIN"} />

      {/* Proyección y Ranking por vendedor: SOLO para ADMIN en pestaña Equipo */}
      {isTeamView && summary.team && (
        <>
          <ProjectionSection projection={summary.team.projection} />

          <section className="card" style={{ marginBottom: 20 }}>
            <div className="card-header">
              <div>
                <h2 className="card-title">Ranking de vendedores</h2>
              </div>
              <span className="badge badge-gold">
                Ordenado por facturación DOP y cierres
              </span>
            </div>
            <div className="table-wrap desktop-table-only">
              <table className="data-table data-table-compact">
                <thead>
                  <tr>
                    <th style={{ width: 64 }}>Pos.</th>
                    <th>Asesor comercial</th>
                    <th className="num">Cartera activa</th>
                    <th className="num">Propuestas</th>
                    <th className="num">Cierres</th>
                    <th className="num">Tasa cierre</th>
                    <th className="num">Valor en túnel</th>
                    <th className="num">Ingresos DOP</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.team.ranking.map((row) => (
                    <tr key={row.vendorId}>
                      <td>
                        <span
                          className={`rank-medal ${
                            row.rank === 1 ? "rank-top" : ""
                          } tabular`}
                        >
                          #{row.rank}
                        </span>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600, color: "var(--ink-navy)" }}>
                          {row.vendorName}
                          {!row.active && (
                            <span
                              className="badge badge-danger"
                              style={{ marginLeft: 8 }}
                            >
                              Inactivo
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                          {row.vendorEmail} ·{" "}
                          {row.role === "ADMIN" ? "Administrador" : "Vendedor"}
                        </div>
                      </td>
                      <td className="num tabular">{row.activeClients}</td>
                      <td className="num tabular">{row.contractsSent}</td>
                      <td className="num tabular" style={{ fontWeight: 600 }}>
                        {row.closures}
                      </td>
                      <td className="num tabular">
                        {row.conversionRates.overallWinPct}%
                      </td>
                      <td className="num tabular">
                        {formatDOP(row.pipelineValue)}
                      </td>
                      <td
                        className="num tabular"
                        style={{ fontWeight: 700, color: "var(--ink-navy)" }}
                      >
                        {formatDOP(row.invoicedTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mobile-cards-only">
              <div className="mobile-card-list">
                {summary.team.ranking.map((row) => (
                  <article key={row.vendorId} className="mobile-data-card">
                    <div className="mobile-data-card-head">
                      <div>
                        <div className="mobile-data-card-title">
                          {row.vendorName}
                          {!row.active && (
                            <span className="badge badge-danger" style={{ marginLeft: 8 }}>
                              Inactivo
                            </span>
                          )}
                        </div>
                        <div className="mobile-data-card-sub">
                          {row.role === "ADMIN" ? "Administrador" : "Vendedor"} ·{" "}
                          {row.vendorEmail}
                        </div>
                      </div>
                      <span
                        className={`rank-medal ${
                          row.rank === 1 ? "rank-top" : ""
                        } tabular`}
                      >
                        #{row.rank}
                      </span>
                    </div>
                    <div className="mobile-card-grid">
                      <div className="mobile-card-kv">
                        <div className="mobile-card-k">Ingresos DOP</div>
                        <div className="mobile-card-v tabular" style={{ fontWeight: 700 }}>
                          {formatDOP(row.invoicedTotal)}
                        </div>
                      </div>
                      <div className="mobile-card-kv">
                        <div className="mobile-card-k">Valor en túnel</div>
                        <div className="mobile-card-v tabular">
                          {formatDOP(row.pipelineValue)}
                        </div>
                      </div>
                      <div className="mobile-card-kv">
                        <div className="mobile-card-k">Cartera / Propuestas</div>
                        <div className="mobile-card-v tabular">
                          {row.activeClients} activos · {row.contractsSent} prop.
                        </div>
                      </div>
                      <div className="mobile-card-kv">
                        <div className="mobile-card-k">Cierres</div>
                        <div className="mobile-card-v tabular">
                          {row.closures} ({row.conversionRates.overallWinPct}%)
                        </div>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>

          <section className="card" style={{ marginBottom: 20 }}>
            <div className="card-header">
              <div>
                <h2 className="card-title">
                  Desglose por vendedor: etapas, cotizaciones y conversión
                </h2>
              </div>
              <span className="badge badge-info">Solo Administrador</span>
            </div>
            <div className="table-wrap desktop-table-only">
              <table className="data-table data-table-compact">
                <thead>
                  <tr>
                    <th>Asesor</th>
                    <th className="num">Nuevo</th>
                    <th className="num">Negoc.</th>
                    <th className="num">Propuesta</th>
                    <th className="num">Cerrada</th>
                    <th className="num">Descart.</th>
                    <th className="num">Cotiz. Env / Acep</th>
                    <th className="num">Conv. Negoc.</th>
                    <th className="num">Conv. Cierre</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.team.vendorMetrics.map((row) => (
                    <tr key={row.vendorId}>
                      <td style={{ fontWeight: 600, color: "var(--ink-navy)" }}>
                        {row.vendorName}
                      </td>
                      <td className="num tabular">{row.stageCounts.SOSPECHOSO}</td>
                      <td className="num tabular">{row.stageCounts.DENTRO}</td>
                      <td className="num tabular">
                        {row.stageCounts.CONTRATO_ENVIADO}
                      </td>
                      <td
                        className="num tabular"
                        style={{ fontWeight: 600, color: "var(--status-ok-fg)" }}
                      >
                        {row.stageCounts.CERRADO}
                      </td>
                      <td
                        className="num tabular"
                        style={{ color: "var(--ink-muted)" }}
                      >
                        {row.stageCounts.PERDIDO}
                      </td>
                      <td className="num tabular">
                        {row.quotesSent} / {row.quotesAccepted}
                      </td>
                      <td className="num tabular">
                        {row.conversionRates.toDentroPct}%
                      </td>
                      <td className="num tabular" style={{ fontWeight: 600 }}>
                        {row.conversionRates.overallWinPct}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mobile-cards-only">
              <div className="mobile-card-list">
                {summary.team.vendorMetrics.map((row) => (
                  <article key={row.vendorId} className="mobile-data-card">
                    <div className="mobile-data-card-head">
                      <div className="mobile-data-card-title">{row.vendorName}</div>
                      <span className="badge badge-ok tabular">
                        Cierre: {row.conversionRates.overallWinPct}%
                      </span>
                    </div>
                    <div className="mobile-card-grid">
                      <div className="mobile-card-kv">
                        <div className="mobile-card-k">Etapas activas</div>
                        <div className="mobile-card-v tabular">
                          Nuevo {row.stageCounts.SOSPECHOSO} · Negoc. {row.stageCounts.DENTRO} · Prop. {row.stageCounts.CONTRATO_ENVIADO}
                        </div>
                      </div>
                      <div className="mobile-card-kv">
                        <div className="mobile-card-k">Venta cerrada / Descartado</div>
                        <div className="mobile-card-v tabular">
                          {row.stageCounts.CERRADO} cerr. · {row.stageCounts.PERDIDO} perd.
                        </div>
                      </div>
                      <div className="mobile-card-kv">
                        <div className="mobile-card-k">Cotiz. Env / Acep</div>
                        <div className="mobile-card-v tabular">
                          {row.quotesSent} / {row.quotesAccepted}
                        </div>
                      </div>
                      <div className="mobile-card-kv">
                        <div className="mobile-card-k">Conv. a Negoc.</div>
                        <div className="mobile-card-v tabular">
                          {row.conversionRates.toDentroPct}%
                        </div>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>
        </>
      )}

      {/* Actividad reciente + Comprobantes recientes */}
      <div className="dashboard-grid">
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">
              {isTeamView
                ? "Actividad reciente del equipo"
                : "Mi actividad reciente"}
            </h2>
            <Link href="/actividad" className="btn btn-outline btn-sm">
              Ver bitácora completa
            </Link>
          </div>
          <div className="card-body">
            {visibleRecentActivity.length === 0 ? (
              <p className="empty-inline-note">
                Todavía no hay movimientos registrados bajo este alcance.
              </p>
            ) : (
              <div className="list-stack">
                {visibleRecentActivity.slice(0, 8).map((act) => (
                  <div key={act.id} className="list-item">
                    <div className="list-item-head">
                      <span
                        className={`badge ${
                          ACTIVITY_ACTION_BADGE[act.action] ?? "badge-info"
                        }`}
                      >
                        {ACTIVITY_ACTION_LABELS[act.action] ?? act.action}
                      </span>
                      <span
                        className="tabular"
                        style={{ fontSize: 12, color: "var(--ink-muted)" }}
                      >
                        {formatDateTimeDO(act.createdAt)}
                      </span>
                    </div>
                    <p className="list-item-note">{act.detail}</p>
                    <div className="list-item-meta">
                      Por {act.actorName}
                      {act.clientId && act.clientName && (
                        <>
                          {" · "}
                          <Link
                            href={`/clientes/${act.clientId}`}
                            style={{
                              textDecoration: "underline",
                              textDecorationColor: "var(--gold-light)",
                            }}
                          >
                            {act.clientName}
                          </Link>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {isAdmin && (
          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Comprobantes recientes (DEMO)</h2>
              <Link href="/facturacion" className="btn btn-outline btn-sm">
                Ir a Facturación
              </Link>
            </div>
          <div className="table-wrap desktop-table-only">
            <table className="data-table data-table-compact">
              <thead>
                <tr>
                  <th>Factura / NCF</th>
                  <th>Cliente</th>
                  <th>Estado</th>
                  <th className="num">Total (DOP)</th>
                </tr>
              </thead>
              <tbody>
                {currentScope.recentInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="empty-table-cell">
                      Aún no se han emitido comprobantes en este alcance.
                    </td>
                  </tr>
                ) : (
                  currentScope.recentInvoices.map((inv) => {
                    const statusLabel =
                      inv.status === "SIMULADO_ENVIADO"
                        ? "Simulado"
                        : inv.status === "EMITIDA_LOCAL"
                          ? "Emitida"
                          : inv.status === "ANULADA"
                            ? "Anulada"
                            : "Borrador";
                    return (
                      <tr key={inv.id}>
                        <td>
                          <Link
                            href={`/facturacion/${inv.id}`}
                            style={{
                              fontWeight: 600,
                              textDecoration: "underline",
                              textDecorationColor: "var(--gold-light)",
                              textUnderlineOffset: "3px",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {inv.invoiceNumber}
                          </Link>
                          <div className="tabular" style={{ fontSize: 11, color: "var(--ink-muted)" }}>
                            {inv.ncf}
                          </div>
                          <div style={{ fontSize: 10.5, color: "var(--ink-muted)" }}>
                            {inv.ncfType}
                            {inv.isRfce ? " · RFCE" : ""}
                          </div>
                        </td>
                        <td style={{ maxWidth: 115 }}>
                          <div className="line-clamp-1">{inv.buyerName}</div>
                          <div style={{ fontSize: 11, color: "var(--ink-muted)" }}>
                            {formatDateDO(inv.issueDate)}
                          </div>
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              inv.status === "SIMULADO_ENVIADO"
                                ? "badge-gold"
                                : inv.status === "EMITIDA_LOCAL"
                                  ? "badge-ok"
                                  : inv.status === "ANULADA"
                                    ? "badge-danger"
                                    : "badge-warn"
                            }`}
                          >
                            {statusLabel}
                          </span>
                        </td>
                        <td className="num tabular" style={{ fontWeight: 600 }}>
                          {formatDOP(inv.total)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="mobile-cards-only">
            {currentScope.recentInvoices.length === 0 ? (
              <div className="empty-table-cell">
                Aún no se han emitido comprobantes en este alcance.
              </div>
            ) : (
              <div className="mobile-card-list">
                {currentScope.recentInvoices.map((inv) => {
                  const statusLabel =
                    inv.status === "SIMULADO_ENVIADO"
                      ? "Simulado"
                      : inv.status === "EMITIDA_LOCAL"
                        ? "Emitida"
                        : inv.status === "ANULADA"
                          ? "Anulada"
                          : "Borrador";
                  return (
                    <article key={inv.id} className="mobile-data-card">
                      <div className="mobile-data-card-head">
                        <div>
                          <Link
                            href={`/facturacion/${inv.id}`}
                            className="mobile-data-card-title tabular"
                          >
                            {inv.invoiceNumber}
                          </Link>
                          <div className="mobile-data-card-sub tabular">
                            {inv.ncf} · {inv.ncfType}
                          </div>
                        </div>
                        <span
                          className={`badge ${
                            inv.status === "SIMULADO_ENVIADO"
                              ? "badge-gold"
                              : inv.status === "EMITIDA_LOCAL"
                                ? "badge-ok"
                                : inv.status === "ANULADA"
                                  ? "badge-danger"
                                  : "badge-warn"
                          }`}
                        >
                          {statusLabel}
                        </span>
                      </div>
                      <div className="mobile-card-grid">
                        <div className="mobile-card-kv">
                          <div className="mobile-card-k">Cliente</div>
                          <div className="mobile-card-v">{inv.buyerName}</div>
                        </div>
                        <div className="mobile-card-kv">
                          <div className="mobile-card-k">Total DOP</div>
                          <div className="mobile-card-v tabular" style={{ fontWeight: 700 }}>
                            {formatDOP(inv.total)}
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
          </section>
        )}
      </div>
    </div>
  );
}
