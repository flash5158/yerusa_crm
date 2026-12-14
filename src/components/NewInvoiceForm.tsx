"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  COMPANY_INFO,
  NCF_TYPES,
  type TaxTreatment,
  addDaysDateInput,
  formatCurrency,
  formatDOP,
  formatDateDO,
  round2,
  validateRncOrCedula,
} from "@/lib/constants";
import { RFCE_THRESHOLD_DOP } from "@/lib/invoices";
import {
  QuoteItemsEditor,
  type EditableQuoteItem,
} from "./QuoteItemsEditor";

export interface ClientOption {
  id: string;
  name: string;
  clientType: string;
  rncOrCedula: string | null;
}

export interface AcceptedQuoteOption {
  id: string;
  quoteNumber: string;
  clientId: string;
  clientName: string;
  currency: string;
  exchangeRate: number | null;
  originalTotal: number;
  total: number;
  notes: string | null;
  items: EditableQuoteItem[];
}

export interface SequenceAvailabilityRow {
  id: string;
  series: string;
  ncfType: string;
  description: string;
  rangeStart: number;
  rangeEnd: number;
  nextNumber: number;
  expiresAt: string | null;
  active: boolean;
  remaining: number;
  totalRange: number;
  percentRemaining: number;
  isExpired: boolean;
  isExhausted: boolean;
  isLow: boolean;
  canIssue: boolean;
  nextNcfPreview: string | null;
}

interface NewInvoiceFormProps {
  clients: ClientOption[];
  acceptedQuotes: AcceptedQuoteOption[];
  sequences: SequenceAvailabilityRow[];
  initialClientId?: string;
  initialQuoteId?: string;
  isAdmin?: boolean;
}

// Excluye B04/E34 porque las Notas de Crédito requieren NCF modificado desde la factura original
const INVOICEABLE_TYPES = NCF_TYPES.filter(
  (t) => t.code !== "B04" && t.code !== "E34"
);

function formatQuoteInvoiceNotes(q: AcceptedQuoteOption | undefined): string {
  if (!q) return "";
  const usdRef =
    q.currency === "USD" && q.exchangeRate
      ? `Original ${formatCurrency(q.originalTotal, "USD")} @ tasa ${q.exchangeRate.toFixed(2)} DOP/USD · `
      : "";
  return q.notes
    ? `${q.notes} (${usdRef}Desde cotización ${q.quoteNumber})`
    : `${usdRef}Emitida desde cotización ${q.quoteNumber}`;
}

export function NewInvoiceForm({
  clients,
  acceptedQuotes,
  sequences,
  initialClientId,
  initialQuoteId,
  isAdmin = false,
}: NewInvoiceFormProps) {
  const router = useRouter();

  const initialQuote = initialQuoteId
    ? acceptedQuotes.find((q) => q.id === initialQuoteId)
    : undefined;

  const initialClient = initialQuote
    ? clients.find((c) => c.id === initialQuote.clientId)
    : initialClientId
      ? clients.find((c) => c.id === initialClientId)
      : clients[0];

  const [sourceMode, setSourceMode] = useState<"CLIENT" | "QUOTE">(
    initialQuote ? "QUOTE" : "CLIENT"
  );
  const [selectedQuoteId, setSelectedQuoteId] = useState<string>(
    initialQuote?.id ?? acceptedQuotes[0]?.id ?? ""
  );
  const [clientId, setClientId] = useState<string>(
    initialClient?.id ?? ""
  );
  const [buyerName, setBuyerName] = useState<string>(
    initialClient?.name ?? ""
  );
  const [buyerRncOrCedula, setBuyerRncOrCedula] = useState<string>(
    initialClient?.rncOrCedula ?? ""
  );

  const [series, setSeries] = useState<"E" | "B">("E");
  const [ncfType, setNcfType] = useState<string>(
    initialClient?.clientType === "EMPRESA" ? "E31" : "E32"
  );
  const [paymentType, setPaymentType] = useState<"CONTADO" | "CREDITO">(
    "CONTADO"
  );
  const [dueDate, setDueDate] = useState<string>("");
  const [notes, setNotes] = useState<string>(() =>
    formatQuoteInvoiceNotes(initialQuote)
  );

  const [items, setItems] = useState<EditableQuoteItem[]>(
    initialQuote?.items.length
      ? initialQuote.items
      : [
          {
            description: "",
            quantity: 1,
            unitPrice: 0,
            taxTreatment: "GRAVADO_18" as TaxTreatment,
          },
        ]
  );

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errorBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (error && errorBoxRef.current) {
      errorBoxRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [error]);

  function applyClientDefaults(targetClientId: string) {
    const c = clients.find((item) => item.id === targetClientId);
    if (!c) return;
    setBuyerName(c.name);
    setBuyerRncOrCedula(c.rncOrCedula ?? "");
    if (c.clientType === "EMPRESA") {
      setNcfType(series === "E" ? "E31" : "B01");
    } else {
      setNcfType(series === "E" ? "E32" : "B02");
    }
  }

  function handleSelectQuote(qId: string) {
    setSelectedQuoteId(qId);
    const q = acceptedQuotes.find((item) => item.id === qId);
    if (!q) return;
    setClientId(q.clientId);
    applyClientDefaults(q.clientId);
    setItems(
      q.items.map((it) => ({
        description: it.description,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        taxTreatment: it.taxTreatment,
      }))
    );
    setNotes(formatQuoteInvoiceNotes(q));
  }

  function handleSeriesChange(nextSeries: "E" | "B") {
    setSeries(nextSeries);
    const currentInfo = INVOICEABLE_TYPES.find((t) => t.code === ncfType);
    if (nextSeries === "E") {
      const paired = currentInfo?.electronicPair;
      setNcfType(
        paired && paired !== "E34" ? paired : "E32"
      );
    } else {
      const reversePair = INVOICEABLE_TYPES.find(
        (t) => t.electronicPair === ncfType
      );
      setNcfType(reversePair ? reversePair.code : "B02");
    }
  }

  const seriesTypes = useMemo(
    () => INVOICEABLE_TYPES.filter((t) => t.series === series),
    [series]
  );

  const matchingSequences = useMemo(
    () => sequences.filter((s) => s.ncfType === ncfType),
    [sequences, ncfType]
  );

  const activeAvailableSequence = useMemo(
    () => matchingSequences.find((s) => s.canIssue) ?? null,
    [matchingSequences]
  );

  const rncValidation = useMemo(() => {
    const trimmed = buyerRncOrCedula.trim();
    if (!trimmed) return null;
    return validateRncOrCedula(trimmed);
  }, [buyerRncOrCedula]);

  const selectedQuote = useMemo(
    () =>
      sourceMode === "QUOTE"
        ? acceptedQuotes.find((q) => q.id === selectedQuoteId) ?? null
        : null,
    [sourceMode, acceptedQuotes, selectedQuoteId]
  );

  const effectiveItems = selectedQuote ? selectedQuote.items : items;

  const computedTotal = useMemo(() => {
    if (selectedQuote) {
      return round2(selectedQuote.total);
    }
    let taxable = 0;
    let exempt = 0;
    let itbis = 0;
    for (const item of effectiveItems) {
      const qty = Number.isFinite(item.quantity) ? item.quantity : 0;
      const price = Number.isFinite(item.unitPrice) ? item.unitPrice : 0;
      const sub = round2(qty * price);
      if (item.taxTreatment === "GRAVADO_18") {
        taxable = round2(taxable + sub);
        itbis = round2(itbis + round2(sub * COMPANY_INFO.itbisRate));
      } else {
        exempt = round2(exempt + sub);
      }
    }
    return round2(taxable + exempt + itbis);
  }, [selectedQuote, effectiveItems]);

  const isE32Rfce = ncfType === "E32" && computedTotal < RFCE_THRESHOLD_DOP;
  const requiresBuyerRnc = ncfType === "B01" || ncfType === "E31";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!clientId) {
      setError("Debe seleccionar un cliente.");
      return;
    }
    if (!activeAvailableSequence) {
      setError(
        isAdmin
          ? `No hay una secuencia activa y vigente disponible para ${ncfType}. Revise Secuencias NCF antes de emitir.`
          : `No hay una secuencia activa y vigente disponible para ${ncfType}. Solicita a un administrador configurar un rango autorizado.`
      );
      return;
    }
    if (!buyerName.trim()) {
      setError("Debe indicar el nombre o razón social en factura.");
      return;
    }
    if (requiresBuyerRnc && !buyerRncOrCedula.replace(/[^0-9]/g, "")) {
      setError(
        "Para Crédito Fiscal (B01 o E31) debe indicar el RNC o cédula del comprador."
      );
      return;
    }
    if (sourceMode === "CLIENT") {
      if (effectiveItems.length === 0) {
        setError("Debe agregar al menos una partida a la factura.");
        return;
      }
      for (let i = 0; i < effectiveItems.length; i++) {
        const it = effectiveItems[i];
        if (!it.description.trim()) {
          setError(`La partida #${i + 1} requiere una descripción.`);
          return;
        }
        if (!Number.isFinite(it.quantity) || it.quantity <= 0) {
          setError(`La cantidad de la partida #${i + 1} debe ser mayor que cero.`);
          return;
        }
        if (!Number.isFinite(it.unitPrice) || it.unitPrice < 0) {
          setError(`El precio unitario de la partida #${i + 1} debe ser válido.`);
          return;
        }
      }
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId,
          quoteId: sourceMode === "QUOTE" && selectedQuoteId ? selectedQuoteId : null,
          ncfSeries: series,
          ncfType,
          buyerName: buyerName.trim(),
          buyerRncOrCedula: buyerRncOrCedula.trim() || null,
          paymentType,
          dueDate:
            paymentType === "CREDITO" && dueDate ? `${dueDate}T23:59:59` : null,
          notes: notes.trim() || null,
          items: effectiveItems,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudo emitir el comprobante.");
        setSubmitting(false);
        return;
      }

      router.push(`/facturacion/${data.invoice.id}`);
      router.refresh();
    } catch {
      setError("Error de conexión al emitir la factura.");
      setSubmitting(false);
    }
  }

  return (
    <div>
      <div className="breadcrumb-row">
        <Link href="/facturacion" className="breadcrumb-link">
          Facturación
        </Link>
        <span>/</span>
        <span>Nueva factura</span>
      </div>

      <div className="page-header">
        <div>
          <div className="page-eyebrow">Emisión fiscal DGII · Modo DEMO</div>
          <h1 className="page-title">Emitir nuevo comprobante</h1>
          <p className="page-subtitle">
            Asigna automáticamente el siguiente NCF / e-NCF de la secuencia
            vigente y calcula el ITBIS (18%) línea por línea.
          </p>
        </div>
        {isAdmin && (
          <div className="toolbar-actions">
            <Link href="/facturacion/secuencias" className="btn btn-outline">
              Ver secuencias NCF
            </Link>
          </div>
        )}
      </div>

      {error && (
        <div
          ref={errorBoxRef}
          className="error-box"
          style={{ marginBottom: 18 }}
          role="alert"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate>
        <div className="dossier-grid" style={{ marginBottom: 20 }}>
          <div className="dossier-col">
            {/* Origen y cliente */}
            <section className="card">
              <div className="card-header">
                <h2 className="card-title">1. Cliente u origen comercial</h2>
                <div className="segmented-control">
                  <button
                    type="button"
                    className={`segmented-btn ${
                      sourceMode === "CLIENT" ? "active" : ""
                    }`}
                    onClick={() => setSourceMode("CLIENT")}
                  >
                    Desde cliente
                  </button>
                  <button
                    type="button"
                    className={`segmented-btn ${
                      sourceMode === "QUOTE" ? "active" : ""
                    }`}
                    disabled={acceptedQuotes.length === 0}
                    onClick={() => {
                      setSourceMode("QUOTE");
                      if (selectedQuoteId) {
                        handleSelectQuote(selectedQuoteId);
                      } else if (acceptedQuotes[0]) {
                        handleSelectQuote(acceptedQuotes[0].id);
                      }
                    }}
                  >
                    Cotización aceptada ({acceptedQuotes.length})
                  </button>
                </div>
              </div>

              <div className="card-body">
                {sourceMode === "QUOTE" && (
                  <div className="field-group" style={{ marginBottom: 14 }}>
                    <label htmlFor="inv-quote" className="field-label">
                      Cotización aceptada (pendiente de facturar)
                    </label>
                    <select
                      id="inv-quote"
                      className="field-input"
                      value={selectedQuoteId}
                      onChange={(e) => handleSelectQuote(e.target.value)}
                    >
                      {acceptedQuotes.map((q) => (
                        <option key={q.id} value={q.id}>
                          {q.quoteNumber} — {q.clientName} ({formatDOP(q.total)}
                          {q.currency === "USD" && q.exchangeRate
                            ? ` · desde ${formatCurrency(q.originalTotal, "USD")} @ ${q.exchangeRate.toFixed(2)}`
                            : ""}
                          )
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="form-grid-2">
                  <div className="field-group">
                    <label htmlFor="inv-client" className="field-label">
                      Cliente en CRM *
                    </label>
                    <select
                      id="inv-client"
                      className="field-input"
                      value={clientId}
                      disabled={sourceMode === "QUOTE"}
                      onChange={(e) => {
                        setClientId(e.target.value);
                        applyClientDefaults(e.target.value);
                      }}
                    >
                      {clients.length === 0 && (
                        <option value="">Sin clientes disponibles</option>
                      )}
                      {clients.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.clientType === "EMPRESA" ? "Empresa" : "Persona"})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="field-group">
                    <label htmlFor="inv-buyer-name" className="field-label">
                      Razón social / Nombre en factura *
                    </label>
                    <input
                      id="inv-buyer-name"
                      type="text"
                      required
                      className="field-input"
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                    />
                  </div>
                </div>

                <div className="form-grid-2" style={{ marginTop: 14 }}>
                  <div className="field-group">
                    <label htmlFor="inv-rnc" className="field-label">
                      RNC (9 dígitos) o Cédula (11 dígitos){" "}
                      {requiresBuyerRnc ? "*" : "(opcional en consumo)"}
                    </label>
                    <input
                      id="inv-rnc"
                      type="text"
                      className="field-input tabular"
                      placeholder="Ej.: 131000002 o 00100000018"
                      value={buyerRncOrCedula}
                      onChange={(e) => setBuyerRncOrCedula(e.target.value)}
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
                            ? "RNC con formato y dígito verificador válidos (verificación local)."
                            : "Cédula con formato y dígito verificador válidos (verificación local)."
                          : `${rncValidation.warning} (No bloquea la emisión).`}
                      </div>
                    )}
                  </div>

                  <div className="field-group">
                    <label htmlFor="inv-pay" className="field-label">
                      Condición de pago
                    </label>
                    <select
                      id="inv-pay"
                      className="field-input"
                      value={paymentType}
                      onChange={(e) => {
                        const nextPay =
                          e.target.value === "CREDITO" ? "CREDITO" : "CONTADO";
                        setPaymentType(nextPay);
                        if (nextPay === "CREDITO" && !dueDate) {
                          setDueDate(addDaysDateInput(30));
                        }
                      }}
                    >
                      <option value="CONTADO">Contado</option>
                      <option value="CREDITO">Crédito</option>
                    </select>
                  </div>
                </div>

                {paymentType === "CREDITO" && (
                  <div className="field-group" style={{ marginTop: 14, maxWidth: 280 }}>
                    <label htmlFor="inv-due" className="field-label">
                      Fecha límite de pago
                    </label>
                    <input
                      id="inv-due"
                      type="date"
                      className="field-input"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                    />
                    <div className="chip-row" style={{ marginTop: 6 }}>
                      {[15, 30].map((days) => {
                        const target = addDaysDateInput(days);
                        return (
                          <button
                            key={days}
                            type="button"
                            className={`chip-btn ${dueDate === target ? "active" : ""}`}
                            onClick={() => setDueDate(target)}
                          >
                            +{days} días
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Columna derecha: Serie NCF y secuencia */}
          <div className="dossier-col">
            <section className="card">
              <div className="card-header">
                <h2 className="card-title">2. Serie y tipo NCF</h2>
                <span className="badge badge-gold">Catálogo oficial DGII</span>
              </div>
              <div className="card-body">
                <div className="field-group" style={{ marginBottom: 14 }}>
                  <label className="field-label">Serie de emisión</label>
                  <div className="radio-card-group">
                    <label
                      className={`radio-card ${series === "E" ? "selected" : ""}`}
                    >
                      <input
                        type="radio"
                        name="series"
                        value="E"
                        checked={series === "E"}
                        onChange={() => handleSeriesChange("E")}
                      />
                      <div>
                        <div className="radio-card-title">
                          Serie E · Comprobante Electrónico (e-CF DEMO)
                        </div>
                        <div className="radio-card-sub">
                          13 caracteres (E + tipo + 10 dígitos). Genera XML v1.0 en
                          estado BORRADOR. Solo los 10 tipos vigentes (sin E42 ni
                          E35–E40).
                        </div>
                      </div>
                    </label>

                    <label
                      className={`radio-card ${series === "B" ? "selected" : ""}`}
                    >
                      <input
                        type="radio"
                        name="series"
                        value="B"
                        checked={series === "B"}
                        onChange={() => handleSeriesChange("B")}
                      />
                      <div>
                        <div className="radio-card-title">
                          Serie B · Comprobante Tradicional (Norma 06-2018)
                        </div>
                        <div className="radio-card-sub">
                          11 caracteres (B + tipo + 8 dígitos). Impresión física
                          local (Emitida local). B12 no tiene par electrónico.
                        </div>
                      </div>
                    </label>
                  </div>
                </div>

                <div className="field-group" style={{ marginBottom: 14 }}>
                  <label htmlFor="inv-ncf-type" className="field-label">
                    Tipo de comprobante fiscal
                  </label>
                  <select
                    id="inv-ncf-type"
                    className="field-input"
                    value={ncfType}
                    onChange={(e) => setNcfType(e.target.value)}
                  >
                    {seriesTypes.map((t) => (
                      <option key={t.code} value={t.code}>
                        {t.code} — {t.name}
                        {t.neverExpires ? " (No vence)" : ""}
                      </option>
                    ))}
                  </select>
                  <div
                    style={{
                      fontSize: 12,
                      color: "var(--ink-muted)",
                      marginTop: 4,
                    }}
                  >
                    Las Notas de Crédito (B04 / E34) se emiten desde la factura
                    original para vincular el NCF modificado obligatorio.
                  </div>
                </div>

                {ncfType === "E32" && (
                  <div
                    className="list-item"
                    style={{
                      marginBottom: 14,
                      borderColor: "var(--gold-light)",
                      backgroundColor: "var(--gold-soft)",
                    }}
                  >
                    <div className="list-item-head">
                      <span className="list-item-title">
                        Evaluación de ruta E32 (Consumo electrónico)
                      </span>
                      <span className="badge badge-gold">
                        {isE32Rfce ? "Ruta RFCE (Resumen)" : "Envío íntegro"}
                      </span>
                    </div>
                    <p className="list-item-note">
                      {isE32Rfce
                        ? "El monto es menor a DOP 250,000.00: se marcará como ruta RFCE (resumen electrónico, conservando el XML íntegro 10 años)."
                        : "El monto es igual o superior a DOP 250,000.00: requiere envío íntegro del e-CF."}
                    </p>
                  </div>
                )}

                <div
                  className="list-item"
                  style={{
                    borderColor: activeAvailableSequence
                      ? activeAvailableSequence.isLow
                        ? "rgba(133, 86, 19, 0.45)"
                        : "var(--border)"
                      : "#dfb4b4",
                    backgroundColor: activeAvailableSequence
                      ? activeAvailableSequence.isLow
                        ? "var(--status-warn-bg)"
                        : "#fcfbf8"
                      : "var(--status-danger-bg)",
                  }}
                >
                  <div className="list-item-head">
                    <span className="list-item-title">
                      Estado de secuencia {ncfType}
                    </span>
                    {activeAvailableSequence ? (
                      <span
                        className={`badge ${
                          activeAvailableSequence.isLow
                            ? "badge-warn"
                            : "badge-ok"
                        }`}
                      >
                        {activeAvailableSequence.isLow
                          ? "Agotándose (<10%)"
                          : "Disponible"}
                      </span>
                    ) : (
                      <span className="badge badge-danger">Bloqueada</span>
                    )}
                  </div>

                  {activeAvailableSequence ? (
                    <div style={{ fontSize: 13, lineHeight: 1.55 }}>
                      <div>
                        Próximo NCF:{" "}
                        <strong className="tabular">
                          {activeAvailableSequence.nextNcfPreview}
                        </strong>
                      </div>
                      <div style={{ color: "var(--ink-muted)" }}>
                        Disponibles:{" "}
                        <strong className="tabular">
                          {activeAvailableSequence.remaining}
                        </strong>{" "}
                        de {activeAvailableSequence.totalRange} (
                        {activeAvailableSequence.percentRemaining}%)
                      </div>
                      <div style={{ color: "var(--ink-muted)" }}>
                        Vencimiento:{" "}
                        <strong>
                          {activeAvailableSequence.expiresAt
                            ? formatDateDO(activeAvailableSequence.expiresAt)
                            : "No vence (norma DGII)"}
                        </strong>
                      </div>
                    </div>
                  ) : (
                    <div style={{ fontSize: 13, color: "var(--status-danger-fg)" }}>
                      No hay secuencia activa, vigente y dentro de rango para{" "}
                      <strong>{ncfType}</strong>. La emisión está bloqueada hasta{" "}
                      {isAdmin ? (
                        <>
                          registrar un rango autorizado en{" "}
                          <Link
                            href="/facturacion/secuencias"
                            style={{ fontWeight: 600, textDecoration: "underline" }}
                          >
                            Secuencias NCF
                          </Link>
                        </>
                      ) : (
                        "que un administrador registre un rango autorizado"
                      )}
                      .
                    </div>
                  )}
                </div>
              </div>
            </section>
          </div>
        </div>

        {/* Partidas a ancho completo para edición cómoda en escritorio y móvil */}
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">3. Partidas e ITBIS por línea</h2>
            <span className="badge badge-info">
              Gravado 18% o Exento (0%)
            </span>
          </div>
          <div className="card-body">
            {selectedQuote && (
              <div
                className="alert-banner"
                role="status"
                style={{ marginBottom: 14 }}
              >
                <div>
                  <strong>
                    Cotización {selectedQuote.quoteNumber} en modo solo lectura:
                  </strong>{" "}
                  Se facturarán exactamente las partidas originales de la cotización
                  por un total de{" "}
                  <strong className="tabular">
                    {formatDOP(selectedQuote.total)}
                  </strong>
                  {selectedQuote.currency === "USD" && selectedQuote.exchangeRate
                    ? ` (convertido desde ${formatCurrency(
                        selectedQuote.originalTotal,
                        "USD"
                      )} @ ${selectedQuote.exchangeRate.toFixed(2)} DOP/USD)`
                    : ""}
                  .
                </div>
              </div>
            )}

            <QuoteItemsEditor
              items={effectiveItems}
              onChange={setItems}
              disabled={submitting || sourceMode === "QUOTE"}
            />

            <div className="field-group" style={{ marginTop: 16 }}>
              <label htmlFor="inv-notes" className="field-label">
                Observaciones del comprobante
              </label>
              <textarea
                id="inv-notes"
                rows={2}
                className="field-input"
                placeholder="Ej.: Reserva Punta Cana 4 noches, localizador, detalle de pago..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <div
              style={{
                marginTop: 16,
                padding: "12px 14px",
                backgroundColor: "var(--bg-subtle)",
                borderRadius: "var(--radius-sm)",
                fontSize: 12.5,
                color: "var(--ink-muted)",
                lineHeight: 1.5,
              }}
            >
              <strong style={{ color: "var(--ink-navy)" }}>
                Aviso DEMO:
              </strong>{" "}
              Se emitirá con el RNC{" "}
              <span className="tabular">{COMPANY_INFO.rncFormatted}</span> (
              {COMPANY_INFO.name}) en entorno DEMO, sin transmisión real a la
              DGII.
            </div>

            <div className="modal-actions">
              <Link href="/facturacion" className="btn btn-outline">
                Cancelar
              </Link>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={submitting || !activeAvailableSequence || !clientId}
              >
                {submitting
                  ? "Emitiendo comprobante..."
                  : series === "E"
                    ? "Emitir borrador e-CF (DEMO)"
                    : "Emitir factura serie B (DEMO)"}
              </button>
            </div>
          </div>
        </section>
      </form>
    </div>
  );
}
