"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { formatDateDO, formatDateTimeDO, getUserInitials } from "@/lib/constants";
import { redirectToLoginIfUnauthorized } from "@/lib/client-api";

export interface UserManagementRow {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "VENDEDOR";
  sellerCode: string | null;
  active: boolean;
  createdAt: string;
  lastActivityAt: string | null;
  counts: {
    clients: number;
    quotes: number;
    invoices: number;
    activityLogs: number;
  };
}

interface UsersManagerProps {
  initialUsers: UserManagementRow[];
  currentUserId: string;
}

export function UsersManager({
  initialUsers,
  currentUserId,
}: UsersManagerProps) {
  const router = useRouter();
  const [users, setUsers] = useState<UserManagementRow[]>(initialUsers);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);

  // Create / Edit modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserManagementRow | null>(null);
  const [formName, setFormName] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formPassword, setFormPassword] = useState("");
  const [formRole, setFormRole] = useState<"ADMIN" | "VENDEDOR">("VENDEDOR");
  const [formSellerCode, setFormSellerCode] = useState("");
  const [formSaving, setFormSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Reset password modal
  const [resetTarget, setResetTarget] = useState<UserManagementRow | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resetSaving, setResetSaving] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  // Reassign clients modal
  const [reassignSource, setReassignSource] = useState<UserManagementRow | null>(null);
  const [reassignTargetId, setReassignTargetId] = useState("");
  const [reassignConfirmed, setReassignConfirmed] = useState(false);
  const [reassignSaving, setReassignSaving] = useState(false);
  const [reassignError, setReassignError] = useState<string | null>(null);

  // Deactivate / reactivate
  const [toggleTarget, setToggleTarget] = useState<UserManagementRow | null>(
    null
  );
  const [toggleError, setToggleError] = useState<string | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  useEffect(() => {
    if (!toggleTarget) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !busyUserId) {
        setToggleTarget(null);
        setToggleError(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleTarget, busyUserId]);

  const activeUsers = useMemo(() => users.filter((u) => u.active), [users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (statusFilter === "ACTIVE" && !u.active) return false;
      if (statusFilter === "INACTIVE" && u.active) return false;
      if (!q) return true;
      return `${u.name} ${u.email} ${u.role}`.toLowerCase().includes(q);
    });
  }, [users, search, statusFilter]);

  const totalClientsAssigned = useMemo(
    () => users.reduce((sum, u) => sum + u.counts.clients, 0),
    [users]
  );

  async function reloadUsers(): Promise<boolean> {
    const res = await fetch("/api/users");
    if (!res.ok) {
      redirectToLoginIfUnauthorized(res, router);
      return false;
    }
    const data = await res.json().catch(() => null);
    if (!data || !Array.isArray(data.users)) return false;
    setUsers(
      data.users.map(
        (u: {
          id: string;
          name: string;
          email: string;
          role: string;
          sellerCode: string | null;
          active: boolean;
          createdAt: string;
          lastActivityAt: string | null;
          counts: UserManagementRow["counts"];
        }) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          role: u.role === "ADMIN" ? "ADMIN" : "VENDEDOR",
          sellerCode: u.sellerCode ?? null,
          active: u.active,
          createdAt: u.createdAt,
          lastActivityAt: u.lastActivityAt,
          counts: u.counts,
        })
      )
    );
    router.refresh();
    return true;
  }

  function openCreateModal() {
    setEditingUser(null);
    setFormName("");
    setFormEmail("");
    setFormPassword("");
    setFormRole("VENDEDOR");
    setFormSellerCode("");
    setFormError(null);
    setFormOpen(true);
  }

  function openEditModal(u: UserManagementRow) {
    setEditingUser(u);
    setFormName(u.name);
    setFormEmail(u.email);
    setFormPassword("");
    setFormRole(u.role);
    setFormSellerCode(u.sellerCode ?? "");
    setFormError(null);
    setFormOpen(true);
  }

  async function handleSaveUser(e: React.FormEvent) {
    e.preventDefault();
    setFormSaving(true);
    setFormError(null);

    try {
      if (editingUser) {
        const res = await fetch(`/api/users/${editingUser.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: formName.trim(),
            email: formEmail.trim(),
            role: formRole,
            sellerCode: formSellerCode.trim().toUpperCase() || null,
          }),
        });
        if (redirectToLoginIfUnauthorized(res, router)) {
          setFormSaving(false);
          return;
        }
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setFormError(data.error || "No se pudo actualizar el usuario.");
          setFormSaving(false);
          return;
        }
        setBannerMsg(`Cuenta de ${data.user.name} actualizada.`);
      } else {
        const res = await fetch("/api/users", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: formName.trim(),
            email: formEmail.trim(),
            password: formPassword,
            role: formRole,
            sellerCode: formSellerCode.trim().toUpperCase() || null,
          }),
        });
        if (redirectToLoginIfUnauthorized(res, router)) {
          setFormSaving(false);
          return;
        }
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setFormError(data.error || "No se pudo crear el usuario.");
          setFormSaving(false);
          return;
        }
        setBannerMsg(
          `Cuenta creada para ${data.user.name} (${data.user.email}). Ya puede iniciar sesión.`
        );
      }

      const reloaded = await reloadUsers();
      if (reloaded) {
        setFormOpen(false);
      } else {
        setFormError(
          "La cuenta se guardó, pero no se pudo actualizar la lista. Recarga la página."
        );
      }
    } catch {
      setFormError("Error de conexión al guardar la cuenta.");
    } finally {
      setFormSaving(false);
    }
  }

  async function handleToggleActive(u: UserManagementRow) {
    if (busyUserId) return;
    if (u.active) {
      setToggleError(null);
      setToggleTarget(u);
      return;
    }
    await runToggleActive(u);
  }

  async function runToggleActive(u: UserManagementRow) {
    const nextActive = !u.active;
    setBusyUserId(u.id);
    setPageError(null);
    setBannerMsg(null);
    try {
      const res = await fetch(`/api/users/${u.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: nextActive }),
      });
      if (redirectToLoginIfUnauthorized(res, router)) return;
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data.error || "No se pudo cambiar el estado del usuario.";
        setToggleError(msg);
        setPageError(msg);
        return;
      }
      setBannerMsg(
        nextActive
          ? `Cuenta de ${u.name} reactivada.`
          : `Cuenta de ${u.name} desactivada. Ya no podrá iniciar sesión.`
      );
      setToggleTarget(null);
      setToggleError(null);
      await reloadUsers();
    } catch {
      const msg = "Error de conexión al actualizar el estado.";
      setToggleError(msg);
      setPageError(msg);
    } finally {
      setBusyUserId(null);
    }
  }

  async function confirmDeactivate() {
    if (!toggleTarget || busyUserId) return;
    await runToggleActive(toggleTarget);
  }

  function openResetModal(u: UserManagementRow) {
    setResetTarget(u);
    setNewPassword("");
    setConfirmPassword("");
    setResetError(null);
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTarget) return;
    if (newPassword.length < 10) {
      setResetError("La nueva contraseña debe tener al menos 10 caracteres.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setResetError("Las contraseñas no coinciden.");
      return;
    }

    setResetSaving(true);
    setResetError(null);
    try {
      const res = await fetch(`/api/users/${resetTarget.id}/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPassword }),
      });
      if (redirectToLoginIfUnauthorized(res, router)) {
        setResetSaving(false);
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setResetError(data.error || "No se pudo restablecer la contraseña.");
        setResetSaving(false);
        return;
      }
      setBannerMsg(`Contraseña de ${resetTarget.name} restablecida correctamente.`);
      const reloaded = await reloadUsers();
      if (reloaded) {
        setResetTarget(null);
      } else {
        setResetError(
          "La contraseña se restableció, pero no se pudo actualizar la lista. Recarga la página."
        );
      }
    } catch {
      setResetError("Error de conexión al restablecer la contraseña.");
    } finally {
      setResetSaving(false);
    }
  }

  function openReassignModal(u: UserManagementRow) {
    const candidates = activeUsers.filter((candidate) => candidate.id !== u.id);
    setReassignSource(u);
    setReassignTargetId(candidates[0]?.id ?? "");
    setReassignConfirmed(false);
    setReassignError(null);
  }

  async function handleReassignClients(e: React.FormEvent) {
    e.preventDefault();
    if (!reassignSource) return;
    if (!reassignTargetId) {
      setReassignError("Selecciona el asesor destino.");
      return;
    }
    if (!reassignConfirmed) {
      setReassignError(
        "Confirma el traspaso marcando la casilla de verificación."
      );
      return;
    }

    setReassignSaving(true);
    setReassignError(null);
    try {
      const res = await fetch(`/api/users/${reassignSource.id}/reassign`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetUserId: reassignTargetId }),
      });
      if (redirectToLoginIfUnauthorized(res, router)) {
        setReassignSaving(false);
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setReassignError(data.error || "No se pudo reasignar la cartera.");
        setReassignSaving(false);
        return;
      }
      setBannerMsg(
        `Se reasignaron ${data.reassignedCount} ${
          data.reassignedCount === 1 ? "cliente" : "clientes"
        } de ${data.fromUser} a ${data.toUser}.`
      );
      const reloaded = await reloadUsers();
      if (reloaded) {
        setReassignSource(null);
      } else {
        setReassignError(
          "La cartera se reasignó, pero no se pudo actualizar la lista. Recarga la página."
        );
      }
    } catch {
      setReassignError("Error de conexión al reasignar los clientes.");
    } finally {
      setReassignSaving(false);
    }
  }

  const reassignTargetCandidates = reassignSource
    ? activeUsers.filter((u) => u.id !== reassignSource.id)
    : [];

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-eyebrow">Administración · Equipo Yerusa Traveler&apos;s</div>
          <h1 className="page-title">Usuarios y roles</h1>
          <p className="page-subtitle">
            Crea cuentas de vendedores, gestiona accesos, restablece contraseñas
            y reasigna carteras de clientes sin perder el historial.
          </p>
        </div>

        <div className="toolbar-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={openCreateModal}
          >
            + Nuevo usuario
          </button>
        </div>
      </div>

      {bannerMsg && (
        <div className="alert-banner" role="status">
          <div>
            <strong>Actualización completada:</strong> {bannerMsg}
          </div>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setBannerMsg(null)}
          >
            Cerrar
          </button>
        </div>
      )}

      {pageError && (
        <div className="error-box" style={{ marginBottom: 18 }}>
          {pageError}
        </div>
      )}

      <section className="kpi-grid" aria-label="Resumen de cuentas">
        <div className="kpi-card">
          <div className="kpi-label">Cuentas registradas</div>
          <div className="kpi-value tabular">{users.length}</div>
          <div className="kpi-note">
            {activeUsers.length} activas · {users.length - activeUsers.length}{" "}
            desactivadas
          </div>
        </div>
        <div className="kpi-card accent-gold">
          <div className="kpi-label">Administradores</div>
          <div className="kpi-value tabular">
            {users.filter((u) => u.role === "ADMIN" && u.active).length}
          </div>
          <div className="kpi-note">Acceso total al equipo y configuración</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Vendedores activos</div>
          <div className="kpi-value tabular">
            {users.filter((u) => u.role === "VENDEDOR" && u.active).length}
          </div>
          <div className="kpi-note">Solo ven su propia cartera y actividad</div>
        </div>
        <div className="kpi-card accent-gold">
          <div className="kpi-label">Clientes asignados</div>
          <div className="kpi-value tabular">{totalClientsAssigned}</div>
          <div className="kpi-note">Transferibles entre asesores activos</div>
        </div>
      </section>

      <div className="filter-bar card">
        <div className="filter-bar-inner">
          <div className="field-group" style={{ flex: 1.4, minWidth: 220 }}>
            <label htmlFor="users-search" className="field-label">
              Buscar usuario
            </label>
            <input
              id="users-search"
              type="search"
              className="field-input"
              placeholder="Nombre, correo o rol..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="field-group" style={{ minWidth: 190 }}>
            <label htmlFor="users-status" className="field-label">
              Estado de cuenta
            </label>
            <select
              id="users-status"
              className="field-input"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "ALL" | "ACTIVE" | "INACTIVE")
              }
            >
              <option value="ALL">Todas las cuentas</option>
              <option value="ACTIVE">Solo activas</option>
              <option value="INACTIVE">Solo desactivadas</option>
            </select>
          </div>
        </div>
      </div>

      <section className="card">
        <div className="table-wrap desktop-table-only">
          <table className="data-table">
            <thead>
              <tr>
                <th>Asesor / Usuario</th>
                <th>Rol</th>
                <th>Estado</th>
                <th className="num">Clientes</th>
                <th className="num">Cotiz. / Fact.</th>
                <th>Última actividad</th>
                <th className="num">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="empty-table-cell">
                    No encontramos cuentas que coincidan con los filtros.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const isSelf = u.id === currentUserId;
                  return (
                    <tr key={u.id}>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <span
                            className={`user-avatar-initials is-sm ${
                              u.role === "ADMIN" ? "" : "is-muted"
                            }`}
                            aria-hidden="true"
                          >
                            {getUserInitials(u.name)}
                          </span>
                          <div style={{ minWidth: 0 }}>
                            <div
                              style={{
                                fontWeight: 600,
                                color: "var(--ink-navy)",
                                display: "flex",
                                alignItems: "center",
                                flexWrap: "wrap",
                                gap: 8,
                              }}
                            >
                              <span>{u.name}</span>
                              {u.sellerCode && (
                                <span className="badge badge-info tabular">
                                  {u.sellerCode}
                                </span>
                              )}
                              {isSelf && (
                                <span className="badge badge-gold">Tu sesión</span>
                              )}
                            </div>
                            <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                              {u.email} · Alta {formatDateDO(u.createdAt)}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td>
                        <span
                          className={`badge ${
                            u.role === "ADMIN" ? "badge-gold" : "badge-info"
                          }`}
                        >
                          {u.role === "ADMIN" ? "Administrador" : "Vendedor"}
                        </span>
                      </td>

                      <td>
                        <span
                          className={`badge ${
                            u.active ? "badge-ok" : "badge-danger"
                          }`}
                        >
                          {u.active ? "Activo" : "Desactivado"}
                        </span>
                      </td>

                      <td className="num tabular" style={{ fontWeight: 600 }}>
                        {u.counts.clients}
                      </td>

                      <td className="num tabular">
                        {u.counts.quotes} / {u.counts.invoices}
                      </td>

                      <td
                        className="tabular"
                        style={{
                          fontSize: 12.5,
                          color: "var(--ink-muted)",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {u.lastActivityAt
                          ? formatDateTimeDO(u.lastActivityAt)
                          : "Sin registros aún"}
                      </td>

                      <td className="num">
                        <div
                          className="toolbar-actions"
                          style={{ justifyContent: "flex-end", gap: 6 }}
                        >
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => openEditModal(u)}
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => openResetModal(u)}
                          >
                            Clave
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            disabled={u.counts.clients === 0}
                            title={
                              u.counts.clients === 0
                                ? "Este asesor no tiene clientes asignados"
                                : "Reasignar clientes a otro asesor"
                            }
                            onClick={() => openReassignModal(u)}
                          >
                            Reasignar
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            disabled={
                              (isSelf && u.active) || busyUserId === u.id
                            }
                            title={
                              isSelf && u.active
                                ? "No puedes desactivar tu propia cuenta"
                                : undefined
                            }
                            onClick={() => handleToggleActive(u)}
                          >
                            {busyUserId === u.id
                              ? "Guardando..."
                              : u.active
                                ? "Desactivar"
                                : "Reactivar"}
                          </button>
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
          {filteredUsers.length === 0 ? (
            <div className="empty-table-cell">
              No encontramos cuentas que coincidan con los filtros.
            </div>
          ) : (
            <div className="mobile-card-list">
              {filteredUsers.map((u) => {
                const isSelf = u.id === currentUserId;
                return (
                  <article key={u.id} className="mobile-data-card">
                    <div className="mobile-data-card-head">
                      <div>
                        <div className="mobile-data-card-title">
                          {u.name}
                          {u.sellerCode && (
                            <span className="badge badge-info tabular" style={{ marginLeft: 8 }}>
                              {u.sellerCode}
                            </span>
                          )}
                          {isSelf && (
                            <span className="badge badge-gold" style={{ marginLeft: 8 }}>
                              Tu sesión
                            </span>
                          )}
                        </div>
                        <div className="mobile-data-card-sub">{u.email}</div>
                      </div>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <span
                          className={`badge ${
                            u.role === "ADMIN" ? "badge-gold" : "badge-info"
                          }`}
                        >
                          {u.role === "ADMIN" ? "Administrador" : "Vendedor"}
                        </span>
                        <span
                          className={`badge ${
                            u.active ? "badge-ok" : "badge-danger"
                          }`}
                        >
                          {u.active ? "Activo" : "Desactivado"}
                        </span>
                      </div>
                    </div>

                    <div className="mobile-card-grid">
                      <div className="mobile-card-kv">
                        <div className="mobile-card-k">Cartera / Docs</div>
                        <div className="mobile-card-v tabular">
                          {u.counts.clients} clientes · {u.counts.quotes} cotiz. · {u.counts.invoices} fact.
                        </div>
                      </div>
                      <div className="mobile-card-kv">
                        <div className="mobile-card-k">Última actividad</div>
                        <div className="mobile-card-v tabular">
                          {u.lastActivityAt
                            ? formatDateTimeDO(u.lastActivityAt)
                            : "Sin registros"}
                        </div>
                      </div>
                    </div>

                    <div className="mobile-card-actions">
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => openEditModal(u)}
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => openResetModal(u)}
                      >
                        Clave
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={u.counts.clients === 0}
                        onClick={() => openReassignModal(u)}
                      >
                        Reasignar
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={(isSelf && u.active) || busyUserId === u.id}
                        onClick={() => handleToggleActive(u)}
                      >
                        {busyUserId === u.id
                          ? "Guardando..."
                          : u.active
                            ? "Desactivar"
                            : "Reactivar"}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Modal Crear / Editar usuario */}
      {formOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="user-form-title"
        >
          <div className="modal-card">
            <div className="modal-header">
              <div>
                <div className="page-eyebrow">
                  {editingUser ? "Editar cuenta" : "Nueva cuenta de acceso"}
                </div>
                <h2 id="user-form-title" className="modal-title">
                  {editingUser ? editingUser.name : "Crear usuario"}
                </h2>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setFormOpen(false)}
              >
                Cerrar
              </button>
            </div>

            <form onSubmit={handleSaveUser} className="modal-body">
              {formError && (
                <div className="error-box" style={{ marginBottom: 14 }}>
                  {formError}
                </div>
              )}

              <div className="field-group" style={{ marginBottom: 14 }}>
                <label htmlFor="u-name" className="field-label">
                  Nombre completo
                </label>
                <input
                  id="u-name"
                  type="text"
                  required
                  className="field-input"
                  placeholder="Ej.: Laura Méndez"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                />
              </div>

              <div className="field-group" style={{ marginBottom: 14 }}>
                <label htmlFor="u-email" className="field-label">
                  Correo electrónico corporativo
                </label>
                <input
                  id="u-email"
                  type="email"
                  required
                  className="field-input"
                  placeholder="laura@yerusatravelers.do"
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                />
              </div>

              {!editingUser && (
                <div className="field-group" style={{ marginBottom: 14 }}>
                  <label htmlFor="u-password" className="field-label">
                    Contraseña inicial (mínimo 10 caracteres)
                  </label>
                  <input
                    id="u-password"
                    type="password"
                    required
                    minLength={10}
                    className="field-input"
                    placeholder="••••••••"
                    value={formPassword}
                    onChange={(e) => setFormPassword(e.target.value)}
                  />
                </div>
              )}

              <div className="form-grid-2">
                <div className="field-group">
                  <label htmlFor="u-role" className="field-label">
                    Rol en el CRM
                  </label>
                  <select
                    id="u-role"
                    className="field-input"
                    value={formRole}
                    onChange={(e) =>
                      setFormRole(e.target.value as "ADMIN" | "VENDEDOR")
                    }
                  >
                    <option value="VENDEDOR">
                      Vendedor (solo su cartera)
                    </option>
                    <option value="ADMIN">
                      Administrador (equipo completo)
                    </option>
                  </select>
                </div>

                <div className="field-group">
                  <label htmlFor="u-seller-code" className="field-label">
                    Código / iniciales de vendedor (opc.)
                  </label>
                  <input
                    id="u-seller-code"
                    type="text"
                    maxLength={20}
                    className="field-input tabular"
                    placeholder="Ej.: JDJS"
                    value={formSellerCode}
                    onChange={(e) =>
                      setFormSellerCode(e.target.value.toUpperCase())
                    }
                  />
                </div>
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setFormOpen(false)}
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
                    : editingUser
                      ? "Guardar cambios"
                      : "Crear cuenta"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Restablecer contraseña */}
      {resetTarget && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-pass-title"
        >
          <div className="modal-card">
            <div className="modal-header">
              <div>
                <div className="page-eyebrow">Seguridad de acceso</div>
                <h2 id="reset-pass-title" className="modal-title">
                  Restablecer contraseña
                </h2>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setResetTarget(null)}
              >
                Cerrar
              </button>
            </div>

            <form onSubmit={handleResetPassword} className="modal-body">
              <p className="modal-lead">
                Define una nueva contraseña para{" "}
                <strong>{resetTarget.name}</strong> ({resetTarget.email}).
              </p>

              {resetError && (
                <div className="error-box" style={{ marginBottom: 14 }}>
                  {resetError}
                </div>
              )}

              <div className="field-group" style={{ marginBottom: 14 }}>
                <label htmlFor="reset-pw-1" className="field-label">
                  Nueva contraseña
                </label>
                <input
                  id="reset-pw-1"
                  type="password"
                  required
                  minLength={10}
                  className="field-input"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </div>

              <div className="field-group">
                <label htmlFor="reset-pw-2" className="field-label">
                  Confirmar contraseña
                </label>
                <input
                  id="reset-pw-2"
                  type="password"
                  required
                  minLength={10}
                  className="field-input"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setResetTarget(null)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={resetSaving}
                >
                  {resetSaving ? "Actualizando..." : "Restablecer contraseña"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Reasignar clientes */}
      {reassignSource && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reassign-title"
        >
          <div className="modal-card">
            <div className="modal-header">
              <div>
                <div className="page-eyebrow">Traspaso de cartera</div>
                <h2 id="reassign-title" className="modal-title">
                  Reasignar clientes
                </h2>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setReassignSource(null)}
              >
                Cerrar
              </button>
            </div>

            <form onSubmit={handleReassignClients} className="modal-body">
              <p className="modal-lead">
                Se transferirán{" "}
                <strong>
                  {reassignSource.counts.clients}{" "}
                  {reassignSource.counts.clients === 1 ? "cliente" : "clientes"}
                </strong>{" "}
                asignados actualmente a <strong>{reassignSource.name}</strong>.
                Las cotizaciones, facturas e historial permanecerán vinculados a
                cada ficha.
              </p>

              {reassignError && (
                <div className="error-box" style={{ marginBottom: 14 }}>
                  {reassignError}
                </div>
              )}

              {reassignTargetCandidates.length === 0 ? (
                <div className="error-box">
                  No hay otro usuario activo disponible para recibir la cartera.
                </div>
              ) : (
                <>
                  <div className="field-group" style={{ marginBottom: 16 }}>
                    <label htmlFor="reassign-target" className="field-label">
                      Asesor destino (activo)
                    </label>
                    <select
                      id="reassign-target"
                      className="field-input"
                      value={reassignTargetId}
                      onChange={(e) => setReassignTargetId(e.target.value)}
                    >
                      {reassignTargetCandidates.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.email} ·{" "}
                          {c.role === "ADMIN" ? "Admin" : "Vendedor"})
                        </option>
                      ))}
                    </select>
                  </div>

                  <label className="checkbox-confirm-row">
                    <input
                      type="checkbox"
                      checked={reassignConfirmed}
                      onChange={(e) => setReassignConfirmed(e.target.checked)}
                    />
                    <span>
                      Confirmo la reasignación de estos{" "}
                      {reassignSource.counts.clients} expedientes al asesor
                      seleccionado.
                    </span>
                  </label>
                </>
              )}

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setReassignSource(null)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={
                    reassignSaving || reassignTargetCandidates.length === 0
                  }
                >
                  {reassignSaving ? "Reasignando..." : "Confirmar reasignación"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Confirmar desactivación */}
      {toggleTarget && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="toggle-user-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !busyUserId) {
              setToggleTarget(null);
              setToggleError(null);
            }
          }}
        >
          <div className="modal-card">
            <div className="modal-header">
              <div>
                <div className="page-eyebrow">Gestión de acceso</div>
                <h2 id="toggle-user-title" className="modal-title">
                  Desactivar cuenta
                </h2>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setToggleTarget(null);
                  setToggleError(null);
                }}
                disabled={busyUserId === toggleTarget.id}
              >
                Cancelar
              </button>
            </div>

            <div className="modal-body">
              <p className="modal-lead">
                ¿Desactivar a <strong>{toggleTarget.name}</strong>? Mientras
                esté desactivado no podrá iniciar sesión, pero sus clientes e
                historial permanecerán intactos.
              </p>

              {toggleError && (
                <div className="error-box" style={{ marginBottom: 14 }}>
                  {toggleError}
                </div>
              )}

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => {
                    setToggleTarget(null);
                    setToggleError(null);
                  }}
                  disabled={busyUserId === toggleTarget.id}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={confirmDeactivate}
                  disabled={busyUserId === toggleTarget.id}
                >
                  {busyUserId === toggleTarget.id
                    ? "Desactivando..."
                    : "Desactivar"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
