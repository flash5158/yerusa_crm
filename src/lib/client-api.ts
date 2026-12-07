/**
 * Helpers para llamadas fetch desde componentes de cliente.
 * Si la respuesta es 401 (sesión expirada o cerrada), navega a /login.
 * Devuelve true cuando redirigió, para que el llamador aborte su flujo
 * en vez de mostrar un error genérico o quedarse en silencio.
 */
export function redirectToLoginIfUnauthorized(
  res: Response,
  router: { push: (href: string) => void }
): boolean {
  if (res.status === 401) {
    router.push("/login");
    return true;
  }
  return false;
}
