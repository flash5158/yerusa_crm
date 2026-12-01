# Stack — Yerusa Traveler's CRM (30-nov-2026)

## Exigencia del usuario
Con la mejor tecnología actual en CRM. Nada de tecnología vieja ni de atajos que envejezcan mal. La entrega debe poder crecer (más vendedores, más clientes) sin rehacerse.

## Stack requerido
- **TypeScript** — tipado estricto en todo el proyecto.
- **Next.js (App Router)** — estándar actual para apps web con renderizado de servidor.
- **PostgreSQL** — base de datos relacional (en local puede usarse SQLite vía Prisma para la demo, con schema compatible y cambio documentado a PostgreSQL en producción).
- **Prisma** — ORM con migraciones.
- **Autenticación** — sesiones seguras, contraseñas con hash (bcrypt/argon2).
- **Permisos por rol** — aplicados en el servidor, en cada ruta de API (admin ve todo; vendedor solo lo suyo).
- **Pipeline en tiempo real** — actualizaciones del túnel en tiempo real.

## Regla
Si alguna pieza del stack elegido no es la mejor opción actual para un CRM, cambiarla AHORA y justificar el cambio por escrito en el RUNLOG. La justificación final del stack elegido debe aparecer en el informe de entrega.
