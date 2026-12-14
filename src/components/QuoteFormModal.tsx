"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  QUOTE_TERMS_PRESETS,
  digitsOnly,
  normalizeSearchText,
  type QuoteCurrency,
} from "@/lib/constants";
import {
  calculateAgeAtDate,
  countTravelersByCategory,
  formatTravelersSummary,
  splitTravelerFullName,
  suggestCategoryFromAge,
} from "@/lib/quotes";
import { validateQuoteTravelersPayload } from "@/lib/quote-validation";
import { QuoteItemsEditor, type EditableQuoteItem } from "./QuoteItemsEditor";
import {
  QuoteTravelersEditor,
  serializeEditableTravelers,
  type EditableTraveler,
} from "./QuoteTravelersEditor";

export interface QuoteClientOption {
  id: string;
  name: string;
  contactName: string | null;
  clientType?: string;
  rncOrCedula?: string | null;
}

interface QuoteFormModalProps {
  open: boolean;
  clients: QuoteClientOption[];
  defaultClientId?: string;
  lastUsdRate?: number | null;
  onClose: () => void;
  onCreated: (quoteId: string) => void;
}

const LAST_USD_RATE_STORAGE_KEY = "yerusa:lastUsdRate";

function getSuggestedUsdRate(propRate?: number | null): string {
  if (typeof propRate === "number" && Number.isFinite(propRate) && propRate > 0) {
    return String(propRate);
  }
  if (typeof window !== "undefined") {
    try {
      const saved = window.localStorage.getItem(LAST_USD_RATE_STORAGE_KEY);
      if (saved) {
        const parsed = Number(saved);
        if (Number.isFinite(parsed) && parsed > 0) return saved;
      }
    } catch {
      // silencioso
    }
  }
  return "";
}

function defaultValidUntil(): string {
  const d = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function todayDateInput(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function buildSuggestedTravelers(
  client: QuoteClientOption | undefined
): EditableTraveler[] {
  if (!client) {
    return [];
  }
  if (client.clientType === "EMPRESA") {
    const contactClean = (client.contactName?.trim() || "").replace(
      /\s*\(DEMO\)\s*$/i,
      ""
    );
    const { firstName, lastName } = splitTravelerFullName(contactClean);
    return [
      {
        firstName,
        lastName,
        age: "",
        docType: "CEDULA",
        docNumber: "",
        birthDate: "",
        category: "ADULTO",
        relationship: "TITULAR",
        categoryOverridden: false,
      },
    ];
  }
  const titularName = (client.contactName?.trim() || client.name).replace(
    /\s*\(DEMO\)\s*$/i,
    ""
  );
  const { firstName, lastName } = splitTravelerFullName(titularName);
  return [
    {
      firstName,
      lastName,
      age: "",
      docType: "CEDULA",
      docNumber: client.rncOrCedula ?? "",
      birthDate: "",
      category: "ADULTO",
      relationship: "TITULAR",
      categoryOverridden: false,
    },
  ];
}

export function QuoteFormModal({
  open,
  clients,
  defaultClientId,
  lastUsdRate = null,
  onClose,
  onCreated,
}: QuoteFormModalProps) {
  const [clientId, setClientId] = useState("");
  const [clientFilter, setClientFilter] = useState("");
  const [validUntil, setValidUntil] = useState(defaultValidUntil);
  const [travelDate, setTravelDate] = useState("");
  const [status, setStatus] = useState<"BORRADOR" | "ENVIADA">("BORRADOR");
  const [currency, setCurrency] = useState<QuoteCurrency>("DOP");
  const [exchangeRate, setExchangeRate] = useState<string>("");
  const [rateAutoSuggested, setRateAutoSuggested] = useState(false);
  const [travelers, setTravelers] = useState<EditableTraveler[]>([]);
  const [travelersTouched, setTravelersTouched] = useState(false);
  const [notes, setNotes] = useState("");
  const [terms, setTerms] = useState("Contra Entrega");
  const [items, setItems] = useState<EditableQuoteItem[]>([
    {
      article: null,
      description: "",
      serviceDate: null,
      serviceSchedule: null,
      quantity: 1,
      unitPrice: 0,
      priceAdult: null,
      priceChild: null,
      priceInfant: null,
      taxTreatment: "GRAVADO_18",
    },
  ]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errorBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setClientFilter("");
    setRateAutoSuggested(false);
    const initialClient =
      defaultClientId && clients.some((c) => c.id === defaultClientId)
        ? clients.find((c) => c.id === defaultClientId)
        : clients[0];
    setClientId(initialClient?.id ?? "");
    setValidUntil(defaultValidUntil());
    setTravelDate("");
    setStatus("BORRADOR");
    setCurrency("DOP");
    setExchangeRate("");
    setTravelers(buildSuggestedTravelers(initialClient));
    setTravelersTouched(false);
    setNotes("");
    setTerms("Contra Entrega");
    setItems([
      {
        article: null,
        description: "",
        serviceDate: null,
        serviceSchedule: null,
        quantity: 1,
        unitPrice: 0,
        priceAdult: null,
        priceChild: null,
        priceInfant: null,
        taxTreatment: "GRAVADO_18",
      },
    ]);
  }, [open, defaultClientId, clients]);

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

  useEffect(() => {
    if (error && errorBoxRef.current) {
      errorBoxRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [error]);

  const filteredClients = useMemo(() => {
    const q = normalizeSearchText(clientFilter);
    const qDigits = digitsOnly(clientFilter);
    if (!q) return clients;
    return clients.filter((c) => {
      const hay = normalizeSearchText(
        `${c.name} ${c.contactName ?? ""} ${c.rncOrCedula ?? ""}`
      );
      if (hay.includes(q)) return true;
      if (qDigits.length >= 3 && digitsOnly(c.rncOrCedula).includes(qDigits)) {
        return true;
      }
      return false;
    });
  }, [clients, clientFilter]);

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === clientId),
    [clients, clientId]
  );

  const referenceDate = travelDate || todayDateInput();

  function handleClientChange(nextClientId: string) {
    setClientId(nextClientId);
    if (!travelersTouched) {
      const nextClient = clients.find((c) => c.id === nextClientId);
      setTravelers(buildSuggestedTravelers(nextClient));
    }
  }

  function handleTravelDateChange(nextTravelDate: string) {
    setTravelDate(nextTravelDate);
    const ref = nextTravelDate || todayDateInput();
    setTravelers((prev) =>
      prev.map((t) => {
        if (!t.birthDate) return t;
        const age = calculateAgeAtDate(t.birthDate, ref);
        if (age === null) return t;
        return {
          ...t,
          age: String(age),
          category: t.categoryOverridden
            ? t.category
            : suggestCategoryFromAge(age),
        };
      })
    );
  }

  const travelerCounts = useMemo(
    () => countTravelersByCategory(travelers),
    [travelers]
  );

  const parsedRate = useMemo(() => {
    const num = Number(exchangeRate);
    return Number.isFinite(num) && num > 0 ? num : null;
  }, [exchangeRate]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!clientId) {
      setError("Selecciona un cliente para emitir la cotización.");
      return;
    }

    const serializedTravelers = serializeEditableTravelers(travelers);
    const travelersValidation = validateQuoteTravelersPayload(
      serializedTravelers,
      { referenceDate }
    );
    if (travelersValidation.error) {
      setError(travelersValidation.error);
      return;
    }

    if (currency === "USD" && !parsedRate) {
      setError(
        "Para cotizaciones en USD debe indicar la tasa de cambio del día (DOP por 1 USD)."
      );
      return;
    }

    if (items.some((i) => !i.description.trim())) {
      setError("Cada partida debe tener una descripción.");
      return;
    }

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const usesCat =
        it.priceAdult !== null && it.priceAdult !== undefined ||
        it.priceChild !== null && it.priceChild !== undefined ||
        it.priceInfant !== null && it.priceInfant !== undefined;
      if (!usesCat && (!Number.isFinite(it.quantity) || it.quantity <= 0)) {
        setError(`La cantidad de la partida #${i + 1} debe ser mayor que cero.`);
        return;
      }
      if (!usesCat && (!Number.isFinite(it.unitPrice) || it.unitPrice < 0)) {
        setError(`El precio unitario de la partida #${i + 1} debe ser válido.`);
        return;
      }
    }

    setSaving(true);
    try {
      const res = await fetch("/api/quotes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId,
          status,
          currency,
          exchangeRate: currency === "USD" ? parsedRate : null,
          validUntil: validUntil ? `${validUntil}T23:59:59` : null,
          travelDate: travelDate || null,
          notes: notes.trim() || null,
          terms: terms.trim() || null,
          travelers: serializedTravelers,
          items,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudo guardar la cotización.");
        setSaving(false);
        return;
      }

      if (currency === "USD" && parsedRate && typeof window !== "undefined") {
        try {
          window.localStorage.setItem(
            LAST_USD_RATE_STORAGE_KEY,
            String(parsedRate)
          );
        } catch {
          // silencioso
        }
      }

      setSaving(false);
      onCreated(data.quote.id);
    } catch {
      setError("Error de conexión al crear la cotización.");
      setSaving(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quote-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="modal-card modal-card-xl">
        <div className="modal-header">
          <div>
            <div className="page-eyebrow">
              Propuesta comercial · {currency} · {formatTravelersSummary(travelers)}
            </div>
            <h2 id="quote-modal-title" className="modal-title">
              Nueva cotización de viaje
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

        <form onSubmit={handleSubmit} noValidate className="modal-body">
          {error && (
            <div
              ref={errorBoxRef}
              className="error-box"
              style={{ marginBottom: 16 }}
              role="alert"
            >
              {error}
            </div>
          )}

          {clients.length === 0 ? (
            <div className="alert-banner">
              <div>
                <strong>Aún no tienes clientes en cartera.</strong> Registra un
                cliente primero para poder cotizarle.
              </div>
              <Link href="/clientes?new=1" className="btn btn-primary btn-sm">
                + Nuevo cliente
              </Link>
            </div>
          ) : (
            <>
              <div className="form-grid-3">
                <div className="field-group">
                  <label htmlFor="qm-client" className="field-label">
                    Cliente *
                  </label>
                  {clients.length > 8 && (
                    <input
                      type="search"
                      aria-label="Filtrar lista de clientes"
                      className="field-input field-input-compact"
                      style={{ marginBottom: 6 }}
                      placeholder="Filtrar cliente por nombre o cédula..."
                      value={clientFilter}
                      onChange={(e) => {
                        const nextVal = e.target.value;
                        setClientFilter(nextVal);
                        const q = normalizeSearchText(nextVal);
                        const qDigits = digitsOnly(nextVal);
                        if (q) {
                          const matches = clients.filter((c) => {
                            const hay = normalizeSearchText(
                              `${c.name} ${c.contactName ?? ""} ${c.rncOrCedula ?? ""}`
                            );
                            return (
                              hay.includes(q) ||
                              (qDigits.length >= 3 &&
                                digitsOnly(c.rncOrCedula).includes(qDigits))
                            );
                          });
                          if (matches.length > 0 && !matches.some((m) => m.id === clientId)) {
                            handleClientChange(matches[0].id);
                          }
                        }
                      }}
                    />
                  )}
                  <select
                    id="qm-client"
                    required
                    className="field-input"
                    value={clientId}
                    onChange={(e) => handleClientChange(e.target.value)}
                  >
                    {filteredClients.length === 0 ? (
                      <option value="">Sin coincidencias para &ldquo;{clientFilter}&rdquo;</option>
                    ) : (
                      filteredClients.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                          {c.clientType === "EMPRESA" && c.contactName
                            ? ` (${c.contactName})`
                            : ""}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div className="field-group">
                  <label htmlFor="qm-travel-date" className="field-label">
                    Fecha del viaje (referencia edad)
                  </label>
                  <input
                    id="qm-travel-date"
                    type="date"
                    className="field-input tabular"
                    value={travelDate}
                    onChange={(e) => handleTravelDateChange(e.target.value)}
                  />
                </div>

                <div className="field-group">
                  <label htmlFor="qm-valid" className="field-label">
                    Válida hasta
                  </label>
                  <input
                    id="qm-valid"
                    type="date"
                    className="field-input tabular"
                    value={validUntil}
                    onChange={(e) => setValidUntil(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-grid-3" style={{ marginTop: 14 }}>
                <div className="field-group">
                  <label htmlFor="qm-status" className="field-label">
                    Estado inicial
                  </label>
                  <select
                    id="qm-status"
                    className="field-input"
                    value={status}
                    onChange={(e) =>
                      setStatus(
                        e.target.value === "ENVIADA" ? "ENVIADA" : "BORRADOR"
                      )
                    }
                  >
                    <option value="BORRADOR">Borrador</option>
                    <option value="ENVIADA">Enviada al cliente</option>
                  </select>
                </div>

                <div className="field-group">
                  <label htmlFor="qm-currency" className="field-label">
                    Moneda de cotización *
                  </label>
                  <select
                    id="qm-currency"
                    className="field-input"
                    value={currency}
                    onChange={(e) => {
                      const nextCurr =
                        e.target.value === "USD" ? "USD" : "DOP";
                      setCurrency(nextCurr);
                      if (nextCurr === "DOP") {
                        setExchangeRate("");
                        setRateAutoSuggested(false);
                      } else if (!exchangeRate.trim()) {
                        const suggested = getSuggestedUsdRate(lastUsdRate);
                        if (suggested) {
                          setExchangeRate(suggested);
                          setRateAutoSuggested(true);
                        }
                      }
                    }}
                  >
                    <option value="DOP">DOP — Pesos dominicanos (RD$)</option>
                    <option value="USD">USD — Dólares estadounidenses (US$)</option>
                  </select>
                </div>

                {currency === "USD" ? (
                  <div className="field-group">
                    <label htmlFor="qm-rate" className="field-label">
                      Tasa de cambio (DOP por 1 USD) *
                    </label>
                    <input
                      id="qm-rate"
                      type="number"
                      min="0.01"
                      step="0.01"
                      required
                      className="field-input tabular"
                      placeholder="Ej.: 62.50"
                      value={exchangeRate}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => {
                        setExchangeRate(e.target.value);
                        setRateAutoSuggested(false);
                      }}
                    />
                    <div className="field-hint">
                      {rateAutoSuggested
                        ? "Sugerida de la última cotización USD (editable). Queda congelada en esta cotización."
                        : "Tasa del día, Banco Central. Queda congelada en esta cotización."}
                    </div>
                  </div>
                ) : (
                  <div className="field-group">
                    <span className="field-label">Moneda local</span>
                    <div className="field-static-note">
                      Cotización en pesos dominicanos (RD$).
                    </div>
                  </div>
                )}
              </div>

              <div style={{ marginTop: 18 }}>
                <QuoteTravelersEditor
                  travelers={travelers}
                  onChange={(next) => {
                    setTravelersTouched(true);
                    setTravelers(next);
                  }}
                  referenceDate={referenceDate}
                  disabled={saving}
                  isCorporateClient={selectedClient?.clientType === "EMPRESA"}
                />
              </div>

              <div style={{ marginTop: 18 }}>
                <div className="field-label" style={{ marginBottom: 8 }}>
                  Partidas de la cotización ({currency})
                </div>
                <QuoteItemsEditor
                  items={items}
                  onChange={setItems}
                  disabled={saving}
                  currency={currency}
                  exchangeRate={parsedRate}
                  travelerCounts={travelerCounts}
                  allowCategoryPricing
                />
              </div>

              <div className="form-grid-2" style={{ marginTop: 16 }}>
                <div className="field-group">
                  <label htmlFor="qm-notes" className="field-label">
                    Notas para el viajero
                  </label>
                  <textarea
                    id="qm-notes"
                    rows={2}
                    className="field-input"
                    placeholder="Detalles de check-in, traslados o beneficios incluidos..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="qm-terms" className="field-label">
                    Términos de pago / condiciones
                  </label>
                  <select
                    aria-label="Opción rápida de términos"
                    className="field-input field-input-compact"
                    style={{ marginBottom: 6 }}
                    value={
                      (QUOTE_TERMS_PRESETS as readonly string[]).includes(terms)
                        ? terms
                        : "__CUSTOM__"
                    }
                    onChange={(e) => {
                      if (e.target.value !== "__CUSTOM__") {
                        setTerms(e.target.value);
                      }
                    }}
                  >
                    {QUOTE_TERMS_PRESETS.map((preset) => (
                      <option key={preset} value={preset}>
                        {preset}
                      </option>
                    ))}
                    <option value="__CUSTOM__">Personalizado (texto libre)</option>
                  </select>
                  <input
                    id="qm-terms"
                    type="text"
                    className="field-input"
                    placeholder="Ej.: Contra Entrega"
                    value={terms}
                    onChange={(e) => setTerms(e.target.value)}
                  />
                </div>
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
                  {saving ? "Creando cotización..." : "Crear cotización"}
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
