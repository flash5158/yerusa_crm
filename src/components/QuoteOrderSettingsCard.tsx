"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  formatOrderNumber,
  normalizeOrderPrefix,
  type QuoteOrderSettings,
} from "@/lib/order-format";

interface QuoteOrderSettingsCardProps {
  initialSettings: QuoteOrderSettings;
  isAdmin: boolean;
}

export function QuoteOrderSettingsCard({
  initialSettings,
  isAdmin,
}: QuoteOrderSettingsCardProps) {
  const router = useRouter();
  const [prefix, setPrefix] = useState(initialSettings.prefix);
  const [nextNumber, setNextNumber] = useState(
    String(initialSettings.nextNumber)
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const parsedNum = Number.parseInt(nextNumber, 10);
  const livePreview = formatOrderNumber(
    prefix,
    Number.isFinite(parsedNum) && parsedNum >= 1
      ? parsedNum
      : initialSettings.nextNumber
  );

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSavedMsg(null);
    setSaving(true);

    try {
      const normalizedPrefix = normalizeOrderPrefix(prefix);
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prefix: normalizedPrefix,
          nextNumber: Number.parseInt(nextNumber, 10),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudo guardar la numeración.");
        setSaving(false);
        return;
      }

      setPrefix(data.quoteOrder.prefix);
      setNextNumber(String(data.quoteOrder.nextNumber));
      setSavedMsg(
        `Numeración actualizada. La próxima cotización recibirá la orden ${data.quoteOrder.preview}.`
      );
      router.refresh();
    } catch {
      setError("Error de conexión al guardar la numeración.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="card" style={{ marginBottom: 24 }}>
      <div className="card-header">
        <div>
          <h2 className="card-title">
            Numeración de cotizaciones (Orden # visible al cliente)
          </h2>
        </div>
        <span className="badge badge-gold tabular">
          Próxima orden: {livePreview}
        </span>
      </div>

      <div className="card-body">
        {error && (
          <div className="error-box" style={{ marginBottom: 14 }}>
            {error}
          </div>
        )}
        {savedMsg && (
          <div className="alert-banner" role="status" style={{ marginBottom: 14 }}>
            <div>
              <strong>Configuración guardada:</strong> {savedMsg}
            </div>
          </div>
        )}

        {isAdmin ? (
          <form onSubmit={handleSave}>
            <div className="form-grid-3">
              <div className="field-group">
                <label htmlFor="so-prefix" className="field-label">
                  Prefijo de orden *
                </label>
                <input
                  id="so-prefix"
                  type="text"
                  required
                  maxLength={10}
                  className="field-input tabular"
                  placeholder="SO"
                  value={prefix}
                  onChange={(e) => setPrefix(e.target.value.toUpperCase())}
                />
                <div className="field-hint">
                  Serie comercial visible en la hoja (ej.: SO).
                </div>
              </div>

              <div className="field-group">
                <label htmlFor="so-next" className="field-label">
                  Próximo número *
                </label>
                <input
                  id="so-next"
                  type="number"
                  required
                  min={1}
                  max={99999999}
                  step={1}
                  className="field-input tabular"
                  placeholder="8113"
                  value={nextNumber}
                  onChange={(e) => setNextNumber(e.target.value)}
                />
                <div className="field-hint">
                  Número correlativo consecutivo sin duplicados (ej.: 8113).
                </div>
              </div>

              <div className="field-group">
                <span className="field-label">Formato aplicado</span>
                <div
                  className="field-static-note tabular"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                  }}
                >
                  <strong style={{ color: "var(--ink-navy)" }}>
                    {livePreview}
                  </strong>
                  <span style={{ fontSize: 12 }}>
                    Ref. interna: COT-{new Date().getFullYear()}-####
                  </span>
                </div>
              </div>
            </div>

            <div className="modal-actions" style={{ marginTop: 14, paddingTop: 14 }}>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={saving}
              >
                {saving ? "Guardando..." : "Guardar numeración de órdenes"}
              </button>
            </div>
          </form>
        ) : (
          <div style={{ fontSize: 13.5, color: "var(--ink-body)", lineHeight: 1.55 }}>
            La próxima cotización generará el número de orden{" "}
            <strong className="tabular">{livePreview}</strong> (conservando la
            referencia interna <code>COT-AAAA-####</code>). Solo la
            administración puede modificar esta secuencia.
          </div>
        )}
      </div>
    </section>
  );
}
