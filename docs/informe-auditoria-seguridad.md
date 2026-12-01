# Informe de Auditoría de Seguridad — CRM Yerusa Traveler's (DGII Pipeline)

**Fecha:** 30 de noviembre de 2026
**Auditor:** subagente de seguridad (auditoría independiente)
**Aplicación:** CRM Yerusa Traveler's — TypeScript + Next.js 14 App Router + Prisma + SQLite (demo)
**URL auditada:** http://localhost:3000 (servidor local, puerto 3000)
**Alcance:** las 10 áreas de la tarea de auditoría, probadas con peticiones HTTP reales (`curl`) contra el servidor en ejecución y con lectura del código en `/home/hatch/workspace/crm-dgii-pipeline/`.

> **Resumen ejecutivo:** de 10 áreas, 8 pasan. Se encontró **1 hallazgo CRÍTICO (bypass total de autenticación por secreto de sesión público)** que fue **corregido y verificado en esta misma auditoría** (ver §11). Quedan **2 hallazgos ALTOS** sin corregir (sesiones sin revocación; sin limitación de intentos de login) y varios MEDIOS/BAJOS. **No hay ningún BLOQUEANTE pendiente tras la corrección**, pero los 2 ALTOS deben resolverse antes de exponer el sistema fuera de localhost.

---

## 1. Bypass de autenticación — PASA (tras corrección; ver §11)

| Prueba | Resultado |
|---|---|
| `GET /pipeline` sin sesión | 307 → `/login?next=%2Fpipeline` |
| `GET /clientes` sin sesión | 307 → `/login?next=%2Fclientes` |
| `GET /api/dashboard` sin sesión | 401 `{"error":"No autorizado"}` |
| `GET /api/clients` sin sesión | 401 |
| `GET /api/users`, `/api/reports/export`, `/api/sequences`, `/api/invoices`, `/api/quotes`, `/api/activity`, `/api/pipeline/stream`, `/api/auth/me` sin sesión | 401 en todos |

**Evidencia (comando):**
```bash
for p in /pipeline /clientes /api/dashboard /api/clients /api/users /api/reports/export \
  /api/sequences /api/invoices /api/quotes /api/activity /api/pipeline/stream; do
  curl -s -o /dev/null -w '%{http_code}' http://localhost:3000$p; done
# /pipeline 307, /clientes 307, resto 401
```

El middleware (`src/middleware.ts`) protege todas las rutas salvo `/login` y `/api/auth/login`, y cada ruta API vuelve a exigir sesión vía `requireApiAuth()` (26 de 28 rutas; las 2 restantes son login/logout). **Excepción crítica encontrada y corregida:** ver §11 (falsificación de sesión con el secreto público).

---

## 2. IDOR (acceso entre vendedores) — PASA

IDs reales usados (obtenidos como admin):
- Admin: `cmx3me1uo00009e34b6ppkem2` · Vendedor (Mateo Almonte): `cmx3me1w200019e34ezzthqcv`
- Cliente del admin: `cmx3me2db000i9e34el6mr0lo` (Inversiones Cibao Norte SRL)
- Cliente del vendedor: `cmx3me2gi000k9e348abcuore` (Sr. Héctor Tavares)
- Cotización del admin (creada para la prueba): `cmx3mh7ua0003lbgbh03vi4cz` (COT-2026-0004)
- Factura del admin (creada para la prueba): `cmx3mh84c0009lbgb90o7bbzm` (FAC-2026-0003, NCF B0100000001)

| Prueba (como vendedor, contra recursos del admin) | Resultado |
|---|---|
| `GET /api/clients/<admin>` | **403** `No tiene autorización para acceder a este cliente.` |
| `PATCH /api/clients/<admin>` (renombrar) | **403** |
| `PATCH /api/clients/<admin>/stage` (mover a GANADO) | **403** |
| `GET /api/quotes/<admin>` | **403** |
| `PATCH /api/quotes/<admin>` | **403** |
| `POST /api/quotes/<admin>/convert` | **403** |
| `GET /api/invoices/<admin>` | **403** |
| `PATCH /api/invoices/<admin>` (anular) | **403** |
| `GET /api/invoices/<admin>/xml` | **403** |
| `POST /api/invoices/<admin>/credit-note` | **403** |
| `POST /api/clients/<admin>/followups` | **403** |
| `POST /api/clients/<admin>/documents` | **403** |
| `PATCH/DELETE /api/clients/<admin>/followups/<id>` | **403 / 403** (seguimiento verificado intacto después) |
| `POST /api/quotes` con `clientId` del admin | **403** (IDOR en creación también bloqueado) |
| `POST /api/invoices` con `clientId` del admin | **403** |
| `GET /cotizaciones/<admin>` (página) | **404** (no revela existencia; el detalle usa `findAuthorizedQuote` + `notFound()`) |

**Reasignación como vendedor — PASA (ignorado de forma segura):**
- `PATCH /api/clients/<propio>` con `{"assignedToId": "<admin>"}` → 200 pero `assignedToId` **no cambió** (siguió siendo el vendedor). El código (`src/app/api/clients/[id]/route.ts:129-146`) solo acepta `assignedToId` si `user.role === "ADMIN"` y el usuario destino existe y está activo.
- `POST /api/clients` con `{"assignedToId": "<admin>"}` → 201 pero el cliente quedó asignado al vendedor, no al admin (misma guarda en `src/app/api/clients/route.ts:136-152`).
- Observación menor: el cambio se ignora en silencio en vez de devolver 403; no es una vulnerabilidad, solo dificulta detectar el intento. (BAJO)

**Alcance de listados — PASA:** como vendedor, `GET /api/clients` devolvió solo sus 5 clientes demo (todos con su `assignedToId`); `GET /api/clients?vendorId=<admin>` fue ignorado (siguió viendo solo los suyos); `GET /api/activity` devolvió solo actividades con `actorId` propio; el CSV de `/api/reports/export` como vendedor no contiene el cliente del admin (0 menciones de "Inversiones Cibao" frente a 3 como admin).

---

## 3. Control de acceso por ruta — PASA

Enumeración completa de rutas API (28 archivos `route.ts`): 26 usan `requireApiAuth()`; las 2 restantes son `/api/auth/login` y `/api/auth/logout` (correcto).

| Ruta | Sin sesión | Vendedor | Admin |
|---|---|---|---|
| `/api/dashboard` | 401 | 200 (solo datos propios + ranking) | 200 (equipo completo) |
| `/api/pipeline`, `/api/pipeline/stream` | 401 | 200 (solo propios) | 200 |
| `/api/clients`, `/api/clients/[id]`, `/stage`, `/followups`, `/documents` | 401 | 200 propio / 403 ajeno | 200 |
| `/api/quotes`, `/api/quotes/[id]`, `/convert` | 401 | 200 propio / 403 ajeno | 200 |
| `/api/invoices`, `/api/invoices/[id]`, `/xml`, `/credit-note` | 401 | 200 propio / 403 ajeno | 200 |
| `/api/activity` | 401 | 200 (solo actividad propia) | 200 (toda) |
| `/api/reports/export` | 401 | 200 (alcance propio) | 200 (equipo) |
| `/api/sequences`, `/api/sequences/[id]` | 401 | **403** (GET y POST/PATCH) | 200 |
| `/api/users`, `/api/users/[id]`, `/reset-password`, `/reassign` | 401 | **403** en GET, POST, PATCH, reset-password y reassign | 200 |
| `/api/auth/me` | 401 | 200 | 200 |

Verificado en vivo: intento de vendedor de crear un ADMIN (`POST /api/users` con `role:"ADMIN"`) → 403; intento de resetear la contraseña del admin → 403; intento de reasignar usuarios → 403; intento de desactivar al admin → 403. La página `/usuarios` como vendedor redirige 307 a `/` (guarda también en middleware).

---

## 4. Inyección SQL — PASA

No hay SQL crudo en el código: `grep` de `$queryRaw` / `$executeRaw` no devolvió nada (solo `$transaction`). Toda la persistencia usa Prisma (consultas parametrizadas) y el buscador de clientes filtra en memoria (`haystack.includes(q)`).

| Prueba | Resultado |
|---|---|
| Login `admin@yerusatravelers.do' OR '1'='1` / contraseña `x` | 401 `Credenciales inválidas o usuario inactivo.` |
| Login `admin@yerusatravelers.do' --` | 401 |
| `GET /api/clients?q=' OR '1'='1` (admin) | 0 clientes (sin volcado) |
| `GET /api/clients?q=' OR 1=1--` (vendedor) | 0 clientes |
| `GET /api/clients?stage=' OR '1'='1` | parámetro ignorado por whitelist de etapas; devuelve el listado normal con alcance aplicado (no es inyección) |
| `GET /api/clients?vendorId=<admin>` (vendedor) | ignorado; solo clientes propios |

---

## 5. XSS — PASA (con reservas de defensa en profundidad)

Cliente de prueba creado como admin (id `cmx3mhyda000mlbgbytjtdz9b`):
- nombre: `TEST-SEC <script>alert(1)</script>`
- contacto: `<img src=x onerror=alert(2)>`
- notas: `TEST-SEC <svg onload=alert(3)>`

| Verificación | Resultado |
|---|---|
| HTML crudo de la ficha `/clientes/<id>` contiene `<script>alert(1)</script>` sin escapar | **No** (0 ocurrencias) |
| Misma ficha contiene `&lt;script&gt;alert(1)&lt;/script&gt;` (escapado) | Sí (2 ocurrencias) |
| `<img src=x onerror=alert(2)>` crudo en la ficha | **No** (0); solo la forma escapada `&lt;img …&gt;` (1 ocurrencia) |
| Página `/pipeline` | solo la forma escapada `&lt;script&gt;` |
| `dangerouslySetInnerHTML` en `src/` | **0 usos** |
| API JSON devuelve el payload crudo | Sí (esperable: JSON no es HTML; el riesgo estaría en el render, que escapa — React) |
| Factura e-CF XML con nombre de comprador malicioso | **XML bien formado**; el payload sale como `&lt;script&gt;` (`escapeXml()` en `src/lib/invoices.ts:136-139` escapa `&`, `<`, `>`, `"`, `'`). Verificado con factura E32 `E320000000002` para ese cliente y con `xml.etree.ElementTree` (parse OK). |

**Reserva (MEDIO):** `next.config.mjs` no define ninguna cabecera de seguridad: no hay `Content-Security-Policy`, ni `X-Content-Type-Options`, ni `X-Frame-Options`, ni `Referrer-Policy`. Hoy React escapa todo, pero no hay segunda barrera si algún día se introduce renderizado de HTML. Recomendado añadir CSP + cabeceras en `next.config.mjs`.

---

## 6. Sesiones — FALLA (2 hallazgos: 1 CRÍTICO corregido, 1 ALTO pendiente)

| Prueba | Resultado |
|---|---|
| Cookie `HttpOnly` | **Sí.** `Set-Cookie: yerusa_session=…; Max-Age=604800; Path=/; HttpOnly; SameSite=Lax` (verificado en la respuesta de login). `Secure` solo se activa con HTTPS (`x-forwarded-proto` o `COOKIE_SECURE=true`): correcto en local, obligatorio en producción tras HTTPS. |
| Token forjado con firma inválida (payload ADMIN, firma aleatoria) | **401** — la verificación HMAC-SHA256 rechaza firmas inválidas. |
| **Token forjado firmado con el secreto público hardcodeado** | **200 con dashboard completo de ADMIN antes de la corrección** (ver §11). **401 tras la corrección.** |
| Cierre de sesión y reutilización del token | **El token sigue válido tras el logout (200).** El logout solo borra la cookie del navegador; no existe revocación en servidor (sesiones stateless HMAC sin lista de revocación ni versión de sesión). Ventana de reutilización: hasta 7 días (TTL). **ALTO — pendiente.** |
| Usuario desactivado | **PASA.** Login → 401; sesión existente → 401 inmediata (`getSessionUser` verifica `active` en cada petición); al reactivar, la misma sesión vuelve a dar 200. Verificado desactivando/reactivando a Mateo Almonte como admin. |
| Expiración | TTL 7 días (`exp` en el payload, verificado en `src/lib/session.ts`). Sin renovación deslizante. |

---

## 7. Contraseñas — PASA (con observaciones)

- **BD (SQLite `prisma/dev.db`, tabla `User`):** ambos hashes son bcrypt `$2a$10$…` de 60 caracteres; ninguna contraseña en claro en la BD.
  ```
  admin@yerusatravelers.do    | $2a$10$5RvcF… | 60 | ADMIN    | activo
  vendedor@yerusatravelers.do | $2a$10$lw.B.… | 60 | VENDEDOR | activo
  ```
- Hash con `bcryptjs`, coste 10 (`src/lib/auth.ts: hashPassword`); comparación con `bcrypt.compare` (tiempo constante).
- **Restablecimiento solo admin — PASA:** `POST /api/users/[id]/reset-password` exige `requireApiAuth("ADMIN")`; como vendedor → 403 (verificado contra la cuenta del admin). La acción queda registrada (`USER_PASSWORD_RESET` en ActivityLog).
- **Observaciones (BAJO/MEDIO):**
  - Política mínima de solo 6 caracteres, sin exigir mayúscula, número ni símbolo, tanto en creación como en reseteo (`password.length < 6`).
  - Las credenciales demo (`[contraseña demo eliminada en la versión final]` / `[contraseña demo eliminada en la versión final]`) están en `README.md` y en `prisma/seed.ts:103-104,874` (documentado como demo; deben cambiarse/desactivarse antes de producción, como el propio README advierte).
  - **Sin limitación de intentos (ALTO, ver §12):** 12 logins fallidos consecutivos con contraseña incorrecta devolvieron 401 en todos, sin bloqueo, retardo ni 429.

---

## 8. Secretos — FALLA (1 CRÍTICO corregido, resto PASA)

`grep -rni` de `password|secret|token|api[_-]?key|sk-|AKIA|BEGIN.*PRIVATE` sobre `src/`, `prisma/`, `package.json` y `next.config.mjs`:

| Hallazgo | Estado |
|---|---|
| **Secreto de sesión público:** `src/lib/session.ts` contenía un secreto de demostración hardcodeado como fallback, y `.env` contenía **el mismo valor**. Cualquiera con acceso al código podía forjar sesiones de cualquier usuario, incluido ADMIN, sin contraseña. Verificado en vivo (§6/§11). | **CRÍTICO — CORREGIDO en esta auditoría (§11).** |
| `.env` **no estaba en `.gitignore`** (solo `.env.local`). No hay repositorio git en el proyecto (`git status` → `not a git repository`), así que no se ha filtrado por esa vía, pero un futuro `git init` habría versionado el secreto. | **CORREGIDO:** `.env` añadido a `.gitignore`. |
| Otros secretos hardcodeados (claves API, tokens de servicios, URLs de DGII, certificados) | **No encontrados.** No hay credenciales de servicios externos en el código. |
| Archivo `.env` actual | `DATABASE_URL=<redacted>`, `SESSION_SECRET=<secreto aleatorio nuevo de 64 hex, generado en la corrección>`, `PRISMA_ENGINES_CHECKSUM_IGNORE_MISSING="1"`. Solo valores demo/local; ningún secreto de un servicio real. |
| Contraseñas demo en `README.md` / `seed.ts` | Documentadas como demo; no son secretos de producción. Deben rotarse antes del go-live. |

---

## 9. Validación de entradas — PASA con 1 hallazgo MEDIO

| Prueba | Resultado |
|---|---|
| Cliente con nombre vacío / solo espacios | 400 `El nombre del cliente o empresa es obligatorio.` |
| Cliente con `estimatedValue: -5000` | 400 `El valor estimado en DOP debe ser un número mayor o igual a cero.` |
| Cotización con cantidad `0` | 400 `La cantidad de la partida #1 debe ser mayor que cero.` |
| Cotización con precio unitario `-100` | 400 `El precio unitario de la partida #1 debe ser válido.` |
| Cotización sin partidas | 400 `Debe agregar al menos una partida a la cotización.` |
| Factura con precio unitario `-500` | 400 `El precio unitario de la partida #1 debe ser válido.` |
| **Cliente con RNC inválido `"ABC123"`** | **201 CREADO — el RNC se guardó como `"123"`** (el código elimina todo lo no numérico y acepta cualquier resto). La validación de RNC/cédula (`validateRncOrCedula`, `src/lib/constants.ts:146+`) solo emite una **advertencia** (`rncWarning`: dígito verificador) sin bloquear. Un RNC de 3 dígitos o con checksum incorrecto puede entrar al sistema y luego emitirse en un comprobante fiscal. **MEDIO — pendiente.** |
| Etapa inválida en creación de cliente | 400 `La etapa del túnel indicada no es válida.` |
| Cliente en etapa PERDIDO sin motivo | 400 (motivo obligatorio, mín. 3 caracteres) |

---

## 10. Verificación DGII (XML e-CF y factura física vs `docs/investigacion-dgii.md`) — PASA como DEMO; NO apto para envío real

XML descargado en vivo: `GET /api/invoices/<E32 demo>/xml` → `E320000000001` (FAC-2026-0002), bien formado (validado con `xml.etree.ElementTree`).

**Campos presentes y correctos en el XML generado:**
`Version 1.0`, `TipoeCF 32`, `eNCF E320000000001` (13 caracteres, formato correcto), `TipoIngresos 01`, `TipoPago 1`, `RNCEmisor`, `RazonSocialEmisor`, `DireccionEmisor`, `FechaEmision DD-MM-AAAA`, `RNCComprador`, `RazonSocialComprador`, `Totales` (`MontoGravadoTotal`, `MontoGravadoI1`, `MontoExento`, `ITBIS1 18`, `TotalITBIS`, `TotalITBIS1`, `MontoTotal`), `DetallesItems` con `NumeroLinea`, `IndicadorFacturacion`, `NombreItem`, `CantidadItem`, `PrecioUnitarioItem`, `MontoItem`. Cálculos verificados: base 45.000 + 18% (8.100) = 53.100. ITBIS 18% correcto. Nota de crédito E34: implementa `InformacionReferencia` (`NCFModificado`, `FechaNCFModificado`) y la regla de 30 días (fuera de plazo solo devuelve precio sin ITBIS, `src/app/api/invoices/[id]/credit-note/route.ts:27,128,198-220`).

**Campos/funciones que FALTAN para el envío real a la DGII (según el propio informe §3–§6 y la checklist de `/configuracion`):**

| # | Falta | Referencia |
|---|---|---|
| 1 | **Firma digital XMLDSig y sección G/H (`Fecha y Hora de firma` + `Firma Digital`)**: el XML no lleva firma; la RI muestra `Código de seguridad: BORRADOR-SIN-FIRMA`. | §4, §3.2 G/H |
| 2 | **Certificado digital para procedimiento tributario (.p12)** de persona física registrada como Usuario Administrador e-CF. Sin él no hay firma ni autenticación al web service. | §4.1 |
| 3 | **Envío real a la DGII**: no existe cliente HTTP al web service DGII (`ecf.dgii.gov.do`). El botón es `SIMULAR_ENVIO` y genera `TrackId SIMULADO-…`. No hay recepción de acuse real, ni consulta de estado por TrackId, ni manejo de Aceptado/Rechazado/Aceptado-condicional/En proceso. | §5.2–5.4 |
| 4 | **RNC emisor real y activo**: el sistema emite con RNC ficticio `101000001` (marcado DEMO en el propio XML). | §7, §3.3 |
| 5 | **Secuencias autorizadas reales por tipo** (OFV): las secuencias actuales son rangos DEMO (B01 1–50, E32 1–200, etc., `isDemo: true`); no hay forma de cargar el rango aprobado ni su vencimiento real. | §6 |
| 6 | **Ruta RFCE para E32 < DOP 250.000**: el XML marca el comentario RFCE pero no existe envío del resumen a la DGII (servicio 4.3) ni conservación 10 años. | §3.6, §5.2 |
| 7 | **QR real en la Representación Impresa**: la vista de factura muestra un placeholder `QR DEMO` (sin QR con RNC emisor, e-NCF, fecha, monto, fecha/hora de firma y código de seguridad). El código de seguridad no existe porque depende de la firma (§5.4). | §10.3 |
| 8 | **Tabla de Formas de Pago** (`FormaPago`/`MontoPago`, hasta 7), `FechaLimitePago` (solo se emite si hay `dueDate`), `TotalPaginas`, indicadores `IndicadorEnvioDiferido`/`IndicadorMontoGravado`, secciones C (Subtotales), D (Descuentos/Recargos) y E (Paginación) no se generan. | §3.3, §3.2 C–E |
| 9 | **Validación contra el XSD oficial vigente** (Formato e-CF v1.0 / actualización oct-2025) antes de enviar; el generador actual no valida contra ningún XSD. | §3.1 |
| 10 | **Certificación técnica oficial** (ambientes TesteCF/CerteCF/eCF, set de pruebas DGII) y definición de vía de emisión (software propio certificado vs PSFE vs Facturador Gratuito). | §5.3, §1.4 |

La propia página `/configuracion` ya lista estos 10 requisitos como checklist pendiente de producción, por lo que no son sorpresas: el sistema es un DEMO fiel en estructura, no un emisor certificado.

---

## 11. Corrección aplicada en esta auditoría (CRÍTICO)

### Hallazgo CRÍTICO — Forja de sesiones de ADMIN con el secreto público

**Evidencia antes de la corrección (30-nov-2026 ~18:50 EST):** con un token construido en Python (payload `{"userId": "<admin>", "role": "ADMIN", "exp": 1999999999}`, HMAC-SHA256 firmado con el secreto que estaba escrito en `src/lib/session.ts` y duplicado en `.env`), la petición devolvió **HTTP 200 con el dashboard completo del administrador** (métricas de equipo, ranking, facturas, actividad). El token firmado con un secreto distinto devolvió 401, confirmando que el mecanismo HMAC en sí funcionaba: el fallo era que **el secreto era público y predecible**. Impacto: cualquier persona con acceso al código (o al `.env`) podía suplantar a cualquier usuario, incluido el admin, sin conocer ninguna contraseña.

**Cambios exactos realizados (30-nov-2026 ~19:00 EST):**

1. **`src/lib/session.ts` — `getSecret()` reescrito (fail-closed):**
   - Eliminado el fallback hardcodeado.
   - Ahora exige `SESSION_SECRET` de al menos 32 caracteres; si falta o es corto, **lanza un error y el servidor no arranca** (nunca vuelve a usar un secreto por defecto).
2. **`.env` — `SESSION_SECRET` rotado** a un valor aleatorio nuevo de 64 caracteres hexadecimales generado con `openssl rand -hex 32`. (El valor nuevo no se reproduce en este informe; quedó solo en `.env`.)
3. **`.gitignore`** — añadida la línea `.env` (antes solo estaba `.env.local`), para que el secreto no pueda versionarse por accidente.
4. **Rebuild + reinicio del servidor:** `npm run build` (correcto) y reinicio de `next start` en el puerto 3000 (log: `/tmp/crm-start-audit.log`).

**Verificación post-corrección (misma sesión):**
- Token forjado con el secreto viejo → **401**.
- Sesiones emitidas antes del cambio (cookies de admin y vendedor) → **401** (invalidadas por la rotación).
- Login fresco con credenciales demo → **200** para admin y vendedor; dashboards y alcance por rol intactos (vendedor sigue viendo solo sus clientes).
- `grep` de la cadena del secreto viejo en `src/`, `prisma/`, `docs/`, `README.md`, `RUNLOG.md` → **0 ocurrencias**.

**Nota:** la rotación invalida todas las sesiones activas; cada usuario debe volver a iniciar sesión (credenciales demo sin cambio).

---

## 12. Hallazgos por severidad

### CRÍTICO
| # | Hallazgo | Estado |
|---|---|---|
| C-01 | Secreto de sesión HMAC público (hardcodeado + duplicado en `.env`) permitía forjar sesiones ADMIN sin contraseña. | **CORREGIDO (§11)** |

### ALTO
| # | Hallazgo | Estado |
|---|---|---|
| A-01 | **Logout no revoca la sesión:** el token HMAC sigue válido hasta 7 días después de cerrar sesión (verificado: reutilización del token → 200). No hay lista de revocación ni versión de sesión por usuario. | **PENDIENTE** |
| A-02 | **Sin limitación de intentos de login:** 12 intentos fallidos consecutivos → 401 sin bloqueo, retardo ni 429. Expone a fuerza bruta online contra las cuentas demo (contraseñas conocidas/débiles). | **PENDIENTE** |

### MEDIO
| # | Hallazgo | Estado |
|---|---|---|
| M-01 | **RNC/cédula inválido aceptado:** `"ABC123"` se guarda como `"123"` (201); la validación de checksum es solo advertencia. Riesgo fiscal: comprobantes con RNC inválido. | **PENDIENTE** |
| M-02 | **Sin cabeceras de seguridad** (CSP, X-Content-Type-Options, X-Frame-Options) en `next.config.mjs`. | **PENDIENTE** |
| M-03 | Política de contraseñas mínima (6 caracteres, sin complejidad) en creación y reseteo. | **PENDIENTE** |
| M-04 | `.env` no estaba en `.gitignore` (riesgo de versionar el secreto en un futuro `git init`). | **CORREGIDO (§11)** |

### BAJO
| # | Hallazgo | Estado |
|---|---|---|
| B-01 | Intento de reasignación por vendedor se ignora en silencio (200) en vez de 403; dificulta la detección. | **PENDIENTE** |
| B-02 | Credenciales demo publicadas en `README.md` y `seed.ts` (documentado como demo; rotar antes de producción). | **PENDIENTE (go-live)** |
| B-03 | Cookie sin flag `Secure` en HTTP local (correcto en local; verificar que se active con HTTPS en producción). | Informativo |

---

## 13. Artefactos de la auditoría (datos TEST-SEC)

Todo lo creado lleva prefijo `TEST-SEC`; no se borró ni modificó ningún dato demo ajeno. Quedan en la BD:

| Artefacto | Estado |
|---|---|
| Cliente `TEST-SEC <script>alert(1)</script>` (`cmx3mhyda000mlbgbytjtdz9b`) | Activo. No se pudo borrar (DELETE → 409 por tener facturas asociadas; comportamiento correcto del sistema). |
| Cotización `COT-2026-0004` (BORRADOR, admin) | Activa, sobre cliente demo del admin. |
| Factura `FAC-2026-0003` (B0100000001, EMITIDA_LOCAL) | Activa, sobre cliente demo del admin. |
| Factura `FAC-2026-0004` (B0200000002) y `FAC-2026-0005` (E320000000002) | **ANULADA** por el auditor tras las pruebas de escape XML. |
| Secuencias consumidas | B01 #1, B02 #2, E32 #2 (rangos demo; sin impacto fuera de la demo). |
| Clientes `TEST-SEC RNC malo` y `TEST-SEC asignado a admin` | Borrados por el auditor (DELETE 200). |

Nota: durante la verificación post-corrección se observaron 2 clientes `TEST-FUNC …` del vendedor creados por otra sesión de pruebas concurrente (proceso `fase2.js`); no son de esta auditoría y no se tocaron.

---

## 14. Pendiente antes de producción (resumen)

1. **ALTO:** implementar revocación de sesiones (p. ej. `sessionVersion` por usuario, invalidada en logout, reseteo de contraseña y desactivación) y limitación de intentos de login (bloqueo temporal / retardo exponencial / 429).
2. **MEDIO:** bloquear RNC/cédula con formato o checksum inválido (o al menos para emitir facturas); añadir CSP y cabeceras de seguridad; endurecer política de contraseñas (mín. 10 caracteres + complejidad) y rotar las credenciales demo.
3. **DGII:** los 10 puntos del §10 (certificado .p12, envío real con TrackId, RNC real, secuencias autorizadas, RFCE, QR + código de seguridad, XSD, certificación).
4. Re-verificar esta auditoría tras cada cambio (especialmente A-01 y A-02) antes de exponer el sistema fuera de localhost.

**Veredicto:** la autorización por propietario/rol es sólida (IDOR y control de acceso pasan en todas las rutas probadas), las contraseñas usan bcrypt y el XSS/SQLi están contenidos por React + Prisma + escape XML. El fallo grave era el secreto de sesión público, ya corregido y verificado. Con A-01 y A-02 resueltos, el sistema queda en condiciones razonables para demo local; el envío real a la DGII sigue siendo un proyecto aparte (§10).
