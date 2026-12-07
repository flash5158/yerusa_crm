"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  PIPELINE_STAGES,
  STAGE_LABELS,
  type PipelineStage,
  validateRncOrCedula,
} from "@/lib/constants";
import { redirectToLoginIfUnauthorized } from "@/lib/client-api";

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
  const router = useRouter();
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

  // Clave del formulario cargado (crear, o el id del cliente en edición).
  // El padre pasa un objeto initialValues nuevo en cada render; sin esta
  // guarda, el efecto de abajo resetearía el formulario y borraría los
  // cambios no guardados ante cualquier re-render del padre.
  const loadedForRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open) {
      loadedForRef.current = null;
      return;
    }
    const key = mode === "edit" ? (initialValues?.id ?? "edit") : "create";
    if (loadedForRef.current === key) return;
    loadedForRef.current = key;
    setError(null);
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
        initialValues?.estimatedValue !== undefined
          ? String(initialValues.estimatedValue)
          : "0",
      requestSummary: initialValues?.requestSummary ?? "",
      notes: initialValues?.notes ?? "",
      assignedToId: initialValues?.assignedToId || currentUserId,
    });
  }, [open, initialValues, currentUserId, mode]);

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

      if (redirectToLoginIfUnauthorized(res, router)) {
        setSaving(false);
        return;
      }
      const data = await res.json().catch(() => ({}));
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

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="client-modal-title"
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
                Nombre completo o razón social *
              </label>
              <input
                id="cf-name"
                type="text"
                required
                className="field-input"
                placeholder="Ej.: Familia Guzmán Ortiz / Caribe Tours SRL"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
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
              <label htmlFor="cf-contact" className="field-label">
                Persona de contacto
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

            <div className="field-group">
              <label htmlFor="cf-rnc" className="field-label">
                RNC (9 dígitos) o Cédula (11 dígitos)
              </label>
              <input
                id="cf-rnc"
                type="text"
                className="field-input"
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
              <label htmlFor="cf-phone" className="field-label">
                Teléfono / WhatsApp
              </label>
              <input
                id="cf-phone"
                type="text"
                className="field-input"
                placeholder="(809) 450-1200"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>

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
              <label htmlFor="cf-source" className="field-label">
                Canal de origen
              </label>
              <input
                id="cf-source"
                list="client-source-options"
                className="field-input"
                value={form.source}
                onChange={(e) => setForm({ ...form, source: e.target.value })}
              />
              <datalist id="client-source-options">
                {SOURCE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt} />
                ))}
              </datalist>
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
                value={form.estimatedValue}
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
            <label htmlFor="cf-request" className="field-label">
              Solicitud de viaje (¿Qué viaje o servicio busca?)
            </label>
            <textarea
              id="cf-request"
              rows={2}
              className="field-input"
              placeholder="Destino, fechas tentativas, cantidad de pasajeros, categoría de hotel o requerimientos corporativos..."
              value={form.requestSummary}
              onChange={(e) =>
                setForm({ ...form, requestSummary: e.target.value })
              }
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
