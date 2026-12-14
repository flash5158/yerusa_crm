"use client";

import React from "react";
import {
  TRAVELER_CATEGORIES,
  TRAVELER_DOC_TYPES,
  TRAVELER_RELATIONSHIPS,
  type TravelerCategory,
  type TravelerDocType,
  type TravelerRelationship,
} from "@/lib/constants";
import {
  TRAVELER_CATEGORY_LABELS,
  TRAVELER_DOC_TYPE_LABELS,
  TRAVELER_RELATIONSHIP_LABELS,
  calculateAgeAtDate,
  formatTravelersSummary,
  isIdentifiedTravelerIndex,
  isLeadTravelerIndex,
  joinTravelerFullName,
  parseTravelerAge,
  suggestCategoryFromAge,
} from "@/lib/quotes";

export interface EditableTraveler {
  firstName: string;
  lastName: string;
  age: string;
  docType: TravelerDocType;
  docNumber: string;
  birthDate: string;
  category: TravelerCategory;
  relationship: TravelerRelationship;
  categoryOverridden?: boolean;
}

export function serializeEditableTravelers(travelers: EditableTraveler[]) {
  return travelers.map((t, idx) => {
    const isIdentified = isIdentifiedTravelerIndex(idx);
    const parsedAge = parseTravelerAge(t.age);
    const derivedCategory =
      parsedAge !== null ? suggestCategoryFromAge(parsedAge) : t.category;

    if (!isIdentified) {
      return {
        firstName: t.firstName.trim(),
        lastName: t.lastName.trim(),
        fullName: joinTravelerFullName(t.firstName, t.lastName),
        age: t.age.trim(),
        docType: "CEDULA" as TravelerDocType,
        docNumber: null,
        birthDate: null,
        category: derivedCategory,
        relationship: "OTRO" as TravelerRelationship,
        order: idx + 1,
      };
    }

    return {
      firstName: t.firstName.trim(),
      lastName: t.lastName.trim(),
      fullName: joinTravelerFullName(t.firstName, t.lastName),
      age: t.age.trim(),
      docType: t.docType,
      docNumber: t.docNumber.trim() || null,
      birthDate: t.birthDate || null,
      category: t.category,
      relationship: t.relationship,
      order: idx + 1,
    };
  });
}

interface QuoteTravelersEditorProps {
  travelers: EditableTraveler[];
  onChange: (travelers: EditableTraveler[]) => void;
  referenceDate: string;
  disabled?: boolean;
  isCorporateClient?: boolean;
}

export function QuoteTravelersEditor({
  travelers,
  onChange,
  referenceDate,
  disabled = false,
  isCorporateClient = false,
}: QuoteTravelersEditorProps) {
  function updateRow(index: number, patch: Partial<EditableTraveler>) {
    const next = travelers.map((row, idx) => {
      if (idx !== index) return row;
      const merged: EditableTraveler = { ...row, ...patch };
      const isIdentified = isIdentifiedTravelerIndex(idx);

      if (patch.birthDate !== undefined) {
        const computedAge = calculateAgeAtDate(patch.birthDate, referenceDate);
        if (computedAge !== null) {
          merged.age = String(computedAge);
          if (!merged.categoryOverridden) {
            merged.category = suggestCategoryFromAge(computedAge);
          }
        }
      } else if (patch.age !== undefined) {
        // Si se edita la edad manualmente, limpiamos birthDate para evitar discrepancias
        merged.birthDate = "";
        const parsedAge = parseTravelerAge(patch.age);
        if (parsedAge !== null && (!isIdentified || !merged.categoryOverridden)) {
          merged.category = suggestCategoryFromAge(parsedAge);
        }
      }

      return merged;
    });
    onChange(next);
  }

  function addTraveler() {
    const nextIndex = travelers.length;
    onChange([
      ...travelers,
      {
        firstName: "",
        lastName: "",
        age: "",
        docType: "CEDULA",
        docNumber: "",
        birthDate: "",
        category: "ADULTO",
        relationship: nextIndex === 0 ? "TITULAR" : "OTRO",
        categoryOverridden: false,
      },
    ]);
  }

  function removeTraveler(index: number) {
    const filtered = travelers.filter((_, idx) => idx !== index);
    if (filtered.length > 0 && index === 0 && filtered[0].relationship === "OTRO") {
      filtered[0] = { ...filtered[0], relationship: "TITULAR" };
    }
    onChange(filtered);
  }

  const summaryText = formatTravelersSummary(travelers);
  const leaders = travelers.slice(0, 2);
  const companions = travelers.slice(2);

  return (
    <div className="travelers-editor-wrap">
      <div className="travelers-editor-head">
        <div>
          <span className="field-label">Viajeros de la cotización *</span>
          <span
            className="travelers-summary-pill tabular"
            data-testid="travelers-summary"
          >
            {summaryText}
          </span>
        </div>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          disabled={disabled}
          onClick={addTraveler}
        >
          + Agregar viajero
        </button>
      </div>

      <p className="travelers-editor-hint">
        Solo se pide identificación para el primer viajero (líder del grupo,
        requerida) y opcionalmente para un segundo responsable. Para los demás
        acompañantes solo nombre, apellido y edad.
      </p>

      {travelers.length === 0 ? (
        <div className="travelers-empty-box">
          {isCorporateClient
            ? "Cliente corporativo: agregue los viajeros o delegados del viaje (mínimo 1 viajero para guardar la cotización)."
            : "Agregue al menos 1 viajero para calcular las tarifas por categoría."}
        </div>
      ) : (
        <div className="travelers-sections-stack">
          {/* 1 o 2 responsables que encabezan el grupo */}
          <div className="travelers-leaders-list">
            {leaders.map((t, idx) => {
              const isLead = isLeadTravelerIndex(idx);
              const parsedAge = parseTravelerAge(t.age);
              const suggested =
                parsedAge !== null ? suggestCategoryFromAge(parsedAge) : null;
              const mismatch = suggested !== null && suggested !== t.category;

              return (
                <div
                  key={idx}
                  className="traveler-leader-card"
                  data-testid={`traveler-row-${idx + 1}`}
                >
                  <div className="traveler-leader-head">
                    <div className="traveler-leader-title">
                      <span className="field-label" style={{ margin: 0 }}>
                        {isLead
                          ? "Viajero #1 · Líder del grupo"
                          : "Viajero #2 · Segundo responsable"}
                      </span>
                      <span
                        className={`badge ${isLead ? "badge-gold" : "badge-info"}`}
                      >
                        {isLead ? "Documento requerido" : "Documento opcional"}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn-link-muted"
                      disabled={disabled || travelers.length <= 1}
                      onClick={() => removeTraveler(idx)}
                      title="Quitar viajero"
                    >
                      Quitar
                    </button>
                  </div>

                  <div className="traveler-fields-4">
                    <div className="field-group">
                      <label className="field-label">Nombre *</label>
                      <input
                        type="text"
                        required
                        disabled={disabled}
                        className="field-input field-input-compact"
                        placeholder="Ej.: Carlos"
                        aria-label={`Nombre viajero ${idx + 1}`}
                        value={t.firstName}
                        onChange={(e) =>
                          updateRow(idx, { firstName: e.target.value })
                        }
                      />
                    </div>
                    <div className="field-group">
                      <label className="field-label">Apellido *</label>
                      <input
                        type="text"
                        required
                        disabled={disabled}
                        className="field-input field-input-compact"
                        placeholder="Ej.: Martínez"
                        aria-label={`Apellido viajero ${idx + 1}`}
                        value={t.lastName}
                        onChange={(e) =>
                          updateRow(idx, { lastName: e.target.value })
                        }
                      />
                    </div>
                    <div className="field-group">
                      <label className="field-label">Edad *</label>
                      <input
                        type="number"
                        required
                        min={0}
                        max={120}
                        step={1}
                        disabled={disabled}
                        className="field-input field-input-compact tabular"
                        placeholder="Años"
                        aria-label={`Edad viajero ${idx + 1}`}
                        value={t.age}
                        onChange={(e) =>
                          updateRow(idx, { age: e.target.value })
                        }
                      />
                    </div>
                    <div className="field-group">
                      <label className="field-label">Categoría</label>
                      <select
                        disabled={disabled}
                        className="field-input field-input-compact"
                        aria-label={`Categoría viajero ${idx + 1}`}
                        value={t.category}
                        onChange={(e) =>
                          updateRow(idx, {
                            category: e.target.value as TravelerCategory,
                            categoryOverridden: true,
                          })
                        }
                      >
                        {TRAVELER_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {TRAVELER_CATEGORY_LABELS[cat]}
                          </option>
                        ))}
                      </select>
                      {mismatch && suggested && (
                        <div className="traveler-age-hint is-mismatch">
                          Sugerido por edad: {TRAVELER_CATEGORY_LABELS[suggested]}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="traveler-fields-4">
                    <div className="field-group">
                      <label className="field-label">
                        {isLead ? "Tipo de documento *" : "Tipo de documento"}
                      </label>
                      <select
                        disabled={disabled}
                        className="field-input field-input-compact"
                        aria-label={`Tipo documento viajero ${idx + 1}`}
                        value={t.docType}
                        onChange={(e) =>
                          updateRow(idx, {
                            docType:
                              e.target.value === "PASAPORTE"
                                ? "PASAPORTE"
                                : "CEDULA",
                          })
                        }
                      >
                        {TRAVELER_DOC_TYPES.map((dt) => (
                          <option key={dt} value={dt}>
                            {TRAVELER_DOC_TYPE_LABELS[dt]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="field-group">
                      <label className="field-label">
                        {isLead ? "Número de documento *" : "Número de documento"}
                      </label>
                      <input
                        type="text"
                        required={isLead}
                        disabled={disabled}
                        className="field-input field-input-compact tabular"
                        placeholder={isLead ? "Ej.: 001-1234567-8" : "Opcional"}
                        aria-label={`Número documento viajero ${idx + 1}`}
                        value={t.docNumber}
                        onChange={(e) =>
                          updateRow(idx, { docNumber: e.target.value })
                        }
                      />
                    </div>
                    <div className="field-group">
                      <label className="field-label">Fecha nac. (opcional)</label>
                      <input
                        type="date"
                        disabled={disabled}
                        className="field-input field-input-compact tabular"
                        aria-label={`Fecha de nacimiento viajero ${idx + 1}`}
                        value={t.birthDate}
                        onChange={(e) =>
                          updateRow(idx, {
                            birthDate: e.target.value,
                            categoryOverridden: false,
                          })
                        }
                      />
                    </div>
                    <div className="field-group">
                      <label className="field-label">Parentesco</label>
                      <select
                        disabled={disabled}
                        className="field-input field-input-compact"
                        aria-label={`Parentesco viajero ${idx + 1}`}
                        value={t.relationship}
                        onChange={(e) =>
                          updateRow(idx, {
                            relationship: e.target
                              .value as TravelerRelationship,
                          })
                        }
                      >
                        {TRAVELER_RELATIONSHIPS.map((rel) => (
                          <option key={rel} value={rel}>
                            {TRAVELER_RELATIONSHIP_LABELS[rel]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Acompañantes a partir del tercero: SOLO nombre, apellido y edad */}
          {companions.length > 0 && (
            <div className="travelers-companions-block">
              <div className="travelers-companions-head">
                <span className="field-label" style={{ margin: 0 }}>
                  Acompañantes adicionales ({companions.length})
                </span>
                <span className="travelers-companions-note">
                  Solo nombre, apellido y edad (sin documento)
                </span>
              </div>

              <div className="table-wrap desktop-table-only">
                <table className="data-table quote-travelers-table">
                  <thead>
                    <tr>
                      <th style={{ width: "7%" }}>#</th>
                      <th style={{ width: "36%" }}>Nombre *</th>
                      <th style={{ width: "36%" }}>Apellido *</th>
                      <th style={{ width: "14%" }}>Edad *</th>
                      <th style={{ width: "7%" }} />
                    </tr>
                  </thead>
                  <tbody>
                    {companions.map((t, offset) => {
                      const idx = offset + 2;
                      const parsedAge = parseTravelerAge(t.age);
                      const derivedCat =
                        parsedAge !== null
                          ? suggestCategoryFromAge(parsedAge)
                          : null;

                      return (
                        <tr key={idx} data-testid={`traveler-row-${idx + 1}`}>
                          <td className="tabular" style={{ color: "var(--ink-muted)" }}>
                            #{idx + 1}
                          </td>
                          <td>
                            <input
                              type="text"
                              required
                              disabled={disabled}
                              className="field-input field-input-compact"
                              placeholder="Nombre"
                              aria-label={`Nombre viajero ${idx + 1}`}
                              value={t.firstName}
                              onChange={(e) =>
                                updateRow(idx, { firstName: e.target.value })
                              }
                            />
                          </td>
                          <td>
                            <input
                              type="text"
                              required
                              disabled={disabled}
                              className="field-input field-input-compact"
                              placeholder="Apellido"
                              aria-label={`Apellido viajero ${idx + 1}`}
                              value={t.lastName}
                              onChange={(e) =>
                                updateRow(idx, { lastName: e.target.value })
                              }
                            />
                          </td>
                          <td>
                            <div className="companion-age-cell">
                              <input
                                type="number"
                                required
                                min={0}
                                max={120}
                                step={1}
                                disabled={disabled}
                                className="field-input field-input-compact tabular"
                                placeholder="Años"
                                aria-label={`Edad viajero ${idx + 1}`}
                                value={t.age}
                                onChange={(e) =>
                                  updateRow(idx, { age: e.target.value })
                                }
                              />
                              {derivedCat && (
                                <span className="traveler-age-hint">
                                  {TRAVELER_CATEGORY_LABELS[derivedCat]}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="num">
                            <button
                              type="button"
                              className="btn-link-muted"
                              disabled={disabled}
                              onClick={() => removeTraveler(idx)}
                              title="Quitar acompañante"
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
                  {companions.map((t, offset) => {
                    const idx = offset + 2;
                    const parsedAge = parseTravelerAge(t.age);
                    const derivedCat =
                      parsedAge !== null
                        ? suggestCategoryFromAge(parsedAge)
                        : null;

                    return (
                      <div key={idx} className="quote-item-mobile-card">
                        <div className="mobile-data-card-head">
                          <span className="field-label" style={{ margin: 0 }}>
                            Acompañante #{idx + 1}
                            {derivedCat
                              ? ` · ${TRAVELER_CATEGORY_LABELS[derivedCat]}`
                              : ""}
                          </span>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            disabled={disabled}
                            onClick={() => removeTraveler(idx)}
                          >
                            Quitar
                          </button>
                        </div>
                        <div className="form-grid-2">
                          <div className="field-group">
                            <label className="field-label">Nombre *</label>
                            <input
                              type="text"
                              required
                              disabled={disabled}
                              className="field-input"
                              placeholder="Nombre"
                              value={t.firstName}
                              onChange={(e) =>
                                updateRow(idx, { firstName: e.target.value })
                              }
                            />
                          </div>
                          <div className="field-group">
                            <label className="field-label">Apellido *</label>
                            <input
                              type="text"
                              required
                              disabled={disabled}
                              className="field-input"
                              placeholder="Apellido"
                              value={t.lastName}
                              onChange={(e) =>
                                updateRow(idx, { lastName: e.target.value })
                              }
                            />
                          </div>
                        </div>
                        <div className="field-group" style={{ maxWidth: 150 }}>
                          <label className="field-label">Edad *</label>
                          <input
                            type="number"
                            required
                            min={0}
                            max={120}
                            step={1}
                            disabled={disabled}
                            className="field-input tabular"
                            placeholder="Años"
                            value={t.age}
                            onChange={(e) =>
                              updateRow(idx, { age: e.target.value })
                            }
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {travelers.length >= 2 && (
            <div style={{ display: "flex", justifyContent: "flex-start" }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={disabled}
                onClick={addTraveler}
              >
                + Agregar otro acompañante
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
