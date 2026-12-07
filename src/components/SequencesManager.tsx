"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { NCF_TYPES, formatDateDO } from "@/lib/constants";
import { isNeverExpiringNcfType } from "@/lib/invoices";
import { redirectToLoginIfUnauthorized } from "@/lib/client-api";

export interface SequenceRow {
  id: string;
  series: string;
  ncfType: string;
  description: string;
  rangeStart: number;
  rangeEnd: number;
  nextNumber: number;
  expiresAt: string | null;
  active: boolean;
  isDemo: boolean;
  neverExpires: boolean;
  nextNcfPreview: string | null;
  invoicesCount: number;
  creditNotesCount: number;
  health: {
    totalRange: number;
    usedCount: number;
    remaining: number;
    percentRemaining: number;
    isExhausted: boolean;
    isExpired: boolean;
    isLow: boolean;
    canIssue: boolean;
  };
}

interface SequencesManagerProps {
  initialSequences: SequenceRow[];
  isAdmin: boolean;
}

export function SequencesManager({
  initialSequences,
  isAdmin,
}: SequencesManagerProps) {
  const router = useRouter();
  const [sequences, setSequences] = useState<SequenceRow[]>(initialSequences);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSeq, setEditingSeq] = useState<SequenceRow | null>(null);

  const [series, setSeries] = useState<"E" | "B">("E");
  const [ncfType, setNcfType] = useState<string>("E31");
  const [description, setDescription] = useState<string>("");
  const [rangeStart, setRangeStart] = useState<string>("1");
  const [rangeEnd, setRangeEnd] = useState<string>("100");
  const [nextNumber, setNextNumber] = useState<string>("1");
  const [expiresAt, setExpiresAt] = useState<string>(
    `${new Date().getFullYear() + 1}-12-31`
  );
  const [active, setActive] = useState<boolean>(true);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [busySeqId, setBusySeqId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SequenceRow | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    if (!deleteTarget) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !deleteBusy) {
        setDeleteTarget(null);
        setDeleteError(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [deleteTarget, deleteBusy]);

  const neverExpiresSelected = isNeverExpiringNcfType(ncfType);

  const seriesTypeOptions = useMemo(
    () => NCF_TYPES.filter((t) => t.series === series),
    [series]
  );

  const alertsCount = useMemo(
    () =>
      sequences.filter(
        (s) =>
          s.active &&
          (s.health.isLow || s.health.isExhausted || s.health.isExpired)
      ).length,
    [sequences]
  );

  const activeAvailableCount = useMemo(
    () => sequences.filter((s) => s.health.canIssue).length,
    [sequences]
  );

  async function reloadSequences() {
    const res = await fetch("/api/sequences");
    if (!res.ok) {
      redirectToLoginIfUnauthorized(res, router);
      return;
    }
    const data = await res.json().catch(() => null);
    if (!data || !Array.isArray(data.sequences)) return;
    setSequences(
      data.sequences.map(
        (s: {
          id: string;
          series: string;
          ncfType: string;
          description: string;
          rangeStart: number;
          rangeEnd: number;
          nextNumber: number;
          expiresAt: string | null;
          active: boolean;
          isDemo: boolean;
          neverExpires: boolean;
          nextNcfPreview: string | null;
          _count?: { invoices: number; creditNotes: number };
          health: SequenceRow["health"];
        }) => ({
          id: s.id,
          series: s.series,
          ncfType: s.ncfType,
          description: s.description,
          rangeStart: s.rangeStart,
          rangeEnd: s.rangeEnd,
          nextNumber: s.nextNumber,
          expiresAt: s.expiresAt,
          active: s.active,
          isDemo: s.isDemo,
          neverExpires: s.neverExpires,
          nextNcfPreview: s.nextNcfPreview,
          invoicesCount: s._count?.invoices ?? 0,
          creditNotesCount: s._count?.creditNotes ?? 0,
          health: s.health,
        })
      )
    );
    router.refresh();
  }

  function openCreateModal() {
    setEditingSeq(null);
    setError(null);
    setSeries("E");
    setNcfType("E31");
    setDescription("");
    setRangeStart("1");
    setRangeEnd("100");
    setNextNumber("1");
    setExpiresAt(`${new Date().getFullYear() + 1}-12-31`);
    setActive(true);
    setModalOpen(true);
  }

  function openEditModal(seq: SequenceRow) {
    setEditingSeq(seq);
    setError(null);
    setSeries(seq.series === "E" ? "E" : "B");
    setNcfType(seq.ncfType);
    setDescription(seq.description);
    setRangeStart(String(seq.rangeStart));
    setRangeEnd(String(seq.rangeEnd));
    setNextNumber(String(seq.nextNumber));
    setExpiresAt(
      seq.expiresAt
        ? seq.expiresAt.slice(0, 10)
        : `${new Date().getFullYear() + 1}-12-31`
    );
    setActive(seq.active);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);

    try {
      const payload = {
        series,
        ncfType,
        description: description.trim() || undefined,
        rangeStart: Number(rangeStart),
        rangeEnd: Number(rangeEnd),
        nextNumber: Number(nextNumber),
        expiresAt: neverExpiresSelected ? null : expiresAt,
        active,
      };

      const url = editingSeq
        ? `/api/sequences/${editingSeq.id}`
        : "/api/sequences";
      const method = editingSeq ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (redirectToLoginIfUnauthorized(res, router)) {
        setSaving(false);
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "No se pudo guardar la secuencia.");
        setSaving(false);
        return;
      }

      setSaving(false);
      setModalOpen(false);
      await reloadSequences();
    } catch {
      setError("Error de conexión al guardar la secuencia.");
      setSaving(false);
    }
  }

  async function handleToggleActive(seq: SequenceRow) {
    if (busySeqId) return;
    setBusySeqId(seq.id);
    setPageError(null);
    try {
      const res = await fetch(`/api/sequences/${seq.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !seq.active }),
      });
      if (redirectToLoginIfUnauthorized(res, router)) return;
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setPageError(
          data.error || "No se pudo actualizar el estado de la secuencia."
        );
        return;
      }
      await reloadSequences();
    } catch {
      setPageError("Error de conexión al actualizar la secuencia.");
    } finally {
      setBusySeqId(null);
    }
  }

  function openDeleteModal(seq: SequenceRow) {
    setDeleteError(null);
    setDeleteTarget(seq);
  }

  async function confirmDelete() {
    if (!deleteTarget || deleteBusy) return;
    const seq = deleteTarget;
    setDeleteBusy(true);
    setPageError(null);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/sequences/${seq.id}`, {
        method: "DELETE",
      });
      if (redirectToLoginIfUnauthorized(res, router)) return;
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        const msg = data.error || "No se pudo eliminar la secuencia.";
        setDeleteError(msg);
        setPageError(msg);
        return;
      }
      setDeleteTarget(null);
      setDeleteError(null);
      await reloadSequences();
    } catch {
      const msg = "Error de conexión al eliminar la secuencia.";
      setDeleteError(msg);
      setPageError(msg);
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div>
      <div className="breadcrumb-row">
        <Link href="/facturacion" className="breadcrumb-link">
          Facturación
        </Link>
        <span>/</span>
        <span>Secuencias NCF y e-NCF</span>
      </div>

      <div className="page-header">
        <div>
          <div className="page-eyebrow">Control de rangos DGII · Borradores (sin envío a DGII)</div>
          <h1 className="page-title">Secuencias NCF y e-NCF</h1>
          <p className="page-subtitle">
            Administración de rangos autorizados por tipo de comprobante, alertas
            de agotamiento (&lt;10%) y bloqueo automático fuera de rango o
            vencimiento.
          </p>
        </div>

        <div className="toolbar-actions">
          <Link href="/facturacion/nueva" className="btn btn-outline">
            Emitir factura
          </Link>
          {isAdmin && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={openCreateModal}
            >
              + Nueva secuencia
            </button>
          )}
        </div>
      </div>

      <div className="alert-banner" role="status">
        <div>
          <strong>Reglas de vigencia DGII:</strong> Las secuencias{" "}
          <strong>B02 / E32</strong> (Consumo), <strong>B04 / E34</strong>{" "}
          (Notas de Crédito) y <strong>B12</strong> (Registro Único de Ingresos,
          sin par E) <strong>no vencen</strong>. Los demás tipos vencen hasta el
          31 de diciembre del año siguiente. Solo existen los 10 tipos E
          oficiales (E31–E34, E41, E43–E47; nunca E42 ni E35–E40).
        </div>
        {!isAdmin && <span className="badge badge-info">Solo lectura</span>}
      </div>

      {pageError && (
        <div className="error-box" style={{ marginBottom: 16 }}>
          {pageError}
        </div>
      )}

      <section className="kpi-grid kpi-grid-3" style={{ marginBottom: 20 }}>
        <div className="kpi-card">
          <div className="kpi-label">Secuencias operativas</div>
          <div className="kpi-value tabular">{activeAvailableCount}</div>
          <div className="kpi-note">
            Activas, vigentes y con números disponibles
          </div>
        </div>

        <div className="kpi-card accent-gold">
          <div className="kpi-label">Alertas activas (&lt;10% / vencidas)</div>
          <div className="kpi-value tabular">{alertsCount}</div>
          <div className="kpi-note">
            Solicite nuevos lotes en la OFV antes de quedarse sin NCF
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Total configuradas</div>
          <div className="kpi-value tabular">{sequences.length}</div>
          <div className="kpi-note">Series B (11 car.) y E (13 car.)</div>
        </div>
      </section>

      <section className="card">
        <div className="table-wrap desktop-table-only">
          <table className="data-table">
            <thead>
              <tr>
                <th>Tipo</th>
                <th>Descripción</th>
                <th>Rango</th>
                <th>Próximo NCF</th>
                <th>Disponibilidad</th>
                <th>Vence</th>
                <th>Estado</th>
                {isAdmin && <th className="num">Acciones</th>}
              </tr>
            </thead>
            <tbody>
              {sequences.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 8 : 7} className="empty-table-cell">
                    Todavía no hay rangos NCF configurados. Registra un lote
                    autorizado en la Oficina Virtual o cree una secuencia de
                    borrador con «+ Nueva secuencia». Las secuencias creadas aquí
                    solo sirven para borradores: para facturar de verdad hacen
                    falta secuencias NCF reales autorizadas por la DGII.
                  </td>
                </tr>
              ) : (
                sequences.map((seq) => {
                  const statusBadge = !seq.active
                    ? { cls: "badge-info", label: "Inactiva" }
                    : seq.health.isExhausted
                      ? { cls: "badge-danger", label: "Agotada (Bloqueada)" }
                      : seq.health.isExpired
                        ? { cls: "badge-danger", label: "Vencida (Bloqueada)" }
                        : seq.health.isLow
                          ? { cls: "badge-warn", label: "Alerta <10%" }
                          : { cls: "badge-ok", label: "Disponible" };

                  return (
                    <tr key={seq.id}>
                      <td>
                        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 3 }}>
                          <span className="badge badge-info">{seq.ncfType}</span>
                          <span style={{ fontSize: 11.5, color: "var(--ink-muted)" }}>
                            Serie {seq.series}
                          </span>
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 500, color: "var(--ink-navy)" }}>
                          {seq.description}
                        </div>
                        <div style={{ fontSize: 11.5, color: "var(--ink-muted)" }}>
                          {seq.invoicesCount + seq.creditNotesCount} comprobantes
                          emitidos
                        </div>
                      </td>
                      <td className="tabular">
                        {seq.rangeStart} – {seq.rangeEnd}
                        <div style={{ fontSize: 11.5, color: "var(--ink-muted)" }}>
                          Total: {seq.health.totalRange}
                        </div>
                      </td>
                      <td className="tabular" style={{ fontWeight: 600 }}>
                        {seq.nextNcfPreview ?? "Sin cupo"}
                      </td>
                      <td style={{ minWidth: 120 }}>
                        <div
                          className="tabular"
                          style={{
                            fontSize: 12,
                            fontWeight: 600,
                            marginBottom: 4,
                          }}
                        >
                          {seq.health.remaining} / {seq.health.totalRange} (
                          {seq.health.percentRemaining}%)
                        </div>
                        <div className="funnel-track">
                          <div
                            className={`funnel-fill ${
                              seq.health.isExhausted
                                ? "stage-perdido"
                                : seq.health.isLow
                                  ? "stage-contrato"
                                  : "stage-cerrado"
                            }`}
                            style={{ width: `${seq.health.percentRemaining}%` }}
                          />
                        </div>
                      </td>
                      <td className="tabular">
                        {seq.neverExpires || !seq.expiresAt ? (
                          <span className="badge badge-gold">No vence</span>
                        ) : (
                          formatDateDO(seq.expiresAt)
                        )}
                      </td>
                      <td>
                        <span className={`badge ${statusBadge.cls}`}>
                          {statusBadge.label}
                        </span>
                      </td>
                      {isAdmin && (
                        <td className="num">
                          <div
                            style={{
                              display: "inline-flex",
                              flexWrap: "wrap",
                              justifyContent: "flex-end",
                              gap: 5,
                              alignItems: "center",
                            }}
                          >
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => openEditModal(seq)}
                            >
                              Editar
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              disabled={busySeqId === seq.id}
                              onClick={() => handleToggleActive(seq)}
                            >
                              {busySeqId === seq.id
                                ? "Guardando..."
                                : seq.active
                                  ? "Desactivar"
                                  : "Activar"}
                            </button>
                            {seq.invoicesCount + seq.creditNotesCount === 0 && (
                              <button
                                type="button"
                                className="btn-link-muted"
                                onClick={() => openDeleteModal(seq)}
                              >
                                Eliminar
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="mobile-cards-only">
          {sequences.length === 0 ? (
            <div className="empty-table-cell">
              Todavía no hay rangos NCF configurados. Registra un lote
              autorizado en la Oficina Virtual o cree una secuencia de
              borrador con «+ Nueva secuencia». Las secuencias creadas aquí solo
              sirven para borradores: para facturar de verdad hacen falta
              secuencias NCF reales autorizadas por la DGII.
            </div>
          ) : (
            <div className="mobile-card-list">
              {sequences.map((seq) => {
                const statusBadge = !seq.active
                  ? { cls: "badge-info", label: "Inactiva" }
                  : seq.health.isExhausted
                    ? { cls: "badge-danger", label: "Agotada (Bloqueada)" }
                    : seq.health.isExpired
                      ? { cls: "badge-danger", label: "Vencida (Bloqueada)" }
                      : seq.health.isLow
                        ? { cls: "badge-warn", label: "Alerta <10%" }
                        : { cls: "badge-ok", label: "Disponible" };

                return (
                  <article key={seq.id} className="mobile-data-card">
                    <div className="mobile-data-card-head">
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span className="badge badge-info">{seq.ncfType}</span>
                        <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                          Serie {seq.series}
                        </span>
                      </div>
                      <span className={`badge ${statusBadge.cls}`}>
                        {statusBadge.label}
                      </span>
                    </div>

                    <div>
                      <div className="mobile-data-card-title">{seq.description}</div>
                      <div className="mobile-data-card-sub">
                        {seq.invoicesCount + seq.creditNotesCount} comprobantes emitidos
                      </div>
                    </div>

                    <div>
                      <div
                        className="tabular"
                        style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 4 }}
                      >
                        Disponibilidad: {seq.health.remaining} / {seq.health.totalRange} (
                        {seq.health.percentRemaining}%)
                      </div>
                      <div className="funnel-track">
                        <div
                          className={`funnel-fill ${
                            seq.health.isExhausted
                              ? "stage-perdido"
                              : seq.health.isLow
                                ? "stage-contrato"
                                : "stage-cerrado"
                          }`}
                          style={{ width: `${seq.health.percentRemaining}%` }}
                        />
                      </div>
                    </div>

                    <div className="mobile-card-grid">
                      <div className="mobile-card-kv">
                        <div className="mobile-card-k">Próximo NCF</div>
                        <div className="mobile-card-v tabular" style={{ fontWeight: 700 }}>
                          {seq.nextNcfPreview ?? "Sin cupo"}
                        </div>
                      </div>
                      <div className="mobile-card-kv">
                        <div className="mobile-card-k">Vigencia</div>
                        <div className="mobile-card-v tabular">
                          {seq.neverExpires || !seq.expiresAt
                            ? "No vence"
                            : formatDateDO(seq.expiresAt)}
                        </div>
                      </div>
                    </div>

                    {isAdmin && (
                      <div className="mobile-card-actions">
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => openEditModal(seq)}
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          disabled={busySeqId === seq.id}
                          onClick={() => handleToggleActive(seq)}
                        >
                          {busySeqId === seq.id
                            ? "Guardando..."
                            : seq.active
                              ? "Desactivar"
                              : "Activar"}
                        </button>
                        {seq.invoicesCount + seq.creditNotesCount === 0 && (
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => openDeleteModal(seq)}
                          >
                            Eliminar
                          </button>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {modalOpen && isAdmin && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="seq-modal-title"
        >
          <div className="modal-card modal-card-wide">
            <div className="modal-header">
              <div>
                <div className="page-eyebrow">Administración NCF</div>
                <h2 id="seq-modal-title" className="modal-title">
                  {editingSeq
                    ? `Editar secuencia ${editingSeq.ncfType}`
                    : "Registrar nueva secuencia NCF / e-NCF"}
                </h2>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setModalOpen(false)}
                disabled={saving}
              >
                Cancelar
              </button>
            </div>

            <form onSubmit={handleSave} className="modal-body">
              {error && (
                <div className="error-box" style={{ marginBottom: 14 }}>
                  {error}
                </div>
              )}

              <div className="form-grid-2">
                <div className="field-group">
                  <label htmlFor="seq-series" className="field-label">
                    Serie *
                  </label>
                  <select
                    id="seq-series"
                    className="field-input"
                    disabled={Boolean(editingSeq)}
                    value={series}
                    onChange={(e) => {
                      const nextSeries = e.target.value === "B" ? "B" : "E";
                      setSeries(nextSeries);
                      setNcfType(nextSeries === "E" ? "E31" : "B01");
                    }}
                  >
                    <option value="E">Serie E (Electrónica e-CF)</option>
                    <option value="B">Serie B (Tradicional)</option>
                  </select>
                </div>

                <div className="field-group">
                  <label htmlFor="seq-type" className="field-label">
                    Tipo NCF *
                  </label>
                  <select
                    id="seq-type"
                    className="field-input"
                    disabled={Boolean(editingSeq)}
                    value={ncfType}
                    onChange={(e) => setNcfType(e.target.value)}
                  >
                    {seriesTypeOptions.map((t) => (
                      <option key={t.code} value={t.code}>
                        {t.code} — {t.name}
                        {t.neverExpires ? " (No vence)" : ""}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="field-group" style={{ marginTop: 14 }}>
                <label htmlFor="seq-desc" className="field-label">
                  Descripción
                </label>
                <input
                  id="seq-desc"
                  type="text"
                  className="field-input"
                  placeholder="Ej.: Borrador e-CF Crédito Fiscal"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div className="form-grid-3" style={{ marginTop: 14 }}>
                <div className="field-group">
                  <label htmlFor="seq-start" className="field-label">
                    Desde *
                  </label>
                  <input
                    id="seq-start"
                    type="number"
                    min="1"
                    required
                    className="field-input tabular"
                    value={rangeStart}
                    onChange={(e) => setRangeStart(e.target.value)}
                  />
                </div>

                <div className="field-group">
                  <label htmlFor="seq-end" className="field-label">
                    Hasta *
                  </label>
                  <input
                    id="seq-end"
                    type="number"
                    min="1"
                    required
                    className="field-input tabular"
                    value={rangeEnd}
                    onChange={(e) => setRangeEnd(e.target.value)}
                  />
                </div>

                <div className="field-group">
                  <label htmlFor="seq-next" className="field-label">
                    Siguiente número *
                  </label>
                  <input
                    id="seq-next"
                    type="number"
                    min="1"
                    required
                    className="field-input tabular"
                    value={nextNumber}
                    onChange={(e) => setNextNumber(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-grid-2" style={{ marginTop: 14 }}>
                <div className="field-group">
                  <label htmlFor="seq-exp" className="field-label">
                    Fecha de vencimiento{" "}
                    {neverExpiresSelected ? "(No aplica)" : "*"}
                  </label>
                  <input
                    id="seq-exp"
                    type="date"
                    disabled={neverExpiresSelected}
                    required={!neverExpiresSelected}
                    className="field-input"
                    value={neverExpiresSelected ? "" : expiresAt}
                    onChange={(e) => setExpiresAt(e.target.value)}
                  />
                  {neverExpiresSelected && (
                    <div style={{ fontSize: 12, color: "var(--gold)" }}>
                      {ncfType} no tiene fecha de vencimiento por norma DGII.
                    </div>
                  )}
                </div>

                <div className="field-group" style={{ justifyContent: "center" }}>
                  <label
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      marginTop: 18,
                      cursor: "pointer",
                      fontSize: 14,
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={(e) => setActive(e.target.checked)}
                    />
                    <span>Secuencia activa para emisión</span>
                  </label>
                </div>
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setModalOpen(false)}
                  disabled={saving}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={saving}
                >
                  {saving ? "Guardando..." : "Guardar secuencia"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="seq-delete-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deleteBusy) {
              setDeleteTarget(null);
              setDeleteError(null);
            }
          }}
        >
          <div className="modal-card">
            <div className="modal-header">
              <div>
                <div className="page-eyebrow">Confirmar eliminación</div>
                <h2 id="seq-delete-title" className="modal-title">
                  Eliminar secuencia
                </h2>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setDeleteTarget(null);
                  setDeleteError(null);
                }}
                disabled={deleteBusy}
              >
                Cancelar
              </button>
            </div>

            <div className="modal-body">
              <p className="modal-lead">
                ¿Eliminar la secuencia{" "}
                <strong>
                  {deleteTarget.ncfType} ({deleteTarget.rangeStart}–
                  {deleteTarget.rangeEnd})
                </strong>
                ? Esta acción no se puede deshacer.
              </p>

              {deleteError && (
                <div className="error-box" style={{ marginBottom: 14 }}>
                  {deleteError}
                </div>
              )}

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => {
                    setDeleteTarget(null);
                    setDeleteError(null);
                  }}
                  disabled={deleteBusy}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={confirmDelete}
                  disabled={deleteBusy}
                >
                  {deleteBusy ? "Eliminando..." : "Eliminar"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
