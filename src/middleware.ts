import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/session";

const PUBLIC_PATHS = ["/login", "/api/auth/login"];
const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function isSameOriginMutation(request: NextRequest): boolean {
  // SEC-06: no se confía en x-forwarded-host (lo puede fijar el cliente);
  // el host esperado es el de la propia petición. En producción además se
  // exige esquema https en origin/referer.
  const hostHeader =
    request.headers.get("host")?.trim() || request.nextUrl.host;
  if (!hostHeader) return false;
  const expectedHost = hostHeader.toLowerCase();
  const requireHttps = process.env.NODE_ENV === "production";

  const origin = request.headers.get("origin");
  if (origin) {
    try {
      const originUrl = new URL(origin);
      if (requireHttps && originUrl.protocol !== "https:") return false;
      return originUrl.host.toLowerCase() === expectedHost;
    } catch {
      return false;
    }
  }

  const referer = request.headers.get("referer");
  if (referer) {
    try {
      const refererUrl = new URL(referer);
      if (requireHttps && refererUrl.protocol !== "https:") return false;
      return refererUrl.host.toLowerCase() === expectedHost;
    } catch {
      return false;
    }
  }

  return request.headers.get("sec-fetch-site") === "same-origin";
}

// SEC-08: las respuestas de la API llevan datos sensibles (clientes,
// RNC/cédulas, contabilidad, facturas) y no deben quedar en cachés de
// navegador ni de proxies compartidos.
function withNoStore(response: NextResponse, pathname: string): NextResponse {
  if (pathname.startsWith("/api/")) {
    response.headers.set("Cache-Control", "private, no-store");
  }
  return response;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/brand") ||
    pathname === "/favicon.ico"
  ) {
    return NextResponse.next();
  }

  if (
    pathname.startsWith("/api/") &&
    MUTATING_METHODS.has(request.method.toUpperCase()) &&
    !isSameOriginMutation(request)
  ) {
    return withNoStore(
      NextResponse.json({ error: "Origen no permitido" }, { status: 403 }),
      pathname
    );
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);

  if (PUBLIC_PATHS.some((path) => pathname === path)) {
    if (pathname === "/login") {
      if (request.nextUrl.searchParams.get("clear") === "1") {
        // SEC-06: antes un GET a /login?clear=1 borraba la cookie de una
        // sesión VÁLIDA (Logout CSRF). Ahora solo limpia la cookie cuando
        // ya no hay sesión válida; con sesión válida redirige al inicio.
        if (session) {
          return NextResponse.redirect(new URL("/", request.url));
        }
        const res = NextResponse.next();
        res.cookies.delete(SESSION_COOKIE_NAME);
        return res;
      }
      if (session) {
        return NextResponse.redirect(new URL("/", request.url));
      }
    }
    return withNoStore(NextResponse.next(), pathname);
  }

  if (!session) {
    if (pathname.startsWith("/api/")) {
      return withNoStore(
        NextResponse.json({ error: "No autorizado" }, { status: 401 }),
        pathname
      );
    }
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (pathname.startsWith("/usuarios") && session.role !== "ADMIN") {
    return NextResponse.redirect(new URL("/", request.url));
  }

  if (pathname.startsWith("/contabilidad") && session.role !== "ADMIN") {
    return NextResponse.redirect(new URL("/", request.url));
  }

  if (pathname.startsWith("/facturacion") && session.role !== "ADMIN") {
    return NextResponse.redirect(new URL("/", request.url));
  }

  if (pathname.startsWith("/configuracion") && session.role !== "ADMIN") {
    return NextResponse.redirect(new URL("/", request.url));
  }

  if (pathname.startsWith("/api/contabilidad") && session.role !== "ADMIN") {
    return withNoStore(
      NextResponse.json(
        { error: "Acceso restringido a administradores" },
        { status: 403 }
      ),
      pathname
    );
  }

  if (pathname.startsWith("/api/invoices") && session.role !== "ADMIN") {
    return withNoStore(
      NextResponse.json(
        { error: "Acceso restringido a administradores" },
        { status: 403 }
      ),
      pathname
    );
  }

  if (pathname.startsWith("/api/sequences") && session.role !== "ADMIN") {
    return withNoStore(
      NextResponse.json(
        { error: "Acceso restringido a administradores" },
        { status: 403 }
      ),
      pathname
    );
  }

  if (pathname.startsWith("/api/users") && session.role !== "ADMIN") {
    return withNoStore(
      NextResponse.json(
        { error: "Acceso restringido a administradores" },
        { status: 403 }
      ),
      pathname
    );
  }

  if (pathname.startsWith("/api/settings") && session.role !== "ADMIN") {
    return withNoStore(
      NextResponse.json(
        { error: "Acceso restringido a administradores" },
        { status: 403 }
      ),
      pathname
    );
  }

  if (
    pathname.startsWith("/api/quotes/") &&
    pathname.endsWith("/convert") &&
    session.role !== "ADMIN"
  ) {
    return withNoStore(
      NextResponse.json(
        { error: "Acceso restringido a administradores" },
        { status: 403 }
      ),
      pathname
    );
  }

  return withNoStore(NextResponse.next(), pathname);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
