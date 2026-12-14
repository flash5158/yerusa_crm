"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { formatDateTimeDO, normalizeSearchText } from "@/lib/constants";
import { ACTIVITY_ACTION_BADGE, ACTIVITY_ACTION_LABELS } from "@/lib/activity";

export interface ActivityLogRow {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string | null;
  clientId: string | null;
  clientName: string | null;
  detail: string;
  createdAt: string;
}

interface ActivityLogViewProps {
  initialActivities: ActivityLogRow[];
  actors: Array<{ id: string; name: string }>;
  isAdmin: boolean;
}

const ENTITY_OPTIONS = [
  { value: "", label: "Todas las áreas" },
  { value: "CLIENT", label: "Clientes y etapas" },
  { value: "FOLLOWUP", label: "Seguimientos" },
  { value: "QUOTE", label: "Cotizaciones" },
  { value: "INVOICE", label: "Facturación e-CF" },
  { value: "CREDIT_NOTE", label: "Notas de crédito" },
  { value: "DOCUMENT", label: "Documentos" },
  { value: "USER", label: "Usuarios y roles" },
  { value: "SEQUENCE", label: "Secuencias NCF" },
];

export function ActivityLogView({
  initialActivities,
  actors,
  isAdmin,
}: ActivityLogViewProps) {
  const [search, setSearch] = useState("");
  const [actorFilter, setActorFilter] = useState("");
  const [entityFilter, setEntityFilter] = useState("");

  const visibleEntityOptions = useMemo(
    () =>
      isAdmin
        ? ENTITY_OPTIONS
        : ENTITY_OPTIONS.filter(
            (opt) =>
              opt.value !== "INVOICE" &&
              opt.value !== "CREDIT_NOTE" &&
              opt.value !== "SEQUENCE"
          ),
    [isAdmin]
  );

  const hasActiveFilters = Boolean(search.trim() || actorFilter || entityFilter);

  const filtered = useMemo(() => {
    const q = normalizeSearchText(search);
    return initialActivities.filter((item) => {
      if (
        !isAdmin &&
        (item.entityType === "INVOICE" ||
          item.entityType === "CREDIT_NOTE" ||
          item.entityType === "SEQUENCE")
      )
        return false;
      if (isAdmin && actorFilter && item.actorId !== actorFilter) return false;
      if (entityFilter && item.entityType !== entityFilter) return false;
      if (!q) return true;
      const haystack = normalizeSearchText(
        [
          item.detail,
          item.actorName,
          item.clientName ?? "",
          ACTIVITY_ACTION_LABELS[item.action] ?? item.action,
        ].join(" ")
      );
      return haystack.includes(q);
    });
  }, [initialActivities, search, actorFilter, entityFilter, isAdmin]);

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-eyebrow">
            Auditoría del sistema · {isAdmin ? "Todo el equipo" : "Mi actividad"}
          </div>
          <h1 className="page-title">Registro de actividad</h1>
          <p className="page-subtitle">
            {isAdmin
              ? "Bitácora cronológica de cambios de etapa, seguimientos, cotizaciones, comprobantes fiscales y gestión de cuentas."
              : "Historial completo de tus acciones registradas en clientes, seguimientos y cotizaciones."}
          </p>
        </div>

        <div className="toolbar-actions">
          <Link href="/" className="btn btn-outline">
            Volver al resumen
          </Link>
        </div>
      </div>

      <div className="filter-bar card">
        <div className="filter-bar-inner">
          <div className="field-group" style={{ flex: 1.5, minWidth: 220 }}>
            <label htmlFor="act-search" className="field-label">
              Buscar en bitácora
            </label>
            <input
              id="act-search"
              type="search"
              className="field-input"
              placeholder={isAdmin ? "Cliente, detalle, número de cotización o NCF..." : "Cliente, detalle o número de cotización..."}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {isAdmin && (
            <div className="field-group" style={{ minWidth: 210 }}>
              <label htmlFor="act-actor" className="field-label">
                Usuario / Asesor
              </label>
              <select
                id="act-actor"
                className="field-input"
                value={actorFilter}
                onChange={(e) => setActorFilter(e.target.value)}
              >
                <option value="">Todo el equipo</option>
                {actors.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="field-group" style={{ minWidth: 190 }}>
            <label htmlFor="act-entity" className="field-label">
              Módulo
            </label>
            <select
              id="act-entity"
              className="field-input"
              value={entityFilter}
              onChange={(e) => setEntityFilter(e.target.value)}
            >
              {visibleEntityOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              style={{ alignSelf: "flex-end" }}
              onClick={() => {
                setSearch("");
                setActorFilter("");
                setEntityFilter("");
              }}
            >
              Limpiar filtros
            </button>
          )}

          <div className="filter-summary">
            <span className="tabular">
              {filtered.length}{" "}
              {filtered.length === 1 ? "evento" : "eventos"}
            </span>
          </div>
        </div>
      </div>

      <section className="card">
        <div className="table-wrap desktop-table-only">
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: 175 }}>Fecha y hora</th>
                <th>Responsable</th>
                <th style={{ width: 180 }}>Acción</th>
                <th>Detalle</th>
                <th>Cliente vinculado</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="empty-table-cell">
                    {initialActivities.length === 0
                      ? "Todavía no se registran eventos en la bitácora."
                      : "No encontramos eventos con los filtros seleccionados."}
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id}>
                    <td
                      className="tabular"
                      style={{ fontSize: 12.5, color: "var(--ink-muted)", whiteSpace: "nowrap" }}
                    >
                      {formatDateTimeDO(item.createdAt)}
                    </td>
                    <td>
                      <div style={{ fontWeight: 600, color: "var(--ink-navy)" }}>
                        {item.actorName}
                      </div>
                      <div style={{ fontSize: 11.5, color: "var(--ink-muted)" }}>
                        {item.actorRole === "ADMIN" ? "Administrador" : "Vendedor"}
                      </div>
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          ACTIVITY_ACTION_BADGE[item.action] ?? "badge-info"
                        }`}
                      >
                        {ACTIVITY_ACTION_LABELS[item.action] ?? item.action}
                      </span>
                    </td>
                    <td style={{ color: "var(--ink-body)" }}>{item.detail}</td>
                    <td>
                      {item.clientId && item.clientName ? (
                        <Link
                          href={`/clientes/${item.clientId}`}
                          style={{
                            fontWeight: 600,
                            color: "var(--ink-navy)",
                            textDecoration: "underline",
                            textDecorationColor: "var(--gold-light)",
                            textUnderlineOffset: "3px",
                          }}
                        >
                          {item.clientName}
                        </Link>
                      ) : (
                        <span style={{ color: "var(--ink-muted)" }}>—</span>
                      )}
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
              {initialActivities.length === 0
                ? "Todavía no se registran eventos en la bitácora."
                : "No encontramos eventos con los filtros seleccionados."}
            </div>
          ) : (
            <div className="mobile-card-list">
              {filtered.map((item) => (
                <article key={item.id} className="mobile-data-card">
                  <div className="mobile-data-card-head">
                    <span
                      className={`badge ${
                        ACTIVITY_ACTION_BADGE[item.action] ?? "badge-info"
                      }`}
                    >
                      {ACTIVITY_ACTION_LABELS[item.action] ?? item.action}
                    </span>
                    <span
                      className="tabular"
                      style={{ fontSize: 11.5, color: "var(--ink-muted)" }}
                    >
                      {formatDateTimeDO(item.createdAt)}
                    </span>
                  </div>
                  <p className="list-item-note">{item.detail}</p>
                  <div className="mobile-data-card-sub">
                    <strong>{item.actorName}</strong> (
                    {item.actorRole === "ADMIN" ? "Administrador" : "Vendedor"})
                    {item.clientId && item.clientName && (
                      <>
                        {" · "}
                        <Link
                          href={`/clientes/${item.clientId}`}
                          style={{
                            fontWeight: 600,
                            color: "var(--ink-navy)",
                            textDecoration: "underline",
                            textDecorationColor: "var(--gold-light)",
                          }}
                        >
                          {item.clientName}
                        </Link>
                      </>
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
