"use client";

import React, { useEffect, useState } from "react";

interface LossReasonModalProps {
  open: boolean;
  clientName: string;
  loading?: boolean;
  error?: string | null;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}

const LOSS_SUGGESTIONS = [
  "Presupuesto fuera de alcance",
  "Cambio de fecha del viaje",
  "Eligió otra agencia",
  "Sin respuesta tras seguimiento",
];

export function LossReasonModal({
  open,
  clientName,
  loading = false,
  error = null,
  onCancel,
  onConfirm,
}: LossReasonModalProps) {
  const [reason, setReason] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setReason("");
      setLocalError(null);
    }
  }, [open, clientName]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(ev: KeyboardEvent) {
      if (ev.key === "Escape" && !loading) {
        onCancel();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, loading, onCancel]);

  if (!open) return null;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = reason.trim();
    if (trimmed.length < 3) {
      setLocalError(
        "Por favor escribe el motivo de descarte (al menos 3 caracteres)."
      );
      return;
    }
    setLocalError(null);
    onConfirm(trimmed);
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="loss-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) onCancel();
      }}
    >
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <div className="page-eyebrow">Cierre de oportunidad</div>
            <h2 id="loss-modal-title" className="modal-title">
              Mover a Descartado
            </h2>
          </div>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={onCancel}
            disabled={loading}
          >
            Cancelar
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-body">
          <p className="modal-lead">
            Estás marcando a <strong>{clientName}</strong> como{" "}
            <strong>Descartado</strong>. Registrar el motivo real ayuda al equipo de
            Yerusa Traveler&apos;s a mejorar propuestas y retomar el contacto si
            cambia la fecha del viaje.
          </p>

          <div className="chip-row" aria-label="Motivos frecuentes">
            {LOSS_SUGGESTIONS.map((item) => (
              <button
                key={item}
                type="button"
                className={`chip-btn ${reason === item ? "active" : ""}`}
                onClick={() => {
                  setReason(item);
                  setLocalError(null);
                }}
              >
                {item}
              </button>
            ))}
          </div>

          <div className="field-group" style={{ marginTop: 14 }}>
            <label htmlFor="loss-reason-input" className="field-label">
              Motivo de descarte (obligatorio)
            </label>
            <textarea
              id="loss-reason-input"
              rows={3}
              className="field-input"
              placeholder="Ej.: Pospuso el viaje familiar para el próximo verano por agenda laboral."
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (localError) setLocalError(null);
              }}
              required
            />
          </div>

          {(localError || error) && (
            <div className="error-box" style={{ marginTop: 12 }}>
              {localError || error}
            </div>
          )}

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-outline"
              onClick={onCancel}
              disabled={loading}
            >
              Volver
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={loading}
            >
              {loading ? "Guardando cambio..." : "Confirmar etapa Descartado"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
