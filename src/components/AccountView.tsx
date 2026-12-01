"use client";

import React, { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getUserInitials } from "@/lib/constants";

interface AccountViewProps {
  user: {
    name: string;
    email: string;
    role: "ADMIN" | "VENDEDOR";
    avatar: string | null;
  };
}

export function AccountView({ user }: AccountViewProps) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);

  const [avatar, setAvatar] = useState<string | null>(user.avatar ?? null);
  const [avatarMsg, setAvatarMsg] = useState<{
    kind: "ok" | "error";
    text: string;
  } | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passMsg, setPassMsg] = useState<{
    kind: "ok" | "error";
    text: string;
  } | null>(null);
  const [passBusy, setPassBusy] = useState(false);

  async function handleAvatarFile(file: File | undefined | null) {
    if (!file) return;
    setAvatarBusy(true);
    setAvatarMsg(null);
    try {
      const form = new FormData();
      form.append("photo", file);
      const res = await fetch("/api/auth/me/avatar", {
        method: "POST",
        body: form,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAvatarMsg({
          kind: "error",
          text:
            typeof data?.error === "string"
              ? data.error
              : "No se pudo subir la foto. Inténtalo de nuevo.",
        });
        return;
      }
      setAvatar(typeof data?.avatar === "string" ? data.avatar : null);
      setAvatarMsg({
        kind: "ok",
        text: "Foto de perfil actualizada.",
      });
      router.refresh();
    } catch {
      setAvatarMsg({
        kind: "error",
        text: "No se pudo subir la foto. Revisa tu conexión e inténtalo de nuevo.",
      });
    } finally {
      setAvatarBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function handleAvatarRemove() {
    setAvatarBusy(true);
    setAvatarMsg(null);
    try {
      const res = await fetch("/api/auth/me/avatar", { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAvatarMsg({
          kind: "error",
          text:
            typeof data?.error === "string"
              ? data.error
              : "No se pudo quitar la foto. Inténtalo de nuevo.",
        });
        return;
      }
      setAvatar(null);
      setAvatarMsg({
        kind: "ok",
        text: "Foto de perfil eliminada. Ahora se muestran tus iniciales.",
      });
      router.refresh();
    } catch {
      setAvatarMsg({
        kind: "error",
        text: "No se pudo quitar la foto. Revisa tu conexión e inténtalo de nuevo.",
      });
    } finally {
      setAvatarBusy(false);
    }
  }

  async function handlePasswordSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPassBusy(true);
    setPassMsg(null);
    try {
      const res = await fetch("/api/auth/me/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPassMsg({
          kind: "error",
          text:
            typeof data?.error === "string"
              ? data.error
              : "No se pudo cambiar la contraseña. Inténtalo de nuevo.",
        });
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPassMsg({
        kind: "ok",
        text: "Contraseña actualizada. La próxima vez entra con la nueva.",
      });
    } catch {
      setPassMsg({
        kind: "error",
        text: "No se pudo cambiar la contraseña. Revisa tu conexión e inténtalo de nuevo.",
      });
    } finally {
      setPassBusy(false);
    }
  }

  return (
    <div className="account-grid">
      <section className="card" aria-labelledby="account-photo-title">
        <div className="card-header">
          <h2 className="card-title" id="account-photo-title">
            Foto de perfil
          </h2>
        </div>
        <div className="card-body account-photo-body">
          <div className="account-avatar-preview" aria-hidden="true">
            {avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatar} alt="" />
            ) : (
              <span>{getUserInitials(user.name)}</span>
            )}
          </div>
          <p className="account-photo-note">
            JPG, PNG o WebP, máximo 2 MB. La foto se muestra en la barra
            superior junto a tu nombre. Sin foto se muestran tus iniciales.
          </p>
          {avatarMsg && (
            <div
              className={
                avatarMsg.kind === "ok" ? "success-box" : "error-box"
              }
              role="status"
            >
              {avatarMsg.text}
            </div>
          )}
          <div className="account-photo-actions">
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="account-file-input"
              aria-label="Elegir foto de perfil"
              onChange={(e) => handleAvatarFile(e.target.files?.[0])}
            />
            <button
              type="button"
              className="btn btn-primary"
              disabled={avatarBusy}
              onClick={() => fileRef.current?.click()}
            >
              {avatarBusy ? "Subiendo..." : avatar ? "Cambiar foto" : "Subir foto"}
            </button>
            {avatar && (
              <button
                type="button"
                className="btn btn-outline"
                disabled={avatarBusy}
                onClick={handleAvatarRemove}
              >
                Quitar foto
              </button>
            )}
          </div>
        </div>
      </section>

      <section className="card" aria-labelledby="account-password-title">
        <div className="card-header">
          <h2 className="card-title" id="account-password-title">
            Cambiar contraseña
          </h2>
        </div>
        <div className="card-body">
          <form onSubmit={handlePasswordSubmit}>
            <div className="field-group">
              <label className="field-label" htmlFor="account-current-password">
                Contraseña actual
              </label>
              <input
                id="account-current-password"
                type="password"
                autoComplete="current-password"
                className="field-input"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="account-new-password">
                Contraseña nueva
              </label>
              <input
                id="account-new-password"
                type="password"
                autoComplete="new-password"
                className="field-input"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={10}
              />
              <p className="field-hint">Mínimo 10 caracteres.</p>
            </div>
            <div className="field-group">
              <label className="field-label" htmlFor="account-confirm-password">
                Confirmar contraseña nueva
              </label>
              <input
                id="account-confirm-password"
                type="password"
                autoComplete="new-password"
                className="field-input"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                minLength={10}
              />
            </div>
            {passMsg && (
              <div
                className={
                  passMsg.kind === "ok" ? "success-box" : "error-box"
                }
                role="status"
              >
                {passMsg.text}
              </div>
            )}
            <button
              type="submit"
              className="btn btn-primary"
              disabled={passBusy}
            >
              {passBusy ? "Guardando..." : "Guardar contraseña"}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
