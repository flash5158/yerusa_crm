"use client";

import React, { useState } from "react";
import {
  formatCurrency,
  formatDOP,
  round2,
  type QuoteCurrency,
  type TaxTreatment,
} from "@/lib/constants";
import {
  computeQuoteTotals,
  formatItemCategoryBreakdown,
  hasCategoryPricing,
  type TravelerCategoryCounts,
} from "@/lib/quotes";

export interface EditableQuoteItem {
  article?: string | null;
  description: string;
  serviceDate?: string | null;
  serviceSchedule?: string | null;
  quantity: number;
  unitPrice: number;
  priceAdult?: number | null;
  priceChild?: number | null;
  priceInfant?: number | null;
  taxTreatment: TaxTreatment;
}

interface QuoteItemsEditorProps {
  items: EditableQuoteItem[];
  onChange: (items: EditableQuoteItem[]) => void;
  disabled?: boolean;
  currency?: QuoteCurrency;
  exchangeRate?: number | null;
  travelerCounts?: TravelerCategoryCounts;
  allowCategoryPricing?: boolean;
}

export function QuoteItemsEditor({
  items,
  onChange,
  disabled = false,
  currency = "DOP",
  exchangeRate = null,
  travelerCounts,
  allowCategoryPricing = false,
}: QuoteItemsEditorProps) {
  const [draftNumbers, setDraftNumbers] = useState<Record<string, string>>({});
  const [expandedMobileDetails, setExpandedMobileDetails] = useState<
    Record<number, boolean>
  >({});

  function numKey(index: number, field: string) {
    return `${index}:${field}`;
  }

  function getNumDisplay(
    index: number,
    field: string,
    value: number | null | undefined
  ): string {
    const key = numKey(index, field);
    if (draftNumbers[key] !== undefined) return draftNumbers[key];
    return value === null || value === undefined ? "" : String(value);
  }

  function handleNumChange(
    index: number,
    field: "quantity" | "unitPrice" | "priceAdult" | "priceChild" | "priceInfant",
    raw: string
  ) {
    const key = numKey(index, field);
    setDraftNumbers((prev) => ({ ...prev, [key]: raw }));
    if (raw.trim() === "") return;
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) {
      updateRow(index, { [field]: parsed });
    }
  }

  function handleNumBlur(index: number, field: string, raw: string) {
    if (raw.trim() === "") return;
    const key = numKey(index, field);
    setDraftNumbers((prev) => {
      if (prev[key] === undefined) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function updateRow(index: number, patch: Partial<EditableQuoteItem>) {
    const next = items.map((item, idx) =>
      idx === index ? { ...item, ...patch } : item
    );
    onChange(next);
  }

  function toggleCategoryMode(index: number, useCategory: boolean) {
    setDraftNumbers({});
    const row = items[index];
    if (!row) return;
    if (useCategory) {
      updateRow(index, {
        priceAdult:
          typeof row.priceAdult === "number"
            ? row.priceAdult
            : row.unitPrice > 0
              ? row.unitPrice
              : 0,
        priceChild: typeof row.priceChild === "number" ? row.priceChild : 0,
        priceInfant: typeof row.priceInfant === "number" ? row.priceInfant : 0,
        quantity: 1,
      });
    } else {
      const currentComputed = totals.items[index];
      updateRow(index, {
        priceAdult: null,
        priceChild: null,
        priceInfant: null,
        quantity: 1,
        unitPrice: currentComputed ? currentComputed.lineSubtotal : row.unitPrice,
      });
    }
  }

  function addRow() {
    onChange([
      ...items,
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
  }

  function removeRow(index: number) {
    if (items.length <= 1) return;
    setDraftNumbers({});
    onChange(items.filter((_, idx) => idx !== index));
  }

  const counts: TravelerCategoryCounts = travelerCounts ?? {
    adults: 0,
    children: 0,
    infants: 0,
    total: 0,
  };

  // Fuente única de verdad matemática compartida con el servidor
  const totals = computeQuoteTotals(items, counts);

  const validRate =
    currency === "USD" &&
    typeof exchangeRate === "number" &&
    Number.isFinite(exchangeRate) &&
    exchangeRate > 0
      ? exchangeRate
      : null;

  const dopEquivalentTotal =
    validRate !== null
      ? round2(
          totals.items.reduce((sum, item) => {
            const subDop = round2(item.lineSubtotal * validRate);
            const itbisDop =
              item.taxTreatment === "GRAVADO_18"
                ? round2(subDop * 0.18)
                : 0;
            return round2(sum + subDop + itbisDop);
          }, 0)
        )
      : null;

  return (
    <div>
      <div className="table-wrap desktop-table-only">
        <table className="data-table quote-editor-table">
          <thead>
            <tr>
              <th style={{ width: allowCategoryPricing ? "31%" : "38%" }}>
                Descripción del servicio
              </th>
              {allowCategoryPricing && (
                <th style={{ width: "14%" }}>Modalidad</th>
              )}
              <th style={{ width: allowCategoryPricing ? "23%" : "26%" }}>
                Tarifas / Cant. ({currency})
              </th>
              <th style={{ width: "14%" }}>ITBIS</th>
              <th className="num" style={{ width: "13%" }}>
                Total línea
              </th>
              <th style={{ width: "5%" }} />
            </tr>
          </thead>
          <tbody>
            {items.map((item, idx) => {
              const isCat = allowCategoryPricing && hasCategoryPricing(item);
              const computed = totals.items[idx];
              const breakdown = isCat
                ? formatItemCategoryBreakdown(item, counts, currency)
                : "";

              return (
                <tr key={idx}>
                  <td>
                    <div style={{ marginBottom: allowCategoryPricing ? 6 : 0 }}>
                      <input
                        type="text"
                        required
                        disabled={disabled}
                        className="field-input field-input-compact"
                        style={{ width: "100%" }}
                        placeholder="Descripción del servicio..."
                        aria-label={`Descripción partida ${idx + 1}`}
                        value={item.description}
                        onChange={(e) =>
                          updateRow(idx, { description: e.target.value })
                        }
                      />
                    </div>
                    {allowCategoryPricing && (
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <input
                          type="text"
                          disabled={disabled}
                          className="field-input field-input-compact"
                          style={{ width: 118 }}
                          placeholder="Artículo (opc.)"
                          aria-label={`Artículo partida ${idx + 1}`}
                          value={item.article ?? ""}
                          onChange={(e) =>
                            updateRow(idx, { article: e.target.value || null })
                          }
                        />
                        <input
                          type="date"
                          disabled={disabled}
                          className="field-input field-input-compact tabular"
                          style={{ width: 132 }}
                          title="Fecha del servicio (opcional)"
                          aria-label={`Fecha servicio partida ${idx + 1}`}
                          value={item.serviceDate ?? ""}
                          onChange={(e) =>
                            updateRow(idx, { serviceDate: e.target.value || null })
                          }
                        />
                        <input
                          type="text"
                          disabled={disabled}
                          className="field-input field-input-compact"
                          style={{ flex: 1, minWidth: 110 }}
                          placeholder="Horario (ej.: 10:30 - 17:30)"
                          aria-label={`Horario servicio partida ${idx + 1}`}
                          value={item.serviceSchedule ?? ""}
                          onChange={(e) =>
                            updateRow(idx, {
                              serviceSchedule: e.target.value || null,
                            })
                          }
                        />
                      </div>
                    )}
                    {isCat && breakdown && (
                      <div className="category-breakdown-hint tabular">
                        {breakdown}
                      </div>
                    )}
                  </td>

                  {allowCategoryPricing && (
                    <td>
                      <select
                        disabled={disabled}
                        className="field-input field-input-compact"
                        aria-label={`Modalidad tarifa partida ${idx + 1}`}
                        value={isCat ? "CATEGORY" : "SINGLE"}
                        onChange={(e) =>
                          toggleCategoryMode(idx, e.target.value === "CATEGORY")
                        }
                      >
                        <option value="SINGLE">Precio único</option>
                        <option value="CATEGORY">Por categoría</option>
                      </select>
                    </td>
                  )}

                  <td>
                    {isCat ? (
                      <div className="category-price-inputs">
                        <label className="cat-price-cell">
                          <span>Ad. ({counts.adults})</span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            required
                            disabled={disabled}
                            className="field-input field-input-compact tabular"
                            aria-label={`Tarifa adulto partida ${idx + 1}`}
                            value={getNumDisplay(idx, "priceAdult", item.priceAdult ?? 0)}
                            onFocus={(e) => e.currentTarget.select()}
                            onChange={(e) =>
                              handleNumChange(idx, "priceAdult", e.target.value)
                            }
                            onBlur={(e) =>
                              handleNumBlur(idx, "priceAdult", e.target.value)
                            }
                          />
                        </label>
                        <label className="cat-price-cell">
                          <span>Niñ. ({counts.children})</span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            required
                            disabled={disabled}
                            className="field-input field-input-compact tabular"
                            aria-label={`Tarifa niño partida ${idx + 1}`}
                            value={getNumDisplay(idx, "priceChild", item.priceChild ?? 0)}
                            onFocus={(e) => e.currentTarget.select()}
                            onChange={(e) =>
                              handleNumChange(idx, "priceChild", e.target.value)
                            }
                            onBlur={(e) =>
                              handleNumBlur(idx, "priceChild", e.target.value)
                            }
                          />
                        </label>
                        <label className="cat-price-cell">
                          <span>Inf. ({counts.infants})</span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            required
                            disabled={disabled}
                            className="field-input field-input-compact tabular"
                            aria-label={`Tarifa infante partida ${idx + 1}`}
                            value={getNumDisplay(idx, "priceInfant", item.priceInfant ?? 0)}
                            onFocus={(e) => e.currentTarget.select()}
                            onChange={(e) =>
                              handleNumChange(idx, "priceInfant", e.target.value)
                            }
                            onBlur={(e) =>
                              handleNumBlur(idx, "priceInfant", e.target.value)
                            }
                          />
                        </label>
                      </div>
                    ) : (
                      <div className="single-price-inputs">
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          required
                          disabled={disabled}
                          className="field-input field-input-compact tabular"
                          style={{ width: 72 }}
                          aria-label={`Cantidad partida ${idx + 1}`}
                          value={getNumDisplay(idx, "quantity", item.quantity)}
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) =>
                            handleNumChange(idx, "quantity", e.target.value)
                          }
                          onBlur={(e) =>
                            handleNumBlur(idx, "quantity", e.target.value)
                          }
                        />
                        <span className="single-price-x">×</span>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          required
                          disabled={disabled}
                          className="field-input field-input-compact tabular"
                          aria-label={`Precio unitario partida ${idx + 1}`}
                          value={getNumDisplay(idx, "unitPrice", item.unitPrice)}
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) =>
                            handleNumChange(idx, "unitPrice", e.target.value)
                          }
                          onBlur={(e) =>
                            handleNumBlur(idx, "unitPrice", e.target.value)
                          }
                        />
                      </div>
                    )}
                  </td>

                  <td>
                    <select
                      disabled={disabled}
                      className="field-input field-input-compact"
                      value={item.taxTreatment}
                      onChange={(e) =>
                        updateRow(idx, {
                          taxTreatment:
                            e.target.value === "EXENTO"
                              ? "EXENTO"
                              : "GRAVADO_18",
                        })
                      }
                    >
                      <option value="GRAVADO_18">Gravado 18%</option>
                      <option value="EXENTO">Exento (0%)</option>
                    </select>
                  </td>
                  <td className="num tabular" style={{ fontWeight: 600 }}>
                    {formatCurrency(computed.lineTotal, currency)}
                    <div
                      style={{
                        fontSize: 11,
                        color: "var(--ink-muted)",
                        fontWeight: 400,
                      }}
                    >
                      Sub: {formatCurrency(computed.lineSubtotal, currency)}
                    </div>
                    <div
                      style={{
                        fontSize: 11,
                        color: "var(--ink-muted)",
                        fontWeight: 400,
                      }}
                    >
                      ITBIS: {formatCurrency(computed.lineItbis, currency)}
                    </div>
                  </td>
                  <td className="num">
                    <button
                      type="button"
                      className="btn-link-muted"
                      disabled={disabled || items.length <= 1}
                      onClick={() => removeRow(idx)}
                      title="Quitar partida"
                    >
                      Quitar
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mobile-cards-only">
        <div className="list-stack">
          {items.map((item, idx) => {
            const isCat = allowCategoryPricing && hasCategoryPricing(item);
            const computed = totals.items[idx];
            const breakdown = isCat
              ? formatItemCategoryBreakdown(item, counts, currency)
              : "";

            return (
              <div key={idx} className="quote-item-mobile-card">
                <div className="field-group">
                  <label className="field-label">
                    Partida #{idx + 1} — Descripción del servicio *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={disabled}
                    className="field-input"
                    placeholder="Ej.: Paquete Punta Cana 4 noches todo incluido"
                    value={item.description}
                    onChange={(e) =>
                      updateRow(idx, { description: e.target.value })
                    }
                  />
                </div>

                {allowCategoryPricing && (() => {
                  const hasOptionalItemData = Boolean(
                    item.article || item.serviceDate || item.serviceSchedule
                  );
                  const isDetailsOpen =
                    expandedMobileDetails[idx] ?? hasOptionalItemData;
                  return (
                    <div>
                      <button
                        type="button"
                        className="optional-section-toggle"
                        style={{ marginTop: 4 }}
                        aria-expanded={isDetailsOpen}
                        onClick={() =>
                          setExpandedMobileDetails((prev) => ({
                            ...prev,
                            [idx]: !isDetailsOpen,
                          }))
                        }
                      >
                        <span>
                          {isDetailsOpen ? "▾" : "▸"} Detalles opcionales
                          (artículo, fecha, horario)
                        </span>
                      </button>
                      {isDetailsOpen && (
                        <div style={{ marginTop: 10 }}>
                          <div className="field-group" style={{ marginBottom: 10 }}>
                            <label className="field-label">
                              Artículo (opcional)
                            </label>
                            <input
                              type="text"
                              disabled={disabled}
                              className="field-input"
                              placeholder="Ej.: ISLA SAONA MIX"
                              value={item.article ?? ""}
                              onChange={(e) =>
                                updateRow(idx, { article: e.target.value || null })
                              }
                            />
                          </div>

                          <div className="form-grid-2">
                            <div className="field-group">
                              <label className="field-label">Fecha del servicio</label>
                              <input
                                type="date"
                                disabled={disabled}
                                className="field-input tabular"
                                value={item.serviceDate ?? ""}
                                onChange={(e) =>
                                  updateRow(idx, {
                                    serviceDate: e.target.value || null,
                                  })
                                }
                              />
                            </div>
                            <div className="field-group">
                              <label className="field-label">
                                Horario (desde/hasta)
                              </label>
                              <input
                                type="text"
                                disabled={disabled}
                                className="field-input"
                                placeholder="Ej.: 10:30 - 17:30"
                                value={item.serviceSchedule ?? ""}
                                onChange={(e) =>
                                  updateRow(idx, {
                                    serviceSchedule: e.target.value || null,
                                  })
                                }
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {allowCategoryPricing && (
                  <div className="field-group">
                    <label className="field-label">Modalidad de tarifa</label>
                    <select
                      disabled={disabled}
                      className="field-input"
                      value={isCat ? "CATEGORY" : "SINGLE"}
                      onChange={(e) =>
                        toggleCategoryMode(idx, e.target.value === "CATEGORY")
                      }
                    >
                      <option value="SINGLE">Precio único (cantidad × precio)</option>
                      <option value="CATEGORY">
                        Tarifa por categoría (Adulto / Niño / Infante)
                      </option>
                    </select>
                  </div>
                )}

                {isCat ? (
                  <>
                    <div className="form-grid-3">
                      <div className="field-group">
                        <label className="field-label">
                          Adulto ({counts.adults})
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          required
                          disabled={disabled}
                          className="field-input tabular"
                          value={getNumDisplay(idx, "priceAdult", item.priceAdult ?? 0)}
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) =>
                            handleNumChange(idx, "priceAdult", e.target.value)
                          }
                          onBlur={(e) =>
                            handleNumBlur(idx, "priceAdult", e.target.value)
                          }
                        />
                      </div>
                      <div className="field-group">
                        <label className="field-label">
                          Niño ({counts.children})
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          required
                          disabled={disabled}
                          className="field-input tabular"
                          value={getNumDisplay(idx, "priceChild", item.priceChild ?? 0)}
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) =>
                            handleNumChange(idx, "priceChild", e.target.value)
                          }
                          onBlur={(e) =>
                            handleNumBlur(idx, "priceChild", e.target.value)
                          }
                        />
                      </div>
                      <div className="field-group">
                        <label className="field-label">
                          Infante ({counts.infants})
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          required
                          disabled={disabled}
                          className="field-input tabular"
                          value={getNumDisplay(idx, "priceInfant", item.priceInfant ?? 0)}
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) =>
                            handleNumChange(idx, "priceInfant", e.target.value)
                          }
                          onBlur={(e) =>
                            handleNumBlur(idx, "priceInfant", e.target.value)
                          }
                        />
                      </div>
                    </div>
                    {breakdown && (
                      <div className="category-breakdown-hint tabular">
                        {breakdown}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="form-grid-2">
                    <div className="field-group">
                      <label className="field-label">Cantidad</label>
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        required
                        disabled={disabled}
                        className="field-input tabular"
                        value={getNumDisplay(idx, "quantity", item.quantity)}
                        onFocus={(e) => e.currentTarget.select()}
                        onChange={(e) =>
                          handleNumChange(idx, "quantity", e.target.value)
                        }
                        onBlur={(e) =>
                          handleNumBlur(idx, "quantity", e.target.value)
                        }
                      />
                    </div>
                    <div className="field-group">
                      <label className="field-label">
                        Precio unit. ({currency})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        required
                        disabled={disabled}
                        className="field-input tabular"
                        value={getNumDisplay(idx, "unitPrice", item.unitPrice)}
                        onFocus={(e) => e.currentTarget.select()}
                        onChange={(e) =>
                          handleNumChange(idx, "unitPrice", e.target.value)
                        }
                        onBlur={(e) =>
                          handleNumBlur(idx, "unitPrice", e.target.value)
                        }
                      />
                    </div>
                  </div>
                )}

                <div className="field-group">
                  <label className="field-label">Tratamiento ITBIS</label>
                  <select
                    disabled={disabled}
                    className="field-input"
                    value={item.taxTreatment}
                    onChange={(e) =>
                      updateRow(idx, {
                        taxTreatment:
                          e.target.value === "EXENTO" ? "EXENTO" : "GRAVADO_18",
                      })
                    }
                  >
                    <option value="GRAVADO_18">Gravado 18%</option>
                    <option value="EXENTO">Exento (0%)</option>
                  </select>
                </div>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                    paddingTop: 6,
                    borderTop: "1px solid var(--border)",
                  }}
                >
                  <div className="tabular">
                    <div style={{ fontWeight: 700, color: "var(--ink-navy)" }}>
                      {formatCurrency(computed.lineTotal, currency)}
                    </div>
                    <div style={{ fontSize: 11.5, color: "var(--ink-muted)" }}>
                      Sub: {formatCurrency(computed.lineSubtotal, currency)} ·
                      ITBIS: {formatCurrency(computed.lineItbis, currency)}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={disabled || items.length <= 1}
                    onClick={() => removeRow(idx)}
                  >
                    Quitar
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="quote-editor-footer">
        <button
          type="button"
          className="btn btn-outline btn-sm"
          disabled={disabled}
          onClick={addRow}
        >
          + Agregar partida
        </button>

        <div className="quote-totals-box">
          <div className="quote-total-row">
            <span>Subtotal gravado (base 18%)</span>
            <span className="tabular">
              {formatCurrency(totals.subtotalTaxable, currency)}
            </span>
          </div>
          <div className="quote-total-row">
            <span>Subtotal exento (0%)</span>
            <span className="tabular">
              {formatCurrency(totals.subtotalExempt, currency)}
            </span>
          </div>
          <div className="quote-total-row">
            <span>ITBIS 18% (solo gravadas)</span>
            <span className="tabular">
              {formatCurrency(totals.itbisAmount, currency)}
            </span>
          </div>
          <div className="quote-total-row grand">
            <span>Total {currency}</span>
            <span className="tabular">
              {formatCurrency(totals.total, currency)}
            </span>
          </div>
          {dopEquivalentTotal !== null && (
            <div
              className="quote-total-row"
              style={{
                marginTop: 4,
                paddingTop: 4,
                borderTop: "1px dashed var(--border)",
                fontSize: 12,
                color: "var(--ink-muted)",
              }}
            >
              <span>Equivalente estimado DOP</span>
              <span className="tabular" style={{ fontWeight: 600 }}>
                {formatDOP(dopEquivalentTotal)}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
