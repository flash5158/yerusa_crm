"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  COMPANY_INFO,
  QUOTE_STATUSES,
  QUOTE_TERMS_PRESETS,
  type QuoteCurrency,
  type QuoteStatus,
  type TaxTreatment,
  type TravelerCategory,
  type TravelerDocType,
  type TravelerRelationship,
  addDaysDateInput,
  formatCurrency,
  formatDOP,
  formatDateDO,
  round2,
} from "@/lib/constants";
import { BRAND_LOGO } from "@/lib/brand";
import {
  QUOTE_STATUS_BADGE,
  QUOTE_STATUS_LABELS,
  TRAVELER_CATEGORY_LABELS,
  TRAVELER_DOC_TYPE_LABELS,
  TRAVELER_RELATIONSHIP_LABELS,
  calculateAgeAtDate,
  convertQuoteLinesForInvoice,
  countTravelersByCategory,
  formatItemCategoryBreakdown,
  formatItemFullDescription,
  formatTravelersSummary,
  getPrintableItemQuantityAndUnitPrice,
  hasCategoryPricing,
  isIdentifiedTravelerIndex,
  splitTravelerFullName,
  suggestCategoryFromAge,
} from "@/lib/quotes";
import { validateQuoteTravelersPayload } from "@/lib/quote-validation";
import { INVOICE_STATUS_LABELS, type InvoiceStatus } from "@/lib/invoices";
import { QuoteItemsEditor, type EditableQuoteItem } from "./QuoteItemsEditor";
import {
  QuoteTravelersEditor,
  serializeEditableTravelers,
  type EditableTraveler,
} from "./QuoteTravelersEditor";

export interface QuoteTravelerRow {
  id: string;
  fullName: string;
  docType: string;
  docNumber: string | null;
  birthDate: string | null;
  category: string;
  relationship: string;
  order: number;
}

export interface QuoteDetailData {
  id: string;
  quoteNumber: string;
  orderNumber: string | null;
  status: string;
  issueDate: string;
  validUntil: string | null;
  travelDate: string | null;
  currency: string;
  exchangeRate: number | null;
  subtotalTaxable: number;
  subtotalExempt: number;
  itbisAmount: number;
  total: number;
  notes: string | null;
  terms: string | null;
  client: {
    id: string;
    name: string;
    contactName: string | null;
    clientType?: string;
    rncOrCedula: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
  };
  createdBy: {
    id: string;
    name: string;
    email: string;
    sellerCode?: string | null;
  };
  travelers: QuoteTravelerRow[];
  items: Array<{
    id: string;
    lineOrder: number;
    article: string | null;
    description: string;
    serviceDate: string | null;
    serviceSchedule: string | null;
    quantity: number;
    unitPrice: number;
    priceAdult: number | null;
    priceChild: number | null;
    priceInfant: number | null;
    taxTreatment: string;
    lineSubtotal: number;
    lineItbis: number;
    lineTotal: number;
  }>;
  invoices: Array<{
    id: string;
    invoiceNumber: string;
    ncf: string;
    ncfType: string;
    status: string;
    isElectronic: boolean;
    isRfce: boolean;
    total: number;
    issueDate: string;
  }>;
}

interface QuoteDetailViewProps {
  initialQuote: QuoteDetailData;
  isAdmin: boolean;
  hasActiveInvoice: boolean;
}

function toDateInput(iso: string | null): string {
  if (!iso) return "";
  if (/^\d{4}-\d{2}-\d{2}/.test(iso)) {
    return iso.slice(0, 10);
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function mapTravelersToEditable(
  rows: QuoteTravelerRow[],
  referenceDate: string | null
): EditableTraveler[] {
  return rows.map((t, idx) => {
    const isIdentified = isIdentifiedTravelerIndex(idx);
    const { firstName, lastName } = splitTravelerFullName(t.fullName);
    const computedAge = calculateAgeAtDate(t.birthDate, referenceDate);

    return {
      firstName,
      lastName,
      age: computedAge !== null ? String(computedAge) : "",
      docType: (isIdentified && t.docType === "PASAPORTE"
        ? "PASAPORTE"
        : "CEDULA") as TravelerDocType,
      docNumber: isIdentified ? (t.docNumber ?? "") : "",
      birthDate: isIdentified ? toDateInput(t.birthDate) : "",
      category: (t.category === "NINO" || t.category === "INFANTE"
        ? t.category
        : "ADULTO") as TravelerCategory,
      relationship: (isIdentified &&
      ["TITULAR", "CONYUGE", "HIJO", "PADRE_MADRE", "OTRO"].includes(
        t.relationship
      )
        ? t.relationship
        : idx === 0
          ? "TITULAR"
          : "OTRO") as TravelerRelationship,
      categoryOverridden: false,
    };
  });
}

export function QuoteDetailView({
  initialQuote,
  isAdmin,
  hasActiveInvoice,
}: QuoteDetailViewProps) {
  const router = useRouter();
  const [quote, setQuote] = useState<QuoteDetailData>(initialQuote);
  const [editing, setEditing] = useState(false);

  const [editValidUntil, setEditValidUntil] = useState(
    toDateInput(initialQuote.validUntil)
  );
  const [editTravelDate, setEditTravelDate] = useState(
    toDateInput(initialQuote.travelDate)
  );
  const [editCurrency, setEditCurrency] = useState<QuoteCurrency>(
    initialQuote.currency === "USD" ? "USD" : "DOP"
  );
  const [editExchangeRate, setEditExchangeRate] = useState(
    initialQuote.exchangeRate ? String(initialQuote.exchangeRate) : ""
  );
  const [editNotes, setEditNotes] = useState(initialQuote.notes ?? "");
  const [editTerms, setEditTerms] = useState(initialQuote.terms ?? "");
  const [editTravelers, setEditTravelers] = useState<EditableTraveler[]>(() =>
    mapTravelersToEditable(
      initialQuote.travelers,
      initialQuote.travelDate ?? initialQuote.issueDate
    )
  );
  const [editItems, setEditItems] = useState<EditableQuoteItem[]>(() =>
    initialQuote.items.map((item) => ({
      article: item.article ?? null,
      description: item.description,
      serviceDate: toDateInput(item.serviceDate),
      serviceSchedule: item.serviceSchedule ?? null,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      priceAdult: item.priceAdult,
      priceChild: item.priceChild,
      priceInfant: item.priceInfant,
      taxTreatment: (item.taxTreatment === "EXENTO"
        ? "EXENTO"
        : "GRAVADO_18") as TaxTreatment,
    }))
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const errorBoxRef = useRef<HTMLDivElement | null>(null);

  // Convert to Invoice modal state
  const [convertOpen, setConvertOpen] = useState(false);
  const [ncfType, setNcfType] = useState<"B02" | "E32">("B02");
  const [paymentType, setPaymentType] = useState<"CONTADO" | "CREDITO">("CONTADO");
  const [dueDate, setDueDate] = useState("");
  const [convertNotes, setConvertNotes] = useState("");
  const [converting, setConverting] = useState(false);
  const [convertError, setConvertError] = useState<string | null>(null);
  const [deletingQuote, setDeletingQuote] = useState(false);

  useEffect(() => {
    if (!convertOpen) return;
    function onKeyDown(ev: KeyboardEvent) {
      if (ev.key === "Escape" && !converting) {
        setConvertOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [convertOpen, converting]);

  useEffect(() => {
    if (error && errorBoxRef.current) {
      errorBoxRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [error]);

  function resetEditDraftsFromQuote(q: QuoteDetailData) {
    setEditValidUntil(toDateInput(q.validUntil));
    setEditTravelDate(toDateInput(q.travelDate ?? null));
    setEditCurrency(q.currency === "USD" ? "USD" : "DOP");
    setEditExchangeRate(q.exchangeRate ? String(q.exchangeRate) : "");
    setEditNotes(q.notes ?? "");
    setEditTerms(q.terms ?? "");
    setEditTravelers(
      mapTravelersToEditable(q.travelers ?? [], q.travelDate ?? q.issueDate)
    );
    setEditItems(
      q.items.map((item) => ({
        article: item.article ?? null,
        description: item.description,
        serviceDate: toDateInput(item.serviceDate ?? null),
        serviceSchedule: item.serviceSchedule ?? null,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        priceAdult: item.priceAdult ?? null,
        priceChild: item.priceChild ?? null,
        priceInfant: item.priceInfant ?? null,
        taxTreatment: (item.taxTreatment === "EXENTO"
          ? "EXENTO"
          : "GRAVADO_18") as TaxTreatment,
      }))
    );
  }

  const activeInvoice = isAdmin
    ? quote.invoices.find((inv) => inv.status !== "ANULADA")
    : undefined;
  const hasInvoice = isAdmin ? Boolean(activeInvoice) : hasActiveInvoice;
  const canEditItems = !hasInvoice;

  const quoteCurrency: QuoteCurrency = quote.currency === "USD" ? "USD" : "DOP";
  const travelerCounts = useMemo(
    () => countTravelersByCategory(quote.travelers),
    [quote.travelers]
  );
  const travelersSummary = useMemo(
    () => formatTravelersSummary(quote.travelers),
    [quote.travelers]
  );
  const ageRefDate = quote.travelDate ?? quote.issueDate;

  const hasAnyCategoryPricing = useMemo(
    () => quote.items.some((it) => hasCategoryPricing(it)),
    [quote.items]
  );

  function categoryRateFor(category: string): number {
    let totalRate = 0;
    for (const item of quote.items) {
      if (!hasCategoryPricing(item)) continue;
      if (category === "NINO") totalRate = round2(totalRate + (item.priceChild ?? 0));
      else if (category === "INFANTE")
        totalRate = round2(totalRate + (item.priceInfant ?? 0));
      else totalRate = round2(totalRate + (item.priceAdult ?? 0));
    }
    return totalRate;
  }

  const convertedDopPreview = useMemo(() => {
    if (quoteCurrency !== "USD" || !quote.exchangeRate || quote.exchangeRate <= 0) {
      return null;
    }
    try {
      return convertQuoteLinesForInvoice({
        items: quote.items,
        travelers: quote.travelers,
        currency: quote.currency,
        exchangeRate: quote.exchangeRate,
      });
    } catch {
      return null;
    }
  }, [quote, quoteCurrency]);

  const effectiveDopTotal =
    quoteCurrency === "USD" && convertedDopPreview
      ? convertedDopPreview.total
      : quote.total;

  const editTravelerCounts = useMemo(
    () => countTravelersByCategory(editTravelers),
    [editTravelers]
  );

  const editParsedRate = useMemo(() => {
    const n = Number(editExchangeRate);
    return Number.isFinite(n) && n > 0 ? n : null;
  }, [editExchangeRate]);

  async function refreshQuote() {
    const res = await fetch(`/api/quotes/${quote.id}`);
    if (!res.ok) return;
    const data = await res.json();
    if (!data.quote) return;
    const q = data.quote;
    setQuote({
      id: q.id,
      quoteNumber: q.quoteNumber,
      orderNumber: q.orderNumber ?? null,
      status: q.status,
      issueDate: q.issueDate,
      validUntil: q.validUntil,
      travelDate: q.travelDate ?? null,
      currency: q.currency,
      exchangeRate: q.exchangeRate ?? null,
      subtotalTaxable: q.subtotalTaxable,
      subtotalExempt: q.subtotalExempt,
      itbisAmount: q.itbisAmount,
      total: q.total,
      notes: q.notes,
      terms: q.terms,
      client: {
        id: q.client.id,
        name: q.client.name,
        contactName: q.client.contactName,
        clientType: q.client.clientType,
        rncOrCedula: q.client.rncOrCedula,
        phone: q.client.phone,
        email: q.client.email,
        address: q.client.address,
      },
      createdBy: q.createdBy,
      travelers: q.travelers ?? [],
      items: q.items,
      invoices: q.invoices ?? [],
    });
    setEditValidUntil(toDateInput(q.validUntil));
    setEditTravelDate(toDateInput(q.travelDate ?? null));
    setEditCurrency(q.currency === "USD" ? "USD" : "DOP");
    setEditExchangeRate(q.exchangeRate ? String(q.exchangeRate) : "");
    setEditNotes(q.notes ?? "");
    setEditTerms(q.terms ?? "");
    setEditTravelers(
      mapTravelersToEditable(q.travelers ?? [], q.travelDate ?? q.issueDate)
    );
    setEditItems(
      q.items.map(
        (item: {
          article?: string | null;
          description: string;
          serviceDate?: string | null;
          serviceSchedule?: string | null;
          quantity: number;
          unitPrice: number;
          priceAdult?: number | null;
          priceChild?: number | null;
          priceInfant?: number | null;
          taxTreatment: string;
        }) => ({
          article: item.article ?? null,
          description: item.description,
          serviceDate: toDateInput(item.serviceDate ?? null),
          serviceSchedule: item.serviceSchedule ?? null,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          priceAdult: item.priceAdult ?? null,
          priceChild: item.priceChild ?? null,
          priceInfant: item.priceInfant ?? null,
          taxTreatment: (item.taxTreatment === "EXENTO"
            ? "EXENTO"
            : "GRAVADO_18") as TaxTreatment,
        })
      )
    );
    router.refresh();
  }

  async function handleStatusChange(nextStatus: QuoteStatus) {
    if (nextStatus === quote.status) return;
    setSaving(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await fetch(`/api/quotes/${quote.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudo cambiar el estado.");
      } else {
        setSuccessMsg(
          `Estado actualizado a ${QUOTE_STATUS_LABELS[nextStatus]}.`
        );
        await refreshQuote();
      }
    } catch {
      setError("Error de conexión al actualizar el estado.");
    } finally {
      setSaving(false);
    }
  }

  function handleEditTravelDateChange(nextDate: string) {
    setEditTravelDate(nextDate);
    const ref = nextDate || toDateInput(quote.issueDate);
    setEditTravelers((prev) =>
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

  async function handleSaveEdits(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const issueDateStr = toDateInput(quote.issueDate);

    if (editValidUntil && issueDateStr && editValidUntil < issueDateStr) {
      setError("La fecha de vigencia no puede ser anterior a la fecha de emisión.");
      return;
    }

    const editRefDate = editTravelDate || issueDateStr;
    const serializedTravelers = serializeEditableTravelers(editTravelers);
    const travelersValidation = validateQuoteTravelersPayload(
      serializedTravelers,
      { referenceDate: editRefDate }
    );
    if (travelersValidation.error) {
      setError(travelersValidation.error);
      return;
    }

    if (editItems.length === 0) {
      setError("Debe incluir al menos una partida en la cotización.");
      return;
    }

    for (let i = 0; i < editItems.length; i++) {
      const it = editItems[i];
      if (!it.description.trim()) {
        setError(`La descripción de la partida #${i + 1} no puede estar vacía.`);
        return;
      }
      if (!Number.isFinite(it.quantity) || it.quantity <= 0) {
        setError(`La cantidad de la partida #${i + 1} debe ser mayor que cero.`);
        return;
      }
    }

    if (editCurrency === "USD" && !editParsedRate) {
      setError(
        "Para cotizaciones en USD debe indicar la tasa de cambio del día (DOP por 1 USD)."
      );
      return;
    }

    setSaving(true);

    try {
      const res = await fetch(`/api/quotes/${quote.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          validUntil: editValidUntil ? `${editValidUntil}T23:59:59` : null,
          travelDate: editTravelDate || null,
          currency: editCurrency,
          exchangeRate: editCurrency === "USD" ? editParsedRate : null,
          notes: editNotes.trim() || null,
          terms: editTerms.trim() || null,
          travelers: serializedTravelers,
          items: editItems.map((it) => ({
            ...it,
            description: it.description.trim(),
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudo guardar la cotización.");
      } else {
        if (editCurrency === "USD" && editParsedRate && typeof window !== "undefined") {
          try {
            window.localStorage.setItem("yerusa:lastUsdRate", String(editParsedRate));
          } catch {
            // silencioso
          }
        }
        setEditing(false);
        setSuccessMsg("Viajeros, partidas y condiciones actualizadas.");
        await refreshQuote();
      }
    } catch {
      setError("Error de conexión al guardar la cotización.");
    } finally {
      setSaving(false);
    }
  }

  async function handleConvertToInvoice(e: React.FormEvent) {
    e.preventDefault();
    setConvertError(null);
    setError(null);

    const todayStr = new Date().toISOString().slice(0, 10);
    if (paymentType === "CREDITO" && dueDate && dueDate < todayStr) {
      setConvertError(
        "La fecha de vencimiento de pago no puede ser anterior a la fecha de emisión."
      );
      return;
    }

    setConverting(true);

    try {
      const res = await fetch(`/api/quotes/${quote.id}/convert`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ncfType,
          paymentType,
          dueDate:
            paymentType === "CREDITO" && dueDate
              ? `${dueDate}T23:59:59`
              : null,
          notes: convertNotes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setConvertError(
          data.error || "No se pudo convertir la cotización a factura."
        );
        setConverting(false);
        return;
      }

      setConverting(false);
      setConvertOpen(false);
      setSuccessMsg(
        `Factura ${data.invoice.invoiceNumber} (${data.invoice.ncf}) generada correctamente en modo DEMO.`
      );
      await refreshQuote();
    } catch {
      setConvertError("Error de conexión al generar la factura.");
      setConverting(false);
    }
  }

  async function handleDeleteQuote() {
    if (
      !window.confirm(
        `¿Eliminar la cotización ${quote.quoteNumber}? Esta acción no se puede deshacer.`
      )
    ) {
      return;
    }
    setDeletingQuote(true);
    setError(null);
    try {
      const res = await fetch(`/api/quotes/${quote.id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "No se pudo eliminar la cotización.");
        return;
      }
      router.push("/cotizaciones");
      router.refresh();
    } catch {
      setError("Error de conexión al eliminar la cotización.");
    } finally {
      setDeletingQuote(false);
    }
  }

  const displayOrderNumber = quote.orderNumber ?? quote.quoteNumber;
  const sellerLabel = quote.createdBy.sellerCode
    ? `${quote.createdBy.name} (${quote.createdBy.sellerCode})`
    : quote.createdBy.name;
  const hasTaxableLines = quote.subtotalTaxable > 0 || quote.itbisAmount > 0;
  const hasExemptLines = quote.subtotalExempt > 0;

  return (
    <div>
      {/* Barra superior de gestión (oculta al imprimir) */}
      <div className="no-print">
        <div className="breadcrumb-row">
          <Link href="/cotizaciones" className="breadcrumb-link">
            Cotizaciones
          </Link>
          <span>/</span>
          <span>{displayOrderNumber}</span>
        </div>

        <div className="page-header">
          <div>
            <div className="page-eyebrow">
              Propuesta comercial ·{" "}
              {quote.orderNumber ? `Ref. ${quote.quoteNumber} · ` : ""}
              {quoteCurrency}
              {quoteCurrency === "USD" && quote.exchangeRate
                ? ` · Tasa ${quote.exchangeRate.toFixed(2)} DOP/USD`
                : ""}
            </div>
            <h1 className="page-title tabular">{displayOrderNumber}</h1>
            <div className="dossier-subline">
              <span
                className={`badge ${
                  QUOTE_STATUS_BADGE[quote.status as QuoteStatus] ?? "badge-info"
                }`}
              >
                {QUOTE_STATUS_LABELS[quote.status as QuoteStatus] ??
                  quote.status}
              </span>
              <span className="badge badge-gold">{quoteCurrency}</span>
              <span className="badge badge-info tabular">{travelersSummary}</span>
              <span>Cliente:</span>
              <Link
                href={`/clientes/${quote.client.id}`}
                style={{ fontWeight: 600, color: "var(--ink-navy)" }}
              >
                {quote.client.name}
              </Link>
            </div>
          </div>

          <div className="toolbar-actions">
            {!hasInvoice && quote.status === "BORRADOR" && (
              <button
                type="button"
                className="btn btn-primary"
                disabled={saving}
                onClick={() => handleStatusChange("ENVIADA")}
              >
                Marcar enviada
              </button>
            )}
            {!hasInvoice && quote.status === "ENVIADA" && (
              <button
                type="button"
                className="btn btn-primary"
                disabled={saving}
                onClick={() => handleStatusChange("ACEPTADA")}
              >
                Marcar aceptada
              </button>
            )}

            <select
              aria-label="Estado de la cotización"
              className="field-input field-input-compact"
              style={{ width: "auto" }}
              value={quote.status}
              disabled={saving || hasInvoice}
              title={
                hasInvoice
                  ? "No se puede cambiar el estado porque ya tiene una factura activa"
                  : undefined
              }
              onChange={(e) =>
                handleStatusChange(e.target.value as QuoteStatus)
              }
            >
              {QUOTE_STATUSES.map((st) => (
                <option key={st} value={st}>
                  Estado: {QUOTE_STATUS_LABELS[st]}
                </option>
              ))}
            </select>

            {canEditItems && (
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => {
                  if (!editing) {
                    resetEditDraftsFromQuote(quote);
                    setError(null);
                  }
                  setEditing((v) => !v);
                }}
              >
                {editing ? "Cancelar edición" : "Editar cotización"}
              </button>
            )}

            {isAdmin && quote.status === "ACEPTADA" && !hasInvoice && (
              quote.client.clientType === "EMPRESA" ? (
                <>
                  <Link
                    href={`/facturacion/nueva?quoteId=${quote.id}`}
                    className="btn btn-primary"
                  >
                    Facturar Crédito Fiscal (E31 / B01)
                  </Link>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => {
                      setConvertError(null);
                      setConvertOpen(true);
                    }}
                  >
                    Consumo rápido (B02 / E32)
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      setConvertError(null);
                      setConvertOpen(true);
                    }}
                  >
                    Convertir a factura (B02 / E32)
                  </button>
                  <Link
                    href={`/facturacion/nueva?quoteId=${quote.id}`}
                    className="btn btn-outline"
                  >
                    Otro NCF (B01 / E31...)
                  </Link>
                </>
              )
            )}

            <Link
              href={`/mensajes?shareQuoteId=${quote.id}`}
              className="btn btn-outline"
              title="Compartir esta cotización en el chat interno"
            >
              Enviar por chat
            </Link>

            <button
              type="button"
              className="btn btn-gold"
              onClick={() => window.print()}
            >
              Imprimir / Guardar PDF
            </button>

            {!hasInvoice && quote.invoices.length === 0 && (
              <button
                type="button"
                className="btn btn-outline"
                disabled={deletingQuote || saving}
                onClick={handleDeleteQuote}
              >
                {deletingQuote ? "Eliminando..." : "Eliminar"}
              </button>
            )}
          </div>
        </div>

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

        {successMsg && (
          <div className="alert-banner" role="status">
            <div>
              <strong>Listo:</strong> {successMsg}
            </div>
          </div>
        )}

        {activeInvoice && (
          <div className="alert-banner" role="status">
            <div>
              <strong>Convertida a comprobante fiscal (DEMO):</strong>{" "}
              {activeInvoice.invoiceNumber} ·{" "}
              <span className="tabular">{activeInvoice.ncf}</span> (
              {activeInvoice.ncfType}
              {activeInvoice.isRfce ? " · ruta RFCE < DOP 250,000" : ""}) ·
              Estado:{" "}
              <strong>
                {INVOICE_STATUS_LABELS[activeInvoice.status as InvoiceStatus] ??
                  activeInvoice.status}
              </strong>{" "}
              ·{" "}
              <span className="tabular">{formatDOP(activeInvoice.total)}</span>
            </div>
            <Link
              href={`/facturacion/${activeInvoice.id}`}
              className="badge badge-gold"
            >
              Ver factura / Imprimir / XML
            </Link>
          </div>
        )}

        {editing && (
          <section className="card" style={{ marginBottom: 24 }}>
            <div className="card-header">
              <h2 className="card-title">
                Editar viajeros, moneda y partidas
              </h2>
              <span className="badge badge-info">Cálculo automático ITBIS 18%</span>
            </div>
            <form onSubmit={handleSaveEdits} noValidate className="card-body">
              <div className="form-grid-3" style={{ marginBottom: 16 }}>
                <div className="field-group">
                  <label htmlFor="eq-travel" className="field-label">
                    Fecha del viaje (referencia edad)
                  </label>
                  <input
                    id="eq-travel"
                    type="date"
                    className="field-input tabular"
                    value={editTravelDate}
                    onChange={(e) => handleEditTravelDateChange(e.target.value)}
                  />
                </div>

                <div className="field-group">
                  <label htmlFor="eq-currency" className="field-label">
                    Moneda
                  </label>
                  <select
                    id="eq-currency"
                    className="field-input"
                    value={editCurrency}
                    onChange={(e) => {
                      const nextCurr =
                        e.target.value === "USD" ? "USD" : "DOP";
                      setEditCurrency(nextCurr);
                      if (nextCurr === "DOP") {
                        setEditExchangeRate("");
                      } else if (!editExchangeRate.trim() && typeof window !== "undefined") {
                        try {
                          const saved = window.localStorage.getItem("yerusa:lastUsdRate");
                          if (saved && Number(saved) > 0) setEditExchangeRate(saved);
                        } catch {
                          // silencioso
                        }
                      }
                    }}
                  >
                    <option value="DOP">DOP — Pesos dominicanos (RD$)</option>
                    <option value="USD">USD — Dólares (US$)</option>
                  </select>
                </div>

                {editCurrency === "USD" ? (
                  <div className="field-group">
                    <label htmlFor="eq-rate" className="field-label">
                      Tasa de cambio (DOP por 1 USD) *
                    </label>
                    <input
                      id="eq-rate"
                      type="number"
                      min="0.01"
                      step="0.01"
                      required
                      className="field-input tabular"
                      placeholder="Ej.: 62.50"
                      value={editExchangeRate}
                      onChange={(e) => setEditExchangeRate(e.target.value)}
                    />
                    <div className="field-hint">Tasa del día, Banco Central.</div>
                  </div>
                ) : (
                  <div className="field-group">
                    <label htmlFor="eq-valid" className="field-label">
                      Válida hasta
                    </label>
                    <input
                      id="eq-valid"
                      type="date"
                      className="field-input tabular"
                      value={editValidUntil}
                      onChange={(e) => setEditValidUntil(e.target.value)}
                    />
                  </div>
                )}
              </div>

              {editCurrency === "USD" && (
                <div className="field-group" style={{ marginBottom: 16, maxWidth: 260 }}>
                  <label htmlFor="eq-valid-usd" className="field-label">
                    Válida hasta
                  </label>
                  <input
                    id="eq-valid-usd"
                    type="date"
                    className="field-input tabular"
                    value={editValidUntil}
                    onChange={(e) => setEditValidUntil(e.target.value)}
                  />
                </div>
              )}

              <div style={{ marginBottom: 18 }}>
                <QuoteTravelersEditor
                  travelers={editTravelers}
                  onChange={setEditTravelers}
                  referenceDate={editTravelDate || toDateInput(quote.issueDate)}
                  disabled={saving}
                  isCorporateClient={quote.client.clientType === "EMPRESA"}
                />
              </div>

              <QuoteItemsEditor
                items={editItems}
                onChange={setEditItems}
                disabled={saving}
                currency={editCurrency}
                exchangeRate={editParsedRate}
                travelerCounts={editTravelerCounts}
                allowCategoryPricing
              />

              <div className="form-grid-2" style={{ marginTop: 18 }}>
                <div className="field-group">
                  <label htmlFor="eq-notes" className="field-label">
                    Notas para el cliente
                  </label>
                  <textarea
                    id="eq-notes"
                    rows={2}
                    className="field-input"
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="eq-terms" className="field-label">
                    Términos y condiciones
                  </label>
                  <select
                    aria-label="Opción rápida de términos"
                    className="field-input field-input-compact"
                    style={{ marginBottom: 6 }}
                    value={
                      (QUOTE_TERMS_PRESETS as readonly string[]).includes(
                        editTerms
                      )
                        ? editTerms
                        : "__CUSTOM__"
                    }
                    onChange={(e) => {
                      if (e.target.value !== "__CUSTOM__") {
                        setEditTerms(e.target.value);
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
                    id="eq-terms"
                    type="text"
                    className="field-input"
                    placeholder="Ej.: Contra Entrega"
                    value={editTerms}
                    onChange={(e) => setEditTerms(e.target.value)}
                  />
                </div>
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setEditing(false)}
                  disabled={saving}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={saving}
                >
                  {saving ? "Guardando..." : "Guardar cambios"}
                </button>
              </div>
            </form>
          </section>
        )}
      </div>

      {/* Documento imprimible de lujo — Formato comercial Yerusa Traveler's */}
      <article className="quote-document-sheet" aria-label="Documento de cotización">
        <header className="quote-doc-header">
          <div className="quote-doc-brand">
            <img
              src={BRAND_LOGO}
              alt="Logo oficial Yerusa Traveler's"
              className="quote-doc-logo"
              width={68}
              height={68}
            />
            <div>
              <div className="quote-doc-company">{COMPANY_INFO.name}</div>
              <div className="quote-doc-tagline">
                {COMPANY_INFO.slogan}
              </div>
              <div className="quote-doc-meta-lines">
                <div>{COMPANY_INFO.address}</div>
                <div>
                  Web: {COMPANY_INFO.website} · Tel.: {COMPANY_INFO.phoneWhatsappLabel}
                </div>
                <div>
                  RNC: <strong className="tabular">{COMPANY_INFO.rncFormatted}</strong>
                </div>
              </div>
            </div>
          </div>

          <div className="quote-doc-number-box">
            <div className="quote-doc-type">COTIZACION</div>
            <div className="quote-doc-id tabular">{displayOrderNumber}</div>
            <div className="quote-doc-dates">
              <div>
                <span>Fecha:</span>{" "}
                <strong className="tabular">{formatDateDO(quote.issueDate)}</strong>
              </div>
              <div>
                <span>Orden #:</span>{" "}
                <strong className="tabular">{displayOrderNumber}</strong>
              </div>
              <div>
                <span>RNC:</span>{" "}
                <strong className="tabular">{COMPANY_INFO.rncFormatted}</strong>
              </div>
              <div>
                <span>Términos:</span>{" "}
                <strong>{quote.terms || "Contra Entrega"}</strong>
              </div>
              <div>
                <span>Vendedor:</span> <strong>{sellerLabel}</strong>
              </div>
              <div>
                <span>Moneda:</span>{" "}
                <strong>
                  {quoteCurrency === "USD" ? "DÓLARES (USD)" : "PESOS (DOP)"}
                </strong>
                {quoteCurrency === "USD" && quote.exchangeRate ? (
                  <span className="tabular">
                    {" "}
                    (Tasa: {quote.exchangeRate.toFixed(2)})
                  </span>
                ) : null}
              </div>
              {quote.travelDate && (
                <div>
                  <span>Fecha del viaje:</span>{" "}
                  <strong className="tabular">
                    {formatDateDO(quote.travelDate)}
                  </strong>
                </div>
              )}
              {quote.validUntil && (
                <div>
                  <span>Válida hasta:</span>{" "}
                  <strong className="tabular">
                    {formatDateDO(quote.validUntil)}
                  </strong>
                </div>
              )}
              {quote.orderNumber && (
                <div>
                  <span>Ref. interna:</span>{" "}
                  <strong className="tabular">{quote.quoteNumber}</strong>
                </div>
              )}
            </div>
          </div>
        </header>

        <div className="quote-doc-gold-rule" />

        <section className="quote-doc-client-band" aria-label="Vendido a">
          <div>
            <div className="quote-doc-section-label">Vendido a</div>
            <div className="quote-doc-client-name">{quote.client.name}</div>
            {quote.client.contactName && (
              <div className="quote-doc-client-line">
                Compañía / Contacto: {quote.client.contactName}
              </div>
            )}
            {quote.client.address && (
              <div className="quote-doc-client-line">{quote.client.address}</div>
            )}
            {quote.client.phone && (
              <div className="quote-doc-client-line tabular">
                Teléfono: {quote.client.phone}
              </div>
            )}
            {quote.client.email && (
              <div className="quote-doc-client-line">{quote.client.email}</div>
            )}
            {quote.client.rncOrCedula && (
              <div className="quote-doc-client-line tabular">
                RNC / Cédula: {quote.client.rncOrCedula}
              </div>
            )}
          </div>

          <div className="quote-doc-advisor-box">
            <div className="quote-doc-section-label">Detalle de orden</div>
            <div className="quote-doc-client-line">
              Vendedor: <strong>{sellerLabel}</strong>
            </div>
            <div className="quote-doc-client-line tabular">
              Viajeros: <strong>{travelersSummary}</strong>
            </div>
            <div className="quote-doc-client-line">
              Términos: <strong>{quote.terms || "Contra Entrega"}</strong>
            </div>
            <div className="quote-doc-client-line">
              Estado:{" "}
              <strong>
                {QUOTE_STATUS_LABELS[quote.status as QuoteStatus] ??
                  quote.status}
              </strong>
            </div>
          </div>
        </section>

        <section className="quote-doc-items-wrap" aria-label="Servicios cotizados">
          <div className="desktop-table-only">
            <table className="quote-doc-table">
              <thead>
                <tr>
                  <th style={{ width: "18%" }}>ARTICULO</th>
                  <th style={{ width: "44%" }}>DESCRIPCION</th>
                  <th style={{ width: "13%" }}>CANTIDAD</th>
                  <th className="num" style={{ width: "12%" }}>
                    PRECIO UNIT.
                  </th>
                  <th className="num" style={{ width: "13%" }}>
                    MONTO
                  </th>
                </tr>
              </thead>
              <tbody>
                {quote.items.map((item) => {
                  const printable = getPrintableItemQuantityAndUnitPrice(
                    item,
                    travelerCounts,
                    quoteCurrency
                  );
                  const fullDescription = formatItemFullDescription(item);
                  const breakdown = printable.isCategory
                    ? formatItemCategoryBreakdown(
                        item,
                        travelerCounts,
                        quoteCurrency
                      )
                    : "";
                  const articleLabel =
                    item.article?.trim() ||
                    `Servicio ${String(item.lineOrder).padStart(2, "0")}`;

                  return (
                    <tr key={item.id}>
                      <td style={{ fontWeight: 600, color: "var(--ink-navy)" }}>
                        {articleLabel}
                      </td>
                      <td>
                        <div>{fullDescription}</div>
                        {breakdown && (
                          <div className="category-breakdown-hint tabular">
                            Desglose: {breakdown}
                          </div>
                        )}
                        {hasTaxableLines && item.taxTreatment === "GRAVADO_18" && (
                          <div className="category-breakdown-hint">
                            Gravado ITBIS 18%
                          </div>
                        )}
                      </td>
                      <td className="tabular">{printable.quantityDisplay}</td>
                      <td className="num tabular">{printable.unitPriceDisplay}</td>
                      <td className="num tabular" style={{ fontWeight: 600 }}>
                        {formatCurrency(item.lineSubtotal, quoteCurrency)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mobile-cards-only">
            <div className="list-stack">
              {quote.items.map((item) => {
                const printable = getPrintableItemQuantityAndUnitPrice(
                  item,
                  travelerCounts,
                  quoteCurrency
                );
                const fullDescription = formatItemFullDescription(item);
                const breakdown = printable.isCategory
                  ? formatItemCategoryBreakdown(
                      item,
                      travelerCounts,
                      quoteCurrency
                    )
                  : "";
                const articleLabel =
                  item.article?.trim() ||
                  `Servicio ${String(item.lineOrder).padStart(2, "0")}`;

                return (
                  <div key={item.id} className="mobile-data-card">
                    <div className="mobile-data-card-head">
                      <div className="mobile-data-card-title">
                        {articleLabel}
                      </div>
                      {hasTaxableLines && (
                        <span
                          className={`badge ${
                            item.taxTreatment === "GRAVADO_18"
                              ? "badge-info"
                              : "badge-gold"
                          }`}
                        >
                          {item.taxTreatment === "GRAVADO_18"
                            ? "Gravado 18%"
                            : "Exento"}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 13, color: "var(--ink-body)", lineHeight: 1.45 }}>
                      {fullDescription}
                    </div>
                    {breakdown && (
                      <div className="category-breakdown-hint tabular">
                        {breakdown}
                      </div>
                    )}
                    <div className="mobile-card-grid">
                      <div className="mobile-card-kv">
                        <div className="mobile-card-k">Cantidad × Precio unit.</div>
                        <div className="mobile-card-v tabular">
                          {printable.quantityDisplay} × {printable.unitPriceDisplay}
                        </div>
                      </div>
                      <div className="mobile-card-kv">
                        <div className="mobile-card-k">Monto</div>
                        <div
                          className="mobile-card-v tabular"
                          style={{ fontWeight: 700 }}
                        >
                          {formatCurrency(item.lineSubtotal, quoteCurrency)}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="quote-doc-end-services" style={{ fontWeight: 700 }}>
            FIN DE LOS SERVICIOS
          </div>
        </section>

        <section className="quote-doc-summary-row">
          <div className="quote-doc-notes-col">
            {quote.notes && (
              <div className="quote-doc-note-block">
                <div className="quote-doc-section-label">
                  Notas del itinerario
                </div>
                <p>{quote.notes}</p>
              </div>
            )}
            <div className="quote-doc-note-block">
              <div className="quote-doc-section-label">
                Términos y condiciones
              </div>
              <p>{quote.terms || "Contra Entrega"}</p>
            </div>
          </div>

          <div className="quote-doc-totals">
            {!hasTaxableLines ? (
              <div className="quote-doc-total-line">
                <span>Subtotal</span>
                <span className="tabular">
                  {formatCurrency(quote.subtotalExempt, quoteCurrency)}
                </span>
              </div>
            ) : (
              <>
                <div className="quote-doc-total-line">
                  <span>Subtotal gravado</span>
                  <span className="tabular">
                    {formatCurrency(quote.subtotalTaxable, quoteCurrency)}
                  </span>
                </div>
                {hasExemptLines && (
                  <div className="quote-doc-total-line">
                    <span>Subtotal exento</span>
                    <span className="tabular">
                      {formatCurrency(quote.subtotalExempt, quoteCurrency)}
                    </span>
                  </div>
                )}
                <div className="quote-doc-total-line">
                  <span>ITBIS (18%)</span>
                  <span className="tabular">
                    {formatCurrency(quote.itbisAmount, quoteCurrency)}
                  </span>
                </div>
              </>
            )}
            <div className="quote-doc-total-line grand">
              <span>Total ({quoteCurrency})</span>
              <span className="tabular">
                {formatCurrency(quote.total, quoteCurrency)}
              </span>
            </div>
            {quoteCurrency === "USD" &&
              quote.exchangeRate &&
              convertedDopPreview && (
                <>
                  <div
                    className="quote-doc-total-line"
                    style={{
                      marginTop: 6,
                      paddingTop: 6,
                      borderTop: "1px dashed var(--border)",
                      fontSize: 12,
                      color: "var(--ink-muted)",
                    }}
                  >
                    <span>Tasa guardada</span>
                    <span className="tabular">
                      RD${quote.exchangeRate.toFixed(2)} / 1 USD
                    </span>
                  </div>
                  <div
                    className="quote-doc-total-line"
                    style={{ fontSize: 12.5, fontWeight: 600 }}
                  >
                    <span>Equivalente estimado en DOP</span>
                    <span className="tabular">
                      {formatDOP(convertedDopPreview.total)}
                    </span>
                  </div>
                </>
              )}
          </div>
        </section>

        {/* Lista de viajeros en el detalle y hoja imprimible */}
        {quote.travelers.length > 0 && (
          <section
            className="quote-doc-items-wrap"
            style={{ marginTop: 24, marginBottom: 8 }}
            aria-label="Viajeros registrados"
          >
            <div className="quote-doc-section-label" style={{ marginBottom: 8 }}>
              Viajeros incluidos ({travelersSummary})
            </div>
            <div className="desktop-table-only">
              <table className="quote-doc-table">
                <thead>
                  <tr>
                    <th style={{ width: "5%" }}>#</th>
                    <th style={{ width: "26%" }}>Nombre completo</th>
                    <th style={{ width: "24%" }}>Documento</th>
                    <th style={{ width: "10%" }}>Edad</th>
                    <th style={{ width: "12%" }}>Categoría</th>
                    <th style={{ width: "11%" }}>Rol / Parentesco</th>
                    {hasAnyCategoryPricing && (
                      <th className="num" style={{ width: "12%" }}>
                        Tarifa persona
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {quote.travelers.map((t, idx) => {
                    const age = calculateAgeAtDate(t.birthDate, ageRefDate);
                    const catLabel =
                      TRAVELER_CATEGORY_LABELS[t.category as TravelerCategory] ??
                      t.category;
                    const docLabel =
                      TRAVELER_DOC_TYPE_LABELS[t.docType as TravelerDocType] ??
                      t.docType;
                    const relLabel =
                      TRAVELER_RELATIONSHIP_LABELS[
                        t.relationship as TravelerRelationship
                      ] ?? t.relationship;
                    const roleLabel = isIdentifiedTravelerIndex(idx)
                      ? relLabel
                      : "Acompañante";
                    const docNumberClean = t.docNumber?.trim() || "";
                    const perPerson = hasAnyCategoryPricing
                      ? categoryRateFor(t.category)
                      : null;

                    return (
                      <tr key={t.id}>
                        <td className="tabular">{idx + 1}</td>
                        <td style={{ fontWeight: 500 }}>{t.fullName}</td>
                        <td className="tabular">
                          {docNumberClean ? (
                            `${docLabel}: ${docNumberClean}`
                          ) : (
                            <span style={{ color: "var(--ink-muted)" }}>—</span>
                          )}
                        </td>
                        <td className="tabular">
                          {age !== null
                            ? `${age} ${age === 1 ? "año" : "años"}`
                            : "—"}
                        </td>
                        <td>
                          <span className="badge badge-info">{catLabel}</span>
                        </td>
                        <td>{roleLabel}</td>
                        {hasAnyCategoryPricing && (
                          <td className="num tabular" style={{ fontWeight: 600 }}>
                            {perPerson !== null
                              ? formatCurrency(perPerson, quoteCurrency)
                              : "—"}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mobile-cards-only">
              <div className="list-stack">
                {quote.travelers.map((t, idx) => {
                  const age = calculateAgeAtDate(t.birthDate, ageRefDate);
                  const catLabel =
                    TRAVELER_CATEGORY_LABELS[t.category as TravelerCategory] ??
                    t.category;
                  const docLabel =
                    TRAVELER_DOC_TYPE_LABELS[t.docType as TravelerDocType] ??
                    t.docType;
                  const relLabel =
                    TRAVELER_RELATIONSHIP_LABELS[
                      t.relationship as TravelerRelationship
                    ] ?? t.relationship;
                  const roleLabel = isIdentifiedTravelerIndex(idx)
                    ? relLabel
                    : "Acompañante";
                  const docNumberClean = t.docNumber?.trim() || "";
                  const perPerson = hasAnyCategoryPricing
                    ? categoryRateFor(t.category)
                    : null;

                  return (
                    <div key={t.id} className="mobile-data-card">
                      <div className="mobile-data-card-head">
                        <div className="mobile-data-card-title">
                          #{idx + 1} · {t.fullName}
                        </div>
                        <span className="badge badge-info">{catLabel}</span>
                      </div>
                      <div className="mobile-card-grid">
                        {docNumberClean && (
                          <div className="mobile-card-kv">
                            <div className="mobile-card-k">Documento</div>
                            <div className="mobile-card-v tabular">
                              {docLabel}: {docNumberClean}
                            </div>
                          </div>
                        )}
                        <div className="mobile-card-kv">
                          <div className="mobile-card-k">Edad / Rol</div>
                          <div className="mobile-card-v tabular">
                            {age !== null
                              ? `${age} ${age === 1 ? "año" : "años"}`
                              : "—"}{" "}
                            · {roleLabel}
                          </div>
                        </div>
                        {hasAnyCategoryPricing && perPerson !== null && (
                          <div className="mobile-card-kv">
                            <div className="mobile-card-k">Tarifa aplicable</div>
                            <div
                              className="mobile-card-v tabular"
                              style={{ fontWeight: 700 }}
                            >
                              {formatCurrency(perPerson, quoteCurrency)}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        <footer className="quote-doc-footer">
          <div className="quote-doc-signatures">
            <div className="signature-box">
              <div className="signature-line" />
              <div>Aprobado por el cliente</div>
            </div>
            <div className="signature-box">
              <div className="signature-line" />
              <div>
                {COMPANY_INFO.name} · {sellerLabel}
              </div>
            </div>
          </div>
          <div className="quote-doc-motto">
            <strong>{COMPANY_INFO.name}</strong> · &ldquo;{COMPANY_INFO.slogan}
            &rdquo; · RNC {COMPANY_INFO.rncFormatted} · {COMPANY_INFO.websiteHost}
          </div>
        </footer>
      </article>

      {/* Modal para convertir ACEPTADA a factura B02 o E32 */}
      {convertOpen && (
        <div
          className="modal-backdrop no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="convert-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !converting) {
              setConvertOpen(false);
            }
          }}
        >
          <div className="modal-card">
            <div className="modal-header">
              <div>
                <div className="page-eyebrow">Facturación DGII (DEMO)</div>
                <h2 id="convert-modal-title" className="modal-title">
                  Convertir cotización a factura
                </h2>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setConvertOpen(false)}
                disabled={converting}
              >
                Cancelar
              </button>
            </div>

            <form onSubmit={handleConvertToInvoice} className="modal-body">
              <p className="modal-lead">
                Se emitirá un comprobante en modo DEMO en pesos dominicanos (DOP) a
                nombre de <strong>{quote.client.name}</strong> por un total de{" "}
                <strong className="tabular">
                  {formatDOP(effectiveDopTotal)}
                </strong>
                {quoteCurrency === "USD" && quote.exchangeRate ? (
                  <span style={{ color: "var(--ink-muted)" }}>
                    {" "}
                    (desde {formatCurrency(quote.total, "USD")} @ tasa{" "}
                    {quote.exchangeRate.toFixed(2)} DOP/USD)
                  </span>
                ) : null}
                .
              </p>

              {convertError && (
                <div className="error-box" style={{ marginBottom: 14 }}>
                  {convertError}
                </div>
              )}

              <div className="field-group">
                <label className="field-label">Tipo de comprobante fiscal</label>
                <div className="radio-card-group">
                  <label
                    className={`radio-card ${
                      ncfType === "B02" ? "selected" : ""
                    }`}
                  >
                    <input
                      type="radio"
                      name="ncfType"
                      value="B02"
                      checked={ncfType === "B02"}
                      onChange={() => setNcfType("B02")}
                    />
                    <div>
                      <div className="radio-card-title">
                        B02 · Factura de Consumo (Serie B)
                      </div>
                      <div className="radio-card-sub">
                        Comprobante físico tradicional (11 caracteres, no vence).
                        Emitida local.
                      </div>
                    </div>
                  </label>

                  <label
                    className={`radio-card ${
                      ncfType === "E32" ? "selected" : ""
                    }`}
                  >
                    <input
                      type="radio"
                      name="ncfType"
                      value="E32"
                      checked={ncfType === "E32"}
                      onChange={() => setNcfType("E32")}
                    />
                    <div>
                      <div className="radio-card-title">
                        E32 · Factura de Consumo Electrónica (e-CF DEMO)
                      </div>
                      <div className="radio-card-sub">
                        e-NCF de 13 caracteres con XML v1.0 simulado (Borrador e-CF).
                        {effectiveDopTotal < 250000
                          ? " Aplica ruta RFCE (< DOP 250,000)."
                          : " Monto >= DOP 250,000."}
                      </div>
                    </div>
                  </label>
                </div>
              </div>

              <div className="form-grid-2" style={{ marginTop: 14 }}>
                <div className="field-group">
                  <label htmlFor="conv-pay" className="field-label">
                    Condición de pago
                  </label>
                  <select
                    id="conv-pay"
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

                {paymentType === "CREDITO" && (
                  <div className="field-group">
                    <label htmlFor="conv-due" className="field-label">
                      Fecha límite de pago
                    </label>
                    <input
                      id="conv-due"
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

              <div
                style={{
                  marginTop: 12,
                  fontSize: 12.5,
                  color: "var(--ink-muted)",
                }}
              >
                ¿Necesitas Crédito Fiscal (B01 / E31) u otro comprobante?{" "}
                <Link
                  href={`/facturacion/nueva?quoteId=${quote.id}`}
                  style={{
                    color: "var(--ink-navy)",
                    fontWeight: 600,
                    textDecoration: "underline",
                  }}
                >
                  Emitir desde Facturación con otro NCF →
                </Link>
              </div>

              <div className="field-group" style={{ marginTop: 14 }}>
                <label htmlFor="conv-notes" className="field-label">
                  Observaciones de factura (opcional)
                </label>
                <input
                  id="conv-notes"
                  type="text"
                  className="field-input"
                  placeholder={`Generada desde ${quote.quoteNumber}`}
                  value={convertNotes}
                  onChange={(e) => setConvertNotes(e.target.value)}
                />
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setConvertOpen(false)}
                  disabled={converting}
                >
                  Volver
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={converting}
                >
                  {converting ? "Generando factura..." : `Emitir ${ncfType} (DEMO)`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
