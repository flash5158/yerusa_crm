"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  PIPELINE_STAGES,
  STAGE_LABELS,
  STAGE_SHORT_LABELS,
  type PipelineStage,
  formatDOP,
  formatDateDO,
  normalizeSearchText,
} from "@/lib/constants";
import { LossReasonModal } from "./LossReasonModal";

export interface PipelineClientItem {
  id: string;
  name: string;
  contactName: string | null;
  clientType: string;
  source: string | null;
  stage: string;
  lossReason: string | null;
  estimatedValue: number;
  requestSummary: string | null;
  assignedToId: string;
  assignedTo: { id: string; name: string; email: string };
  nextFollowUp: { id: string; dueDate: string; note: string } | null;
  updatedAt: string;
}

export interface PipelineHistoryEntry {
  id: string;
  clientId: string;
  clientName: string;
  fromStage: string | null;
  toStage: string;
  reason: string | null;
  changedByName: string;
  createdAt: string;
}

interface VendorOption {
  id: string;
  name: string;
}

interface PipelineBoardProps {
  initialClients: PipelineClientItem[];
  initialHistory: PipelineHistoryEntry[];
  vendors: VendorOption[];
  isAdmin: boolean;
}

const STAGE_EMPTY_COPY: Record<PipelineStage, string> = {
  SOSPECHOSO:
    "Sin prospectos nuevos en esta columna. Registra una oportunidad o arrastra una tarjeta aquí.",
  PERDIDO:
    "Ninguna oportunidad descartada registrada bajo este filtro.",
  DENTRO:
    "No hay viajeros en calificación activa ahora mismo.",
  CONTRATO_ENVIADO:
    "Sin propuestas o contratos esperando firma en este momento.",
  CERRADO:
    "Aún no hay ventas cerradas en este filtro.",
};

function stageBadgeClass(stage: string): string {
  switch (stage) {
    case "CERRADO":
      return "badge-ok";
    case "CONTRATO_ENVIADO":
      return "badge-gold";
    case "DENTRO":
      return "badge-info";
    case "PERDIDO":
      return "badge-danger";
    default:
      return "badge-warn";
  }
}

export function PipelineBoard({
  initialClients,
  initialHistory,
  vendors,
  isAdmin,
}: PipelineBoardProps) {
  const [clients, setClients] = useState<PipelineClientItem[]>(initialClients);
  const [history, setHistory] = useState<PipelineHistoryEntry[]>(initialHistory);
  const [viewMode, setViewMode] = useState<"kanban" | "list">("kanban");
  const [mobileStageFilter, setMobileStageFilter] = useState<PipelineStage | "ALL">("ALL");
  const [search, setSearch] = useState("");
  const [vendorFilter, setVendorFilter] = useState("");
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<PipelineStage | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [liveStatus, setLiveStatus] = useState<"connecting" | "live" | "offline">("connecting");
  const [lastSyncNote, setLastSyncNote] = useState<string | null>(null);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refreshPipelineFromServer = useCallback(async (syncNotice?: string) => {
    try {
      const res = await fetch("/api/pipeline", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.clients)) {
        setClients(data.clients);
      }
      if (Array.isArray(data.history)) {
        setHistory(data.history);
      }
      if (syncNotice) {
        setLastSyncNote(syncNotice);
      }
    } catch {
      // Silencioso en reintentos de fondo
    }
  }, []);

  useEffect(() => {
    let closed = false;
    const es = new EventSource("/api/pipeline/stream");

    es.addEventListener("connected", () => {
      if (!closed) setLiveStatus("live");
    });

    es.onopen = () => {
      if (!closed) setLiveStatus("live");
    };

    es.addEventListener("pipeline", (evt) => {
      if (closed) return;
      let label = "Tablero actualizado en tiempo real";
      try {
        const parsed = JSON.parse((evt as MessageEvent).data) as {
          actorName?: string;
          type?: string;
        };
        if (parsed.actorName) {
          label = `Actualizado en vivo por ${parsed.actorName}`;
        }
      } catch {
        // usar etiqueta por defecto
      }

      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
      }
      refreshTimerRef.current = setTimeout(() => {
        void refreshPipelineFromServer(label);
      }, 150);
    });

    es.onerror = () => {
      if (!closed) setLiveStatus("offline");
    };

    return () => {
      closed = true;
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
      }
      es.close();
    };
  }, [refreshPipelineFromServer]);

  const [lossModal, setLossModal] = useState<{
    clientId: string;
    clientName: string;
  } | null>(null);
  const [lossError, setLossError] = useState<string | null>(null);

  const hasActiveFilters = Boolean(search.trim() || vendorFilter);

  const filteredClients = useMemo(() => {
    const q = normalizeSearchText(search);
    return clients.filter((c) => {
      if (isAdmin && vendorFilter && c.assignedToId !== vendorFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = normalizeSearchText(
        [
          c.name,
          c.contactName ?? "",
          c.requestSummary ?? "",
          c.source ?? "",
          c.assignedTo.name,
        ].join(" ")
      );
      return haystack.includes(q);
    });
  }, [clients, search, vendorFilter, isAdmin]);

  const groupedByStage = useMemo(() => {
    const map = new Map<PipelineStage, PipelineClientItem[]>();
    for (const s of PIPELINE_STAGES) {
      map.set(s, []);
    }
    for (const client of filteredClients) {
      const stage = (PIPELINE_STAGES as readonly string[]).includes(client.stage)
        ? (client.stage as PipelineStage)
        : "SOSPECHOSO";
      map.get(stage)!.push(client);
    }
    return map;
  }, [filteredClients]);

  const totalActiveValue = useMemo(() => {
    return filteredClients
      .filter((c) => c.stage !== "PERDIDO" && c.stage !== "CERRADO")
      .reduce((sum, c) => sum + c.estimatedValue, 0);
  }, [filteredClients]);

  async function commitStageChange(
    clientId: string,
    toStage: PipelineStage,
    reason?: string
  ) {
    setSavingId(clientId);
    setFeedbackError(null);
    setLossError(null);

    try {
      const res = await fetch(`/api/clients/${clientId}/stage`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toStage, reason }),
      });

      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || "No se pudo cambiar la etapa.";
        if (toStage === "PERDIDO") {
          setLossError(msg);
        } else {
          setFeedbackError(msg);
        }
        return false;
      }

      if (data.unchanged) {
        return true;
      }

      setClients((prev) =>
        prev.map((c) =>
          c.id === clientId
            ? {
                ...c,
                stage: data.client.stage,
                lossReason: data.client.lossReason,
                updatedAt: data.client.updatedAt,
              }
            : c
        )
      );

      if (data.historyEntry) {
        const targetClient = clients.find((c) => c.id === clientId);
        setHistory((prev) => [
          {
            id: data.historyEntry.id,
            clientId,
            clientName: targetClient?.name ?? data.client.name,
            fromStage: data.historyEntry.fromStage,
            toStage: data.historyEntry.toStage,
            reason: data.historyEntry.reason,
            changedByName: data.historyEntry.changedBy?.name ?? "Usuario",
            createdAt: data.historyEntry.createdAt,
          },
          ...prev,
        ]);
      }

      return true;
    } catch {
      const msg = "Error de conexión al actualizar la etapa.";
      if (toStage === "PERDIDO") {
        setLossError(msg);
      } else {
        setFeedbackError(msg);
      }
      return false;
    } finally {
      setSavingId(null);
    }
  }

  function requestStageTransition(clientId: string, toStage: PipelineStage) {
    const target = clients.find((c) => c.id === clientId);
    if (!target || target.stage === toStage) return;

    if (toStage === "PERDIDO") {
      setLossError(null);
      setLossModal({ clientId: target.id, clientName: target.name });
      return;
    }

    void commitStageChange(clientId, toStage);
  }

  function handleDragStart(e: React.DragEvent, clientId: string) {
    setDraggedId(clientId);
    e.dataTransfer.setData("text/plain", clientId);
    e.dataTransfer.effectAllowed = "move";
  }

  function handleDragEnd() {
    setDraggedId(null);
    setDragOverStage(null);
  }

  function handleDragOver(e: React.DragEvent, stage: PipelineStage) {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverStage !== stage) {
      setDragOverStage(stage);
    }
  }

  function handleDrop(e: React.DragEvent, stage: PipelineStage) {
    e.preventDefault();
    const id = e.dataTransfer.getData("text/plain") || draggedId;
    setDraggedId(null);
    setDragOverStage(null);
    if (!id) return;
    requestStageTransition(id, stage);
  }

  async function handleConfirmLoss(reason: string) {
    if (!lossModal) return;
    const ok = await commitStageChange(lossModal.clientId, "PERDIDO", reason);
    if (ok) {
      setLossModal(null);
    }
  }

  const nowTs = Date.now();

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-eyebrow">
            <span>Gestión comercial · Túnel oficial</span>
            <span
              className={`live-sync-pill ${
                liveStatus === "live"
                  ? "is-live"
                  : liveStatus === "connecting"
                    ? "is-connecting"
                    : "is-offline"
              }`}
            >
              <span className="live-dot" />
              {liveStatus === "live"
                ? "Tiempo real activo"
                : liveStatus === "connecting"
                  ? "Conectando en vivo..."
                  : "Reconectando..."}
            </span>
          </div>
          <h1 className="page-title">Túnel de ventas</h1>
          <p className="page-subtitle">
            Arrastra cada oportunidad entre etapas o cambia a vista de lista.
            En cartera activa:{" "}
            <strong className="tabular">{formatDOP(totalActiveValue)}</strong>.
            {lastSyncNote && (
              <span style={{ marginLeft: 8, color: "var(--gold)" }}>
                · {lastSyncNote}
              </span>
            )}
          </p>
        </div>

        <div className="toolbar-actions">
          <div className="segmented-control" role="tablist" aria-label="Vista del túnel">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "kanban"}
              className={`segmented-btn ${viewMode === "kanban" ? "active" : ""}`}
              onClick={() => setViewMode("kanban")}
            >
              Tablero Kanban
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === "list"}
              className={`segmented-btn ${viewMode === "list" ? "active" : ""}`}
              onClick={() => setViewMode("list")}
            >
              Vista de lista
            </button>
          </div>
          <Link href="/clientes?new=1" className="btn btn-primary">
            Nuevo prospecto
          </Link>
        </div>
      </div>

      <div className="filter-bar card">
        <div className="filter-bar-inner">
          <div className="field-group" style={{ flex: 1, minWidth: 220 }}>
            <label htmlFor="pipeline-search" className="field-label">
              Buscar oportunidad
            </label>
            <input
              id="pipeline-search"
              type="search"
              className="field-input"
              placeholder="Nombre del cliente, destino, paquete o canal..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {isAdmin && (
            <div className="field-group" style={{ minWidth: 220 }}>
              <label htmlFor="pipeline-vendor" className="field-label">
                Filtrar por asesor
              </label>
              <select
                id="pipeline-vendor"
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
                setVendorFilter("");
              }}
            >
              Limpiar filtros
            </button>
          )}

          <div className="filter-summary">
            <span className="tabular">
              {filteredClients.length}{" "}
              {filteredClients.length === 1 ? "oportunidad" : "oportunidades"}
            </span>
          </div>
        </div>
      </div>

      {feedbackError && (
        <div className="error-box" style={{ marginBottom: 16 }}>
          {feedbackError}
        </div>
      )}

      {viewMode === "kanban" ? (
        <>
          <div
            className="mobile-stage-pills"
            role="tablist"
            aria-label="Filtrar columna en móvil"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mobileStageFilter === "ALL"}
              className={`mobile-stage-pill ${
                mobileStageFilter === "ALL" ? "active" : ""
              }`}
              onClick={() => setMobileStageFilter("ALL")}
            >
              <span>Todas</span>
              <span className="mobile-stage-pill-count tabular">
                {filteredClients.length}
              </span>
            </button>
            {PIPELINE_STAGES.map((stage) => {
              const count = (groupedByStage.get(stage) ?? []).length;
              return (
                <button
                  key={stage}
                  type="button"
                  role="tab"
                  aria-selected={mobileStageFilter === stage}
                  className={`mobile-stage-pill ${
                    mobileStageFilter === stage ? "active" : ""
                  }`}
                  onClick={() => setMobileStageFilter(stage)}
                >
                  <span>{STAGE_SHORT_LABELS[stage]}</span>
                  <span className="mobile-stage-pill-count tabular">{count}</span>
                </button>
              );
            })}
          </div>

          <div className="kanban-board" role="region" aria-label="Tablero Kanban">
            {PIPELINE_STAGES.filter(
              (stage) =>
                mobileStageFilter === "ALL" || mobileStageFilter === stage
            ).map((stage) => {
            const stageClients = groupedByStage.get(stage) ?? [];
            const stageTotal = stageClients.reduce(
              (sum, c) => sum + c.estimatedValue,
              0
            );
            const isDragOver = dragOverStage === stage;

            return (
              <section
                key={stage}
                className={`kanban-col ${isDragOver ? "drag-over" : ""} ${
                  stage === "PERDIDO" ? "col-lost" : ""
                } ${stage === "CERRADO" ? "col-closed" : ""}`}
                onDragOver={(e) => handleDragOver(e, stage)}
                onDragLeave={() => {
                  if (dragOverStage === stage) setDragOverStage(null);
                }}
                onDrop={(e) => handleDrop(e, stage)}
              >
                <header className="kanban-col-head">
                  <div className="kanban-col-title-row">
                    <h2 className="kanban-col-title">
                      {STAGE_SHORT_LABELS[stage]}
                    </h2>
                    <span className="kanban-count tabular">
                      {stageClients.length}
                    </span>
                  </div>
                  <div className="kanban-col-value tabular">
                    {formatDOP(stageTotal)}
                  </div>
                </header>

                <div className="kanban-cards">
                  {stageClients.length === 0 ? (
                    <div className="kanban-empty">{STAGE_EMPTY_COPY[stage]}</div>
                  ) : (
                    stageClients.map((client) => {
                      const isOverdue =
                        client.nextFollowUp &&
                        new Date(client.nextFollowUp.dueDate).getTime() < nowTs;

                      return (
                        <article
                          key={client.id}
                          draggable={savingId !== client.id}
                          onDragStart={(e) => handleDragStart(e, client.id)}
                          onDragEnd={handleDragEnd}
                          className={`kanban-card ${
                            draggedId === client.id ? "dragging" : ""
                          }`}
                        >
                          <div className="kanban-card-top">
                            <Link
                              href={`/clientes/${client.id}`}
                              className="kanban-card-name"
                            >
                              {client.name}
                            </Link>
                            <span className="badge badge-info">
                              {client.clientType === "EMPRESA"
                                ? "Empresa"
                                : "Persona"}
                            </span>
                          </div>

                          {client.contactName && (
                            <div className="kanban-card-contact">
                              Contacto: {client.contactName}
                            </div>
                          )}

                          <p className="kanban-card-summary">
                            {client.requestSummary ||
                              "Sin descripción del viaje o requerimiento todavía."}
                          </p>

                          {stage === "PERDIDO" && client.lossReason && (
                            <div className="kanban-loss-note">
                              <strong>Motivo:</strong> {client.lossReason}
                            </div>
                          )}

                          <div className="kanban-card-meta">
                            <span className="kanban-card-price tabular">
                              {formatDOP(client.estimatedValue)}
                            </span>
                            {client.nextFollowUp && (
                              <span
                                className={`badge ${
                                  isOverdue ? "badge-danger" : "badge-gold"
                                }`}
                              >
                                {isOverdue ? "Atrasado · " : "Próx. "}
                                {formatDateDO(client.nextFollowUp.dueDate)}
                              </span>
                            )}
                          </div>

                          <div className="kanban-card-foot">
                            <span className="kanban-card-vendor">
                              {isAdmin
                                ? client.assignedTo.name
                                : client.source || "Directo"}
                            </span>
                            <select
                              aria-label={`Mover etapa de ${client.name}`}
                              className="kanban-stage-select"
                              value={client.stage}
                              disabled={savingId === client.id}
                              onChange={(e) =>
                                requestStageTransition(
                                  client.id,
                                  e.target.value as PipelineStage
                                )
                              }
                            >
                              {PIPELINE_STAGES.map((opt) => (
                                <option key={opt} value={opt}>
                                  {STAGE_SHORT_LABELS[opt]}
                                </option>
                              ))}
                            </select>
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </section>
            );
          })}
          </div>
        </>
      ) : (
        <section className="card" style={{ marginBottom: 24 }}>
          <div className="table-wrap desktop-table-only">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Cliente / Prospecto</th>
                  <th>Solicitud de viaje</th>
                  <th>Etapa</th>
                  <th className="num">Valor estimado</th>
                  <th>Próxima acción</th>
                  {isAdmin && <th>Asesor</th>}
                  <th className="num">Ficha</th>
                </tr>
              </thead>
              <tbody>
                {filteredClients.length === 0 ? (
                  <tr>
                    <td
                      colSpan={isAdmin ? 7 : 6}
                      className="empty-table-cell"
                    >
                      No hay oportunidades que coincidan con tu búsqueda. Limpia
                      los filtros o registra un nuevo prospecto.
                    </td>
                  </tr>
                ) : (
                  filteredClients.map((client) => (
                    <tr key={client.id}>
                      <td>
                        <Link
                          href={`/clientes/${client.id}`}
                          style={{ fontWeight: 600, color: "var(--ink-navy)" }}
                        >
                          {client.name}
                        </Link>
                        <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                          {client.contactName || "Sin contacto"} ·{" "}
                          {client.source || "Origen no indicado"}
                        </div>
                      </td>
                      <td style={{ maxWidth: 320 }}>
                        <div className="line-clamp-2">
                          {client.requestSummary || "Sin solicitud registrada."}
                        </div>
                        {client.stage === "PERDIDO" && client.lossReason && (
                          <div
                            style={{
                              fontSize: 12,
                              color: "var(--status-danger-fg)",
                              marginTop: 4,
                            }}
                          >
                            Motivo: {client.lossReason}
                          </div>
                        )}
                      </td>
                      <td>
                        <select
                          aria-label={`Cambiar etapa de ${client.name}`}
                          className="field-input field-input-compact"
                          value={client.stage}
                          disabled={savingId === client.id}
                          onChange={(e) =>
                            requestStageTransition(
                              client.id,
                              e.target.value as PipelineStage
                            )
                          }
                        >
                          {PIPELINE_STAGES.map((opt) => (
                            <option key={opt} value={opt}>
                              {STAGE_LABELS[opt]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="num tabular" style={{ fontWeight: 600 }}>
                        {formatDOP(client.estimatedValue)}
                      </td>
                      <td>
                        {client.nextFollowUp ? (
                          <div>
                            <span className="badge badge-gold">
                              {formatDateDO(client.nextFollowUp.dueDate)}
                            </span>
                            <div
                              style={{
                                fontSize: 12,
                                color: "var(--ink-muted)",
                                marginTop: 3,
                              }}
                            >
                              {client.nextFollowUp.note}
                            </div>
                          </div>
                        ) : (
                          <span style={{ color: "var(--ink-muted)", fontSize: 12.5 }}>
                            Sin seguimiento pendiente
                          </span>
                        )}
                      </td>
                      {isAdmin && <td>{client.assignedTo.name}</td>}
                      <td className="num">
                        <div
                          style={{
                            display: "inline-flex",
                            gap: 6,
                            alignItems: "center",
                            justifyContent: "flex-end",
                          }}
                        >
                          <Link
                            href={`/cotizaciones?new=1&clientId=${client.id}`}
                            className="btn btn-outline btn-sm"
                          >
                            Cotizar
                          </Link>
                          <Link
                            href={`/clientes/${client.id}`}
                            className="btn btn-outline btn-sm"
                          >
                            Abrir ficha
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="mobile-cards-only">
            {filteredClients.length === 0 ? (
              <div className="empty-table-cell">
                No hay oportunidades que coincidan con tu búsqueda. Limpia los
                filtros o registra un nuevo prospecto.
              </div>
            ) : (
              <div className="mobile-card-list">
                {filteredClients.map((client) => (
                  <article key={client.id} className="mobile-data-card">
                    <div className="mobile-data-card-head">
                      <div style={{ minWidth: 0 }}>
                        <Link
                          href={`/clientes/${client.id}`}
                          className="mobile-data-card-title"
                        >
                          {client.name}
                        </Link>
                        <div className="mobile-data-card-sub">
                          {client.contactName || "Sin contacto"} ·{" "}
                          {client.source || "Directo"}
                        </div>
                      </div>
                      <span className={`badge ${stageBadgeClass(client.stage)}`}>
                        {STAGE_SHORT_LABELS[client.stage as PipelineStage] ??
                          client.stage}
                      </span>
                    </div>

                    <p className="list-item-note line-clamp-2">
                      {client.requestSummary || "Sin solicitud registrada."}
                    </p>

                    <div className="mobile-card-grid">
                      <div className="mobile-card-kv">
                        <div className="mobile-card-k">Valor estimado</div>
                        <div className="mobile-card-v tabular" style={{ fontWeight: 700 }}>
                          {formatDOP(client.estimatedValue)}
                        </div>
                      </div>
                      <div className="mobile-card-kv">
                        <div className="mobile-card-k">Asesor</div>
                        <div className="mobile-card-v">{client.assignedTo.name}</div>
                      </div>
                    </div>

                    <div className="field-group">
                      <label className="field-label">Cambiar etapa</label>
                      <select
                        aria-label={`Cambiar etapa de ${client.name}`}
                        className="field-input"
                        value={client.stage}
                        disabled={savingId === client.id}
                        onChange={(e) =>
                          requestStageTransition(
                            client.id,
                            e.target.value as PipelineStage
                          )
                        }
                      >
                        {PIPELINE_STAGES.map((opt) => (
                          <option key={opt} value={opt}>
                            {STAGE_LABELS[opt]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="mobile-card-actions">
                      <Link
                        href={`/cotizaciones?new=1&clientId=${client.id}`}
                        className="btn btn-primary btn-sm"
                      >
                        Cotizar
                      </Link>
                      <Link
                        href={`/clientes/${client.id}`}
                        className="btn btn-outline btn-sm"
                      >
                        Abrir ficha
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      <section className="card" style={{ marginTop: 24 }}>
        <div className="card-header">
          <div>
            <h2 className="card-title">Historial reciente de cambios de etapa</h2>
          </div>
          <span className="badge badge-info">
            {history.length} movimientos registrados
          </span>
        </div>
        <div className="table-wrap desktop-table-only">
          <table className="data-table">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Cliente</th>
                <th>Movimiento</th>
                <th>Motivo / Observación</th>
                <th>Responsable</th>
              </tr>
            </thead>
            <tbody>
              {history.length === 0 ? (
                <tr>
                  <td colSpan={5} className="empty-table-cell">
                    Todavía no se registran transiciones de etapa en esta cartera.
                  </td>
                </tr>
              ) : (
                history.slice(0, 20).map((entry) => (
                  <tr key={entry.id}>
                    <td className="tabular">{formatDateDO(entry.createdAt)}</td>
                    <td>
                      <Link
                        href={`/clientes/${entry.clientId}`}
                        style={{ fontWeight: 600, color: "var(--ink-navy)" }}
                      >
                        {entry.clientName}
                      </Link>
                    </td>
                    <td>
                      <span style={{ color: "var(--ink-muted)" }}>
                        {entry.fromStage
                          ? STAGE_SHORT_LABELS[entry.fromStage as PipelineStage] ??
                            entry.fromStage
                          : "Inicio"}
                      </span>
                      {" → "}
                      <span className={`badge ${stageBadgeClass(entry.toStage)}`}>
                        {STAGE_SHORT_LABELS[entry.toStage as PipelineStage] ??
                          entry.toStage}
                      </span>
                    </td>
                    <td>{entry.reason || "—"}</td>
                    <td>{entry.changedByName}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="mobile-cards-only">
          {history.length === 0 ? (
            <div className="empty-table-cell">
              Todavía no se registran transiciones de etapa en esta cartera.
            </div>
          ) : (
            <div className="mobile-card-list">
              {history.slice(0, 20).map((entry) => (
                <article key={entry.id} className="mobile-data-card">
                  <div className="mobile-data-card-head">
                    <Link
                      href={`/clientes/${entry.clientId}`}
                      className="mobile-data-card-title"
                    >
                      {entry.clientName}
                    </Link>
                    <span
                      className="tabular"
                      style={{ fontSize: 11.5, color: "var(--ink-muted)" }}
                    >
                      {formatDateDO(entry.createdAt)}
                    </span>
                  </div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      flexWrap: "wrap",
                      fontSize: 12.5,
                    }}
                  >
                    <span style={{ color: "var(--ink-muted)" }}>
                      {entry.fromStage
                        ? STAGE_SHORT_LABELS[entry.fromStage as PipelineStage] ??
                          entry.fromStage
                        : "Inicio"}
                    </span>
                    <span>→</span>
                    <span className={`badge ${stageBadgeClass(entry.toStage)}`}>
                      {STAGE_SHORT_LABELS[entry.toStage as PipelineStage] ??
                        entry.toStage}
                    </span>
                  </div>
                  {entry.reason && (
                    <p className="list-item-note">{entry.reason}</p>
                  )}
                  <div className="mobile-data-card-sub">
                    Responsable: {entry.changedByName}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      <LossReasonModal
        open={Boolean(lossModal)}
        clientName={lossModal?.clientName ?? ""}
        loading={Boolean(lossModal && savingId === lossModal.clientId)}
        error={lossError}
        onCancel={() => {
          setLossModal(null);
          setLossError(null);
        }}
        onConfirm={handleConfirmLoss}
      />
    </div>
  );
}
