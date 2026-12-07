"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { COMPANY_INFO } from "@/lib/constants";
import { BRAND_LOGO } from "@/lib/brand";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isCleared = searchParams.get("clear") === "1";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudo iniciar sesión.");
        setLoading(false);
        return;
      }

      const nextUrl = searchParams.get("next");
      const target =
        nextUrl && nextUrl.startsWith("/") && !nextUrl.startsWith("//")
          ? nextUrl
          : "/";
      router.push(target);
      router.refresh();
    } catch {
      setError("Error de conexión al iniciar sesión.");
      setLoading(false);
    }
  }

  return (
    <div className="login-card">
      <div className="page-eyebrow">Acceso institucional</div>
      <h2 className="login-card-title">Iniciar sesión</h2>
      <p className="login-card-sub">
        Ingrese sus credenciales corporativas para acceder al CRM de{" "}
        {COMPANY_INFO.name}.
      </p>

      {isCleared && !error && (
        <div className="alert-banner" role="status" style={{ marginBottom: 16 }}>
          <div>
            Tu sesión anterior finalizó o la cuenta fue desactivada. Inicia sesión
            nuevamente o consulta con tu administrador.
          </div>
        </div>
      )}

      {error && (
        <div className="error-box" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="login-form">
        <div className="field-group">
          <label htmlFor="email" className="field-label">
            Correo electrónico
          </label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            placeholder="nombre@yerusatravelers.do"
            className="field-input"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <div className="field-group">
          <label htmlFor="password" className="field-label">
            Contraseña
          </label>
          <input
            id="password"
            type="password"
            required
            autoComplete="current-password"
            placeholder="••••••••"
            className="field-input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="btn btn-primary btn-lg"
          style={{ width: "100%", marginTop: 6 }}
        >
          {loading ? "Verificando credenciales..." : "Entrar al CRM"}
        </button>
      </form>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="login-page" data-ui="institutional-v2">
      <section className="login-brand-panel">
        <div className="login-crest">
          <img
            src={BRAND_LOGO}
            alt="Emblema Yerusa Traveler's"
            width={62}
            height={62}
          />
          <div>
            <div className="login-brand-name">{COMPANY_INFO.name}</div>
            <div className="login-brand-tag">
              Agencia de Viajes · República Dominicana
            </div>
          </div>
        </div>

        <div className="login-editorial">
          <div className="login-editorial-kicker">Plataforma Comercial &amp; Fiscal</div>
          <h1>Gestión comercial y facturación fiscal a la medida.</h1>
          <div className="login-divider" />
          <p>
            Terminal interno para el seguimiento del túnel de ventas,
            cotizaciones de paquetes turísticos y emisión fiscal conforme a la
            normativa de la DGII en pesos dominicanos (DOP) y dólares (USD).
          </p>
          <p className="login-slogan">
            {COMPANY_INFO.slogan}
          </p>
        </div>

        <div className="login-legal">
          <strong>{COMPANY_INFO.name}</strong> · RNC{" "}
          <span className="tabular">{COMPANY_INFO.rncFormatted}</span> ·{" "}
          {COMPANY_INFO.address} · Tel.: {COMPANY_INFO.phone} ·{" "}
          {COMPANY_INFO.websiteHost}. Borradores sin envío a DGII: los comprobantes electrónicos
          generados son borradores y no se transmiten a la DGII.
        </div>
      </section>

      <section className="login-form-panel">
        <Suspense fallback={<div className="login-card">Cargando...</div>}>
          <LoginForm />
        </Suspense>
      </section>
    </div>
  );
}
