"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { formatDateTimeDO } from "@/lib/constants";
import { ACTIVITY_ACTION_BADGE, ACTIVITY_ACTION_LABELS } from "@/lib/activity-labels";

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

function TrashIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
      <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
    </svg>
  );
}

export function ActivityLogView({
  initialActivities,
  actors,
  isAdmin,
}: ActivityLogViewProps) {
  const [activities, setActivities] =
    useState<ActivityLogRow[]>(initialActivities);
  const [search, setSearch] = useState("");
  const [actorFilter, setActorFilter] = useState("");
  const [entityFilter, setEntityFilter] = useState("");

  // Confirmación de eliminación de entradas del registro (solo ADMIN)
  const [deleteTarget, setDeleteTarget] = useState<ActivityLogRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    setActivities(initialActivities);
  }, [initialActivities]);

  // Cerrar modal de confirmación de eliminación con Escape
  useEffect(() => {
    if (!deleteTarget) return;
    function handleKeyDown(ev: KeyboardEvent) {
      if (ev.key === "Escape" && !deleting) {
        setDeleteTarget(null);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [deleteTarget, deleting]);

  function handleRequestDelete(item: ActivityLogRow) {
    if (!isAdmin || deleting) return;
    setDeleteError(null);
    setDeleteTarget(item);
  }

  async function handleConfirmDelete() {
    if (!isAdmin || !deleteTarget || deleting) return;
    const targetId = deleteTarget.id;
    setDeleting(true);
    setDeleteError(null);

    try {
      const res = await fetch(`/api/activity/${encodeURIComponent(targetId)}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDeleteError(
          data.error || "No se pudo eliminar la entrada del registro."
        );
        setDeleteTarget(null);
        return;
      }

      setActivities((prev) => prev.filter((item) => item.id !== targetId));
      setDeleteTarget(null);
    } catch {
      setDeleteError("Error de conexión al eliminar la entrada del registro.");
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activities.filter((item) => {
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
      const haystack = [
        item.detail,
        item.actorName,
        item.clientName ?? "",
        ACTIVITY_ACTION_LABELS[item.action] ?? item.action,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [activities, search, actorFilter, entityFilter, isAdmin]);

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

          <div className="filter-summary">
            <span className="tabular">
              {filtered.length}{" "}
              {filtered.length === 1 ? "evento" : "eventos"}
            </span>
          </div>
        </div>
      </div>

      {deleteError && (
        <div className="error-box" role="alert" style={{ marginBottom: 16 }}>
          {deleteError}
        </div>
      )}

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
                {isAdmin && (
                  <th className="num" style={{ width: 84 }}>
                    Acciones
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 6 : 5} className="empty-table-cell">
                    {activities.length === 0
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
                    {isAdmin && (
                      <td className="num">
                        <button
                          type="button"
                          className="activity-delete-btn"
                          aria-label="Eliminar entrada"
                          title="Eliminar entrada"
                          onClick={() => handleRequestDelete(item)}
                        >
                          <TrashIcon />
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="mobile-cards-only">
          {filtered.length === 0 ? (
            <div className="empty-table-cell">
              {activities.length === 0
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
                    <div className="activity-mobile-card-head-right">
                      <span
                        className="tabular"
                        style={{ fontSize: 11.5, color: "var(--ink-muted)" }}
                      >
                        {formatDateTimeDO(item.createdAt)}
                      </span>
                      {isAdmin && (
                        <button
                          type="button"
                          className="activity-delete-btn"
                          aria-label="Eliminar entrada"
                          title="Eliminar entrada"
                          onClick={() => handleRequestDelete(item)}
                        >
                          <TrashIcon />
                        </button>
                      )}
                    </div>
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

      {/* Modal de confirmación para eliminar entrada del registro (solo ADMIN) */}
      {isAdmin && deleteTarget && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="activity-delete-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deleting) {
              setDeleteTarget(null);
            }
          }}
        >
          <div className="modal-card">
            <div className="modal-header">
              <div>
                <h2 id="activity-delete-modal-title" className="card-title">
                  Eliminar entrada del registro
                </h2>
                <p className="chat-modal-subtitle">
                  Esta acción eliminará la entrada de la bitácora de forma permanente.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                aria-label="Cerrar confirmación de eliminación"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
              >
                Cerrar
              </button>
            </div>

            <div className="modal-body">
              <p className="modal-lead">
                ¿Seguro que deseas eliminar esta entrada del registro de actividad?
              </p>

              <div className="confirm-preview-box">
                <div className="confirm-preview-meta">
                  <span
                    className={`badge ${
                      ACTIVITY_ACTION_BADGE[deleteTarget.action] ?? "badge-info"
                    }`}
                  >
                    {ACTIVITY_ACTION_LABELS[deleteTarget.action] ??
                      deleteTarget.action}
                  </span>
                  <span className="tabular">
                    {formatDateTimeDO(deleteTarget.createdAt)}
                  </span>
                </div>
                <p className="confirm-preview-text">{deleteTarget.detail}</p>
                <div className="confirm-preview-meta">
                  <span>
                    Responsable: <strong>{deleteTarget.actorName}</strong> (
                    {deleteTarget.actorRole === "ADMIN"
                      ? "Administrador"
                      : "Vendedor"}
                    )
                  </span>
                  {deleteTarget.clientName && (
                    <span>Cliente: {deleteTarget.clientName}</span>
                  )}
                </div>
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={deleting}
                  onClick={() => setDeleteTarget(null)}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={deleting}
                  onClick={() => void handleConfirmDelete()}
                >
                  {deleting ? "Eliminando..." : "Eliminar"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
