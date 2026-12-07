"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { COMPANY_INFO, getUserInitials } from "@/lib/constants";
import { BRAND_LOGO } from "@/lib/brand";

interface AppShellProps {
  user: {
    id: string;
    name: string;
    email: string;
    role: "ADMIN" | "VENDEDOR";
    avatar?: string | null;
  };
  children: React.ReactNode;
}

type NavIconName =
  | "dashboard"
  | "pipeline"
  | "clients"
  | "quotes"
  | "messages"
  | "activity"
  | "reports"
  | "invoices"
  | "sequences"
  | "dgii"
  | "users"
  | "accounting"
  | "user";

function NavIcon({ name }: { name: NavIconName }) {
  const common = {
    width: 16,
    height: 16,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className: "nav-icon",
    "aria-hidden": true,
  };

  switch (name) {
    case "dashboard":
      return (
        <svg {...common}>
          <rect x="3" y="3" width="7" height="9" rx="1.5" />
          <rect x="14" y="3" width="7" height="5" rx="1.5" />
          <rect x="14" y="12" width="7" height="9" rx="1.5" />
          <rect x="3" y="16" width="7" height="5" rx="1.5" />
        </svg>
      );
    case "pipeline":
      return (
        <svg {...common}>
          <rect x="3" y="4" width="4" height="16" rx="1" />
          <rect x="10" y="4" width="4" height="11" rx="1" />
          <rect x="17" y="4" width="4" height="14" rx="1" />
        </svg>
      );
    case "clients":
      return (
        <svg {...common}>
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case "quotes":
      return (
        <svg {...common}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="8" y1="13" x2="16" y2="13" />
          <line x1="8" y1="17" x2="13" y2="17" />
        </svg>
      );
    case "messages":
      return (
        <svg {...common}>
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
      );
    case "activity":
      return (
        <svg {...common}>
          <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
        </svg>
      );
    case "reports":
      return (
        <svg {...common}>
          <line x1="18" y1="20" x2="18" y2="10" />
          <line x1="12" y1="20" x2="12" y2="4" />
          <line x1="6" y1="20" x2="6" y2="14" />
        </svg>
      );
    case "invoices":
      return (
        <svg {...common}>
          <path d="M4 2v20l3-2 3 2 3-2 3 2 3-2 3 2V2l-3 2-3-2-3 2-3-2-3 2-3-2z" />
          <line x1="8" y1="8" x2="16" y2="8" />
          <line x1="8" y1="12" x2="16" y2="12" />
          <line x1="8" y1="16" x2="12" y2="16" />
        </svg>
      );
    case "sequences":
      return (
        <svg {...common}>
          <line x1="4" y1="9" x2="20" y2="9" />
          <line x1="4" y1="15" x2="20" y2="15" />
          <line x1="10" y1="3" x2="8" y2="21" />
          <line x1="16" y1="3" x2="14" y2="21" />
        </svg>
      );
    case "dgii":
      return (
        <svg {...common}>
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <polyline points="9 12 11 14 15 10" />
        </svg>
      );
    case "users":
      return (
        <svg {...common}>
          <circle cx="12" cy="8" r="4" />
          <path d="M5 20a7 7 0 0 1 14 0" />
          <path d="M19 8l2 2 3-3" />
        </svg>
      );
    case "accounting":
      return (
        <svg {...common}>
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <line x1="3" y1="10" x2="21" y2="10" />
          <path d="M7 15h3" />
          <path d="M14 15h3" />
        </svg>
      );
    case "user":
      return (
        <svg {...common}>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21a8 8 0 0 1 16 0" />
        </svg>
      );
  }
}

export function AppShell({ user, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const sidebarNavRef = useRef<HTMLElement | null>(null);
  const isChatPage = pathname.startsWith("/mensajes");

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  // El enlace activo debe quedar siempre visible completo: al cambiar de
  // página se hace scroll del enlace activo dentro de la navegación, para
  // que el último elemento (Mi cuenta) nunca quede cortado por la mitad.
  useEffect(() => {
    const active = sidebarNavRef.current?.querySelector(".nav-link.active");
    if (active) {
      active.scrollIntoView({ block: "nearest" });
    }
  }, [pathname]);

  useEffect(() => {
    let active = true;

    async function fetchUnread() {
      try {
        const res = await fetch("/api/chat/threads", { cache: "no-store" });
        if (res.status === 401) {
          router.push("/login");
          return;
        }
        if (!res.ok) return;
        const data = await res.json().catch(() => ({}));
        if (active && typeof data.totalUnread === "number") {
          setUnreadMessages(data.totalUnread);
        }
      } catch {
        // silencioso
      }
    }

    void fetchUnread();

    const onUpdated = () => {
      void fetchUnread();
    };
    window.addEventListener("yerusa:chat-updated", onUpdated);

    const es = new EventSource("/api/chat/stream");
    es.addEventListener("chat", () => {
      void fetchUnread();
    });

    const timer = setInterval(() => {
      void fetchUnread();
    }, 15000);

    return () => {
      active = false;
      window.removeEventListener("yerusa:chat-updated", onUpdated);
      es.close();
      clearInterval(timer);
    };
  }, []);

  async function handleLogout() {
    setLoggingOut(true);
    setLogoutError(null);
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      if (!res.ok) {
        setLogoutError("No se pudo cerrar la sesión. Inténtalo de nuevo.");
        return;
      }
      router.push("/login");
      router.refresh();
    } catch {
      setLogoutError(
        "Error de conexión al cerrar la sesión. Inténtalo de nuevo."
      );
    } finally {
      setLoggingOut(false);
    }
  }

  const navCommercial: Array<{ href: string; label: string; icon: NavIconName }> = [
    { href: "/", label: "Resumen ejecutivo", icon: "dashboard" },
    { href: "/pipeline", label: "Túnel de ventas", icon: "pipeline" },
    { href: "/clientes", label: "Clientes y prospectos", icon: "clients" },
    { href: "/cotizaciones", label: "Cotizaciones", icon: "quotes" },
    { href: "/mensajes", label: "Mensajes", icon: "messages" },
    { href: "/actividad", label: "Registro de actividad", icon: "activity" },
    { href: "/reportes", label: "Reportes y PDF", icon: "reports" },
  ];

  const navFiscal: Array<{ href: string; label: string; icon: NavIconName }> = [
    { href: "/facturacion", label: "Facturas y e-CF", icon: "invoices" },
    ...(user.role === "ADMIN"
      ? [
          {
            href: "/facturacion/secuencias",
            label: "Secuencias NCF",
            icon: "sequences" as NavIconName,
          },
        ]
      : []),
    { href: "/configuracion", label: "Estado DGII en vivo", icon: "dgii" },
  ];

  return (
    <div className="app-shell" data-ui="institutional-v2">
      {mobileNavOpen && (
        <div
          className="sidebar-backdrop"
          aria-hidden="true"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      <aside className={`sidebar ${mobileNavOpen ? "is-open" : ""}`}>
        <div className="sidebar-brand">
          <img
            src={BRAND_LOGO}
            alt="Yerusa Traveler's"
            className="sidebar-logo"
            width={42}
            height={42}
          />
          <div className="sidebar-brand-text">
            <div className="sidebar-brand-title">{COMPANY_INFO.name}</div>
            <div className="sidebar-brand-sub">Agencia de Viajes · RD</div>
          </div>
          <button
            type="button"
            className="sidebar-close-btn"
            aria-label="Cerrar menú"
            onClick={() => setMobileNavOpen(false)}
          >
            ✕
          </button>
        </div>

        <div className="sidebar-user-mobile">
          <div className="sidebar-user-name">{user.name}</div>
          <div className="sidebar-user-role">
            {user.role === "ADMIN" ? "Administrador" : "Vendedor"} · RNC{" "}
            {COMPANY_INFO.rncFormatted}
          </div>
        </div>

        <nav
          className="sidebar-nav"
          aria-label="Navegación principal"
          ref={sidebarNavRef}
        >
          <div className="nav-group">
            <div className="nav-section-label">Gestión comercial</div>
            <div className="nav-list">
              {navCommercial.map((item) => {
                const isActive =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`nav-link ${isActive ? "active" : ""}`}
                  >
                    <span className="nav-link-inner">
                      <NavIcon name={item.icon} />
                      <span>{item.label}</span>
                    </span>
                    {item.href === "/mensajes" && unreadMessages > 0 && (
                      <span
                        className="nav-unread-badge tabular"
                        data-testid="sidebar-unread-badge"
                      >
                        {unreadMessages}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>

          {user.role === "ADMIN" && (
            <div className="nav-group">
              <div className="nav-section-label">Fiscal DGII (borradores)</div>
              <div className="nav-list">
                {navFiscal.map((item) => {
                  const isActive =
                    item.href === "/facturacion"
                      ? pathname === "/facturacion" ||
                        pathname.startsWith("/facturacion/nueva") ||
                        (pathname.startsWith("/facturacion/") &&
                          !pathname.startsWith("/facturacion/secuencias"))
                      : pathname.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`nav-link ${isActive ? "active" : ""}`}
                    >
                      <span className="nav-link-inner">
                        <NavIcon name={item.icon} />
                        <span>{item.label}</span>
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}

          {user.role === "ADMIN" && (
            <div className="nav-group">
              <div className="nav-section-label">Administración</div>
              <div className="nav-list">
                <Link
                  href="/usuarios"
                  className={`nav-link ${
                    pathname.startsWith("/usuarios") ? "active" : ""
                  }`}
                >
                  <span className="nav-link-inner">
                    <NavIcon name="users" />
                    <span>Usuarios y roles</span>
                  </span>
                </Link>
                <Link
                  href="/contabilidad"
                  className={`nav-link ${
                    pathname.startsWith("/contabilidad") ? "active" : ""
                  }`}
                >
                  <span className="nav-link-inner">
                    <NavIcon name="accounting" />
                    <span>Contabilidad</span>
                  </span>
                </Link>
              </div>
            </div>
          )}

          <div className="nav-group">
            <div className="nav-section-label">Cuenta</div>
            <div className="nav-list">
              <Link
                href="/cuenta"
                className={`nav-link ${
                  pathname.startsWith("/cuenta") ? "active" : ""
                }`}
              >
                <span className="nav-link-inner">
                  <NavIcon name="user" />
                  <span>Mi cuenta</span>
                </span>
              </Link>
            </div>
          </div>
        </nav>

        <div className="sidebar-footer">
          {user.role === "ADMIN" && (
            <>
              <div className="sidebar-demo-pill">
                <span className="sidebar-demo-dot" />
                Borradores e-CF (sin envío a DGII)
              </div>
              <div className="sidebar-footer-sub">
                Comprobantes e-CF en modo simulado sin envío DGII.
              </div>
            </>
          )}
          <div className="sidebar-footer-line">
            RNC: <strong className="tabular">{COMPANY_INFO.rncFormatted}</strong>
          </div>
        </div>
      </aside>

      <div className={`main-area${isChatPage ? " is-chat-page" : ""}`}>
        <header className="topbar">
          <div className="topbar-context">
            <button
              type="button"
              className="mobile-menu-btn"
              aria-label="Abrir navegación"
              aria-expanded={mobileNavOpen}
              onClick={() => setMobileNavOpen(true)}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
              <span>Menú</span>
            </button>

            <Link href="/" className="topbar-brand-mobile">
              <img
                src={BRAND_LOGO}
                alt="Yerusa Traveler's"
                className="topbar-brand-logo"
                width={28}
                height={28}
              />
              <span className="topbar-brand-name">{COMPANY_INFO.name}</span>
            </Link>

            <span className="topbar-rnc">
              <span className="topbar-rnc-dot" aria-hidden="true" />
              <span className="tabular">RNC {COMPANY_INFO.rncFormatted}</span>
              <span className="topbar-sep" aria-hidden="true">·</span>
              <span>DOP / USD</span>
              <span className="topbar-sep" aria-hidden="true">·</span>
              <span>ITBIS 18%</span>
            </span>
          </div>

          <div className="topbar-user">
            <Link
              href="/cuenta"
              className="topbar-user-link"
              aria-label="Mi cuenta"
            >
              <span className="topbar-user-avatar" aria-hidden="true">
                {user.avatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={user.avatar}
                    alt=""
                    className="topbar-user-avatar-img"
                  />
                ) : (
                  getUserInitials(user.name)
                )}
              </span>
              <div className="user-meta">
                <div className="user-name">{user.name}</div>
                <div className="user-role">
                  {user.role === "ADMIN" ? "Administrador" : "Vendedor"}
                </div>
              </div>
            </Link>
            {logoutError && (
              <span
                role="alert"
                style={{
                  fontSize: 12,
                  color: "var(--status-danger-fg)",
                  maxWidth: 180,
                }}
              >
                {logoutError}
              </span>
            )}
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="btn btn-outline btn-sm"
            >
              {loggingOut ? "Saliendo..." : "Cerrar sesión"}
            </button>
          </div>
        </header>

        <main className={`page-content${isChatPage ? " is-chat-page" : ""}`}>
          {children}
        </main>
      </div>

      <nav className="mobile-bottom-nav" aria-label="Navegación rápida móvil">
        <Link
          href="/"
          className={`mobile-bottom-item ${pathname === "/" ? "active" : ""}`}
        >
          <NavIcon name="dashboard" />
          <span>Resumen</span>
        </Link>
        <Link
          href="/pipeline"
          className={`mobile-bottom-item ${
            pathname.startsWith("/pipeline") ? "active" : ""
          }`}
        >
          <NavIcon name="pipeline" />
          <span>Túnel</span>
        </Link>
        <Link
          href="/clientes"
          className={`mobile-bottom-item ${
            pathname.startsWith("/clientes") ? "active" : ""
          }`}
        >
          <NavIcon name="clients" />
          <span>Clientes</span>
        </Link>
        {user.role === "ADMIN" ? (
          <Link
            href="/facturacion"
            className={`mobile-bottom-item ${
              pathname.startsWith("/facturacion") ? "active" : ""
            }`}
          >
            <NavIcon name="invoices" />
            <span>Facturas</span>
          </Link>
        ) : (
          <Link
            href="/cotizaciones"
            className={`mobile-bottom-item ${
              pathname.startsWith("/cotizaciones") ? "active" : ""
            }`}
          >
            <NavIcon name="quotes" />
            <span>Cotizaciones</span>
          </Link>
        )}
        <button
          type="button"
          className={`mobile-bottom-item ${mobileNavOpen ? "active" : ""}`}
          onClick={() => setMobileNavOpen((prev) => !prev)}
          aria-label="Más opciones"
          aria-expanded={mobileNavOpen}
          style={{ position: "relative" }}
        >
          <NavIcon name="quotes" />
          <span>Más</span>
          {unreadMessages > 0 && (
            <span className="mobile-unread-dot" aria-label="Mensajes sin leer" />
          )}
        </button>
      </nav>
    </div>
  );
}
