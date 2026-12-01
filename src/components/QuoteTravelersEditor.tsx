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
  suggestCategoryFromAge,
} from "@/lib/quotes";

export interface EditableTraveler {
  fullName: string;
  docType: TravelerDocType;
  docNumber: string;
  birthDate: string;
  category: TravelerCategory;
  relationship: TravelerRelationship;
  categoryOverridden?: boolean;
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
      if (patch.birthDate !== undefined && !merged.categoryOverridden) {
        const age = calculateAgeAtDate(patch.birthDate, referenceDate);
        if (age !== null) {
          merged.category = suggestCategoryFromAge(age);
        }
      }
      return merged;
    });
    onChange(next);
  }

  function addTraveler() {
    onChange([
      ...travelers,
      {
        fullName: "",
        docType: "CEDULA",
        docNumber: "",
        birthDate: "",
        category: "ADULTO",
        relationship: travelers.length === 0 ? "TITULAR" : "OTRO",
        categoryOverridden: false,
      },
    ]);
  }

  function removeTraveler(index: number) {
    onChange(travelers.filter((_, idx) => idx !== index));
  }

  const summaryText = formatTravelersSummary(travelers);

  return (
    <div className="travelers-editor-wrap">
      <div className="travelers-editor-head">
        <div>
          <span className="field-label">Viajeros de la cotización *</span>
          <span className="travelers-summary-pill tabular" data-testid="travelers-summary">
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

      {travelers.length === 0 ? (
        <div className="travelers-empty-box">
          {isCorporateClient
            ? "Cliente corporativo: agregue los viajeros o delegados del viaje (mínimo 1 viajero para guardar la cotización)."
            : "Agregue al menos 1 viajero para calcular las tarifas por categoría."}
        </div>
      ) : (
        <>
          <div className="table-wrap desktop-table-only">
            <table className="data-table quote-travelers-table">
              <thead>
                <tr>
                  <th style={{ width: "24%" }}>Nombre completo *</th>
                  <th style={{ width: "13%" }}>Documento</th>
                  <th style={{ width: "16%" }}>Número</th>
                  <th style={{ width: "14%" }}>Fecha nac.</th>
                  <th style={{ width: "16%" }}>Categoría</th>
                  <th style={{ width: "12%" }}>Parentesco</th>
                  <th style={{ width: "5%" }} />
                </tr>
              </thead>
              <tbody>
                {travelers.map((t, idx) => {
                  const age = calculateAgeAtDate(t.birthDate, referenceDate);
                  const suggested =
                    age !== null ? suggestCategoryFromAge(age) : null;
                  const mismatch = suggested !== null && suggested !== t.category;

                  return (
                    <tr key={idx}>
                      <td>
                        <input
                          type="text"
                          required
                          disabled={disabled}
                          className="field-input field-input-compact"
                          placeholder="Nombre y apellido"
                          aria-label={`Nombre completo viajero ${idx + 1}`}
                          value={t.fullName}
                          onChange={(e) =>
                            updateRow(idx, { fullName: e.target.value })
                          }
                        />
                      </td>
                      <td>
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
                      </td>
                      <td>
                        <input
                          type="text"
                          disabled={disabled}
                          className="field-input field-input-compact tabular"
                          placeholder="Opcional"
                          aria-label={`Número documento viajero ${idx + 1}`}
                          value={t.docNumber}
                          onChange={(e) =>
                            updateRow(idx, { docNumber: e.target.value })
                          }
                        />
                      </td>
                      <td>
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
                      </td>
                      <td>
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
                        {age !== null && (
                          <div
                            className={`traveler-age-hint tabular ${
                              mismatch ? "is-mismatch" : ""
                            }`}
                          >
                            Edad: {age} {age === 1 ? "año" : "años"}
                            {mismatch && suggested
                              ? ` (sug.: ${TRAVELER_CATEGORY_LABELS[suggested]})`
                              : ""}
                          </div>
                        )}
                      </td>
                      <td>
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
                      </td>
                      <td className="num">
                        <button
                          type="button"
                          className="btn-link-muted"
                          disabled={disabled || travelers.length <= 1}
                          onClick={() => removeTraveler(idx)}
                          title="Quitar viajero"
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
              {travelers.map((t, idx) => {
                const age = calculateAgeAtDate(t.birthDate, referenceDate);
                const suggested =
                  age !== null ? suggestCategoryFromAge(age) : null;
                const mismatch = suggested !== null && suggested !== t.category;

                return (
                  <div key={idx} className="quote-item-mobile-card">
                    <div className="mobile-data-card-head">
                      <span className="field-label">Viajero #{idx + 1}</span>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={disabled || travelers.length <= 1}
                        onClick={() => removeTraveler(idx)}
                      >
                        Quitar
                      </button>
                    </div>
                    <div className="field-group">
                      <label className="field-label">Nombre completo *</label>
                      <input
                        type="text"
                        required
                        disabled={disabled}
                        className="field-input"
                        placeholder="Nombre y apellido"
                        value={t.fullName}
                        onChange={(e) =>
                          updateRow(idx, { fullName: e.target.value })
                        }
                      />
                    </div>
                    <div className="form-grid-2">
                      <div className="field-group">
                        <label className="field-label">Documento</label>
                        <select
                          disabled={disabled}
                          className="field-input"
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
                        <label className="field-label">Número</label>
                        <input
                          type="text"
                          disabled={disabled}
                          className="field-input tabular"
                          placeholder="Opcional"
                          value={t.docNumber}
                          onChange={(e) =>
                            updateRow(idx, { docNumber: e.target.value })
                          }
                        />
                      </div>
                    </div>
                    <div className="form-grid-2">
                      <div className="field-group">
                        <label className="field-label">Fecha de nacimiento</label>
                        <input
                          type="date"
                          disabled={disabled}
                          className="field-input tabular"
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
                          className="field-input"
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
                    <div className="field-group">
                      <label className="field-label">Categoría</label>
                      <select
                        disabled={disabled}
                        className="field-input"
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
                      {age !== null && (
                        <div
                          className={`traveler-age-hint tabular ${
                            mismatch ? "is-mismatch" : ""
                          }`}
                        >
                          Edad calculada: {age} {age === 1 ? "año" : "años"}
                          {mismatch && suggested
                            ? ` (sugerido: ${TRAVELER_CATEGORY_LABELS[suggested]})`
                            : ""}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
