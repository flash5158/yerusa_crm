"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  PIPELINE_STAGES,
  STAGE_LABELS,
  STAGE_SHORT_LABELS,
  type PipelineStage,
  digitsOnly,
  formatDOP,
  formatDateDO,
  normalizeSearchText,
  validateRncOrCedula,
} from "@/lib/constants";
import { ClientFormModal } from "./ClientFormModal";

export interface DirectoryClientRow {
  id: string;
  name: string;
  contactName: string | null;
  rncOrCedula: string | null;
  clientType: string;
  phone: string | null;
  email: string | null;
  source: string | null;
  stage: string;
  estimatedValue: number;
  requestSummary: string | null;
  assignedToId: string;
  assignedTo: { id: string; name: string };
  nextFollowUp: { id: string; dueDate: string; note: string } | null;
  quotesCount: number;
}

interface ClientsDirectoryProps {
  initialClients: DirectoryClientRow[];
  vendors: Array<{ id: string; name: string }>;
  isAdmin: boolean;
  currentUserId: string;
}

function stageBadgeClass(stage: string): string {
  switch (stage) {
    case "CERRADO":
      return "badge-ok";
    case "CONTRATO_ENVIADO":
      return "badge-gold";
    case "DENTRO":
      return "badge-info";
    case "PERDIDO":
      return "badge-danger";
    default:
      return "badge-warn";
  }
}

export function ClientsDirectory({
  initialClients,
  vendors,
  isAdmin,
  currentUserId,
}: ClientsDirectoryProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [clients, setClients] = useState<DirectoryClientRow[]>(initialClients);
  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState("");
  const [vendorFilter, setVendorFilter] = useState("");
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    if (searchParams.get("new") === "1") {
      setModalOpen(true);
    }
    const stageParam = searchParams.get("stage");
    if (
      stageParam &&
      (PIPELINE_STAGES as readonly string[]).includes(stageParam)
    ) {
      setStageFilter(stageParam);
    }
  }, [searchParams]);

  const hasActiveFilters = Boolean(search.trim() || stageFilter || vendorFilter);

  const filtered = useMemo(() => {
    const q = normalizeSearchText(search);
    const qDigits = digitsOnly(search);
    return clients.filter((c) => {
      if (stageFilter && c.stage !== stageFilter) return false;
      if (isAdmin && vendorFilter && c.assignedToId !== vendorFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = normalizeSearchText(
        [
          c.name,
          c.contactName ?? "",
          c.rncOrCedula ?? "",
          c.phone ?? "",
          c.email ?? "",
          c.requestSummary ?? "",
          c.source ?? "",
        ].join(" ")
      );
      if (haystack.includes(q)) return true;
      if (qDigits.length >= 3) {
        const phoneDigits = digitsOnly(c.phone);
        const rncDigits = digitsOnly(c.rncOrCedula);
        if (phoneDigits.includes(qDigits) || rncDigits.includes(qDigits)) {
          return true;
        }
      }
      return false;
    });
  }, [clients, search, stageFilter, vendorFilter, isAdmin]);

  const totalPortfolioValue = useMemo(
    () => filtered.reduce((sum, c) => sum + c.estimatedValue, 0),
    [filtered]
  );

  async function refreshFromApi() {
    const res = await fetch("/api/clients");
    if (!res.ok) return;
    const data = await res.json();
    const mapped: DirectoryClientRow[] = (data.clients ?? []).map(
      (c: {
        id: string;
        name: string;
        contactName: string | null;
        rncOrCedula: string | null;
        clientType: string;
        phone: string | null;
        email: string | null;
        source: string | null;
        stage: string;
        estimatedValue: number;
        requestSummary: string | null;
        assignedToId: string;
        assignedTo: { id: string; name: string };
        followUps?: Array<{ id: string; dueDate: string; note: string }>;
        _count?: { quotes: number };
      }) => ({
        id: c.id,
        name: c.name,
        contactName: c.contactName,
        rncOrCedula: c.rncOrCedula,
        clientType: c.clientType,
        phone: c.phone,
        email: c.email,
        source: c.source,
        stage: c.stage,
        estimatedValue: c.estimatedValue,
        requestSummary: c.requestSummary,
        assignedToId: c.assignedToId,
        assignedTo: c.assignedTo,
        nextFollowUp: c.followUps?.[0] ?? null,
        quotesCount: c._count?.quotes ?? 0,
      })
    );
    setClients(mapped);
    router.refresh();
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-eyebrow">
            Cartera comercial · {isAdmin ? "Toda la agencia" : "Mis clientes"}
          </div>
          <h1 className="page-title">Clientes y prospectos</h1>
          <p className="page-subtitle">
            Expedientes completos, validación local de RNC/cédula, seguimientos
            y cotizaciones de viaje.
          </p>
        </div>

        <div className="toolbar-actions">
          <Link href="/pipeline" className="btn btn-outline">
            Ver tablero Kanban
          </Link>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setModalOpen(true)}
          >
            + Nuevo cliente
          </button>
        </div>
      </div>

      <div className="filter-bar card">
        <div className="filter-bar-inner">
          <div className="field-group" style={{ flex: 1.4, minWidth: 220 }}>
            <label htmlFor="clients-search" className="field-label">
              Buscar cliente
            </label>
            <input
              id="clients-search"
              type="search"
              className="field-input"
              placeholder="Nombre, RNC/cédula, teléfono, correo o destino..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="field-group" style={{ minWidth: 190 }}>
            <label htmlFor="clients-stage" className="field-label">
              Etapa del túnel
            </label>
            <select
              id="clients-stage"
              className="field-input"
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
            >
              <option value="">Todas las etapas</option>
              {PIPELINE_STAGES.map((st) => (
                <option key={st} value={st}>
                  {STAGE_LABELS[st]}
                </option>
              ))}
            </select>
          </div>

          {isAdmin && (
            <div className="field-group" style={{ minWidth: 200 }}>
              <label htmlFor="clients-vendor" className="field-label">
                Vendedor asignado
              </label>
              <select
                id="clients-vendor"
                className="field-input"
                value={vendorFilter}
                onChange={(e) => setVendorFilter(e.target.value)}
              >
                <option value="">Todos los vendedores</option>
                {vendors.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              style={{ alignSelf: "flex-end" }}
              onClick={() => {
                setSearch("");
                setStageFilter("");
                setVendorFilter("");
              }}
            >
              Limpiar filtros
            </button>
          )}

          <div className="filter-summary">
            <div className="tabular" style={{ fontWeight: 600 }}>
              {filtered.length}{" "}
              {filtered.length === 1 ? "registro" : "registros"}
            </div>
            <div
              className="tabular"
              style={{ fontSize: 12, color: "var(--ink-muted)" }}
            >
              {formatDOP(totalPortfolioValue)}
            </div>
          </div>
        </div>
      </div>

      <section className="card">
        <div className="table-wrap desktop-table-only">
          <table className="data-table">
            <thead>
              <tr>
                <th>Cliente / Contacto</th>
                <th>RNC / Cédula</th>
                <th>Etapa</th>
                <th>Solicitud de viaje</th>
                <th>Próxima acción</th>
                <th className="num">Valor estimado</th>
                {isAdmin && <th>Asesor</th>}
                <th className="num">Expediente</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 8 : 7} className="empty-table-cell">
                    {clients.length === 0
                      ? "Tu cartera aún está vacía. Registra el primer prospecto para iniciar el seguimiento comercial."
                      : "No encontramos clientes con esos criterios. Prueba limpiando la búsqueda o cambiando la etapa."}
                  </td>
                </tr>
              ) : (
                filtered.map((client) => {
                  const rncCheck = client.rncOrCedula
                    ? validateRncOrCedula(client.rncOrCedula)
                    : null;

                  return (
                    <tr key={client.id}>
                      <td>
                        <Link
                          href={`/clientes/${client.id}`}
                          style={{ fontWeight: 600, color: "var(--ink-navy)" }}
                        >
                          {client.name}
                        </Link>
                        <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                          {client.clientType === "EMPRESA"
                            ? "Empresa"
                            : "Persona"}
                          {client.contactName ? ` · ${client.contactName}` : ""}
                          {client.phone ? ` · ${client.phone}` : ""}
                        </div>
                      </td>

                      <td>
                        {client.rncOrCedula ? (
                          <div>
                            <div className="tabular" style={{ fontWeight: 500 }}>
                              {client.rncOrCedula}
                            </div>
                            {rncCheck &&
                              (!rncCheck.validFormat ||
                                !rncCheck.validChecksum) && (
                                <span className="badge badge-warn">
                                  Revisar dígito
                                </span>
                              )}
                          </div>
                        ) : (
                          <span style={{ color: "var(--ink-muted)" }}>
                            Sin registrar
                          </span>
                        )}
                      </td>

                      <td>
                        <span className={`badge ${stageBadgeClass(client.stage)}`}>
                          {STAGE_SHORT_LABELS[client.stage as PipelineStage] ??
                            client.stage}
                        </span>
                      </td>

                      <td style={{ maxWidth: 210 }}>
                        <div className="line-clamp-2">
                          {client.requestSummary || (
                            <span style={{ color: "var(--ink-muted)" }}>
                              Pendiente por detallar
                            </span>
                          )}
                        </div>
                      </td>

                      <td>
                        {client.nextFollowUp ? (
                          <div>
                            <span className="badge badge-gold">
                              {formatDateDO(client.nextFollowUp.dueDate)}
                            </span>
                            <div
                              className="line-clamp-1"
                              style={{
                                fontSize: 12,
                                color: "var(--ink-muted)",
                                marginTop: 3,
                              }}
                            >
                              {client.nextFollowUp.note}
                            </div>
                          </div>
                        ) : (
                          <span style={{ fontSize: 12.5, color: "var(--ink-muted)" }}>
                            Sin programar
                          </span>
                        )}
                      </td>

                      <td className="num tabular" style={{ fontWeight: 600 }}>
                        {formatDOP(client.estimatedValue)}
                      </td>

                      {isAdmin && <td>{client.assignedTo.name}</td>}

                      <td className="num">
                        <div
                          style={{
                            display: "inline-flex",
                            gap: 6,
                            alignItems: "center",
                            justifyContent: "flex-end",
                          }}
                        >
                          <Link
                            href={`/cotizaciones?new=1&clientId=${client.id}`}
                            className="btn btn-outline btn-sm"
                            title={`Crear cotización para ${client.name}`}
                          >
                            Cotizar
                          </Link>
                          <Link
                            href={`/clientes/${client.id}`}
                            className="btn btn-outline btn-sm"
                          >
                            Abrir
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="mobile-cards-only">
          {filtered.length === 0 ? (
            <div className="empty-table-cell">
              {clients.length === 0
                ? "Tu cartera aún está vacía. Registra el primer prospecto para iniciar el seguimiento comercial."
                : "No encontramos clientes con esos criterios. Prueba limpiando la búsqueda o cambiando la etapa."}
            </div>
          ) : (
            <div className="mobile-card-list">
              {filtered.map((client) => {
                const rncCheck = client.rncOrCedula
                  ? validateRncOrCedula(client.rncOrCedula)
                  : null;
                return (
                  <article key={client.id} className="mobile-data-card">
                    <div className="mobile-data-card-head">
                      <div style={{ minWidth: 0 }}>
                        <Link
                          href={`/clientes/${client.id}`}
                          className="mobile-data-card-title"
                        >
                          {client.name}
                        </Link>
                        <div className="mobile-data-card-sub">
                          {client.clientType === "EMPRESA" ? "Empresa" : "Persona"}
                          {client.contactName ? ` · ${client.contactName}` : ""}
                          {client.phone ? ` · ${client.phone}` : ""}
                        </div>
                      </div>
                      <span className={`badge ${stageBadgeClass(client.stage)}`}>
                        {STAGE_SHORT_LABELS[client.stage as PipelineStage] ??
                          client.stage}
                      </span>
                    </div>

                    {client.requestSummary && (
                      <p className="list-item-note line-clamp-2">
                        {client.requestSummary}
                      </p>
                    )}

                    <div className="mobile-card-grid">
                      <div className="mobile-card-kv">
                        <div className="mobile-card-k">Valor estimado</div>
                        <div className="mobile-card-v tabular" style={{ fontWeight: 700 }}>
                          {formatDOP(client.estimatedValue)}
                        </div>
                      </div>
                      <div className="mobile-card-kv">
                        <div className="mobile-card-k">RNC / Cédula</div>
                        <div className="mobile-card-v tabular">
                          {client.rncOrCedula || "Sin registrar"}
                        </div>
                        {rncCheck &&
                          (!rncCheck.validFormat || !rncCheck.validChecksum) && (
                            <span className="badge badge-warn" style={{ marginTop: 3 }}>
                              Revisar dígito
                            </span>
                          )}
                      </div>
                      <div className="mobile-card-kv">
                        <div className="mobile-card-k">Próxima acción</div>
                        <div className="mobile-card-v">
                          {client.nextFollowUp
                            ? formatDateDO(client.nextFollowUp.dueDate)
                            : "Sin programar"}
                        </div>
                      </div>
                      {isAdmin && (
                        <div className="mobile-card-kv">
                          <div className="mobile-card-k">Asesor</div>
                          <div className="mobile-card-v">{client.assignedTo.name}</div>
                        </div>
                      )}
                    </div>

                    <div className="mobile-card-actions">
                      <Link
                        href={`/cotizaciones?new=1&clientId=${client.id}`}
                        className="btn btn-primary btn-sm"
                      >
                        Cotizar
                      </Link>
                      <Link
                        href={`/clientes/${client.id}`}
                        className="btn btn-outline btn-sm"
                      >
                        Abrir expediente
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <ClientFormModal
        open={modalOpen}
        mode="create"
        vendors={vendors}
        isAdmin={isAdmin}
        currentUserId={currentUserId}
        onClose={() => setModalOpen(false)}
        onSaved={(newId) => {
          setModalOpen(false);
          void refreshFromApi();
          router.push(`/clientes/${newId}`);
        }}
      />
    </div>
  );
}
