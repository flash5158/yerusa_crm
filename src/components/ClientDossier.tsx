"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  PIPELINE_STAGES,
  STAGE_LABELS,
  STAGE_SHORT_LABELS,
  type PipelineStage,
  addDaysDateInput,
  buildWhatsAppHref,
  formatCurrency,
  formatDOP,
  formatDateDO,
  formatDateTimeDO,
  validateRncOrCedula,
} from "@/lib/constants";
import { ACTIVITY_ACTION_BADGE, ACTIVITY_ACTION_LABELS } from "@/lib/activity";
import { INVOICE_STATUS_LABELS, type InvoiceStatus } from "@/lib/invoices";
import { QUOTE_STATUS_BADGE, QUOTE_STATUS_LABELS } from "@/lib/quotes";
import type { QuoteStatus } from "@/lib/constants";
import { ClientFormModal } from "./ClientFormModal";
import { LossReasonModal } from "./LossReasonModal";

export interface ClientDossierData {
  id: string;
  name: string;
  contactName: string | null;
  rncOrCedula: string | null;
  clientType: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  source: string | null;
  stage: string;
  lossReason: string | null;
  estimatedValue: number;
  requestSummary: string | null;
  notes: string | null;
  assignedToId: string;
  assignedTo: { id: string; name: string; email: string };
  createdAt: string;
  updatedAt: string;
  stageHistory: Array<{
    id: string;
    fromStage: string | null;
    toStage: string;
    reason: string | null;
    changedByName: string;
    createdAt: string;
  }>;
  followUps: Array<{
    id: string;
    dueDate: string;
    note: string;
    done: boolean;
    completedAt: string | null;
    userName: string;
  }>;
  documents: Array<{
    id: string;
    name: string;
    url: string | null;
    note: string | null;
    createdAt: string;
  }>;
  quotes: Array<{
    id: string;
    quoteNumber: string;
    status: string;
    currency: string;
    exchangeRate: number | null;
    issueDate: string;
    validUntil: string | null;
    total: number;
    itemsCount: number;
  }>;
  invoices: Array<{
    id: string;
    invoiceNumber: string;
    ncf: string;
    ncfType: string;
    status: string;
    total: number;
    issueDate: string;
  }>;
  activityLogs: Array<{
    id: string;
    action: string;
    entityType: string;
    detail: string;
    actorName: string;
    createdAt: string;
  }>;
}

interface ClientDossierProps {
  initialClient: ClientDossierData;
  vendors: Array<{ id: string; name: string }>;
  isAdmin: boolean;
  currentUserId: string;
}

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

const FOLLOWUP_NOTE_PRESETS = [
  "Llamar para seguimiento",
  "Enviar cotización por WhatsApp",
  "Confirmar pago / reserva",
];

function defaultTomorrowInput(): string {
  return addDaysDateInput(1);
}

function normalizeDocUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return trimmed; // deja que el backend rechace esquemas inseguros
  return `https://${trimmed}`;
}

export function ClientDossier({
  initialClient,
  vendors,
  isAdmin,
  currentUserId,
}: ClientDossierProps) {
  const router = useRouter();
  const [client, setClient] = useState<ClientDossierData>(initialClient);

  const visibleActivityLogs = useMemo(
    () =>
      isAdmin
        ? client.activityLogs
        : client.activityLogs.filter(
            (act) =>
              act.entityType !== "INVOICE" &&
              act.entityType !== "CREDIT_NOTE" &&
              act.entityType !== "SEQUENCE"
          ),
    [client.activityLogs, isAdmin]
  );
  const [editOpen, setEditOpen] = useState(false);

  // Stage transition state
  const [stageSaving, setStageSaving] = useState(false);
  const [lossModalOpen, setLossModalOpen] = useState(false);
  const [lossError, setLossError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);

  // Inline request & notes quick editor
  const [requestDraft, setRequestDraft] = useState(
    initialClient.requestSummary ?? ""
  );
  const [notesDraft, setNotesDraft] = useState(initialClient.notes ?? "");
  const [savingNotes, setSavingNotes] = useState(false);
  const [notesSavedMsg, setNotesSavedMsg] = useState<string | null>(null);

  // Follow-up form
  const [fuDate, setFuDate] = useState(defaultTomorrowInput);
  const [fuNote, setFuNote] = useState("");
  const [fuSaving, setFuSaving] = useState(false);
  const [busyFollowUpId, setBusyFollowUpId] = useState<string | null>(null);

  // Document form
  const [docName, setDocName] = useState("");
  const [docUrl, setDocUrl] = useState("");
  const [docNote, setDocNote] = useState("");
  const [docSaving, setDocSaving] = useState(false);
  const [busyDocId, setBusyDocId] = useState<string | null>(null);

  const [deletingClient, setDeletingClient] = useState(false);

  const rncCheck = useMemo(() => {
    if (!client.rncOrCedula) return null;
    return validateRncOrCedula(client.rncOrCedula);
  }, [client.rncOrCedula]);

  const nextAction = useMemo(() => {
    const pending = client.followUps
      .filter((f) => !f.done)
      .sort(
        (a, b) =>
          new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()
      );
    return pending[0] ?? null;
  }, [client.followUps]);

  async function reloadClient() {
    const res = await fetch(`/api/clients/${client.id}`);
    if (!res.ok) return;
    const data = await res.json();
    const c = data.client;
    if (!c) return;
    setClient({
      id: c.id,
      name: c.name,
      contactName: c.contactName,
      rncOrCedula: c.rncOrCedula,
      clientType: c.clientType,
      phone: c.phone,
      email: c.email,
      address: c.address,
      source: c.source,
      stage: c.stage,
      lossReason: c.lossReason,
      estimatedValue: c.estimatedValue,
      requestSummary: c.requestSummary,
      notes: c.notes,
      assignedToId: c.assignedToId,
      assignedTo: c.assignedTo,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
      stageHistory: (c.stageHistory ?? []).map(
        (h: {
          id: string;
          fromStage: string | null;
          toStage: string;
          reason: string | null;
          changedBy?: { name: string };
          createdAt: string;
        }) => ({
          id: h.id,
          fromStage: h.fromStage,
          toStage: h.toStage,
          reason: h.reason,
          changedByName: h.changedBy?.name ?? "Usuario",
          createdAt: h.createdAt,
        })
      ),
      followUps: (c.followUps ?? []).map(
        (f: {
          id: string;
          dueDate: string;
          note: string;
          done: boolean;
          completedAt: string | null;
          user?: { name: string };
        }) => ({
          id: f.id,
          dueDate: f.dueDate,
          note: f.note,
          done: f.done,
          completedAt: f.completedAt,
          userName: f.user?.name ?? "Asesor",
        })
      ),
      documents: c.documents ?? [],
      quotes: (c.quotes ?? []).map(
        (q: {
          id: string;
          quoteNumber: string;
          status: string;
          issueDate: string;
          validUntil: string | null;
          currency: string;
          exchangeRate: number | null;
          total: number;
          _count?: { items: number };
        }) => ({
          id: q.id,
          quoteNumber: q.quoteNumber,
          status: q.status,
          issueDate: q.issueDate,
          validUntil: q.validUntil,
          currency: q.currency,
          exchangeRate: q.exchangeRate,
          total: q.total,
          itemsCount: q._count?.items ?? 0,
        })
      ),
      invoices: c.invoices ?? [],
      activityLogs: (c.activityLogs ?? []).map(
        (a: {
          id: string;
          action: string;
          entityType: string;
          detail: string;
          actor?: { name: string };
          createdAt: string;
        }) => ({
          id: a.id,
          action: a.action,
          entityType: a.entityType,
          detail: a.detail,
          actorName: a.actor?.name ?? "Sistema",
          createdAt: a.createdAt,
        })
      ),
    });
    setRequestDraft(c.requestSummary ?? "");
    setNotesDraft(c.notes ?? "");
    router.refresh();
  }

  async function submitStageChange(toStage: PipelineStage, reason?: string) {
    setStageSaving(true);
    setPageError(null);
    setLossError(null);

    try {
      const res = await fetch(`/api/clients/${client.id}/stage`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toStage, reason }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || "No se pudo cambiar la etapa.";
        if (toStage === "PERDIDO") setLossError(msg);
        else setPageError(msg);
        return false;
      }
      await reloadClient();
      return true;
    } catch {
      const msg = "Error de conexión al actualizar la etapa.";
      if (toStage === "PERDIDO") setLossError(msg);
      else setPageError(msg);
      return false;
    } finally {
      setStageSaving(false);
    }
  }

  function handleStageSelect(nextStage: PipelineStage) {
    if (nextStage === client.stage) return;
    if (nextStage === "PERDIDO") {
      setLossError(null);
      setLossModalOpen(true);
      return;
    }
    void submitStageChange(nextStage);
  }

  async function handleSaveNotes(e: React.FormEvent) {
    e.preventDefault();
    setSavingNotes(true);
    setNotesSavedMsg(null);
    setPageError(null);

    try {
      const res = await fetch(`/api/clients/${client.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestSummary: requestDraft,
          notes: notesDraft,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPageError(data.error || "No se pudieron guardar las notas.");
      } else {
        setNotesSavedMsg("Solicitud y notas guardadas.");
        await reloadClient();
      }
    } catch {
      setPageError("Error de conexión al guardar las notas.");
    } finally {
      setSavingNotes(false);
    }
  }

  async function handleAddFollowUp(e: React.FormEvent) {
    e.preventDefault();
    const trimmedNote = fuNote.trim();
    if (!fuDate) {
      setPageError("Indica una fecha válida para el seguimiento.");
      return;
    }
    if (!trimmedNote) {
      setPageError("Indica la acción o nota del seguimiento (no puede estar vacía).");
      return;
    }
    setFuSaving(true);
    setPageError(null);

    try {
      const res = await fetch(`/api/clients/${client.id}/followups`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dueDate: `${fuDate}T12:00:00`,
          note: trimmedNote,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPageError(data.error || "No se pudo programar el seguimiento.");
      } else {
        setFuNote("");
        await reloadClient();
      }
    } catch {
      setPageError("Error de conexión al crear el seguimiento.");
    } finally {
      setFuSaving(false);
    }
  }

  async function handleToggleFollowUp(followUpId: string, nextDone: boolean) {
    setBusyFollowUpId(followUpId);
    setPageError(null);
    try {
      const res = await fetch(
        `/api/clients/${client.id}/followups/${followUpId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ done: nextDone }),
        }
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setPageError(data.error || "No se pudo actualizar el seguimiento.");
        return;
      }
      await reloadClient();
    } catch {
      setPageError("Error de conexión al actualizar el seguimiento.");
    } finally {
      setBusyFollowUpId(null);
    }
  }

  async function handleDeleteFollowUp(followUpId: string) {
    setBusyFollowUpId(followUpId);
    setPageError(null);
    try {
      const res = await fetch(
        `/api/clients/${client.id}/followups/${followUpId}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setPageError(data.error || "No se pudo eliminar el seguimiento.");
        return;
      }
      await reloadClient();
    } catch {
      setPageError("Error de conexión al eliminar el seguimiento.");
    } finally {
      setBusyFollowUpId(null);
    }
  }

  async function handleAddDocument(e: React.FormEvent) {
    e.preventDefault();
    const trimmedName = docName.trim();
    if (!trimmedName) {
      setPageError("Indica el nombre del documento o enlace.");
      return;
    }
    setDocSaving(true);
    setPageError(null);

    try {
      const res = await fetch(`/api/clients/${client.id}/documents`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          url: normalizeDocUrl(docUrl),
          note: docNote.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPageError(data.error || "No se pudo agregar el documento.");
      } else {
        setDocName("");
        setDocUrl("");
        setDocNote("");
        await reloadClient();
      }
    } catch {
      setPageError("Error de conexión al guardar el documento.");
    } finally {
      setDocSaving(false);
    }
  }

  async function handleDeleteDocument(docId: string) {
    setBusyDocId(docId);
    setPageError(null);
    try {
      const res = await fetch(`/api/clients/${client.id}/documents/${docId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setPageError(data.error || "No se pudo eliminar el documento.");
        return;
      }
      await reloadClient();
    } catch {
      setPageError("Error de conexión al eliminar el documento.");
    } finally {
      setBusyDocId(null);
    }
  }

  async function handleDeleteClient() {
    if (
      !window.confirm(
        `¿Seguro que deseas eliminar la ficha de "${client.name}"? Esta acción no se puede deshacer.`
      )
    ) {
      return;
    }
    setDeletingClient(true);
    setPageError(null);
    try {
      const res = await fetch(`/api/clients/${client.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        setPageError(data.error || "No se pudo eliminar el cliente.");
        setDeletingClient(false);
        return;
      }
      router.push("/clientes");
      router.refresh();
    } catch {
      setPageError("Error de conexión al eliminar el cliente.");
      setDeletingClient(false);
    }
  }

  const nowTs = Date.now();
  const isNextOverdue =
    nextAction && new Date(nextAction.dueDate).getTime() < nowTs;
  const isNotesDirty =
    requestDraft !== (client.requestSummary ?? "") ||
    notesDraft !== (client.notes ?? "");
  const whatsappHref = buildWhatsAppHref(client.phone);

  return (
    <div>
      <div className="breadcrumb-row">
        <Link href="/clientes" className="breadcrumb-link">
          Clientes y prospectos
        </Link>
        <span>/</span>
        <span>{client.name}</span>
      </div>

      <div className="page-header">
        <div>
          <div className="page-eyebrow">
            Expediente del cliente ·{" "}
            {client.clientType === "EMPRESA" ? "Empresa" : "Persona física"}
          </div>
          <h1 className="page-title">{client.name}</h1>
          <div className="dossier-subline">
            <span className={`badge ${stageBadgeClass(client.stage)}`}>
              {STAGE_LABELS[client.stage as PipelineStage] ?? client.stage}
            </span>
            <span className="tabular" style={{ fontWeight: 600 }}>
              Valor estimado: {formatDOP(client.estimatedValue)}
            </span>
            <span>·</span>
            <span>Asesor: {client.assignedTo.name}</span>
          </div>
        </div>

        <div className="toolbar-actions">
          <div className="field-group" style={{ minWidth: 190 }}>
            <select
              aria-label="Cambiar etapa del cliente"
              className="field-input field-input-compact"
              value={client.stage}
              disabled={stageSaving}
              onChange={(e) =>
                handleStageSelect(e.target.value as PipelineStage)
              }
            >
              {PIPELINE_STAGES.map((st) => (
                <option key={st} value={st}>
                  Etapa: {STAGE_SHORT_LABELS[st]}
                </option>
              ))}
            </select>
          </div>
          <Link
            href={`/cotizaciones?new=1&clientId=${client.id}`}
            className="btn btn-primary"
          >
            Nueva cotización
          </Link>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => setEditOpen(true)}
          >
            Editar datos
          </button>
          <button
            type="button"
            className="btn btn-outline"
            disabled={deletingClient}
            onClick={handleDeleteClient}
          >
            {deletingClient ? "Eliminando..." : "Eliminar"}
          </button>
        </div>
      </div>

      {pageError && (
        <div className="error-box" style={{ marginBottom: 18 }}>
          {pageError}
        </div>
      )}

      {client.stage === "PERDIDO" && client.lossReason && (
        <div className="alert-banner" role="status">
          <div>
            <strong>Oportunidad marcada como Descartada:</strong>{" "}
            {client.lossReason}
          </div>
          <span className="badge badge-danger">Descartado</span>
        </div>
      )}

      {/* Próxima acción destacada */}
      <section className="next-action-banner" aria-label="Próxima acción">
        <div className="next-action-main">
          <div className="page-eyebrow">Próxima acción</div>
          {nextAction ? (
            <>
              <div className="next-action-title">{nextAction.note}</div>
              <div className="next-action-meta">
                <span
                  className={`badge ${
                    isNextOverdue ? "badge-danger" : "badge-gold"
                  }`}
                >
                  {isNextOverdue ? "Atrasado · " : "Programado para "}
                  {formatDateDO(nextAction.dueDate)}
                </span>
                <span>Responsable: {nextAction.userName}</span>
              </div>
            </>
          ) : (
            <div className="next-action-empty">
              No tienes un seguimiento pendiente con este cliente. Agenda el
              próximo contacto en el panel de seguimientos para mantener viva la
              propuesta.
            </div>
          )}
        </div>
        {nextAction && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => handleToggleFollowUp(nextAction.id, true)}
          >
            Marcar hecho
          </button>
        )}
      </section>

      <div className="dossier-grid">
        {/* Columna izquierda */}
        <div className="dossier-col">
          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Solicitud de viaje y notas</h2>
              <span className="badge badge-info">Bitácora del asesor</span>
            </div>
            <form onSubmit={handleSaveNotes} className="card-body">
              <div className="field-group">
                <label htmlFor="dossier-request" className="field-label">
                  ¿Qué viaje o servicio busca el cliente?
                </label>
                <textarea
                  id="dossier-request"
                  rows={3}
                  className="field-input"
                  placeholder="Destino, fechas de salida y regreso, pasajeros, régimen todo incluido o corporativo..."
                  value={requestDraft}
                  onChange={(e) => {
                    setRequestDraft(e.target.value);
                    setNotesSavedMsg(null);
                  }}
                />
              </div>

              <div className="field-group" style={{ marginTop: 14 }}>
                <label htmlFor="dossier-notes" className="field-label">
                  Notas internas
                </label>
                <textarea
                  id="dossier-notes"
                  rows={3}
                  className="field-input"
                  placeholder="Preferencias de hotel, acuerdos de pago o requerimientos fiscales (ej. E31 / B02)..."
                  value={notesDraft}
                  onChange={(e) => {
                    setNotesDraft(e.target.value);
                    setNotesSavedMsg(null);
                  }}
                />
              </div>

              <div className="inline-save-row">
                {notesSavedMsg ? (
                  <span className="badge badge-ok">{notesSavedMsg}</span>
                ) : (
                  <span style={{ fontSize: 12.5, color: "var(--ink-muted)" }}>
                    Actualizado el {formatDateDO(client.updatedAt)}
                  </span>
                )}
                <button
                  type="submit"
                  className={`btn btn-sm ${isNotesDirty ? "btn-primary" : "btn-outline"}`}
                  disabled={savingNotes}
                >
                  {savingNotes
                    ? "Guardando..."
                    : isNotesDirty
                      ? "Guardar cambios"
                      : "Guardar solicitud y notas"}
                </button>
              </div>
            </form>
          </section>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Seguimientos</h2>
              <span className="badge badge-gold">
                {client.followUps.filter((f) => !f.done).length} pendientes
              </span>
            </div>
            <div className="card-body">
              <form onSubmit={handleAddFollowUp} className="inline-add-form">
                <div className="field-group" style={{ minWidth: 155 }}>
                  <label htmlFor="fu-date" className="field-label">
                    Fecha
                  </label>
                  <input
                    id="fu-date"
                    type="date"
                    required
                    className="field-input"
                    value={fuDate}
                    onChange={(e) => setFuDate(e.target.value)}
                  />
                </div>
                <div className="field-group" style={{ flex: "1 1 220px", minWidth: 0 }}>
                  <label htmlFor="fu-note" className="field-label">
                    Acción por realizar
                  </label>
                  <input
                    id="fu-note"
                    type="text"
                    required
                    className="field-input"
                    placeholder="Ej.: Llamar para confirmar tarifa aérea"
                    value={fuNote}
                    onChange={(e) => setFuNote(e.target.value)}
                  />
                </div>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={fuSaving}
                  style={{ alignSelf: "flex-end" }}
                >
                  {fuSaving ? "Agregando..." : "Programar"}
                </button>
              </form>

              <div className="chip-row" style={{ marginTop: 10 }} aria-label="Atajos de fecha y acción">
                {[
                  { label: "Hoy", days: 0 },
                  { label: "Mañana", days: 1 },
                  { label: "+3 días", days: 3 },
                  { label: "+1 semana", days: 7 },
                ].map((opt) => {
                  const target = addDaysDateInput(opt.days);
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      className={`chip-btn ${fuDate === target ? "active" : ""}`}
                      onClick={() => setFuDate(target)}
                    >
                      {opt.label}
                    </button>
                  );
                })}
                {FOLLOWUP_NOTE_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`chip-btn ${fuNote === preset ? "active" : ""}`}
                    onClick={() => setFuNote(preset)}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              {client.followUps.length === 0 ? (
                <p className="empty-inline-note">
                  Todavía no hay seguimientos registrados para este cliente.
                </p>
              ) : (
                <div className="list-stack" style={{ marginTop: 16 }}>
                  {client.followUps.map((f) => {
                    const overdue =
                      !f.done && new Date(f.dueDate).getTime() < nowTs;
                    return (
                      <div
                        key={f.id}
                        className={`list-item ${f.done ? "is-done" : ""}`}
                      >
                        <div className="list-item-head">
                          <div className="followup-check-wrap">
                            <input
                              type="checkbox"
                              checked={f.done}
                              disabled={busyFollowUpId === f.id}
                              aria-label={`Marcar seguimiento "${f.note}" como hecho`}
                              onChange={(e) =>
                                handleToggleFollowUp(f.id, e.target.checked)
                              }
                            />
                            <span
                              className={`list-item-title ${
                                f.done ? "text-struck" : ""
                              }`}
                            >
                              {f.note}
                            </span>
                          </div>
                          <div className="followup-actions">
                            <span
                              className={`badge ${
                                f.done
                                  ? "badge-ok"
                                  : overdue
                                    ? "badge-danger"
                                    : "badge-info"
                              }`}
                            >
                              {f.done
                                ? `Hecho · ${formatDateDO(
                                    f.completedAt ?? f.dueDate
                                  )}`
                                : `${overdue ? "Atrasado · " : ""}${formatDateDO(
                                    f.dueDate
                                  )}`}
                            </span>
                            <button
                              type="button"
                              className="btn-link-muted"
                              disabled={busyFollowUpId === f.id}
                              onClick={() => handleDeleteFollowUp(f.id)}
                            >
                              {busyFollowUpId === f.id ? "Quitando..." : "Quitar"}
                            </button>
                          </div>
                        </div>
                        <div className="list-item-meta">
                          Responsable: {f.userName}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Cotizaciones vinculadas</h2>
              <Link
                href={`/cotizaciones?new=1&clientId=${client.id}`}
                className="btn btn-outline btn-sm"
              >
                + Nueva cotización
              </Link>
            </div>
            <div className="table-wrap desktop-table-only">
              <table className="data-table data-table-compact">
                <thead>
                  <tr>
                    <th>Número</th>
                    <th>Fecha</th>
                    <th>Estado</th>
                    <th className="num">Total</th>
                    <th className="num">Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {client.quotes.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="empty-table-cell">
                        Aún no se han emitido cotizaciones para este cliente.
                      </td>
                    </tr>
                  ) : (
                    client.quotes.map((q) => (
                      <tr key={q.id}>
                        <td>
                          <div className="tabular" style={{ fontWeight: 600 }}>
                            {q.quoteNumber}
                          </div>
                          <div style={{ fontSize: 11.5, color: "var(--ink-muted)" }}>
                            {q.itemsCount}{" "}
                            {q.itemsCount === 1 ? "partida" : "partidas"}
                          </div>
                        </td>
                        <td className="tabular">{formatDateDO(q.issueDate)}</td>
                        <td>
                          <span
                            className={`badge ${
                              QUOTE_STATUS_BADGE[q.status as QuoteStatus] ??
                              "badge-info"
                            }`}
                          >
                            {QUOTE_STATUS_LABELS[q.status as QuoteStatus] ??
                              q.status}
                          </span>
                        </td>
                        <td className="num tabular" style={{ fontWeight: 600 }}>
                          <div>{formatCurrency(q.total, q.currency)}</div>
                          {q.currency === "USD" && q.exchangeRate && (
                            <div style={{ fontSize: 11, color: "var(--ink-muted)", fontWeight: 400 }}>
                              ≈ {formatDOP(q.total * q.exchangeRate)}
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
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="mobile-cards-only">
              {client.quotes.length === 0 ? (
                <div className="empty-table-cell">
                  Aún no se han emitido cotizaciones para este cliente.
                </div>
              ) : (
                <div className="mobile-card-list">
                  {client.quotes.map((q) => (
                    <article key={q.id} className="mobile-data-card">
                      <div className="mobile-data-card-head">
                        <div>
                          <Link
                            href={`/cotizaciones/${q.id}`}
                            className="mobile-data-card-title tabular"
                          >
                            {q.quoteNumber}
                          </Link>
                          <div className="mobile-data-card-sub tabular">
                            {formatDateDO(q.issueDate)} · {q.itemsCount}{" "}
                            {q.itemsCount === 1 ? "partida" : "partidas"}
                          </div>
                        </div>
                        <span
                          className={`badge ${
                            QUOTE_STATUS_BADGE[q.status as QuoteStatus] ??
                            "badge-info"
                          }`}
                        >
                          {QUOTE_STATUS_LABELS[q.status as QuoteStatus] ??
                            q.status}
                        </span>
                      </div>
                      <div className="mobile-card-actions" style={{ justifyContent: "space-between", alignItems: "center" }}>
                        <div className="tabular">
                          <strong style={{ color: "var(--ink-navy)" }}>
                            {formatCurrency(q.total, q.currency)}
                          </strong>
                          {q.currency === "USD" && q.exchangeRate && (
                            <div style={{ fontSize: 11, color: "var(--ink-muted)" }}>
                              ≈ {formatDOP(q.total * q.exchangeRate)}
                            </div>
                          )}
                        </div>
                        <Link
                          href={`/cotizaciones/${q.id}`}
                          className="btn btn-outline btn-sm"
                          style={{ flex: "0 0 auto" }}
                        >
                          Abrir
                        </Link>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </section>

          {isAdmin && (
            <section className="card">
              <div className="card-header">
                <h2 className="card-title">Comprobantes fiscales emitidos</h2>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span className="badge badge-gold">DEMO</span>
                  <Link
                    href={`/facturacion/nueva?clientId=${client.id}`}
                    className="btn btn-outline btn-sm"
                  >
                    + Nueva factura
                  </Link>
                </div>
              </div>
              {client.invoices.length === 0 ? (
                <div className="card-body">
                  <p className="empty-inline-note" style={{ margin: 0 }}>
                    Aún no se han emitido comprobantes fiscales para este cliente.
                  </p>
                </div>
              ) : (
              <>
              <div className="table-wrap desktop-table-only">
                <table className="data-table data-table-compact">
                  <thead>
                    <tr>
                      <th>Factura</th>
                      <th>NCF / e-NCF</th>
                      <th>Fecha</th>
                      <th>Estado</th>
                      <th className="num">Total DOP</th>
                    </tr>
                  </thead>
                  <tbody>
                    {client.invoices.map((inv) => (
                      <tr key={inv.id}>
                        <td style={{ fontWeight: 600 }}>
                          <Link
                            href={`/facturacion/${inv.id}`}
                            style={{
                              textDecoration: "underline",
                              textDecorationColor: "var(--gold-light)",
                              textUnderlineOffset: "3px",
                            }}
                          >
                            {inv.invoiceNumber}
                          </Link>
                        </td>
                        <td className="tabular">
                          <div>{inv.ncf}</div>
                          <span className="badge badge-info">
                            {inv.ncfType}
                          </span>
                        </td>
                        <td className="tabular">{formatDateDO(inv.issueDate)}</td>
                        <td>
                          <span className="badge badge-gold">
                            {INVOICE_STATUS_LABELS[inv.status as InvoiceStatus] ??
                              inv.status}
                          </span>
                        </td>
                        <td className="num tabular" style={{ fontWeight: 600 }}>
                          {formatDOP(inv.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mobile-cards-only">
                <div className="mobile-card-list">
                  {client.invoices.map((inv) => (
                    <article key={inv.id} className="mobile-data-card">
                      <div className="mobile-data-card-head">
                        <div>
                          <Link
                            href={`/facturacion/${inv.id}`}
                            className="mobile-data-card-title tabular"
                          >
                            {inv.ncf}
                          </Link>
                          <div className="mobile-data-card-sub tabular">
                            {inv.invoiceNumber} · {formatDateDO(inv.issueDate)}
                          </div>
                        </div>
                        <span className="badge badge-info">{inv.ncfType}</span>
                      </div>
                      <div className="mobile-card-actions" style={{ justifyContent: "space-between", alignItems: "center" }}>
                        <strong className="tabular" style={{ color: "var(--ink-navy)" }}>
                          {formatDOP(inv.total)}
                        </strong>
                        <Link
                          href={`/facturacion/${inv.id}`}
                          className="btn btn-outline btn-sm"
                          style={{ flex: "0 0 auto" }}
                        >
                          Ver factura
                        </Link>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
              </>
              )}
            </section>
          )}
        </div>

        {/* Columna derecha */}
        <div className="dossier-col">
          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Datos de contacto y fiscales</h2>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setEditOpen(true)}
              >
                Editar
              </button>
            </div>
            <div className="card-body">
              <dl className="detail-list">
                <div className="detail-row">
                  <dt>Contacto</dt>
                  <dd>{client.contactName || "No especificado"}</dd>
                </div>
                <div className="detail-row">
                  <dt>RNC / Cédula</dt>
                  <dd>
                    {client.rncOrCedula ? (
                      <div>
                        <span className="tabular" style={{ fontWeight: 600 }}>
                          {client.rncOrCedula}
                        </span>
                        {rncCheck && (
                          <div
                            className={`rnc-hint ${
                              rncCheck.validFormat && rncCheck.validChecksum
                                ? "rnc-ok"
                                : "rnc-warn"
                            }`}
                          >
                            {rncCheck.validFormat && rncCheck.validChecksum
                              ? rncCheck.kind === "RNC_9"
                                ? "RNC con formato válido (verificación local)"
                                : "Cédula con formato válido (verificación local)"
                              : `Advertencia: ${rncCheck.warning}`}
                          </div>
                        )}
                      </div>
                    ) : (
                      "Sin RNC o cédula"
                    )}
                  </dd>
                </div>
                <div className="detail-row">
                  <dt>Teléfono</dt>
                  <dd>
                    {client.phone ? (
                      <div
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 8,
                          flexWrap: "wrap",
                        }}
                      >
                        <a
                          href={`tel:${client.phone.replace(/[^0-9+]/g, "")}`}
                          className="tabular"
                          style={{
                            fontWeight: 600,
                            color: "var(--ink-navy)",
                            textDecoration: "underline",
                            textDecorationColor: "var(--gold-light)",
                            textUnderlineOffset: "3px",
                          }}
                        >
                          {client.phone}
                        </a>
                        {whatsappHref && (
                          <a
                            href={whatsappHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="badge badge-ok"
                            style={{ textDecoration: "none" }}
                            title="Abrir conversación en WhatsApp"
                          >
                            WhatsApp ↗
                          </a>
                        )}
                      </div>
                    ) : (
                      "No registrado"
                    )}
                  </dd>
                </div>
                <div className="detail-row">
                  <dt>Correo</dt>
                  <dd>
                    {client.email ? (
                      <a
                        href={`mailto:${client.email}`}
                        style={{
                          color: "var(--ink-navy)",
                          textDecoration: "underline",
                          textDecorationColor: "var(--gold-light)",
                          textUnderlineOffset: "3px",
                          overflowWrap: "anywhere",
                        }}
                      >
                        {client.email}
                      </a>
                    ) : (
                      "No registrado"
                    )}
                  </dd>
                </div>
                <div className="detail-row">
                  <dt>Dirección</dt>
                  <dd>{client.address || "No registrada"}</dd>
                </div>
                <div className="detail-row">
                  <dt>Canal de origen</dt>
                  <dd>{client.source || "No indicado"}</dd>
                </div>
                <div className="detail-row">
                  <dt>Asesor responsable</dt>
                  <dd>{client.assignedTo.name}</dd>
                </div>
                <div className="detail-row">
                  <dt>Alta en CRM</dt>
                  <dd className="tabular">{formatDateDO(client.createdAt)}</dd>
                </div>
              </dl>
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Documentos y enlaces</h2>
              <span className="badge badge-info">
                {client.documents.length}
              </span>
            </div>
            <div className="card-body">
              {client.documents.length === 0 ? (
                <p className="empty-inline-note">
                  Sin vouchers, pasaportes o contratos enlazados todavía.
                </p>
              ) : (
                <div className="list-stack" style={{ marginBottom: 16 }}>
                  {client.documents.map((doc) => (
                    <div key={doc.id} className="list-item">
                      <div className="list-item-head">
                        <span className="list-item-title">{doc.name}</span>
                        <button
                          type="button"
                          className="btn-link-muted"
                          disabled={busyDocId === doc.id}
                          onClick={() => handleDeleteDocument(doc.id)}
                        >
                          {busyDocId === doc.id ? "Quitando..." : "Quitar"}
                        </button>
                      </div>
                      {doc.note && <p className="list-item-note">{doc.note}</p>}
                      <div className="list-item-meta">
                        {doc.url ? (
                          <a
                            href={doc.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="doc-external-link"
                          >
                            Abrir enlace del documento ↗
                          </a>
                        ) : (
                          <span>Nota documental</span>
                        )}{" "}
                        · {formatDateDO(doc.createdAt)}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handleAddDocument} className="stacked-subform">
                <div className="field-group">
                  <label htmlFor="doc-name" className="field-label">
                    Nombre del documento
                  </label>
                  <input
                    id="doc-name"
                    type="text"
                    required
                    className="field-input"
                    placeholder="Ej.: Voucher hotel, Copia de cédula, Contrato firmado"
                    value={docName}
                    onChange={(e) => setDocName(e.target.value)}
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="doc-url" className="field-label">
                    Enlace (opcional)
                  </label>
                  <input
                    id="doc-url"
                    type="text"
                    inputMode="url"
                    className="field-input"
                    placeholder="https://... o drive.google.com/..."
                    value={docUrl}
                    onChange={(e) => setDocUrl(e.target.value)}
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="doc-note" className="field-label">
                    Referencia o nota breve
                  </label>
                  <input
                    id="doc-note"
                    type="text"
                    className="field-input"
                    placeholder="Ej.: Localizador #YT-8841"
                    value={docNote}
                    onChange={(e) => setDocNote(e.target.value)}
                  />
                </div>
                <button
                  type="submit"
                  className="btn btn-outline btn-sm"
                  disabled={docSaving}
                >
                  {docSaving ? "Guardando..." : "+ Agregar documento"}
                </button>
              </form>
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Historial de etapas</h2>
              <span className="badge badge-info">
                {client.stageHistory.length}
              </span>
            </div>
            <div className="card-body">
              {client.stageHistory.length === 0 ? (
                <p className="empty-inline-note">
                  Sin movimientos de etapa registrados.
                </p>
              ) : (
                <ol className="timeline-list">
                  {client.stageHistory.map((h) => (
                    <li key={h.id} className="timeline-item">
                      <div className="timeline-head">
                        <span className={`badge ${stageBadgeClass(h.toStage)}`}>
                          {STAGE_SHORT_LABELS[h.toStage as PipelineStage] ??
                            h.toStage}
                        </span>
                        <span className="timeline-date tabular">
                          {formatDateDO(h.createdAt)}
                        </span>
                      </div>
                      <div className="timeline-transition">
                        {h.fromStage
                          ? `Desde ${
                              STAGE_SHORT_LABELS[h.fromStage as PipelineStage] ??
                              h.fromStage
                            }`
                          : "Registro inicial"}
                        {" · "}por {h.changedByName}
                      </div>
                      {h.reason && (
                        <div className="timeline-reason">{h.reason}</div>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <h2 className="card-title">Historial cronológico completo</h2>
              <span className="badge badge-gold">
                {visibleActivityLogs.length} eventos
              </span>
            </div>
            <div className="card-body">
              {visibleActivityLogs.length === 0 ? (
                <p className="empty-inline-note">
                  Todavía no hay actividad registrada en esta ficha. Cada cambio
                  de etapa, nota, seguimiento
                  {isAdmin ? ", cotización o factura" : " o cotización"} quedará
                  anotado aquí.
                </p>
              ) : (
                <ol className="timeline-list">
                  {visibleActivityLogs.map((act) => (
                    <li key={act.id} className="timeline-item">
                      <div className="timeline-head">
                        <span
                          className={`badge ${
                            ACTIVITY_ACTION_BADGE[act.action] ?? "badge-info"
                          }`}
                        >
                          {ACTIVITY_ACTION_LABELS[act.action] ?? act.action}
                        </span>
                        <span className="timeline-date tabular">
                          {formatDateTimeDO(act.createdAt)}
                        </span>
                      </div>
                      <div className="timeline-reason">{act.detail}</div>
                      <div className="timeline-transition">
                        Por {act.actorName}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </section>
        </div>
      </div>

      <ClientFormModal
        open={editOpen}
        mode="edit"
        initialValues={{
          id: client.id,
          name: client.name,
          contactName: client.contactName ?? "",
          rncOrCedula: client.rncOrCedula ?? "",
          clientType:
            client.clientType === "EMPRESA" ? "EMPRESA" : "PERSONA",
          phone: client.phone ?? "",
          email: client.email ?? "",
          address: client.address ?? "",
          source: client.source ?? "",
          stage: (PIPELINE_STAGES.includes(client.stage as PipelineStage)
            ? client.stage
            : "SOSPECHOSO") as PipelineStage,
          estimatedValue: String(client.estimatedValue),
          requestSummary: client.requestSummary ?? "",
          notes: client.notes ?? "",
          assignedToId: client.assignedToId,
        }}
        vendors={vendors}
        isAdmin={isAdmin}
        currentUserId={currentUserId}
        onClose={() => setEditOpen(false)}
        onSaved={() => {
          setEditOpen(false);
          void reloadClient();
        }}
      />

      <LossReasonModal
        open={lossModalOpen}
        clientName={client.name}
        loading={stageSaving}
        error={lossError}
        onCancel={() => {
          setLossModalOpen(false);
          setLossError(null);
        }}
        onConfirm={async (reason) => {
          const ok = await submitStageChange("PERDIDO", reason);
          if (ok) setLossModalOpen(false);
        }}
      />
    </div>
  );
}
