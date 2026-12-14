"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  PIPELINE_STAGES,
  STAGE_LABELS,
  type PipelineStage,
  validateRncOrCedula,
} from "@/lib/constants";

export interface ClientFormValues {
  id?: string;
  name: string;
  contactName: string;
  rncOrCedula: string;
  clientType: "PERSONA" | "EMPRESA";
  phone: string;
  email: string;
  address: string;
  source: string;
  stage: PipelineStage;
  lossReason: string;
  estimatedValue: string;
  requestSummary: string;
  notes: string;
  assignedToId: string;
}

interface VendorOption {
  id: string;
  name: string;
}

interface ClientFormModalProps {
  open: boolean;
  mode: "create" | "edit";
  initialValues?: Partial<ClientFormValues>;
  vendors: VendorOption[];
  isAdmin: boolean;
  currentUserId: string;
  onClose: () => void;
  onSaved: (savedClientId: string) => void;
}

const SOURCE_OPTIONS = [
  "Referido",
  "WhatsApp",
  "Instagram",
  "Corporativo",
  "Web",
  "Llamada directa",
];

export function ClientFormModal({
  open,
  mode,
  initialValues,
  vendors,
  isAdmin,
  currentUserId,
  onClose,
  onSaved,
}: ClientFormModalProps) {
  const [form, setForm] = useState<ClientFormValues>({
    name: "",
    contactName: "",
    rncOrCedula: "",
    clientType: "PERSONA",
    phone: "",
    email: "",
    address: "",
    source: "WhatsApp",
    stage: "SOSPECHOSO",
    lossReason: "",
    estimatedValue: "0",
    requestSummary: "",
    notes: "",
    assignedToId: currentUserId,
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showOptional, setShowOptional] = useState(mode === "edit");

  useEffect(() => {
    if (!open) return;
    setError(null);
    const estNum =
      initialValues?.estimatedValue !== undefined
        ? Number(initialValues.estimatedValue)
        : 0;
    const hasOptionalInit =
      mode === "edit" ||
      Boolean(
        initialValues?.email ||
          initialValues?.rncOrCedula ||
          initialValues?.address ||
          initialValues?.notes ||
          (initialValues?.stage && initialValues.stage !== "SOSPECHOSO") ||
          (Number.isFinite(estNum) && estNum > 0)
      );
    setShowOptional(hasOptionalInit);
    setForm({
      id: initialValues?.id,
      name: initialValues?.name ?? "",
      contactName: initialValues?.contactName ?? "",
      rncOrCedula: initialValues?.rncOrCedula ?? "",
      clientType:
        initialValues?.clientType === "EMPRESA" ? "EMPRESA" : "PERSONA",
      phone: initialValues?.phone ?? "",
      email: initialValues?.email ?? "",
      address: initialValues?.address ?? "",
      source: initialValues?.source ?? "WhatsApp",
      stage:
        initialValues?.stage &&
        (PIPELINE_STAGES as readonly string[]).includes(initialValues.stage)
          ? initialValues.stage
          : "SOSPECHOSO",
      lossReason: initialValues?.lossReason ?? "",
      estimatedValue:
        Number.isFinite(estNum) && estNum > 0 ? String(estNum) : "",
      requestSummary: initialValues?.requestSummary ?? "",
      notes: initialValues?.notes ?? "",
      assignedToId: initialValues?.assignedToId || currentUserId,
    });
  }, [open, mode, initialValues, currentUserId]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(ev: KeyboardEvent) {
      if (ev.key === "Escape" && !saving) {
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, saving, onClose]);

  const rncValidation = useMemo(() => {
    if (!form.rncOrCedula.trim()) return null;
    return validateRncOrCedula(form.rncOrCedula);
  }, [form.rncOrCedula]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!form.name.trim()) {
      setError("El nombre del cliente o empresa es obligatorio.");
      return;
    }

    if (
      mode === "create" &&
      form.stage === "PERDIDO" &&
      form.lossReason.trim().length < 3
    ) {
      setShowOptional(true);
      setError("Indica el motivo de descarte para guardar en etapa Descartado.");
      return;
    }

    setSaving(true);
    try {
      const endpoint =
        mode === "edit" && form.id
          ? `/api/clients/${form.id}`
          : "/api/clients";
      const method = mode === "edit" ? "PATCH" : "POST";

      const payload: Record<string, unknown> = {
        name: form.name.trim(),
        contactName: form.contactName.trim(),
        rncOrCedula: form.rncOrCedula.trim(),
        clientType: form.clientType,
        phone: form.phone.trim(),
        email: form.email.trim(),
        address: form.address.trim(),
        source: form.source.trim(),
        estimatedValue: Number(form.estimatedValue || 0),
        requestSummary: form.requestSummary.trim(),
        notes: form.notes.trim(),
      };

      if (isAdmin) {
        payload.assignedToId = form.assignedToId;
      }

      if (mode === "create") {
        payload.stage = form.stage;
        if (form.stage === "PERDIDO") {
          payload.lossReason = form.lossReason.trim();
        }
      }

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudo guardar la ficha del cliente.");
        setSaving(false);
        return;
      }

      setSaving(false);
      onSaved(data.client.id);
    } catch {
      setError("Error de conexión al guardar los datos.");
      setSaving(false);
    }
  }

  const optionalFilledCount = [
    form.email.trim(),
    form.rncOrCedula.trim(),
    form.address.trim(),
    form.notes.trim(),
    Number(form.estimatedValue || 0) > 0 ? "1" : "",
    form.clientType === "PERSONA" && form.contactName.trim() ? "1" : "",
  ].filter(Boolean).length;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="client-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="modal-card modal-card-wide">
        <div className="modal-header">
          <div>
            <div className="page-eyebrow">
              {mode === "create" ? "Nueva oportunidad" : "Editar expediente"}
            </div>
            <h2 id="client-modal-title" className="modal-title">
              {mode === "create"
                ? "Registrar cliente o prospecto"
                : "Actualizar datos del cliente"}
            </h2>
          </div>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={onClose}
            disabled={saving}
          >
            Cerrar
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-body">
          {error && (
            <div className="error-box" style={{ marginBottom: 16 }}>
              {error}
            </div>
          )}

          <div className="form-grid-2">
            <div className="field-group">
              <label htmlFor="cf-name" className="field-label">
                {form.clientType === "EMPRESA"
                  ? "Razón social o empresa *"
                  : "Nombre completo *"}
              </label>
              <input
                id="cf-name"
                type="text"
                required
                autoFocus
                className="field-input"
                placeholder={
                  form.clientType === "EMPRESA"
                    ? "Ej.: Caribe Tours SRL"
                    : "Ej.: Familia Guzmán Ortiz"
                }
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>

            <div className="field-group">
              <label htmlFor="cf-phone" className="field-label">
                Teléfono / WhatsApp
              </label>
              <input
                id="cf-phone"
                type="tel"
                inputMode="tel"
                className="field-input"
                placeholder="(809) 450-1200"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>

            <div className="field-group">
              <label htmlFor="cf-type" className="field-label">
                Tipo de cliente
              </label>
              <select
                id="cf-type"
                className="field-input"
                value={form.clientType}
                onChange={(e) =>
                  setForm({
                    ...form,
                    clientType:
                      e.target.value === "EMPRESA" ? "EMPRESA" : "PERSONA",
                  })
                }
              >
                <option value="PERSONA">Persona física / Viajero</option>
                <option value="EMPRESA">Empresa / Corporativo</option>
              </select>
            </div>

            <div className="field-group">
              <label htmlFor="cf-source" className="field-label">
                Canal de origen
              </label>
              <input
                id="cf-source"
                list="client-source-options"
                className="field-input"
                placeholder="WhatsApp, Referido, Instagram..."
                value={form.source}
                onChange={(e) => setForm({ ...form, source: e.target.value })}
              />
              <datalist id="client-source-options">
                {SOURCE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt} />
                ))}
              </datalist>
            </div>

            {form.clientType === "EMPRESA" && (
              <div className="field-group">
                <label htmlFor="cf-contact" className="field-label">
                  Persona de contacto en la empresa
                </label>
                <input
                  id="cf-contact"
                  type="text"
                  className="field-input"
                  placeholder="Ej.: Lic. Laura Peña"
                  value={form.contactName}
                  onChange={(e) =>
                    setForm({ ...form, contactName: e.target.value })
                  }
                />
              </div>
            )}

            {isAdmin && (
              <div className="field-group">
                <label htmlFor="cf-vendor" className="field-label">
                  Asesor asignado
                </label>
                <select
                  id="cf-vendor"
                  className="field-input"
                  value={form.assignedToId}
                  onChange={(e) =>
                    setForm({ ...form, assignedToId: e.target.value })
                  }
                >
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="chip-row" style={{ marginTop: 10 }} aria-label="Canales rápidos">
            {SOURCE_OPTIONS.map((opt) => (
              <button
                key={opt}
                type="button"
                className={`chip-btn ${form.source === opt ? "active" : ""}`}
                onClick={() => setForm({ ...form, source: opt })}
              >
                {opt}
              </button>
            ))}
          </div>

          <div className="field-group" style={{ marginTop: 14 }}>
            <label htmlFor="cf-request" className="field-label">
              Solicitud de viaje (¿Qué viaje o servicio busca?)
            </label>
            <textarea
              id="cf-request"
              rows={2}
              className="field-input"
              placeholder="Destino, fechas tentativas, cantidad de pasajeros, hotel..."
              value={form.requestSummary}
              onChange={(e) =>
                setForm({ ...form, requestSummary: e.target.value })
              }
            />
          </div>

          <button
            type="button"
            className="optional-section-toggle"
            aria-expanded={showOptional}
            onClick={() => setShowOptional((v) => !v)}
          >
            <span>
              {showOptional ? "▾" : "▸"} Más datos opcionales (correo, RNC/cédula,
              valor estimado, dirección, notas)
            </span>
            {optionalFilledCount > 0 && (
              <span className="badge badge-info tabular">
                {optionalFilledCount}{" "}
                {optionalFilledCount === 1 ? "dato" : "datos"}
              </span>
            )}
          </button>

          {showOptional && (
            <div style={{ marginTop: 14 }}>
              <div className="form-grid-2">
                <div className="field-group">
                  <label htmlFor="cf-email" className="field-label">
                    Correo electrónico
                  </label>
                  <input
                    id="cf-email"
                    type="email"
                    className="field-input"
                    placeholder="nombre@correo.com"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                </div>

                <div className="field-group">
                  <label htmlFor="cf-rnc" className="field-label">
                    RNC (9 dígitos) o Cédula (11 dígitos)
                  </label>
                  <input
                    id="cf-rnc"
                    type="text"
                    className="field-input tabular"
                    placeholder="Ej.: 131000002 o 00100000018"
                    value={form.rncOrCedula}
                    onChange={(e) =>
                      setForm({ ...form, rncOrCedula: e.target.value })
                    }
                  />
                  {rncValidation && (
                    <div
                      className={`rnc-hint ${
                        rncValidation.validFormat && rncValidation.validChecksum
                          ? "rnc-ok"
                          : "rnc-warn"
                      }`}
                    >
                      {rncValidation.validFormat && rncValidation.validChecksum
                        ? rncValidation.kind === "RNC_9"
                          ? "Formato y dígito verificador de RNC válidos (verificación local)."
                          : "Formato y dígito verificador de cédula válidos (verificación local)."
                        : `Advertencia: ${rncValidation.warning} (No impide guardar).`}
                    </div>
                  )}
                </div>

                <div className="field-group">
                  <label htmlFor="cf-value" className="field-label">
                    Valor estimado del viaje (DOP)
                  </label>
                  <input
                    id="cf-value"
                    type="number"
                    min="0"
                    step="0.01"
                    className="field-input tabular"
                    placeholder="0.00"
                    value={form.estimatedValue}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) =>
                      setForm({ ...form, estimatedValue: e.target.value })
                    }
                  />
                </div>

                {mode === "create" && (
                  <div className="field-group">
                    <label htmlFor="cf-stage" className="field-label">
                      Etapa inicial del túnel
                    </label>
                    <select
                      id="cf-stage"
                      className="field-input"
                      value={form.stage}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          stage: e.target.value as PipelineStage,
                        })
                      }
                    >
                      {PIPELINE_STAGES.map((st) => (
                        <option key={st} value={st}>
                          {STAGE_LABELS[st]}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {form.clientType === "PERSONA" && (
                  <div className="field-group">
                    <label htmlFor="cf-contact" className="field-label">
                      Contacto alternativo (opcional)
                    </label>
                    <input
                      id="cf-contact"
                      type="text"
                      className="field-input"
                      placeholder="Ej.: Esposo/a o asistente"
                      value={form.contactName}
                      onChange={(e) =>
                        setForm({ ...form, contactName: e.target.value })
                      }
                    />
                  </div>
                )}
              </div>

              {mode === "create" && form.stage === "PERDIDO" && (
                <div className="field-group" style={{ marginTop: 14 }}>
                  <label htmlFor="cf-loss" className="field-label">
                    Motivo de descarte (obligatorio)
                  </label>
                  <input
                    id="cf-loss"
                    type="text"
                    className="field-input"
                    placeholder="Explica brevemente por qué no avanzó esta oportunidad"
                    value={form.lossReason}
                    onChange={(e) =>
                      setForm({ ...form, lossReason: e.target.value })
                    }
                  />
                </div>
              )}

              <div className="field-group" style={{ marginTop: 14 }}>
                <label htmlFor="cf-address" className="field-label">
                  Dirección
                </label>
                <input
                  id="cf-address"
                  type="text"
                  className="field-input"
                  placeholder="Sector, calle, ciudad (ej. Piantini, Santo Domingo)"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
              </div>

              <div className="field-group" style={{ marginTop: 14 }}>
                <label htmlFor="cf-notes" className="field-label">
                  Notas internas del asesor
                </label>
                <textarea
                  id="cf-notes"
                  rows={2}
                  className="field-input"
                  placeholder="Preferencias de viaje, método de pago o detalles fiscales (ej. requiere E31)."
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </div>
            </div>
          )}

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-outline"
              onClick={onClose}
              disabled={saving}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={saving}
            >
              {saving
                ? "Guardando..."
                : mode === "create"
                  ? "Registrar cliente"
                  : "Guardar cambios"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
