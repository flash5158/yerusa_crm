"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { formatCurrency } from "@/lib/constants";
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  MOVEMENT_TYPE_LABELS,
  PAYMENT_METHODS,
  formatMonthLabelES,
  formatMovementDateDO,
  type AccountingSummary,
  type MoneyMovementRow,
  type MovementCurrency,
  type MovementType,
} from "@/lib/accounting";

interface AccountingWorkspaceProps {
  initialMovements: MoneyMovementRow[];
  initialTotal: number;
  initialSummary: AccountingSummary;
  initialLimit?: number;
}

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function AccountingWorkspace({
  initialMovements,
  initialTotal,
  initialSummary,
  initialLimit = 50,
}: AccountingWorkspaceProps) {
  const router = useRouter();
  const [movements, setMovements] =
    useState<MoneyMovementRow[]>(initialMovements);
  const [total, setTotal] = useState<number>(initialTotal);
  const [totalAll, setTotalAll] = useState<number>(initialTotal);
  const [page, setPage] = useState<number>(1);
  const limit = initialLimit;
  const [filteredSummary, setFilteredSummary] =
    useState<AccountingSummary>(initialSummary);
  const [globalSummary, setGlobalSummary] =
    useState<AccountingSummary>(initialSummary);
  const [loadingPage, setLoadingPage] = useState<boolean>(false);

  // Filtros
  const [typeFilter, setTypeFilter] = useState<"ALL" | MovementType>("ALL");
  const [currencyFilter, setCurrencyFilter] = useState<
    "ALL" | MovementCurrency
  >("ALL");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [monthFilter, setMonthFilter] = useState<string>("ALL");
  const [search, setSearch] = useState<string>("");
  const searchMountedRef = useRef(false);
  const requestSeqRef = useRef(0);

  // Alcance del desglose (resumen por mes y por categoría)
  const [summaryScope, setSummaryScope] = useState<"FILTERED" | "ALL">(
    "FILTERED"
  );

  // Mensajes globales
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);

  // Modal de creación / edición
  const [formOpen, setFormOpen] = useState(false);
  const [editingMovement, setEditingMovement] =
    useState<MoneyMovementRow | null>(null);
  const [formType, setFormType] = useState<MovementType>("GASTO");
  const [formDate, setFormDate] = useState<string>(getTodayDateString());
  const [formAmount, setFormAmount] = useState<string>("");
  const [formCurrency, setFormCurrency] = useState<MovementCurrency>("DOP");
  const [formCategory, setFormCategory] = useState<string>("");
  const [formDescription, setFormDescription] = useState<string>("");
  const [formParty, setFormParty] = useState<string>("");
  const [formPaymentMethod, setFormPaymentMethod] = useState<string>("");
  const [formReference, setFormReference] = useState<string>("");
  const [formSaving, setFormSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Modal de confirmación de eliminación
  const [deleteTarget, setDeleteTarget] = useState<MoneyMovementRow | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    const currentMonth = getTodayDateString().slice(0, 7);
    set.add(currentMonth);
    for (const row of globalSummary.byMonth) {
      if (/^\d{4}-\d{2}/.test(row.month)) {
        set.add(row.month.slice(0, 7));
      }
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [globalSummary]);

  const availableCategories = useMemo(() => {
    const set = new Set<string>([
      ...INCOME_CATEGORIES,
      ...EXPENSE_CATEGORIES,
    ]);
    for (const row of globalSummary.byCategory) {
      if (row.category && row.category !== "Sin categoría") {
        set.add(row.category);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "es"));
  }, [globalSummary]);

  const hasUncategorized = useMemo(
    () => globalSummary.byCategory.some((c) => c.category === "Sin categoría"),
    [globalSummary]
  );

  const hasActiveFilters =
    typeFilter !== "ALL" ||
    currencyFilter !== "ALL" ||
    categoryFilter !== "ALL" ||
    monthFilter !== "ALL" ||
    search.trim().length > 0;

  const breakdownSummary =
    summaryScope === "ALL" ? globalSummary : filteredSummary;

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const rangeStart = total === 0 ? 0 : (page - 1) * limit + 1;
  const rangeEnd = total === 0 ? 0 : Math.min(total, (page - 1) * limit + movements.length);

  const suggestedCategories = useMemo(
    () => (formType === "INGRESO" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES),
    [formType]
  );

  async function fetchMovements(
    targetPage: number,
    overrides?: {
      type?: "ALL" | MovementType;
      currency?: "ALL" | MovementCurrency;
      category?: string;
      month?: string;
      q?: string;
    }
  ) {
    const reqId = ++requestSeqRef.current;
    const nextType = overrides?.type ?? typeFilter;
    const nextCurrency = overrides?.currency ?? currencyFilter;
    const nextCategory = overrides?.category ?? categoryFilter;
    const nextMonth = overrides?.month ?? monthFilter;
    const nextQ = (overrides?.q ?? search).trim();

    const params = new URLSearchParams();
    params.set("page", String(targetPage));
    params.set("limit", String(limit));
    if (nextType !== "ALL") params.set("type", nextType);
    if (nextCurrency !== "ALL") params.set("currency", nextCurrency);
    if (nextCategory !== "ALL") params.set("category", nextCategory);
    if (nextMonth !== "ALL") params.set("month", nextMonth);
    if (nextQ) params.set("q", nextQ);

    setLoadingPage(true);
    try {
      const res = await fetch(`/api/contabilidad?${params.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        if (reqId === requestSeqRef.current) {
          setPageError("No se pudieron cargar los movimientos contables.");
        }
        return;
      }
      const data = await res.json();
      if (reqId !== requestSeqRef.current) return;

      const nextMovements = Array.isArray(data.movements)
        ? (data.movements as MoneyMovementRow[])
        : [];
      const nextTotal =
        typeof data.total === "number" ? data.total : nextMovements.length;

      // Si al eliminar el último registro de una página posterior queda vacía, retroceder una página.
      if (nextMovements.length === 0 && targetPage > 1 && nextTotal > 0) {
        const lastValidPage = Math.max(1, Math.ceil(nextTotal / limit));
        await fetchMovements(lastValidPage, overrides);
        return;
      }

      setMovements(nextMovements);
      setTotal(nextTotal);
      setTotalAll(
        typeof data.totalAll === "number" ? data.totalAll : nextTotal
      );
      setPage(typeof data.page === "number" ? data.page : targetPage);
      if (data.summary) {
        setFilteredSummary(data.summary as AccountingSummary);
      }
      if (data.globalSummary) {
        setGlobalSummary(data.globalSummary as AccountingSummary);
      }
      setPageError(null);
    } catch {
      if (reqId === requestSeqRef.current) {
        setPageError("Error de conexión al cargar los movimientos.");
      }
    } finally {
      if (reqId === requestSeqRef.current) {
        setLoadingPage(false);
      }
    }
  }

  useEffect(() => {
    if (!searchMountedRef.current) {
      searchMountedRef.current = true;
      return;
    }
    const timer = setTimeout(() => {
      void fetchMovements(1, { q: search });
    }, 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  async function reloadMovements() {
    await fetchMovements(page);
    router.refresh();
  }

  function resetFilters() {
    setTypeFilter("ALL");
    setCurrencyFilter("ALL");
    setCategoryFilter("ALL");
    setMonthFilter("ALL");
    setSearch("");
    void fetchMovements(1, {
      type: "ALL",
      currency: "ALL",
      category: "ALL",
      month: "ALL",
      q: "",
    });
  }

  function openCreateModal(defaultType: MovementType = "GASTO") {
    setEditingMovement(null);
    setFormType(defaultType);
    setFormDate(getTodayDateString());
    setFormAmount("");
    setFormCurrency("DOP");
    setFormCategory("");
    setFormDescription("");
    setFormParty("");
    setFormPaymentMethod("");
    setFormReference("");
    setFormError(null);
    setFormOpen(true);
  }

  function openEditModal(m: MoneyMovementRow) {
    setEditingMovement(m);
    setFormType(m.type);
    setFormDate(m.date);
    setFormAmount(String(m.amount));
    setFormCurrency(m.currency);
    setFormCategory(m.category ?? "");
    setFormDescription(m.description ?? "");
    setFormParty(m.party ?? "");
    setFormPaymentMethod(m.paymentMethod ?? "");
    setFormReference(m.reference ?? "");
    setFormError(null);
    setFormOpen(true);
  }

  async function handleSaveMovement(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const parsedAmount = Number(formAmount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError("El monto debe ser un número mayor que cero.");
      return;
    }
    if (!formDate) {
      setFormError("Debe indicar una fecha válida.");
      return;
    }

    setFormSaving(true);
    try {
      const payload = {
        type: formType,
        date: formDate,
        amount: parsedAmount,
        currency: formCurrency,
        category: formCategory.trim() || null,
        description: formDescription.trim() || null,
        party: formParty.trim() || null,
        paymentMethod: formPaymentMethod || null,
        reference: formReference.trim() || null,
      };

      const url = editingMovement
        ? `/api/contabilidad/${editingMovement.id}`
        : "/api/contabilidad";
      const method = editingMovement ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "No se pudo guardar el movimiento.");
        return;
      }

      setFormOpen(false);
      setPageError(null);
      setBannerMsg(
        editingMovement
          ? `Movimiento actualizado (${MOVEMENT_TYPE_LABELS[formType]} de ${formatCurrency(
              parsedAmount,
              formCurrency
            )}).`
          : `${MOVEMENT_TYPE_LABELS[formType]} registrado por ${formatCurrency(
              parsedAmount,
              formCurrency
            )}.`
      );
      await reloadMovements();
    } catch {
      setFormError("Error de conexión al guardar el movimiento.");
    } finally {
      setFormSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/contabilidad/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        setDeleteError(data.error || "No se pudo eliminar el movimiento.");
        return;
      }
      setBannerMsg(
        `Movimiento eliminado (${MOVEMENT_TYPE_LABELS[deleteTarget.type]} de ${formatCurrency(
          deleteTarget.amount,
          deleteTarget.currency
        )}).`
      );
      setDeleteTarget(null);
      await reloadMovements();
    } catch {
      setDeleteError("Error de conexión al eliminar el movimiento.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-eyebrow">
            Administración financiera · Solo Administrador
          </div>
          <h1 className="page-title">Contabilidad de la empresa</h1>
          <p className="page-subtitle">
            Control interno de ingresos y gastos de Yerusa Traveler&apos;s en
            DOP y USD, con resumen por moneda, mes y categoría.
          </p>
        </div>

        <div className="toolbar-actions">
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => openCreateModal("GASTO")}
          >
            + Registrar gasto
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => openCreateModal("INGRESO")}
          >
            + Registrar ingreso
          </button>
        </div>
      </div>

      {bannerMsg && (
        <div
          className="success-box"
          style={{
            marginBottom: 16,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
          role="status"
        >
          <span>{bannerMsg}</span>
          <button
            type="button"
            className="btn-link-muted"
            onClick={() => setBannerMsg(null)}
          >
            Cerrar
          </button>
        </div>
      )}

      {pageError && (
        <div className="error-box" style={{ marginBottom: 16 }} role="alert">
          {pageError}
        </div>
      )}

      {/* KPIs en DOP */}
      <section className="kpi-grid kpi-grid-3" style={{ marginBottom: 16 }}>
        <div className="kpi-card">
          <div className="kpi-label">Ingresos DOP</div>
          <div
            className="kpi-value tabular"
            style={{ color: "var(--status-ok-fg)" }}
          >
            {formatCurrency(filteredSummary.byCurrency.DOP.income, "DOP")}
          </div>
          <div className="kpi-note">
            {filteredSummary.byCurrency.DOP.incomeCount}{" "}
            {filteredSummary.byCurrency.DOP.incomeCount === 1
              ? "ingreso registrado"
              : "ingresos registrados"}
            {hasActiveFilters ? " (según filtros)" : ""}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Gastos DOP</div>
          <div
            className="kpi-value tabular"
            style={{ color: "var(--status-danger-fg)" }}
          >
            {formatCurrency(filteredSummary.byCurrency.DOP.expense, "DOP")}
          </div>
          <div className="kpi-note">
            {filteredSummary.byCurrency.DOP.expenseCount}{" "}
            {filteredSummary.byCurrency.DOP.expenseCount === 1
              ? "gasto registrado"
              : "gastos registrados"}
            {hasActiveFilters ? " (según filtros)" : ""}
          </div>
        </div>

        <div className="kpi-card accent-gold">
          <div className="kpi-label">Balance neto DOP</div>
          <div
            className="kpi-value tabular"
            style={{
              color:
                filteredSummary.byCurrency.DOP.balance < 0
                  ? "var(--status-danger-fg)"
                  : "var(--ink-navy)",
            }}
          >
            {formatCurrency(filteredSummary.byCurrency.DOP.balance, "DOP")}
          </div>
          <div className="kpi-note">
            Ingresos menos gastos en pesos dominicanos
          </div>
        </div>
      </section>

      {/* KPIs en USD */}
      <section className="kpi-grid kpi-grid-3" style={{ marginBottom: 22 }}>
        <div className="kpi-card">
          <div className="kpi-label">Ingresos USD</div>
          <div
            className="kpi-value tabular"
            style={{ color: "var(--status-ok-fg)" }}
          >
            {formatCurrency(filteredSummary.byCurrency.USD.income, "USD")}
          </div>
          <div className="kpi-note">
            {filteredSummary.byCurrency.USD.incomeCount}{" "}
            {filteredSummary.byCurrency.USD.incomeCount === 1
              ? "ingreso registrado"
              : "ingresos registrados"}
            {hasActiveFilters ? " (según filtros)" : ""}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Gastos USD</div>
          <div
            className="kpi-value tabular"
            style={{ color: "var(--status-danger-fg)" }}
          >
            {formatCurrency(filteredSummary.byCurrency.USD.expense, "USD")}
          </div>
          <div className="kpi-note">
            {filteredSummary.byCurrency.USD.expenseCount}{" "}
            {filteredSummary.byCurrency.USD.expenseCount === 1
              ? "gasto registrado"
              : "gastos registrados"}
            {hasActiveFilters ? " (según filtros)" : ""}
          </div>
        </div>

        <div className="kpi-card accent-gold">
          <div className="kpi-label">Balance neto USD</div>
          <div
            className="kpi-value tabular"
            style={{
              color:
                filteredSummary.byCurrency.USD.balance < 0
                  ? "var(--status-danger-fg)"
                  : "var(--ink-navy)",
            }}
          >
            {formatCurrency(filteredSummary.byCurrency.USD.balance, "USD")}
          </div>
          <div className="kpi-note">
            Ingresos menos gastos en dólares estadounidenses
          </div>
        </div>
      </section>

      {/* Barra de filtros */}
      <section className="card filter-bar">
        <div className="filter-bar-inner">
          <div className="field-group">
            <span className="field-label">Tipo</span>
            <div className="segmented-control" role="group" aria-label="Filtrar por tipo">
              <button
                type="button"
                className={`segmented-btn ${typeFilter === "ALL" ? "active" : ""}`}
                onClick={() => {
                  setTypeFilter("ALL");
                  void fetchMovements(1, { type: "ALL" });
                }}
              >
                Todos
              </button>
              <button
                type="button"
                className={`segmented-btn ${typeFilter === "INGRESO" ? "active" : ""}`}
                onClick={() => {
                  setTypeFilter("INGRESO");
                  void fetchMovements(1, { type: "INGRESO" });
                }}
              >
                Ingresos
              </button>
              <button
                type="button"
                className={`segmented-btn ${typeFilter === "GASTO" ? "active" : ""}`}
                onClick={() => {
                  setTypeFilter("GASTO");
                  void fetchMovements(1, { type: "GASTO" });
                }}
              >
                Gastos
              </button>
            </div>
          </div>

          <div className="field-group" style={{ minWidth: 140 }}>
            <label htmlFor="acc-filter-currency" className="field-label">
              Moneda
            </label>
            <select
              id="acc-filter-currency"
              className="field-input field-input-compact"
              value={currencyFilter}
              onChange={(e) => {
                const next = e.target.value as "ALL" | MovementCurrency;
                setCurrencyFilter(next);
                void fetchMovements(1, { currency: next });
              }}
            >
              <option value="ALL">Todas (DOP y USD)</option>
              <option value="DOP">DOP</option>
              <option value="USD">USD</option>
            </select>
          </div>

          <div className="field-group" style={{ minWidth: 170 }}>
            <label htmlFor="acc-filter-category" className="field-label">
              Categoría
            </label>
            <select
              id="acc-filter-category"
              className="field-input field-input-compact"
              value={categoryFilter}
              onChange={(e) => {
                const next = e.target.value;
                setCategoryFilter(next);
                void fetchMovements(1, { category: next });
              }}
            >
              <option value="ALL">Todas las categorías</option>
              {hasUncategorized && (
                <option value="__NONE__">Sin categoría</option>
              )}
              {availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group" style={{ minWidth: 170 }}>
            <label htmlFor="acc-filter-month" className="field-label">
              Mes
            </label>
            <select
              id="acc-filter-month"
              className="field-input field-input-compact"
              value={monthFilter}
              onChange={(e) => {
                const next = e.target.value;
                setMonthFilter(next);
                void fetchMovements(1, { month: next });
              }}
            >
              <option value="ALL">Todos los meses</option>
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {formatMonthLabelES(m)}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group" style={{ flex: "1 1 200px" }}>
            <label htmlFor="acc-search" className="field-label">
              Buscar
            </label>
            <input
              id="acc-search"
              type="search"
              className="field-input field-input-compact"
              placeholder="Descripción, proveedor, referencia..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={resetFilters}
            >
              Limpiar filtros
            </button>
          )}
        </div>
      </section>

      {/* Tabla / Tarjetas de movimientos */}
      <section className="card" style={{ marginBottom: 22 }}>
        <div className="card-header">
          <h2 className="card-title">
            Movimientos registrados ({total})
          </h2>
          <span style={{ fontSize: 12.5, color: "var(--ink-muted)" }}>
            {loadingPage
              ? "Actualizando..."
              : `Mostrando ${rangeStart}–${rangeEnd} de ${total} movimientos`}
          </span>
        </div>

        {movements.length === 0 ? (
          <div className="card-body" style={{ textAlign: "center", padding: "36px 20px" }}>
            <p style={{ margin: "0 0 12px", color: "var(--ink-muted)" }}>
              {totalAll === 0
                ? "Todavía no hay movimientos contables registrados. Comienza registrando un ingreso o gasto de la empresa."
                : "No hay movimientos que coincidan con los filtros seleccionados."}
            </p>
            <div className="toolbar-actions" style={{ justifyContent: "center" }}>
              {hasActiveFilters ? (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={resetFilters}
                >
                  Limpiar filtros
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => openCreateModal("GASTO")}
                >
                  + Registrar primer movimiento
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            <div className="desktop-table-only table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Tipo</th>
                    <th>Categoría</th>
                    <th>Descripción y beneficiario</th>
                    <th>Método y referencia</th>
                    <th className="num">Monto</th>
                    <th style={{ textAlign: "right" }}>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {movements.map((m) => (
                    <tr key={m.id}>
                      <td className="tabular" style={{ whiteSpace: "nowrap" }}>
                        {formatMovementDateDO(m.date)}
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            m.type === "INGRESO" ? "badge-ok" : "badge-danger"
                          }`}
                        >
                          {MOVEMENT_TYPE_LABELS[m.type]}
                        </span>
                      </td>
                      <td>
                        {m.category ? (
                          <span className="badge badge-gold">{m.category}</span>
                        ) : (
                          <span style={{ color: "var(--ink-faint)" }}>
                            Sin categoría
                          </span>
                        )}
                      </td>
                      <td style={{ maxWidth: 320 }}>
                        <div
                          style={{
                            fontWeight: 500,
                            color: "var(--ink-navy)",
                            overflowWrap: "anywhere",
                          }}
                        >
                          {m.description || (
                            <span style={{ color: "var(--ink-faint)", fontWeight: 400 }}>
                              Sin descripción
                            </span>
                          )}
                        </div>
                        {m.party && (
                          <div
                            style={{
                              fontSize: 12,
                              color: "var(--ink-muted)",
                              marginTop: 2,
                              overflowWrap: "anywhere",
                            }}
                          >
                            {m.type === "INGRESO" ? "Origen" : "Beneficiario / Proveedor"}:{" "}
                            {m.party}
                          </div>
                        )}
                      </td>
                      <td>
                        <div style={{ fontSize: 12.5 }}>
                          {m.paymentMethod || (
                            <span style={{ color: "var(--ink-faint)" }}>
                              Sin método
                            </span>
                          )}
                        </div>
                        {m.reference && (
                          <div
                            className="tabular"
                            style={{ fontSize: 11.5, color: "var(--ink-muted)" }}
                          >
                            Ref: {m.reference}
                          </div>
                        )}
                      </td>
                      <td
                        className="num tabular"
                        style={{
                          fontWeight: 700,
                          color:
                            m.type === "INGRESO"
                              ? "var(--status-ok-fg)"
                              : "var(--status-danger-fg)",
                        }}
                      >
                        {m.type === "INGRESO" ? "+" : "-"}
                        {formatCurrency(m.amount, m.currency)}
                      </td>
                      <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                        <div
                          style={{
                            display: "inline-flex",
                            gap: 6,
                            alignItems: "center",
                          }}
                        >
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => openEditModal(m)}
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            className="btn-link-muted"
                            onClick={() => {
                              setDeleteError(null);
                              setDeleteTarget(m);
                            }}
                          >
                            Eliminar
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mobile-cards-only mobile-card-list">
              {movements.map((m) => (
                <article key={m.id} className="mobile-data-card">
                  <div className="mobile-data-card-head">
                    <div>
                      <div className="mobile-data-card-title">
                        {m.description || m.category || MOVEMENT_TYPE_LABELS[m.type]}
                      </div>
                      <div className="mobile-data-card-sub tabular">
                        {formatMovementDateDO(m.date)}
                        {m.party ? ` · ${m.party}` : ""}
                      </div>
                    </div>
                    <span
                      className={`badge ${
                        m.type === "INGRESO" ? "badge-ok" : "badge-danger"
                      }`}
                    >
                      {MOVEMENT_TYPE_LABELS[m.type]}
                    </span>
                  </div>

                  <div className="mobile-card-grid">
                    <div className="mobile-card-kv">
                      <div className="mobile-card-k">Monto</div>
                      <div
                        className="mobile-card-v tabular"
                        style={{
                          fontWeight: 700,
                          color:
                            m.type === "INGRESO"
                              ? "var(--status-ok-fg)"
                              : "var(--status-danger-fg)",
                        }}
                      >
                        {m.type === "INGRESO" ? "+" : "-"}
                        {formatCurrency(m.amount, m.currency)}
                      </div>
                    </div>
                    <div className="mobile-card-kv">
                      <div className="mobile-card-k">Categoría</div>
                      <div className="mobile-card-v">
                        {m.category || "Sin categoría"}
                      </div>
                    </div>
                    <div className="mobile-card-kv">
                      <div className="mobile-card-k">Método de pago</div>
                      <div className="mobile-card-v">
                        {m.paymentMethod || "No especificado"}
                      </div>
                    </div>
                    <div className="mobile-card-kv">
                      <div className="mobile-card-k">Referencia</div>
                      <div className="mobile-card-v tabular">
                        {m.reference || "Sin referencia"}
                      </div>
                    </div>
                  </div>

                  <div className="mobile-card-actions">
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => openEditModal(m)}
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      style={{ color: "var(--status-danger-fg)" }}
                      onClick={() => {
                        setDeleteError(null);
                        setDeleteTarget(m);
                      }}
                    >
                      Eliminar
                    </button>
                  </div>
                </article>
              ))}
            </div>

            <div
              className="card-body"
              style={{
                borderTop: "1px solid var(--border-subtle)",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                flexWrap: "wrap",
                padding: "12px 18px",
              }}
            >
              <span
                className="tabular"
                style={{ fontSize: 12.5, color: "var(--ink-muted)" }}
              >
                Página {page} de {totalPages} · {total}{" "}
                {total === 1 ? "movimiento" : "movimientos"}
              </span>
              <div className="toolbar-actions" style={{ gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={page <= 1 || loadingPage}
                  onClick={() => void fetchMovements(page - 1)}
                >
                  Anterior
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={page >= totalPages || loadingPage}
                  onClick={() => void fetchMovements(page + 1)}
                >
                  Siguiente
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {/* Sección de Resumen por Mes y por Categoría */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          flexWrap: "wrap",
          marginBottom: 14,
        }}
      >
        <div>
          <h2 style={{ fontSize: 18, color: "var(--ink-navy)" }}>
            Resumen por mes y por categoría
          </h2>
          <p className="empty-inline-note">
            Totales desglosados en DOP y USD sin mezclar monedas.
          </p>
        </div>

        <div className="segmented-control" role="group" aria-label="Alcance del resumen">
          <button
            type="button"
            className={`segmented-btn ${summaryScope === "FILTERED" ? "active" : ""}`}
            onClick={() => setSummaryScope("FILTERED")}
          >
            Vista filtrada
          </button>
          <button
            type="button"
            className={`segmented-btn ${summaryScope === "ALL" ? "active" : ""}`}
            onClick={() => setSummaryScope("ALL")}
          >
            Todo el historial
          </button>
        </div>
      </div>

      <section className="dashboard-grid">
        {/* Resumen por mes */}
        <article className="card">
          <div className="card-header">
            <h3 className="card-title">Resumen por mes</h3>
            <span className="badge badge-info tabular">
              {breakdownSummary.byMonth.length}{" "}
              {breakdownSummary.byMonth.length === 1 ? "mes" : "meses"}
            </span>
          </div>

          {breakdownSummary.byMonth.length === 0 ? (
            <div className="card-body">
              <p className="empty-inline-note">
                Sin movimientos para resumir por mes.
              </p>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table data-table-compact">
                <thead>
                  <tr>
                    <th>Mes</th>
                    <th className="num">Ingresos</th>
                    <th className="num">Gastos</th>
                    <th className="num">Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {breakdownSummary.byMonth.map((row) => {
                    const hasDop =
                      row.dop.incomeCount > 0 || row.dop.expenseCount > 0;
                    const hasUsd =
                      row.usd.incomeCount > 0 || row.usd.expenseCount > 0;
                    return (
                      <tr key={row.month}>
                        <td>
                          <div style={{ fontWeight: 600, color: "var(--ink-navy)" }}>
                            {row.label}
                          </div>
                          <div style={{ fontSize: 11.5, color: "var(--ink-muted)" }}>
                            {row.totalCount}{" "}
                            {row.totalCount === 1 ? "movimiento" : "movimientos"}
                          </div>
                        </td>
                        <td className="num tabular">
                          {hasDop && (
                            <div style={{ color: "var(--status-ok-fg)" }}>
                              {formatCurrency(row.dop.income, "DOP")}
                            </div>
                          )}
                          {hasUsd && (
                            <div style={{ color: "var(--status-ok-fg)" }}>
                              {formatCurrency(row.usd.income, "USD")}
                            </div>
                          )}
                        </td>
                        <td className="num tabular">
                          {hasDop && (
                            <div style={{ color: "var(--status-danger-fg)" }}>
                              {formatCurrency(row.dop.expense, "DOP")}
                            </div>
                          )}
                          {hasUsd && (
                            <div style={{ color: "var(--status-danger-fg)" }}>
                              {formatCurrency(row.usd.expense, "USD")}
                            </div>
                          )}
                        </td>
                        <td className="num tabular" style={{ fontWeight: 700 }}>
                          {hasDop && (
                            <div
                              style={{
                                color:
                                  row.dop.balance < 0
                                    ? "var(--status-danger-fg)"
                                    : "var(--ink-navy)",
                              }}
                            >
                              {formatCurrency(row.dop.balance, "DOP")}
                            </div>
                          )}
                          {hasUsd && (
                            <div
                              style={{
                                color:
                                  row.usd.balance < 0
                                    ? "var(--status-danger-fg)"
                                    : "var(--ink-navy)",
                              }}
                            >
                              {formatCurrency(row.usd.balance, "USD")}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </article>

        {/* Resumen por categoría */}
        <article className="card">
          <div className="card-header">
            <h3 className="card-title">Resumen por categoría</h3>
            <span className="badge badge-gold tabular">
              {breakdownSummary.byCategory.length}{" "}
              {breakdownSummary.byCategory.length === 1
                ? "categoría"
                : "categorías"}
            </span>
          </div>

          {breakdownSummary.byCategory.length === 0 ? (
            <div className="card-body">
              <p className="empty-inline-note">
                Sin movimientos para resumir por categoría.
              </p>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table data-table-compact">
                <thead>
                  <tr>
                    <th>Categoría</th>
                    <th className="num">Ingresos</th>
                    <th className="num">Gastos</th>
                    <th className="num">Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {breakdownSummary.byCategory.map((row) => {
                    const hasDop =
                      row.dop.incomeCount > 0 || row.dop.expenseCount > 0;
                    const hasUsd =
                      row.usd.incomeCount > 0 || row.usd.expenseCount > 0;
                    return (
                      <tr key={row.category}>
                        <td>
                          <div style={{ fontWeight: 600, color: "var(--ink-navy)" }}>
                            {row.category}
                          </div>
                          <div style={{ fontSize: 11.5, color: "var(--ink-muted)" }}>
                            {row.totalCount}{" "}
                            {row.totalCount === 1 ? "movimiento" : "movimientos"}
                          </div>
                        </td>
                        <td className="num tabular">
                          {hasDop && (
                            <div style={{ color: "var(--status-ok-fg)" }}>
                              {formatCurrency(row.dop.income, "DOP")}
                            </div>
                          )}
                          {hasUsd && (
                            <div style={{ color: "var(--status-ok-fg)" }}>
                              {formatCurrency(row.usd.income, "USD")}
                            </div>
                          )}
                        </td>
                        <td className="num tabular">
                          {hasDop && (
                            <div style={{ color: "var(--status-danger-fg)" }}>
                              {formatCurrency(row.dop.expense, "DOP")}
                            </div>
                          )}
                          {hasUsd && (
                            <div style={{ color: "var(--status-danger-fg)" }}>
                              {formatCurrency(row.usd.expense, "USD")}
                            </div>
                          )}
                        </td>
                        <td className="num tabular" style={{ fontWeight: 700 }}>
                          {hasDop && (
                            <div
                              style={{
                                color:
                                  row.dop.balance < 0
                                    ? "var(--status-danger-fg)"
                                    : "var(--ink-navy)",
                              }}
                            >
                              {formatCurrency(row.dop.balance, "DOP")}
                            </div>
                          )}
                          {hasUsd && (
                            <div
                              style={{
                                color:
                                  row.usd.balance < 0
                                    ? "var(--status-danger-fg)"
                                    : "var(--ink-navy)",
                              }}
                            >
                              {formatCurrency(row.usd.balance, "USD")}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </article>
      </section>

      {/* Modal Crear / Editar Movimiento */}
      {formOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="acc-modal-title"
          onClick={() => {
            if (!formSaving) setFormOpen(false);
          }}
        >
          <div
            className="modal-card modal-card-wide"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <h2 id="acc-modal-title" className="modal-title">
                  {editingMovement
                    ? "Editar movimiento contable"
                    : "Registrar movimiento contable"}
                </h2>
                <p
                  style={{
                    margin: "4px 0 0",
                    fontSize: 12.5,
                    color: "var(--ink-muted)",
                  }}
                >
                  Solo tipo, fecha, monto y moneda son obligatorios. Los demás
                  campos son opcionales.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setFormOpen(false)}
                disabled={formSaving}
              >
                Cerrar
              </button>
            </div>

            <form className="modal-body" onSubmit={handleSaveMovement}>
              {formError && (
                <div
                  className="error-box"
                  style={{ marginBottom: 14 }}
                  role="alert"
                >
                  {formError}
                </div>
              )}

              <div className="field-group" style={{ marginBottom: 14 }}>
                <span className="field-label">Tipo de movimiento *</span>
                <div className="segmented-control" role="group" aria-label="Tipo de movimiento">
                  <button
                    type="button"
                    className={`segmented-btn ${formType === "INGRESO" ? "active" : ""}`}
                    onClick={() => setFormType("INGRESO")}
                  >
                    Ingreso
                  </button>
                  <button
                    type="button"
                    className={`segmented-btn ${formType === "GASTO" ? "active" : ""}`}
                    onClick={() => setFormType("GASTO")}
                  >
                    Gasto
                  </button>
                </div>
              </div>

              <div className="form-grid-3" style={{ marginBottom: 14 }}>
                <div className="field-group">
                  <label htmlFor="acc-form-date" className="field-label">
                    Fecha *
                  </label>
                  <input
                    id="acc-form-date"
                    type="date"
                    className="field-input"
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    required
                  />
                </div>

                <div className="field-group">
                  <label htmlFor="acc-form-amount" className="field-label">
                    Monto *
                  </label>
                  <input
                    id="acc-form-amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    className="field-input tabular"
                    placeholder="0.00"
                    value={formAmount}
                    onChange={(e) => setFormAmount(e.target.value)}
                    required
                  />
                </div>

                <div className="field-group">
                  <label htmlFor="acc-form-currency" className="field-label">
                    Moneda *
                  </label>
                  <select
                    id="acc-form-currency"
                    className="field-input"
                    value={formCurrency}
                    onChange={(e) =>
                      setFormCurrency(e.target.value as MovementCurrency)
                    }
                    required
                  >
                    <option value="DOP">DOP (Pesos dominicanos)</option>
                    <option value="USD">USD (Dólares)</option>
                  </select>
                </div>
              </div>

              <div className="field-group" style={{ marginBottom: 14 }}>
                <label htmlFor="acc-form-category" className="field-label">
                  Categoría (opcional)
                </label>
                <div className="chip-row" style={{ marginBottom: 6 }}>
                  {suggestedCategories.map((cat) => {
                    const active = formCategory.trim() === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        className={`chip-btn ${active ? "active" : ""}`}
                        onClick={() => setFormCategory(active ? "" : cat)}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
                <input
                  id="acc-form-category"
                  type="text"
                  className="field-input"
                  placeholder="Elige una sugerencia o escribe una categoría..."
                  maxLength={80}
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value)}
                />
              </div>

              <div className="form-grid-2" style={{ marginBottom: 14 }}>
                <div className="field-group">
                  <label htmlFor="acc-form-party" className="field-label">
                    Beneficiario / Proveedor (opcional)
                  </label>
                  <input
                    id="acc-form-party"
                    type="text"
                    className="field-input"
                    placeholder="Ej. Edesur, Meta Ads, Cliente..."
                    maxLength={140}
                    value={formParty}
                    onChange={(e) => setFormParty(e.target.value)}
                  />
                </div>

                <div className="field-group">
                  <label htmlFor="acc-form-method" className="field-label">
                    Método de pago (opcional)
                  </label>
                  <select
                    id="acc-form-method"
                    className="field-input"
                    value={formPaymentMethod}
                    onChange={(e) => setFormPaymentMethod(e.target.value)}
                  >
                    <option value="">Sin especificar</option>
                    {PAYMENT_METHODS.map((pm) => (
                      <option key={pm} value={pm}>
                        {pm}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-grid-2" style={{ marginBottom: 6 }}>
                <div className="field-group">
                  <label htmlFor="acc-form-reference" className="field-label">
                    Referencia / Recibo (opcional)
                  </label>
                  <input
                    id="acc-form-reference"
                    type="text"
                    className="field-input"
                    placeholder="Ej. REC-1042, Transferencia #8831"
                    maxLength={100}
                    value={formReference}
                    onChange={(e) => setFormReference(e.target.value)}
                  />
                </div>

                <div className="field-group">
                  <label htmlFor="acc-form-description" className="field-label">
                    Descripción (opcional)
                  </label>
                  <input
                    id="acc-form-description"
                    type="text"
                    className="field-input"
                    placeholder="Detalle breve del ingreso o gasto"
                    maxLength={500}
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                  />
                </div>
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setFormOpen(false)}
                  disabled={formSaving}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={formSaving}
                >
                  {formSaving
                    ? "Guardando..."
                    : editingMovement
                      ? "Guardar cambios"
                      : "Registrar movimiento"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Confirmar Eliminación */}
      {deleteTarget && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="acc-delete-title"
          onClick={() => {
            if (!deleting) setDeleteTarget(null);
          }}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 id="acc-delete-title" className="modal-title">
                Eliminar movimiento
              </h2>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
              >
                Cerrar
              </button>
            </div>
            <div className="modal-body">
              {deleteError && (
                <div
                  className="error-box"
                  style={{ marginBottom: 14 }}
                  role="alert"
                >
                  {deleteError}
                </div>
              )}
              <p className="modal-lead">
                ¿Seguro que deseas eliminar este{" "}
                <strong>
                  {MOVEMENT_TYPE_LABELS[deleteTarget.type].toLowerCase()}
                </strong>{" "}
                de{" "}
                <strong className="tabular">
                  {formatCurrency(deleteTarget.amount, deleteTarget.currency)}
                </strong>{" "}
                del {formatMovementDateDO(deleteTarget.date)}?
              </p>
              {(deleteTarget.category || deleteTarget.description) && (
                <div
                  className="list-item"
                  style={{ marginBottom: 10 }}
                >
                  {deleteTarget.category && (
                    <div className="list-item-title">{deleteTarget.category}</div>
                  )}
                  {deleteTarget.description && (
                    <p className="list-item-note">{deleteTarget.description}</p>
                  )}
                </div>
              )}
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setDeleteTarget(null)}
                  disabled={deleting}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{
                    backgroundColor: "var(--status-danger-fg)",
                    borderColor: "var(--status-danger-fg)",
                  }}
                  onClick={handleConfirmDelete}
                  disabled={deleting}
                >
                  {deleting ? "Eliminando..." : "Eliminar definitivamente"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
