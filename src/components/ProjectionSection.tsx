"use client";

import React from "react";
import type { FinancialProjection } from "@/lib/dashboard";
import { formatDOP } from "@/lib/constants";

interface ProjectionSectionProps {
  projection: FinancialProjection;
  compact?: boolean;
}

export function ProjectionSection({
  projection,
  compact = false,
}: ProjectionSectionProps) {
  const maxBar = Math.max(
    1,
    ...projection.series.map((pt) =>
      Math.max(pt.invoicedDop, pt.trendDop ?? 0)
    )
  );

  const closeRatePct = Math.round(projection.historicalCloseRate * 1000) / 10;

  return (
    <section
      className="card"
      style={{ marginBottom: 22 }}
      aria-label="Proyección financiera a futuro"
    >
      <div className="card-header">
        <div>
          <h2 className="card-title">Proyección financiera a futuro (DOP)</h2>
          <div className="projection-subtitle">
            Estimación basada en facturas emitidas y oportunidades activas del
            CRM.
          </div>
        </div>
        <div className="toolbar-actions">
          <span className="badge badge-info">PROYECCIÓN</span>
          {projection.hasDemoData && (
            <span className="badge badge-gold">
              Borrador · Cifras de comprobantes sin envío a DGII
            </span>
          )}
        </div>
      </div>

      <div className="card-body">
        <div className="projection-kpi-strip">
          <div className="projection-kpi-cell">
            <div className="kpi-label">Promedio mensual facturado</div>
            <div className="projection-kpi-val tabular">
              {formatDOP(projection.monthlyAverageDop)}
            </div>
            <div className="projection-kpi-sub tabular">
              {projection.monthsWithInvoices}{" "}
              {projection.monthsWithInvoices === 1
                ? "mes con facturación"
                : "meses con facturación"}
            </div>
          </div>

          <div className="projection-kpi-cell">
            <div className="kpi-label">Proyección 6 meses (ritmo actual)</div>
            <div className="projection-kpi-val tabular">
              {formatDOP(projection.sixMonthPaceDop)}
            </div>
            <div className="projection-kpi-sub tabular">
              Ritmo mensual × 6
            </div>
          </div>

          <div className="projection-kpi-cell">
            <div className="kpi-label">Valor esperado del túnel</div>
            <div className="projection-kpi-val tabular">
              {formatDOP(projection.expectedPipelineDop)}
            </div>
            <div className="projection-kpi-sub tabular">
              Tasa histórica: {closeRatePct}% ({projection.closedCount}/
              {projection.closedCount + projection.lostCount})
            </div>
          </div>

          <div className="projection-kpi-cell is-accent">
            <div className="kpi-label">Proyección combinada próx. mes</div>
            <div className="projection-kpi-val tabular">
              {formatDOP(projection.combinedNextMonthDop)}
            </div>
            <div className="projection-kpi-sub tabular">
              Ritmo mensual + túnel esperado
            </div>
          </div>
        </div>

        <div className={`projection-layout ${compact ? "is-compact" : ""}`}>
          <div className="projection-chart-panel">
            <div className="projection-chart-head">
              <span className="field-label">
                Historial real vs. próximos 6 meses (DOP)
              </span>
              {!projection.hasTrend ? (
                <span className="badge badge-warn">
                  La tendencia necesita al menos 3 meses de historia
                </span>
              ) : (
                <span className="badge badge-ok tabular">
                  Tendencia lineal activa ({projection.monthsWithInvoices} meses)
                </span>
              )}
            </div>

            <div className="projection-chart-shell">
              <div
                className="css-chart-grid projection-chart-grid"
                role="img"
                aria-label="Gráfico de facturación real y proyección a 6 meses en DOP"
              >
                {projection.series.map((pt) => {
                  const heightPct =
                    pt.invoicedDop > 0
                      ? Math.max(8, Math.round((pt.invoicedDop / maxBar) * 100))
                      : 2;
                  const trendBottomPct =
                    pt.trendDop !== null
                      ? Math.min(100, Math.max(2, Math.round((pt.trendDop / maxBar) * 100)))
                      : null;

                  return (
                    <div
                      key={pt.key}
                      className={`css-chart-col ${
                        pt.isProjected ? "is-projected-col" : ""
                      }`}
                      title={`${pt.rangeHint}: ${formatDOP(pt.invoicedDop)}${
                        pt.trendDop !== null
                          ? ` · Tendencia: ${formatDOP(pt.trendDop)}`
                          : ""
                      }`}
                    >
                      <div className="css-chart-val tabular">
                        {pt.invoicedDop > 0
                          ? `${Math.round(pt.invoicedDop / 1000)}k`
                          : "—"}
                      </div>
                      <div className="css-chart-bar-wrap" style={{ position: "relative" }}>
                        <div
                          className={`css-chart-bar ${
                            pt.invoicedDop <= 0
                              ? "is-empty"
                              : pt.isProjected
                                ? "is-projected"
                                : "is-navy"
                          }`}
                          style={{ height: `${heightPct}%` }}
                        />
                        {trendBottomPct !== null && (
                          <span
                            className="projection-trend-dot"
                            style={{ bottom: `${trendBottomPct}%` }}
                            title={`Tendencia: ${formatDOP(pt.trendDop!)}`}
                          />
                        )}
                      </div>
                      <div className="css-chart-label">
                        {pt.label}
                        {pt.isProjected && (
                          <span className="projection-bar-tag">PROY.</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="chart-legend-row">
                <span>
                  <span className="legend-dot dot-navy" /> Mes real facturado
                </span>
                <span>
                  <span className="legend-dot dot-projected" /> PROYECCIÓN (ritmo
                  actual)
                </span>
                {projection.hasTrend && (
                  <span>
                    <span className="legend-dot dot-ok" /> Tendencia lineal
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="projection-formulas-panel">
            <div className="field-label" style={{ marginBottom: 10 }}>
              Fórmulas y sustento de cálculo
            </div>
            <dl className="projection-formula-list">
              <div className="projection-formula-row">
                <dt>Promedio mensual facturado = Σ facturado / meses con facturación</dt>
                <dd className="tabular">
                  {formatDOP(projection.totalInvoicedDop)} /{" "}
                  {projection.monthsWithInvoices} ={" "}
                  <strong>{formatDOP(projection.monthlyAverageDop)}</strong>
                </dd>
              </div>

              <div className="projection-formula-row">
                <dt>Proyección 6 meses a ritmo actual = promedio mensual × 6</dt>
                <dd className="tabular">
                  {formatDOP(projection.monthlyAverageDop)} × 6 ={" "}
                  <strong>{formatDOP(projection.sixMonthPaceDop)}</strong>
                </dd>
              </div>

              <div className="projection-formula-row">
                <dt>Tendencia (mínimos cuadrados)</dt>
                <dd className="tabular">
                  {projection.hasTrend && projection.trendSixMonthDop !== null ? (
                    <>
                      Pendiente: {formatDOP(projection.trendSlopeDop ?? 0)}/mes ·
                      6 meses tendencia:{" "}
                      <strong>{formatDOP(projection.trendSixMonthDop)}</strong>
                    </>
                  ) : (
                    <span>
                      La tendencia necesita al menos 3 meses de historia (actual:{" "}
                      {projection.monthsWithInvoices}).
                    </span>
                  )}
                </dd>
              </div>

              <div className="projection-formula-row">
                <dt>
                  Valor esperado del túnel = valor activo × cerradas / (cerradas +
                  perdidas)
                </dt>
                <dd className="tabular">
                  {formatDOP(projection.activePipelineValueDop)} ×{" "}
                  {projection.closedCount}/(
                  {projection.closedCount}+{projection.lostCount}) ={" "}
                  <strong>{formatDOP(projection.expectedPipelineDop)}</strong>
                </dd>
              </div>

              <div className="projection-formula-row">
                <dt>
                  Proyección combinada próximo mes = ritmo mensual + valor esperado
                  del túnel
                </dt>
                <dd className="tabular">
                  {formatDOP(projection.monthlyAverageDop)} +{" "}
                  {formatDOP(projection.expectedPipelineDop)} ={" "}
                  <strong>{formatDOP(projection.combinedNextMonthDop)}</strong>
                </dd>
              </div>
            </dl>
          </div>
        </div>

        <div className="projection-disclaimer" role="note">
          Estimación basada en el historial registrado. No es una promesa de
          ingresos.
          {projection.hasDemoData
            ? " Cifras de borradores sin envío a la DGII."
            : ""}
        </div>
      </div>
    </section>
  );
}
