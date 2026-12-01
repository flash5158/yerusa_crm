# RUNLOG — CRM Yerusa Traveler's (Agencia de Viajes, Rep. Dom.)

Registro técnico de decisiones, stack, fases de construcción, incidentes resueltos y revisión final de diseño.

---

## 1. Stack elegido y justificación (`STACK.md`)

- **TypeScript (`strict: true`)**: tipado estricto de extremo a extremo entre modelos Prisma, rutas API y componentes React.
- **Next.js 14 App Router (`14.2.28`)**: renderizado en servidor (`force-dynamic`) para verificación de sesión antes de enviar HTML, API Routes tipadas y middleware en Edge para protección global de rutas.
- **Prisma ORM (`5.22.0`) + SQLite local (`prisma/dev.db`) con schema compatible con PostgreSQL**: en desarrollo y demo local corre sin servidor externo usando SQLite, pero el schema evita funciones exclusivas de SQLite (usa `@id @default(cuid())`, tipos estándar `String`, `Int`, `Float`, `Boolean`, `DateTime`, índices explícitos), permitiendo cambiar a PostgreSQL en producción modificando únicamente `provider = "postgresql"` y `DATABASE_URL`.
- **Autenticación propia (cookie `httpOnly` firmada HMAC-SHA256 + `bcryptjs`)**: sin dependencias frágiles como NextAuth; permite control exacto sobre verificación de cuenta activa (`user.active`), expiración de sesión y roles (`ADMIN` / `VENDEDOR`).
- **Permisos aplicados en servidor**: cada ruta API valida sesión con `requireApiAuth()` y filtra datos mediante `clientOwnerScope(user)` o verificación explícita (`findAuthorizedClient`, `findAuthorizedQuote`, `findAuthorizedInvoice`). Un `VENDEDOR` nunca recibe métricas de equipo, reportes globales ni eventos SSE ajenos.
- **Estilos CSS propios (`src/app/globals.css`)**: sin Tailwind ni librerías UI externas para evitar fallos de compilación y lograr una estética editorial sobria de lujo sin apariencia de plantilla.
- **Impresión / PDF nativo (`@media print` + `window.print()`)**: cotizaciones, facturas DGII y reportes ejecutivos se imprimen o guardan en PDF directamente desde el navegador sin dependencias pesadas.
- **Kanban y tiempo real sin librerías externas**: arrastrar y soltar HTML5 nativo en el cliente y Server-Sent Events (SSE) en `/api/pipeline/stream`.

### Por qué no se cambió ninguna pieza del stack
Cada pieza exigida en `STACK.md` cumple con estándares actuales para un CRM escalable y mantenible sin sobreingeniería ni dependencias frágiles. Se verificó que Next.js 14 + TypeScript estricto + Prisma + auth propia + SSE cumplen tanto el alcance funcional como la estabilidad de `next build` y `next start`.

---

## 2. Fases ejecutadas

- **Fase 1 (Base, Auth, Modelo de Datos y Dashboard inicial)**:
  - Configuración de Next.js 14 App Router, TypeScript estricto y `globals.css`.
  - Schema Prisma completo (`User`, `Client`, `StageHistory`, `FollowUp`, `Document`, `Quote`, `QuoteItem`, `NcfSequence`, `Invoice`, `InvoiceItem`, `CreditNote`).
  - Autenticación con cookie `httpOnly`, hash `bcryptjs`, middleware de protección, seed realista dominicano marcado DEMO (`RNC 101000001`), pantalla de login con logo oficial (`public/brand/logo.webp`) y resumen ejecutivo inicial.
- **Fase 2 (Túnel de Ventas, Ficha de Cliente y Cotizaciones)**:
  - Tablero `/pipeline` con Kanban HTML5 nativo (5 etapas exactas: `SOSPECHOSO`, `PERDIDO` con motivo obligatorio, `DENTRO`, `CONTRATO_ENVIADO`, `CERRADO`), vista de lista alternativa y tabla de historial de movimientos.
  - Directorio `/clientes` con buscador, filtros y validación local de RNC (módulo 11) / Cédula (Luhn).
  - Ficha `/clientes/[id]` con bitácora de solicitud y notas, seguimientos con fecha y estado, documentos/enlaces y cotizaciones vinculadas.
  - Módulo `/cotizaciones` y `/cotizaciones/[id]` con cálculo de ITBIS 18% por partida (`GRAVADO_18` / `EXENTO`), versión imprimible elegante y conversión directa de cotización `ACEPTADA` a factura `B02` o `E32`.
- **Fase 3 (Facturación DGII Serie B y e-CF XML v1.0, Secuencias y Configuración en vivo)**:
  - Catálogo normativo estricto de comprobantes serie B y los 10 tipos electrónicos oficiales (`E31`–`E34`, `E41`, `E43`–`E47`; excluyendo `E42` y `E35`–`E40`).
  - Generador de XML e-CF v1.0 descargable (`Encabezado/IdDoc/Emisor/Comprador/Totales/DetallesItems`) con fechas `DD-MM-AAAA` y montos decimales sin separadores de miles.
  - Ruta RFCE automática para `E32 < DOP 250,000`, estados internos `BORRADOR` → `SIMULADO_ENVIADO` (nunca "Aceptado por DGII") y TrackId simulado.
  - Gestor `/facturacion/secuencias` con alertas de agotamiento (<10%) y bloqueo de emisión fuera de rango o vencida (`B02/E32`, `B04/E34` y `B12` sin vencimiento).
  - Notas de crédito `B04`/`E34` con NCF modificado obligatorio, código 1/2 y regla DGII de 30 días para devolución de ITBIS.
  - Pantalla `/configuracion` con los 10 requisitos para salida en vivo ante la DGII.
- **Fase 4 (Cierre — Dashboard ampliado, Auditoría, Usuarios, Reportes, Tiempo Real y Revisión de Diseño)**:
  - **Dashboard ampliado (`/api/dashboard` + `DashboardView`)**: pestañas **"Mi progreso"** y **"Equipo"** para `ADMIN`; vista estrictamente personal para `VENDEDOR`; métricas por vendedor (etapas, cotizaciones enviadas/aceptadas, contratos enviados, cierres, ingresos DOP, conversión por etapa), ranking de vendedores, evolución de últimas 12 semanas y últimos 6 meses con gráfico de barras CSS propio, embudo con tasas de conversión, seguimientos pendientes y próximos vencimientos de cotizaciones.
  - **Registro de actividad y auditoría**: modelo `ActivityLog` en Prisma, registro en servidor de cambios de etapa, altas/ediciones/notas de clientes, seguimientos, documentos, cotizaciones, facturas/notas de crédito, secuencias y gestión de usuarios; página `/actividad` (con filtro por usuario para `ADMIN`, y solo actividad propia para `VENDEDOR`) e historial cronológico completo en la ficha de cada cliente (`/clientes/[id]`).
  - **Gestión completa de usuarios (`/usuarios` y `/api/users/*`)**: solo `ADMIN`; crear, editar, desactivar/reactivar (bloquea inicio de sesión e invalida acceso), restablecer contraseña y reasignar clientes de un asesor a otro con confirmación explícita.
  - **Reportes (`/api/reports/export` + `/reportes`)**: exportación CSV compatible con Excel (UTF-8 BOM) con clientes, cotizaciones y facturación respetando alcance `equipo` / `vendedor` en servidor, y vista imprimible para guardar en PDF.
  - **Pipeline en tiempo real (`/api/pipeline/stream` + `/api/pipeline`)**: endpoint SSE con `EventEmitter` en memoria al que se suscribe `PipelineBoard` para refrescar tarjetas e historial automáticamente sin librerías externas.
    > **Nota de arquitectura para producción multi-instancia:** El bus SSE actual utiliza un `EventEmitter` en memoria del proceso Node.js (ideal y sin dependencias externas para despliegue en instancia única). En un entorno de producción multi-instancia o serverless con múltiples réplicas, **haría falta incorporar Redis Pub/Sub** (o PostgreSQL `LISTEN/NOTIFY`) para propagar los eventos de cambio de etapa entre todas las instancias activas.

---

## 3. Problemas encontrados y soluciones

1. **Corte de red al descargar motores Prisma en Fase 1 (y en `prisma db push` de Fase 4)**:
   - *Síntoma:* La descarga remota de binarios de Prisma fallaba con `ECONNRESET` por restricciones/cortes de red del entorno.
   - *Solución:* Se configuró `PRISMA_ENGINES_CHECKSUM_IGNORE_MISSING="1"` en `.env` y, al ejecutar `prisma db push` / `prisma generate` cuando las engines ya estaban descargadas en `node_modules/@prisma/engines/`, se apuntó `PRISMA_SCHEMA_ENGINE_BINARY` y `PRISMA_QUERY_ENGINE_LIBRARY` a los binarios locales existentes.
2. **Reinicio del runtime que interrumpió la sesión de Fase 2**:
   - *Síntoma:* El entorno de ejecución se reinició durante el cierre de la Fase 2.
   - *Resolución:* Sin pérdida de trabajo; los archivos y el build ya estaban completos y verificados en disco, permitiendo continuar directamente con Fase 3 y Fase 4.
3. **Bucle de redirección potencial para usuarios desactivados con cookie previa (detectado y resuelto en Fase 4)**:
   - *Síntoma:* Si un administrador desactiva a un usuario que aún conserva una cookie JWT válida, `getSessionUser()` en servidor detecta `active === false` y redirige a `/login`, pero el `middleware` veía la cookie firmada y redirigía de nuevo a `/`.
   - *Solución:* Se creó `requirePageUser()` en `src/lib/auth.ts` que redirige a `/login?clear=1` cuando existe cookie inválida/inactiva, y `src/middleware.ts` limpia la cookie al detectar `?clear=1` y muestra aviso claro en `/login`.
4. **Cookie `Secure` en `npm run start` sobre HTTP local (`http://localhost:3000`)**:
   - *Síntoma:* `createSessionCookieHeader` marcaba `secure: process.env.NODE_ENV === "production"`, lo que impide enviar cookies en clientes HTTP locales (como `curl` o navegadores por IP sin HTTPS).
   - *Solución:* `src/app/api/auth/login/route.ts` y `src/lib/auth.ts` ahora activan `secure` cuando la petición llega por HTTPS (`x-forwarded-proto: https` o `https://`) o `COOKIE_SECURE=true`, manteniendo compatibilidad tanto en local HTTP (puerto 3000) como detrás de túnel/proxy TLS.

---

## 4. Orden permanente de diseño (`docs/orden-diseno.md`) y logo oficial

Se aplicó la orden permanente de diseño de Jaime (30-nov-2026) en todo el sistema:
- Paleta anclada al logo oficial (`public/brand/logo.webp`, copiado desde `brand/yerusa-travelers-logo.webp`): fondo marfil (`#f8f6f1`), tinta azul marino profundo (`#10233f`), acento dorado apagado (`#a6843e`).
- Tipografía `Georgia` para títulos y cifras clave con `tabular-nums`, sans-serif limpia para cuerpo.
- Cero degradados morado-azul, cero emojis, cero plantillas genéricas.
- Logo oficial presente en `/login`, barra lateral de `AppShell`, documentos de cotización (`/cotizaciones/[id]`), facturas (`/facturacion/[id]`) y reportes (`/reportes`).

---

## 5. Requisito de entrega (`docs/requisito-entrega.md`)

- Arranque estándar de producción verificado con `npm run build` + `npm run start` en **puerto fijo 3000** (`http://localhost:3000`).
- Sin despliegue a internet ni túneles abiertos desde esta fase.

---

## 6. Revisión de diseño final — Pantallas auditadas

Cada pantalla fue revisada aplicando `docs/orden-diseno.md` antes del cierre:

1. **`/login` (`src/app/login/page.tsx`)**:
   - *Verificado:* Logo oficial `logo.webp`, panel editorial marino, credenciales DEMO claras, tipografía Georgia.
   - *Corregido:* Se añadió el eslogan oficial *"Si tiras la toalla, que sea en la playa"* en el panel de marca y un aviso humano si la sesión fue cerrada por desactivación (`?clear=1`).
2. **`/` Dashboard (`src/components/DashboardView.tsx`)**:
   - *Verificado:* KPIs reales desde BD, barras proporcionales de embudo.
   - *Corregido:* Rediseñado completamente con dos pestañas para `ADMIN` ("Mi progreso" y "Equipo"), vista exclusivamente personal para `VENDEDOR`, tira de tasas de conversión entre etapas, gráfico de barras CSS de 12 semanas / 6 meses (DOP y volumen), ranking con medallas tipográficas (`#1`, `#2`), tabla por vendedor, próximos vencimientos de cotizaciones y actividad reciente.
3. **`/pipeline` Kanban y lista (`src/components/PipelineBoard.tsx`)**:
   - *Verificado:* 5 columnas exactas, modal obligatorio para motivo de pérdida, vista alternativa en tabla y estados vacíos humanos por columna.
   - *Corregido:* Integración de indicador sobrio de sincronización en vivo (`Tiempo real activo`) conectado al stream SSE `/api/pipeline/stream` con actualización automática de tarjetas e historial.
4. **`/clientes` Directorio (`src/components/ClientsDirectory.tsx`, `ClientFormModal.tsx`)**:
   - *Verificado:* Buscador, filtros por etapa y vendedor, validación visual de RNC/Cédula, estado vacío humano en español dominicano, `tabular-nums` en montos y RNC.
5. **`/clientes/[id]` Ficha de cliente (`src/components/ClientDossier.tsx`)**:
   - *Verificado:* Banner destacado de "Próxima acción", bitácora editable, seguimientos, documentos, cotizaciones, facturas y línea temporal de etapas.
   - *Corregido:* Se añadió la sección **Historial cronológico completo** conectada a `ActivityLog` con fecha y hora exacta (`DD/MM/YYYY HH:mm`), actor y detalle de cada evento.
6. **`/cotizaciones` y `/cotizaciones/[id]` (`QuotesList.tsx`, `QuoteDetailView.tsx`)**:
   - *Verificado:* Cálculo de ITBIS 18% solo en líneas gravadas, hoja de impresión `@media print` con logo oficial, filete marino-dorado, firmas y lema de marca.
7. **`/facturacion`, `/facturacion/nueva` y `/facturacion/[id]` (`InvoicesList.tsx`, `NewInvoiceForm.tsx`, `InvoiceDetailView.tsx`)**:
   - *Verificado:* Series B y E (10 tipos E oficiales), advertencia RFCE (`E32 < DOP 250,000`), vista previa y descarga de XML e-CF v1.0, hoja imprimible RI con logo oficial, caja de verificación QR DEMO y modal de Nota de Crédito `E34`/`B04` con advertencia de regla de 30 días.
8. **`/facturacion/secuencias` (`SequencesManager.tsx`)**:
   - *Verificado:* Barras de disponibilidad, alertas `<10%`, indicador "No vence" para `B02/E32`, `B04/E34` y `B12`.
   - *Corregido:* Se redactó un estado vacío humano con instrucción clara en español dominicano en lugar de texto seco.
9. **`/usuarios` (`UsersManager.tsx`)**:
   - *Verificado y diseñado en Fase 4:* KPIs de equipo, tabla con rol, estado, conteo de cartera y última actividad; modales con acento dorado superior para crear, editar, restablecer contraseña y reasignar clientes con casilla de confirmación explícita. Se eliminó la etiqueta obsoleta "Fase 3" de `AppShell.tsx`.
10. **`/actividad` (`ActivityLogView.tsx`)**:
    - *Verificado y diseñado en Fase 4:* Bitácora cronológica filtrable por búsqueda, usuario (solo `ADMIN`) y módulo, con enlaces directos a cada ficha de cliente.
11. **`/reportes` (`ReportsView.tsx`)**:
    - *Verificado y diseñado en Fase 4:* Hoja ejecutiva imprimible con logo oficial, selector de alcance para `ADMIN`, botones de descarga CSV (Excel) e Impresión/PDF, y reglas `@media print` ajustadas para 4 KPIs en fila sobre papel.
12. **`/configuracion` (`src/app/configuracion/page.tsx`)**:
    - *Verificado:* Checklist numerado de 10 pasos para salir en vivo con la DGII, límites duros y preguntas para el contador, con numeración serif en círculos azul marino y dorado.

---

## 7. Entrega final — 30-nov-2026 ~14:12 EST (coordinación)

- **Pruebas funcionales:** 9/9 PASA, 0 bloqueantes (informe: `docs/informe-pruebas-funcionales.md`, evidencia en `docs/evidencia/`). IDOR verificado: vendedor 404/403 a clientes del admin; admin abre todo. Dashboard concilia a cero con la BD.
- **Auditoría de seguridad:** 1 CRÍTICO encontrado y corregido en la misma auditoría (secreto HMAC hardcodeado permitía forjar sesión de admin sin contraseña; corregido a fail-closed + secreto rotado + rebuild + reinicio; verificado 401 post-corrección). Informe: `docs/informe-auditoria-seguridad.md`. Pendientes no bloqueantes: logout no revoca token (ventana 7 días), sin rate limiting, RNC inválido aceptado como advertencia, sin cabeceras de seguridad, contraseña mínima 6 caracteres.
- **Exposición pública:** ngrok NO viable (proxy bloquea bin.equinox.io con 403; sin authtoken). Plan B Vercel funcionó: proyecto staging `crm-yerusa-staging`, deploy --prod, URL pública **https://crm-yerusa-staging.vercel.app** verificada con peticiones reales (login 200 + logo, admin login 200, dashboard 200, sin sesión 307 → login). Cambios para Vercel: `next.config.mjs` (outputFileTracingIncludes con prisma/dev.db), `.vercelignore`, `.vercel/project.json`, variables de entorno en producción.
- **Limitación del staging:** la BD SQLite es de solo lectura en la práctica en Vercel (filesystem serverless no admite escrituras): login y vistas de lectura funcionan con los datos demo, pero crear/editar clientes, cotizaciones o facturas fallará. La app local (puerto 3000, PID 9200) es totalmente funcional.
- **Proceso local:** sigue corriendo (PID 9200, `next-server` v14.2.28). Relanzar con: `cd ~/workspace/crm-dgii-pipeline && PORT=3000 nohup npm run start > /tmp/crm-start.log 2>&1 &`
- **Credenciales demo:** admin@yerusatravelers.do / [contraseña demo eliminada en la versión final] — vendedor@yerusatravelers.do / [contraseña demo eliminada en la versión final]
- **Pendiente para ir en vivo con la DGII:** ver §11 de `docs/investigacion-dgii.md` (certificado digital .p12, certificación como emisor, secuencias autorizadas, RNC real, firma XMLDSig, envío real con TrackId, QR real en RI).

---

## 8. Rediseño premium 30-nov (estándar institucional + pase móvil completo)

### Qué cambió
- **Sistema visual institucional (`src/app/globals.css`, `src/app/layout.tsx`, `src/components/AppShell.tsx`, `src/app/login/page.tsx`)**:
  - Paleta de banca privada anclada al logo oficial (`/brand/logo.webp`, configurado también como `icons` en `layout.tsx`): neutros fríos limpios (`#f4f6f9`, `#ffffff`, `#eef1f6`), tinta azul marino profundo (`#071120` / `#0b182b`) y acentos bronce/dorado discretos (`#9a7428` / `#c5a35a`).
  - Tipografía unificada con `Inter` (interfaz y cifras `tabular-nums`) y `Newsreader` (títulos editoriales e institucionales).
  - Redacción honesta de datos reales vs. marcadores demo en `login/page.tsx`, `configuracion/page.tsx`, `ReportsView.tsx` e `InvoiceDetailView.tsx`: Yerusa Traveler's y **Carlos La Hoz (Dirección)** son reales; el RNC `101000001`, dirección, teléfono 555 y correo `reservas@` son marcadores de prueba (ver inventario completo y procedimiento de reemplazo en `docs/datos-reales-vs-demo.md`).
- **Pase móvil completo (390px) en todas las pantallas**:
  - Barra superior móvil compacta de 2 niveles sin truncamientos (`Menú` + logo + nombre de marca + `Cerrar sesión`; sublínea con nombre completo y rol) y **barra de navegación inferior fija** (`.mobile-bottom-nav`: *Resumen*, *Túnel*, *Clientes*, *Facturas*, *Más*) + cajón lateral completo con área táctil `>= 44px`.
  - Conversión de **todas las tablas a tarjetas móviles legibles** (`.desktop-table-only` / `.mobile-cards-only` con `.mobile-data-card`) en `DashboardView.tsx`, `PipelineBoard.tsx` (vista lista e historial), `ClientsDirectory.tsx`, `ClientDossier.tsx`, `QuotesList.tsx`, `QuoteDetailView.tsx`, `InvoicesList.tsx`, `InvoiceDetailView.tsx`, `SequencesManager.tsx`, `UsersManager.tsx`, `ActivityLogView.tsx`, `ReportsView.tsx` y `QuoteItemsEditor.tsx` (conservando tablas formales para escritorio y `@media print`).
  - En `/pipeline` móvil: **selector horizontal de etapas** (`.mobile-stage-pills`) para navegar columnas al toque sin arrastrar y selector de etapa (`<select>` `>= 44px`) visible en cada tarjeta.
  - Modales en hoja inferior a ancho completo (`border-radius: 16px 16px 0 0`, botones apilados a ancho completo) y todos los controles interactivos con altura táctil `>= 44px`.

### Bugs corregidos con evidencia antes/después
1. **Sidebar desaparecía al hacer scroll** → corregido con `position: sticky; top: 0; height: 100vh;` en `.sidebar` (`docs/evidencia/22-dashboard-admin-scroll.png` / `52-dashboard-admin-scroll.png`: barra lateral completa con marca, navegación y pie visibles al final del scroll).
2. **Recorte derecho en tabla de Facturación a 1280px** (`docs/evidencia/29-facturacion.png` / `.txt`: `sw: 985, cw: 970` cortaba la columna `ACCIONES`) → corregido consolidando asesor en la columna comprador y ajustando padding de `.data-table-compact` (`docs/evidencia/57-facturacion.png` y `64-facturacion-1366.png`: columna `ACCIONES` con `Abrir` y `XML` 100% visible, 0 scroll interno).
3. **Scroll interno en tabla de comprobantes recientes del Dashboard** (`docs/evidencia/22-dashboard-admin-scroll.txt`: `sw: 411, cw: 408`) y estiro vertical de tarjeta vacía → corregido con anchos compactos y `align-items: start` en `.dashboard-grid` (`docs/evidencia/52-dashboard-admin-scroll.png`: 0 scroll interno).
4. **Saltos huérfanos (`m.`) en fechas y desalineación de badge `Tu sesión`** (`docs/evidencia/32-usuarios.png`, `34-actividad.png`) → corregido con `white-space: nowrap` en fechas y `display: flex` en celda de usuario (`docs/evidencia/59-usuarios.png`, `61-actividad.png`).
5. **Tabla de actividad cortada en móvil 390px y barra superior de 3 filas (145px)** (`docs/evidencia/37-movil-dashboard.png`, `40-movil-actividad.png`: `sw: 743, cw: 356`) → corregido con tarjetas móviles `.mobile-data-card`, topbar compacto sin recortes y navegación inferior (`docs/evidencia/66-movil-dashboard.png`, `75-movil-actividad.png`: 0 overflow, 0 botones `< 42px`).

### Testeo visual (escritorio 1280px / 1366px y móvil 390px)
- Verificado con Playwright + Chromium sobre base de datos limpia re-seedeada (`docs/evidencia/50-login.png` a `75-movil-actividad.png` + `.txt`):
  - **Escritorio 1280×800 y 1366×768**: `overflowPx: 0`, `tableOverflows: []` en todas las rutas (`login`, `/`, `/pipeline`, `/clientes`, `/clientes/[id]`, `/cotizaciones`, `/facturacion`, `/facturacion/secuencias`, `/usuarios`, `/reportes`, `/actividad`, `/configuracion`).
  - **Móvil 390×844**: `overflowPx: 0`, `tableOverflows: []`, `smallButtons: []` (todos los botones y controles `>= 44px`), con capturas de todas las pantallas y estados con scroll y modales.

### Regresión funcional, re-seed limpio y despliegue
- **Regresión funcional local (Playwright)**: PASA (0 errores de consola/red/HTTP): login admin y vendedor, bloqueo RBAC de `/usuarios` para vendedor, creación de cliente vía UI, movimiento por todas las etapas del túnel con persistencia, creación de cotización con ITBIS exacto (18% solo en partida gravada: RD$10,000 + RD$5,000 exento → ITBIS RD$1,800.00, Total RD$16,800.00), conversión a factura `B02`, emisión directa `E32` y verificación de secuencias.
- **Re-seed limpio post-regresión**: ejecutado `npm run db:seed` (`tsx prisma/seed.ts`); eliminados los datos `TEST-*` de prueba y verificado en barra superior y `/usuarios` a **Carlos La Hoz (Dirección)** (`51-dashboard-admin.png`, `59-usuarios.png`, `66-movil-dashboard.png`).
- **Staging Vercel (`https://crm-yerusa-staging.vercel.app`)**: redesplegado en `--prod` con la BD re-seedeada (`prisma/dev.db` incluida vía `outputFileTracingIncludes`). Verificado en vivo: `GET /login` → `200 OK`, `<link rel="icon" href="/brand/logo.webp"/>`, marcadores `institutional-v2`, `.mobile-bottom-nav` y `.mobile-data-card` en CSS servido, y login live devolviendo `"Carlos La Hoz (Dirección)"`.
- **Referencia de datos reales vs. demo**: ver `docs/datos-reales-vs-demo.md`.

---

## Viajeros por cotización + moneda dual + proyección + chat + pulido final 30-nov

### 1. Qué cambió (Partes A–E)
- **Parte A — Viajeros por cotización y tarifas por categoría:**
  - Nuevo modelo Prisma `QuoteTraveler` (`fullName`, `docType`: `CEDULA` | `PASAPORTE`, `docNumber`, `birthDate`, `category`: `ADULTO` | `NINO` | `INFANTE`, `relationship`: `TITULAR` | `CONYUGE` | `HIJO` | `PADRE_MADRE` | `OTRO`, `order`) con cascada hacia `Quote`. Añadidos `travelDate` en `Quote` y `priceAdult`, `priceChild`, `priceInfant` (opcionales) en `QuoteItem`.
  - Regla de edad respecto a `travelDate` (o `issueDate` si no hay fecha de viaje): `>= 12` → `ADULTO`, `2–11` → `NINO`, `0–1` → `INFANTE`; sugerida automáticamente y editable manualmente (mostrando la edad calculada cuando hay diferencia).
  - Validación compartida (`src/lib/quote-validation.ts`): mínimo 1 viajero por cotización y documento único (`docType` + número normalizado) dentro de la misma cotización.
  - Titular sugerido en `QuoteFormModal.tsx`: pre-carga el titular para clientes `PERSONA` y empieza vacía para clientes `EMPRESA`.
  - UI actualizada en `QuoteTravelersEditor.tsx`, `QuoteItemsEditor.tsx`, `QuoteFormModal.tsx`, `QuoteDetailView.tsx` (incluyendo hoja imprimible con lista de viajeros, tarifa por persona y desglose por categoría) y tarjetas móviles a `390px`.
- **Parte B — Moneda dual DOP / USD:**
  - `Quote.currency` (`DOP` | `USD`) y `Quote.exchangeRate` (DOP por 1 USD, obligatoria y congelada cuando es `USD`, sin consultas a APIs externas; pista *"Tasa del día, Banco Central"*).
  - Formato por símbolo (`formatCurrency` en `src/lib/constants.ts`: `RD$` / `US$`).
  - Separación por moneda y equivalente en DOP etiquetado en `QuotesList.tsx`, `DashboardView.tsx`, `ClientDossier.tsx`, `ReportsView.tsx` y CSV de `/api/reports/export`.
  - Hoja imprimible de cotización y detalle de factura vinculada (`InvoiceDetailView.tsx`) muestran la moneda original, tasa congelada y equivalente en DOP sin alterar el XML e-CF ni la normativa DGII.
- **Parte C — Proyección financiera a futuro (Admin y Reportes):**
  - Nuevo componente `ProjectionSection.tsx` y cálculo `computeFinancialProjection` en `src/lib/dashboard.ts`, visible en la pestaña **Equipo** del panel `ADMIN` y en el consolidado de `/reportes`.
  - Muestra exclusivamente historial real sin inventar meses falsos, etiqueta **PROYECCIÓN**, marca **DEMO · Cifras con datos de prueba** y aviso *"Estimación basada en el historial registrado. No es una promesa de ingresos."*
- **Parte D — Chat interno «Mensajes» (`/mensajes`):**
  - Modelos Prisma `ChatThread` (`DIRECTO` | `GRUPAL`, índice único `[adminId, sellerId]`), `ChatMessage` y `ChatThreadRead` para conteo de no leídos.
  - Hilos: un canal grupal `Equipo (grupal)` para usuarios activos y un hilo `DIRECTO` por cada vendedor con Carlos La Hoz (creación automática al crear vendedor en `/api/users` y asegurada idempotente en `src/lib/chat.ts`).
  - RBAC estricto en servidor (`/api/chat/threads`, `/api/chat/threads/[id]/messages`, `/api/chat/threads/[id]/read`, `/api/chat/stream`): vendedor solo accede a su directo y al grupal (`403` si solicita el de otro vendedor); usuarios desactivados reciben `403` en lectura/envío mientras sus hilos siguen visibles para el admin.
  - Tiempo real vía SSE (`src/lib/chat-events.ts`) + polling de respaldo cada 6 s; badge en bronce de no leídos en barra lateral (`AppShell.tsx`) y limpieza automática al abrir el hilo; vista móvil `390px` en dos pasos (lista primero → conversación con botón `← Hilos`).
- **Parte E — Pulido estético final y optimización ligera:**
  - Rejillas horizontales unificadas en gráficas (`Evolución 12 semanas` y `Proyección financiera`), encabezados fijos en tablas, avatares sobrios con iniciales en barra superior, equipo y chat, refinamiento de sombras/hairlines y foco visible (`globals.css` v2.1).
  - Corrección de tablas con scroll interno detectadas antes del pulido: `QuotesList.tsx` consolidado a 7 columnas (`Base / ITBIS` apilado) y `.modal-card-xl` ampliado a `1080px` con columnas ajustadas en `QuoteItemsEditor` y `QuoteTravelersEditor` (`tableOverflow=0` en todos los viewports).
  - Fuentes `Inter` y `Newsreader` pasadas a `next/font/local` autoalojadas en `src/app/fonts/*.woff2` (eliminando fetch externo en build y evitando saltos de layout).

### 2. Matemática, regla de redondeo y proyección
- **Punto único de matemática (`computeQuoteTotals` en `src/lib/quotes.ts`)**: usado tanto en el servidor (`/api/quotes`, `/api/quotes/[id]`, `/api/invoices`) como en el cliente (`QuoteItemsEditor.tsx`). Cuando una línea tiene al menos un precio por categoría, `lineSubtotal = round2(adultos*priceAdult + niños*priceChild + infantes*priceInfant)` y se almacena `quantity = 1`, `unitPrice = lineSubtotal` para mantener coherencia `Cantidad × PrecioUnitario = Monto` en facturas y XML e-CF.
- **Regla de redondeo USD → DOP (`convertQuoteLinesForInvoice` en `src/lib/quotes.ts`)**: se convierte línea por línea multiplicando `lineSubtotal * exchangeRate` y redondeando a 2 decimales (`round2`); el ITBIS en DOP de líneas gravadas es `round2(lineSubtotalDop * 0.18)` y los totales de factura son la suma exacta de las líneas convertidas (verificado tanto en `POST /api/quotes/[id]/convert` como en `POST /api/invoices` con `quoteId` y `NewInvoiceForm.tsx`).
- **Números de control de Proyección verificados sobre base limpia (demo ~10 días, 1 mes con facturación):**
  - Promedio mensual facturado = `RD$131,570.00 / 1` = **RD$131,570.00/mes**
  - Proyección próximos 6 meses (ritmo actual) = `RD$131,570.00 × 6` = **RD$789,420.00**
  - Tendencia por mínimos cuadrados: desactivada (`monthsWithInvoices = 1 < 3`), mostrando *"La tendencia necesita al menos 3 meses de historia"*
  - Valor esperado del túnel = `RD$1,437,000.00 × 2 / (2 + 1)` = **RD$958,000.00**
  - Proyección combinada del próximo mes = `RD$131,570.00 + RD$958,000.00` = **RD$1,089,570.00**

### 3. Evidencia visual (antes / después y re-seed limpio)
- **Antes del pulido (`docs/evidencia/76-antes-*.png` a `89-antes-*.png` + `.txt`)**: capturas de Login, Proyección, Cotizaciones, Modal de cotización (`tableOverflow=1` detectado), Detalle DOP/USD, Mensajes Admin/Vendedor, Reportes y móvil `390×844`.
- **Después del pulido (`docs/evidencia/90-despues-*.png` a `108-despues-*.png` + `.txt`)**: todas las pantallas en `1280×800`, `1366×768` y `390×844` (incluyendo hoja imprimible `96-despues-cotizacion-imprimible.png` y usuarios con iniciales `99-despues-usuarios.png`) con **`overflowPx: 0`**, **`tableOverflows: []`** y **`smallButtons: []`** en el 100% de las capturas.
- **Post re-seed limpio (`docs/evidencia/109-reseed-punta-cana.png`, `110-reseed-miami-usd.png`):** `COT-2026-0001` con 4 viajeros `(DEMO)` y totales `RD$78,470.00`, y `COT-2026-0004` Miami en `US$1,000.00` @ `62.50` (`≈ RD$62,500.00`).

### 4. Regresión funcional (post-pulido), re-seed y redespliegue
- **Regresión funcional local (Playwright, `0` errores HTTP/consola):**
  - Proyección Parte C verificada con los números exactos de control (`RD$131,570.00`, `RD$789,420.00`, `RD$958,000.00`, `RD$1,089,570.00`).
  - Transición automática de edad `NINO` → `ADULTO` al cumplir 12 años antes de `travelDate` verificada en UI.
  - Cotización DOP 3 adultos × `RD$45,000` + 2 niños × `RD$32,000` = `RD$199,000.00` (`+ 18% ITBIS RD$35,820.00 = RD$234,820.00`), creada por UI y API y convertida a factura `E32`/`B02` con totales idénticos línea por línea.
  - Cotización USD 2 adultos × `US$400` + 1 niño × `US$200` = `US$1,000.00` @ `62.50` → convertida a factura `B02` por `RD$62,500.00`; y cotización gravada `US$1,000.00` @ `62.50` por la ruta 2 (`POST /api/invoices` con `quoteId`) → `RD$62,500.00 + RD$11,250.00 ITBIS = RD$73,750.00` verificados en XML e-CF.
  - Cotización DOP sin categorías (precio único `10,000` gravado + `5,000` exento → `16,800.00`), emisión directa `E32`, movimiento Kanban, validaciones (`0` viajeros → `400`, documento duplicado en misma cotización → `400`, mismo documento en otra cotización → permitido), RBAC `/usuarios` y chat E2E (directo, grupal, limpieza de badge, `403` entre vendedores y `403` usuario desactivado).
- **Re-seed limpio y servidor local:** ejecutado `npm run db:seed` (limpieza de las 16 tablas y carga limpia), `npm run build` exitoso con fuentes autoalojadas, app corriendo en `http://localhost:3000` (`GET /login` → `200`).
- **Redespliegue a Vercel (`https://crm-yerusa-staging.vercel.app`):** desplegado en `--prod` con la BD re-seedeada. Verificado en vivo: `GET /login` → `200`, CSS servido `/_next/static/css/4f0be3a68bc93ba8.css` con marcadores `.chat-workspace`, `.projection-kpi-strip`, `.topbar-user-avatar`, `.travelers-editor-wrap`, login vivo `"Carlos La Hoz (Dirección)"`, 4 cotizaciones (`COT-2026-0001` DOP 4 viajeros y `COT-2026-0004` USD 3 viajeros) y 2 hilos de chat (`Equipo (grupal)` y `Mateo Almonte`).

---

## Consolidado de cierre 30-nov-2026 (Partes A–K, migración Neon, pase móvil y pulido /mensajes)

### 1. Resumen A–E (ver detalle completo en §166)
- **A–E:** Viajeros por cotización (`QuoteTraveler` con categorías `ADULTO` / `NINO` / `INFANTE` y tarifas por categoría), moneda dual `DOP`/`USD` con tasa congelada, proyección financiera a futuro (`ProjectionSection.tsx`), chat interno `/mensajes` con SSE + RBAC y pulido estético (`next/font/local`, tablas sin overflow, avatares con iniciales). Evidencia previa: `docs/evidencia/76`–`110`.

### 2. Partes F–J (datos reales, RNC, Neon Postgres, etapas y persistencia de chat)
- **F. Formato Excel de Carlos + datos reales de Yerusa Traveler's (`src/lib/constants.ts`):** RNC `133-06837-2`, dirección `C/ Penetración Norte, Edificio E-25, Res. Jardines del arroyo, Santo Domingo Norte`, teléfonos `849-459-8092 / 829-594-3158`, web `yerusatravelers.com`, eslogan `SI TIRAS LA TOALLA, QUE SEA EN LA PLAYA`, numeración `SO-8113`, términos `Contra Entrega` y código de vendedor (`User.sellerCode`).
- **L. Pie de hoja imprimible sin asteriscos (corrección del coordinador):** el pie mostraba literal `**** FIN DE LOS SERVICIOS ****` (`QuoteDetailView.tsx:1111`); ahora es `FIN DE LOS SERVICIOS` con `font-weight: 700` (negrita real por CSS), resto del formato igual. Auditoría: ningún otro `**`/`****` visible en `src/` (solo aperturas JSDoc `/**`) ni en `prisma/seed.ts`. Verificado visualmente en local (DOP y USD): `docs/evidencia/135-despues-hoja-imprimible-dop-pie.png` y `136-despues-hoja-imprimible-usd-pie.png` (0 asteriscos, `overflowPx: 0`, sin errores de consola).
- **G. Corrección del RNC:** reemplazado `101000001` por `133-06837-2` en `COMPANY_INFO` (`src/lib/constants.ts`), `InvoicesList.tsx`, `prisma/seed.ts` y pie de login (`src/app/login/`). Verificado `0` ocurrencias de `101000001` en `src/`. Evidencia de captura previa: `docs/evidencia/111-antes-login.png`–`115-antes-cotizacion-hoja.png`.
- **H. Migración a Neon Postgres (`crm-yerusa-staging`):**
  - *Causa raíz:* SQLite en modo solo lectura dentro del bundle serverless de Vercel; las lecturas respondían `200` y las escrituras fallaban con `500` (`POST /api/clients` → `{"error":"No se pudo registrar el cliente."}`). Reproducido: mismo payload en local → `201`, en staging → `500`.
  - *Solución:* store Neon Postgres mediante integración en Vercel, variable `DATABASE_URL`, `provider = "postgresql"` en `prisma/schema.prisma`, `db push`, seed inicial y redespliegue en staging.
  - *Verificación de cliente real:* cliente `yerusa travel` (`id: cmx3s0vu40007f2c8kq5t9zm9`, etapa interna `SOSPECHOSO`, etiqueta visible `"Nuevo contacto"`) presente en local (`createdAt: 2026-11-30T21:24:56.237Z`) y registrado en la web a las **16:31:40 EST** (*hora reportada por el coordinador*; la consulta HTTPS sin sesión `GET https://crm-yerusa-staging.vercel.app/api/clients?q=yerusa` responde `401 Unauthorized` como corresponde al RBAC).
- **I. Renombre de etapas en etiquetas visibles (`src/lib/constants.ts`):** `SOSPECHOSO → "Nuevo contacto"` (por defecto al registrar), `DENTRO → "En negociación"`, `CONTRATO_ENVIADO → "Propuesta enviada"`, `CERRADO → "Venta cerrada"`, `PERDIDO → "Descartado"`. Los valores internos del enum no cambiaron y hay `0` ocurrencias visibles de `Sospechoso` en `src/`.
- **J. Persistencia del chat:** `prisma/seed.ts` verifica `existingChatThreads` antes de sembrar (no destructivo respecto a hilos existentes) y no existe endpoint de borrado de hilos ni mensajes; los mensajes enviados se conservan de forma permanente.

### 3. Parte K — Pulido de `/mensajes` (paleta Telegram + caza de bugs) y pase móvil `390×844`
- **Caza de bugs gráficos (`docs/evidencia/116-antes-*` a `120-antes-*` → `121-despues-*` a `125-despues-*`):**
  1. *Burbujas propias casi negras (`#0b182b`) y meta superior amontonada:* sustituida la paleta oscura solo en `/mensajes` por paleta clara estilo Telegram (`#eef3f8` fondo de mensajes, `#d6e9f8` burbuja propia con texto `#1e293b`, `#ffffff` burbuja ajena con borde `#dce4ee`, remitente arriba en `#2481cc`).
  2. *Hora apretada o envuelta en la esquina superior derecha:* movida la hora únicamente en línea al final de la última línea del mensaje (`.chat-bubble-time-spacer` + `.chat-bubble-time`) en gris pequeño sin solapar el borde ni el texto.
  3. *Lista de conversaciones sin hora y separación diaria:* añadida hora/fecha corta en cada hilo (`.chat-thread-time`), badge de no leídos en bronce (`.nav-unread-badge`), separadores de fecha (`Hoy` / fecha corta ej. `29 nov de 2026`), botón **Reintentar** ante fallos de carga en hilos y mensajes, auto-scroll fiable al contenedor `.chat-messages-scroll`, compositor fijo abajo blanco redondeado y botón circular de envío `44×44` en `#2481cc`.
  4. *Placeholder recortado y conversación móvil `390px`:* acortado el placeholder a `"Escribir mensaje..."` con auto-ajuste de altura y ocultamiento del encabezado de página en vista de conversación móvil (`.chat-page-wrap.is-mobile-conversation`), manteniendo visible el botón `← Hilos` (`min-height: 44px`).
  5. *Píldoras de etapa en `/pipeline` a `390px`:* corregido `.mobile-stage-pill` de `min-height: 40px` a `min-height: 44px` en `src/app/globals.css`.
- **Pase móvil completo (`390×844`, Playwright, `docs/evidencia/126`–`134`):** probadas con interacción real las 7 pantallas (editor de viajeros añadiendo viajero, selector moneda USD + tasa `62.50`, sección de proyección con scroll, chat lista + envío + recarga con persistencia, hoja imprimible `COT-2026-0001`, túnel Kanban con etiquetas nuevas, detalle DOP y USD). **Resultado:** `overflowPx: 0`, `tableOverflows: []`, `smallButtons: []` (ningún botón `< 42px`) y `0` errores HTTP/consola en el 100% de las capturas.

### 4. Números de control y regresión funcional local (post-cambio de chat)
- **Números de control verificados:**
  - *Proyección base demo (1 mes con facturación):* promedio mensual `RD$131,570.00`/mes, proyección 6 meses `RD$789,420.00`. Con la cartera demo base (`RD$1,437,000 × 2/3`), valor esperado `RD$958,000.00` y combinada `RD$1,089,570.00` (con el cliente `yerusa travel` de `RD$30,000` activo en local, la cartera sube a `RD$1,467,000` → esperado `RD$978,000.00`, combinada `RD$1,109,570.00`).
  - *Cotización DOP de control (regresión UI):* `3 adultos × RD$45,000 + 2 niños × RD$32,000 = RD$199,000.00` subtotal verificada con 5 viajeros.
  - *Cotización USD de control (regresión UI):* `US$1,000.00` @ `62.50` → equivalente `RD$62,500.00`.
  - *Cotización `COT-2026-0001`:* `RD$78,470.00` (2 adultos × `19,500` + 2 niños × `9,750` + traslados `8,000`, más ITBIS en partidas gravadas).
- **Regresión funcional local (Playwright contra `http://localhost:3000`, `0` errores HTTP/consola):** login admin (Carlos La Hoz) y vendedor (Mateo Almonte), creación y limpieza posterior de cliente `TEST-REG`, cotizaciones DOP/USD con viajeros y tasa, números de proyección, envío/lectura/persistencia tras recarga en `/mensajes`, túnel con etiquetas nuevas (cero `Sospechoso`) y hoja imprimible.
- **Compilación y servidor local (sin redesplegar a Vercel):** `npm run build` exitoso, servidor corriendo en `http://localhost:3000` (`GET /login → 200`), base local limpia conservando `yerusa travel` (`cmx3s0vu40007f2c8kq5t9zm9`) y los datos demo sin ejecutar `db:seed`.

---

## Auditoría y blindaje de privacidad de vendedores (30-nov-2026)

### 1. Prueba completa como vendedor real (Mateo Almonte · `vendedor@yerusatravelers.do`)
Recorrido en Playwright (escritorio `1280×800` y móvil `390×844`, `0` errores de consola, `overflowPx: 0`, evidencia `docs/evidencia/137-*` a `162-*`):
- **Resumen (`/`):** PASA — muestra solo su cartera personal (`5` clientes), sin pestaña `Equipo`, sin ranking, sin comparativas y sin datos de Carlos ni de otros vendedores.
- **Túnel (`/pipeline`):** PASA — muestra solo sus `5` clientes; sin desplegable de "Vendedor"; cero rastro de `Inversiones Cibao Norte SRL (DEMO)` ni `yerusa travel`.
- **Clientes (`/clientes` y `/clientes/[id]`):** PASA — lista y dossier muestran solo su cartera; sin filtro de vendedor.
- **Cotizaciones (`/cotizaciones` y `/cotizaciones/[id]`):** PASA — solo `COT-2026-0001`..`0003` (sin `COT-2026-0004`); sin filtro de vendedor.
- **Facturas (`/facturacion`, `/facturacion/[id]`, `/facturacion/nueva`):** PASA — solo sus comprobantes (`FAC-2026-0001`, `FAC-2026-0002`) y sus clientes/cotizaciones aceptadas; sin filtro de vendedor.
- **Reportes (`/reportes` y `/api/reports/export`):** PASA — solo su cartera; export CSV con `scope=equipo` o `userId` ajeno responde `403`.
- **Mensajes (`/mensajes`):** PASA — muestra `"Equipo (grupal)"` y chat directo con Carlos La Hoz (por diseño); sin datos de proyectos ajenos; intento de acceso a hilo directo de otro vendedor responde `403`.
- **Usuarios (`/usuarios`):** PASA — oculto en barra lateral y redirección automática a `/`; `GET /api/users` → `403`.
- **Configuración (`/configuracion`), Secuencias (`/facturacion/secuencias` + `/api/sequences`) y Actividad (`/actividad` + `/api/activity` + resumen):** detectadas 3 fugas en servidor al simular factura de Carlos, segundo vendedor temporal y cliente reasignado, corregidas y verificadas antes/después (ver §3).

### 2. Prueba decisiva de acceso directo por URL/ID y API
Con registros propios de Carlos (`Inversiones Cibao Norte SRL`, `COT-2026-0004` y factura temporal `FAC-2026-9901`) y de un segundo vendedor temporal (`Laura Méndez`, limpiado al finalizar):
- **URLs directas como Mateo:** `/clientes/[ajeno]`, `/cotizaciones/[ajeno]`, `/facturacion/[ajeno]` → HTTP **`404`** (`notFound()`, cero datos); `/usuarios` → redirección a `/` (`200`); `/facturacion/nueva?clientId=[ajeno]&quoteId=[ajeno]` → `200` sin cargar el registro ajeno.
- **APIs directas como Mateo:** `GET/PATCH/DELETE /api/clients/[ajeno]`, `POST /api/clients/[ajeno]/stage|followups|documents`, `GET/PATCH/DELETE /api/quotes/[ajeno]`, `POST /api/quotes/[ajeno]/convert`, `GET/PATCH /api/invoices/[ajeno]`, `GET /api/invoices/[ajeno]/xml`, `GET/POST /api/invoices/[ajeno]/credit-note`, `GET /api/reports/export?scope=equipo`, `GET /api/reports/export?userId=[ajeno]`, `GET /api/users`, `GET /api/settings`, `GET/POST /api/chat/threads/[ajeno]/messages` → todas HTTP **`403`**.
- **Parámetros manipulados:** `?vendorId=[carlos]`, `?q=Cibao`, `?q=yerusa`, `?q=COT-2026-0004` y `POST /api/clients` con `assignedToId` ajeno → filtrados/ignorados en servidor (solo devuelve/asigna al propio Mateo).

### 3. Fugas encontradas y corregidas en el servidor (antes → después)
1. **Conteo global de facturas en `/configuracion` (`src/app/configuracion/page.tsx`):**
   - *Antes (`163-antes-configuracion-fuga.png`):* `prisma.invoice.count()` devolvía el conteo global (`4` comprobantes, `3` electrónicos) incluyendo facturas de Carlos y otro vendedor.
   - *Después (`169-despues-configuracion-privacidad.png`):* filtrado por `{ client: clientOwnerScope(user) }` y etiqueta `"Mis comprobantes emitidos (DEMO)"` para vendedores → muestra exactamente `2` (`1` electrónico).
2. **Conteo global de uso en Secuencias NCF (`src/app/facturacion/secuencias/page.tsx`, `src/app/api/sequences/route.ts`, `sequenceUsageCountSelect` en `src/lib/auth.ts`):**
   - *Antes (`164-antes-secuencias-fuga.png`):* `_count` incluía comprobantes emitidos por todos los vendedores (`E32` reportaba `3` en `GET /api/sequences`).
   - *Después (`170-despues-secuencias-privacidad.png`):* `_count` filtrado por `{ client: clientOwnerScope(user) }` en facturas y `{ invoice: { client: clientOwnerScope(user) } }` en notas de crédito → `E32` reporta solo `1` (propio de Mateo).
3. **Clientes reasignados visibles en Actividad (`src/app/actividad/page.tsx`, `src/app/api/activity/route.ts`, `src/lib/dashboard.ts`, `activityOwnerScope` en `src/lib/auth.ts`):**
   - *Antes (`165-antes-actividad-fuga.png`):* filtrar solo por `actorId: user.id` dejaba visible en `/actividad`, `GET /api/activity` y `GET /api/dashboard` el nombre y enlace de un cliente que fue reasignado a otro vendedor (`TEST-REASSIGN`).
   - *Después (`171-despues-actividad-privacidad.png`):* `activityOwnerScope` exige `actorId: user.id` y `OR: [{ clientId: null }, { client: { assignedToId: user.id } }]` → `0` fugas tras reasignación.

### 4. Control como Administrador (Carlos La Hoz · `admin@yerusatravelers.do`)
- Verificado en Playwright y API (`docs/evidencia/172-control-carlos-*.png` a `178-control-carlos-*.png`, `0` errores de consola): Carlos mantiene acceso total (`200`) a los `7` clientes (incluyendo `yerusa travel` `cmx3s0vu40007f2c8kq5t9zm9` y los `5` de Mateo), las `4` cotizaciones (`COT-2026-0001`..`0004`), las `2` facturas, el túnel completo, el resumen con pestaña `Equipo` + ranking + proyección, los reportes (incluido export CSV del equipo) y toda la bitácora de actividad.

### 5. Chat y requisito del selector de cotizaciones (`docs/brief-chat-adjuntos.md`)
- El chat `"Equipo (grupal)"` muestra a los miembros del equipo por diseño y no expone datos de clientes, cotizaciones ni facturas.
- Verificado en `prisma/schema.prisma` que el modelo `Quote` cuenta con `createdById` y relación obligatoria `client` (`client.assignedToId`), por lo que en la implementación de adjuntos el selector deberá consultar `{ client: clientOwnerScope(user) }` y la ruta de envío validar con `findAuthorizedQuote(quoteId, user)` (retornando `403` ante cualquier cotización ajena).

### 6. Compilación y estado final local
- `npm run build` compiló sin errores; servidor local reiniciado en `http://localhost:3000` respondiendo `GET /login → 200`.
- Base de datos local limpia tras las pruebas (`2` usuarios, `7` clientes conservando `yerusa travel` `cmx3s0vu40007f2c8kq5t9zm9`, `4` cotizaciones, `2` facturas, `13` actividades, `2` hilos, `2` mensajes, sin ejecutar `db:seed` ni redesplegar a Vercel).

---

## Fase 1 — Adjuntos del chat: fotos y cotizaciones compartidas (30-nov-2026)

### 1. Qué se implementó (archivos y líneas clave)
- **Esquema Prisma (`prisma/schema.prisma:139,330-347`):**
  - Se amplió `ChatMessage` con `messageType` (`"TEXTO" | "FOTO" | "COTIZACION"`, default `"TEXTO"`), `body` (`@default("")`), `imageData` (`String?`), `imageName` (`String?`), `imageSize` (`Int?`), `quoteId` (`String?`, relación opcional `onDelete: SetNull` hacia `Quote.chatMessages`) e índice `@@index([quoteId])`.
  - **Migración segura local vs. producción:** `prisma/schema.prisma` se mantuvo en `provider = "postgresql"` (para Neon/Vercel, sin tocar Neon ni redesplegar). Para sincronizar `prisma/dev.db` y regenerar el cliente local SQLite en `node_modules/.prisma/client`, se generó un esquema temporal `prisma/schema.local.prisma` con `provider = "sqlite"`, se ejecutó `prisma db push --schema=prisma/schema.local.prisma` y `prisma generate --schema=prisma/schema.local.prisma` usando los binarios locales de `node_modules/@prisma/engines`, y se eliminó el archivo temporal inmediatamente después.
- **Lógica y validación (`src/lib/chat.ts:7-225,418-505`):**
  - Tipos `ChatMessageType`, `ChatQuoteCard`, límite `MAX_CHAT_PHOTO_BYTES = 5 * 1024 * 1024` (5 MB), whitelist MIME (`image/jpeg`, `image/png`, `image/webp`, `image/gif`), validación de firma binaria (*magic bytes*) en `validateAndEncodeChatPhoto` / `validateChatPhotoDataUrl` y formateador `formatChatMessageItem`.
  - `listAuthorizedThreadsForUser` solo consulta `quoteNumber` para el resumen del último mensaje (sin cargar `imageData` en la lista de hilos).
- **Rutas API:**
  - `src/app/api/chat/quotes/route.ts:1-65`: nuevo endpoint `GET /api/chat/quotes?q=...` autenticado con `requireChatApiAuth()` y filtrado con `{ client: clientOwnerScope(user) }` (vendedores solo ven cotizaciones de su cartera; `ADMIN` ve todas).
  - `src/app/api/chat/threads/[id]/messages/route.ts:15-248`: `GET` incluye el resumen de la cotización vinculada; `POST` acepta `multipart/form-data` (foto + comentario opcional) y `application/json` (texto, cotización o foto base64), valida tamaño `<= 5 MB` e imagen válida en servidor (`400` si excede o es inválida) y valida propiedad de cotización con `findAuthorizedQuote(rawQuoteId, user)` (retorna `403` si un vendedor intenta compartir una cotización ajena). Emite evento en tiempo real por `/api/chat/stream`.
- **Interfaz `/mensajes` (`src/components/ChatWorkspace.tsx`, `src/app/globals.css:3409-3806,4571-4590`):**
  - Barra de escritura Telegram con botón **Adjuntar foto** (menú con galería `accept="image/*"` y cámara móvil `accept="image/*" capture="environment"`), botón **Compartir cotización**, vista previa antes de enviar con botón **Quitar**, burbuja con imagen clicable que abre visor ampliado (*lightbox* modal), tarjeta de cotización (número, cliente, total + moneda, estado y botón **Abrir cotización** hacia `/cotizaciones/[id]`) y pre-llenado editable `"Carlos, ayúdame con esta cotización"`.

### 2. Decisión de almacenamiento de fotos y justificación
- **Decisión:** Almacenamiento en base de datos como *data URL* base64 (`ChatMessage.imageData` tipo `TEXT` en SQLite/PostgreSQL) con límite estricto de **5 MB** validado en cliente y en servidor.
- **Justificación:** No existe Vercel Blob provisionado en el proyecto (`package.json` sin `@vercel/blob`, `.env` sin `BLOB_READ_WRITE_TOKEN`) y las reglas de esta fase prohíben modificar variables o redesplegar en Vercel. Guardar la imagen en base64 en `ChatMessage.imageData` funciona de forma idéntica en local (`prisma/dev.db`) y en staging (Vercel + Neon Postgres) sin pasos manuales de panel ni servicios externos, y mantiene la persistencia permanente junto a los mensajes.

### 3. Permisos y alcance honesto en tiempo real
- **Permisos:** Tanto el selector `GET /api/chat/quotes` (`clientOwnerScope`) como el envío `POST /api/chat/threads/[id]/messages` (`findAuthorizedQuote`) restringen al vendedor a sus propias cotizaciones asignadas y devuelven `403` ante cualquier cotización de otro vendedor o de Carlos (`ADMIN`). Usuarios inactivos reciben `403` por `requireChatApiAuth()`.
- **Alcance honesto (sin co-edición simultánea):** Los mensajes con foto o tarjeta de cotización llegan en vivo al canal mediante SSE (`/api/chat/stream` + respaldo polling 6 s); Carlos abre la cotización desde la tarjeta, la edita y el vendedor ve los cambios al abrirla. **No hay co-edición simultánea con cursores en vivo** en esta fase.

### 4. Verificación local (`http://localhost:3000`, Playwright, `0` errores HTTP/consola)
- **Compilación y servidor:** `tsc --noEmit` y `npm run build` compilaron sin errores (29 rutas). Servidor local reiniciado en puerto `3000` (PID `26466`, `GET /login → 200`).
- **Seguridad y límites verificados con sesión de Mateo (`VENDEDOR`):**
  - Archivo `> 5 MB` rechazado en cliente (`La foto "yerusa-chat-oversized.png" (5.00 MB) supera el límite máximo de 5 MB.`) y en servidor (`400`, `La foto supera el límite máximo de 5 MB.`).
  - `GET /api/chat/quotes` devolvió únicamente `COT-2026-0001..0003` (sin `COT-2026-0004` de Carlos).
  - `POST /api/chat/threads/[id]/messages` con `quoteId` de `COT-2026-0004` (`cmx3rpwgd001kvikn2kwxkhuc`) devolvió **`403`** (`"No tiene autorización para acceder a esta cotización."`).
- **Flujo UI, persistencia y evidencia (`docs/evidencia/179-*.png` a `188-*.png` + `.txt`):**
  - Escritorio `1280×800` (Mateo): compositor con adjuntos (`179`), vista previa de foto (`180`), visor ampliado (`181`), selector buscable (`182`), burbujas con foto y tarjeta `COT-2026-0001` con texto pre-llenado (`183`), recarga confirmando persistencia de foto + tarjeta y apertura correcta de `/cotizaciones/cmx3rpwax000zvikn1nwnt2gg` (`184`).
  - Móvil `390×844` (Carlos `ADMIN` viendo los mensajes de Mateo): burbujas con foto y tarjeta (`185`), visor ampliado (`186`), selector en sheet (`187`) y vista previa con cámara/galería (`188`). Todas las capturas con `overflowPx: 0` y `Botones < 42px en movil: []` (`0` errores de consola, página y HTTP).
- **Limpieza:** Eliminados los 2 mensajes de prueba y archivos temporales en `/tmp`; base local conservada en estado limpio (`2` usuarios, `7` clientes incluyendo `yerusa travel` `cmx3s0vu40007f2c8kq5t9zm9`, `4` cotizaciones, `2` facturas, `2` hilos, `2` mensajes) sin ejecutar `db:seed` ni tocar Neon/Vercel.

---

## Fase 2 — Auditoría completa de la web (30-nov-2026)

### 1. Inventario de hallazgos (recorrido pantalla por pantalla: 1280×800, 1366×768 y 390×844)

Evidencia previa al cambio: `docs/evidencia/189-inv-*.png` a `235-inv-*.png` (+ `.txt`).

| # | Hallazgo | Categoría | Severidad | Pantalla | Estado |
|---|---|---|---|---|---|
| 1 | Tabla de Partidas aplastada en columna estrecha de `/facturacion/nueva` (`Descripción` cortada a `"Descrip"`, `Horario` a `"H"`, select de ITBIS solo flecha) | Bugs gráficos | Alta | Nueva factura (`205`) | Corregido |
| 2 | Orden incoherente en Túnel/Embudo: `Descartado` aparecía como 2da columna/etapa antes de `En negociación` | Poco intuitivo | Alta | Dashboard (`191`), Túnel (`193`, `220`) | Corregido |
| 3 | Botones `Quitar` de `47×21px` (`< 42px` táctil) en móvil `390px` | Bugs gráficos | Alta | Dossier cliente (`222`) | Corregido |
| 4 | Desbordamiento interno (`sw > cw`) en tablas de escritorio `1280px` (`Cotizaciones vinculadas` diff 20px; `Notas de crédito vinculadas` diff 86px) | Bugs gráficos | Alta | Dossier cliente (`197`), Factura detalle (`206`) | Corregido |
| 5 | `window.prompt()` nativo para anular factura y `alert()` nativo al fallar borrado de secuencia | Poco intuitivo / Muy IA-sin pulir | Alta | Factura detalle (`206`), Secuencias (`207`) | Corregido |
| 6 | RNC real `133-06837-2` etiquetado erróneamente como `"RNC ficticio"` / `"(Prueba)"` y mostrado sin guiones en facturas y reportes | Muy IA / simulado | Alta | Nueva factura (`205`), Factura detalle (`206`), Reportes (`211`) | Corregido |
| 7 | Restos de nombres viejos de etapas (`Sosp.`, `Dentro`, `Contrato`, `Perdido`, `en contrato enviado`, `Conv. a Dentro`) | Poco intuitivo | Media | Dashboard (`191`), Dossier (`197`), Modales (`196`, `222`) | Corregido |
| 8 | Nombres de empresas partidos a mitad de palabra en tarjetas Kanban (`Inversion` / `es`) por `overflow-wrap: anywhere` | Bugs gráficos | Media | Túnel Kanban (`193`) | Corregido |
| 9 | Jerga técnica o de plantilla IA (`§11`, `§3.6`, `"Cálculo honesto"`, `"¿Qué necesita resolver el cliente?"`, `"módulo 11"`, `"Luhn"`, `"desde la base de datos"`, teléfono `555`) | Muy IA / Poco intuitivo | Media | Configuración (`208`), Nueva factura (`205`), Proyección (`192`), Dashboard (`191`), Dossier (`197`), Modal cliente (`196`) | Corregido |
| 10 | Selector de cliente en modal de cotización trunca el nombre repitiendo contacto en personas; mensaje prellenado en chat siempre pedía ayuda a `"Carlos"` aunque enviara el propio Admin | Poco intuitivo / Bugs gráficos | Media | Modal cotización (`199`), Mensajes (`212`) | Corregido |
| 11 | Estados internos en mayúsculas crudas (`EMITIDA_LOCAL`, `BORRADOR`, `ENVIADA`, `ACEPTADA`) en tablas secundarias y banners | Poco intuitivo | Baja | Dossier (`197`), Reportes (`211`), Dashboard (`191`), Detalle cotización (`200`) | Corregido |
| 12 | Pista transitoria `"ya fue emitida en Excel"` en configuración de numeración de órdenes | Muy IA / simulado | Baja | Configuración (`208`) | Corregido |
| 13 | Marcas `"BORRADOR SIMULADO DEMO — NO VÁLIDO ANTE LA DGII"`, `"QR DEMO"`, estados simulados de e-CF, badge `"DEMO · Cifras con datos de prueba"` y caja de credenciales DEMO en `/login` | Muy IA / simulado | Alta / Media | Facturación, XML, Login (`189`), Proyección (`192`) | **Pendiente de decisión del usuario** (Límite de honestidad) |

### 2. Correcciones aplicadas (archivos y líneas clave)

- **Layout de partidas y descripción amplia:**
  - `src/components/NewInvoiceForm.tsx:318-671`: se reorganizó el formulario en 2 columnas arriba (`1. Cliente u origen comercial` + `2. Serie y tipo NCF`) y la tarjeta `3. Partidas e ITBIS por línea` a ancho completo debajo con su barra de aviso y botones al pie. Se corrigió el aviso de RNC real (`133-06837-2`) y se eliminó la referencia `§3.6` (`617`→`542`).
  - `src/components/QuoteItemsEditor.tsx:170-238,412-475`: `Descripción del servicio *` ocupa todo el ancho en la fila superior de su celda; `Artículo`, `Fecha` y `Horario` pasan a la fila secundaria y solo se muestran cuando `allowCategoryPricing` está activo (en cotizaciones).
- **Orden lógico del embudo y Kanban:**
  - `src/lib/constants.ts:39-45`: `PIPELINE_STAGES` reordenado a `["SOSPECHOSO", "DENTRO", "CONTRATO_ENVIADO", "CERRADO", "PERDIDO"]` para que `Descartado` sea la última etapa/columna.
- **Tablas sin scroll interno y botones táctiles móvil `>= 44px`:**
  - `src/app/globals.css:1705-1719,3948-3960`: `.kanban-card-top` con `flex-wrap: wrap`, `.kanban-card-name` con `overflow-wrap: break-word; word-break: normal;` y `.btn-link-muted` en móvil con `min-height: 44px; min-width: 44px`.
  - `src/components/ClientDossier.tsx:17-19,799-975`: tablas de cotizaciones y facturas convertidas a `data-table-compact` con columnas consolidadas y etiquetas humanas (`INVOICE_STATUS_LABELS`).
  - `src/components/InvoiceDetailView.tsx:120-260,552-555,826-880,1185-1260`: RNC emisor formateado con `formatRnc` sin `(Prueba)`; tabla de notas de crédito compactada a 6 columnas (`tableOverflows: []`); modal propio `Anular {ncf}` reemplazando `window.prompt()`.
  - `src/components/SequencesManager.tsx:64,217-285`: error inline reemplazando `alert()`.
- **Redacción comercial real y consistencia de etapas/estados:**
  - `src/components/DashboardView.tsx:11-23,70,169-179,456-504,713-795`: reemplazo de `Sosp.`, `Dentro`, `Contrato`, `Cerrado`, `Conv. Dentro`, `en contrato enviado`, `desde la base de datos`, y uso de `QUOTE_STATUS_LABELS`.
  - `src/components/ClientFormModal.tsx:135,304-338,427-460`, `src/components/LossReasonModal.tsx:46,105`, `src/app/api/clients/route.ts:121`, `src/app/api/clients/[id]/stage/route.ts:50`: unificado `"Descartado"` / `"motivo de descarte"`, quitada jerga `(módulo 11)` / `(Luhn)` y texto soporte `"resolver"`, y actualizado placeholder de teléfono/correo.
  - `src/app/configuracion/page.tsx:131` (eliminado `· §11`), `src/components/ProjectionSection.tsx:35` (eliminado `"Cálculo honesto"`), `src/components/QuoteOrderSettingsCard.tsx:134` (eliminado `"en Excel"`), `src/components/QuoteFormModal.tsx:307-312` (contacto solo en empresas), `src/components/QuoteDetailView.tsx:22,638-643,1433-1452` (`INVOICE_STATUS_LABELS` y textos humanos), `src/components/ReportsView.tsx:5-18,238,431-605` (`rncFormatted` y labels humanos), `src/components/ChatWorkspace.tsx:472-479` (mensaje por defecto diferenciado para `ADMIN` vs. `VENDEDOR`).

### 3. Decisiones pendientes del usuario (Límite de honestidad — NO modificado)
1. **Envío fiscal real ante la DGII (`InvoiceDetailView.tsx`, `InvoicesList.tsx`, `NewInvoiceForm.tsx`, `src/lib/invoices.ts`, `src/app/configuracion/page.tsx`):** mantener `"BORRADOR SIMULADO DEMO — NO VÁLIDO ANTE LA DGII"`, `"QR DEMO"` y avisos de simulación hasta completar certificado `.p12`, clave OFV, certificación e-CF y secuencias reales autorizadas.
2. **Bloque de credenciales DEMO en `/login` (`src/app/login/page.tsx:115-135`):** visible para demostración; decidir si ocultarlo antes de abrir acceso a usuarios finales en producción.
3. **Marcadores `(DEMO)` en clientes de ejemplo y en `ProjectionSection.tsx`:** mantenerlos mientras coexistan registros ficticios con clientes reales.

### 4. Re-verificación y estado final local
- **Compilación y servidor local:** `npx tsc --noEmit` y `npm run build` compilaron sin errores (29 rutas). Servidor local reiniciado en `http://localhost:3000` (`GET /login → 200`).
- **Regresión funcional y re-capturas Playwright (`docs/evidencia/236-despues-*.png` a `253-despues-*.png` + `.txt`):**
  - `overflowPx: 0`, `tableOverflows: []`, `smallButtons: []` (ningún botón `< 42px` en móvil `390×844`) y `0` errores de consola, página y HTTP en todas las vistas auditadas (`1280×800`, `1366×768` y `390×844`).
  - Flujo completo probado: alta de cliente `TEST-AUD-2026` por UI, transiciones en Kanban incluyendo modal `Descartado`, creación de cotización `USD` con viajeros y tasa `62.50` (`US$600.00` + ITBIS `18%` = `US$708.00`), verificación de hoja imprimible (`FIN DE LOS SERVICIOS` en negrita sin asteriscos), envío de mensaje en `/mensajes` con persistencia tras recarga, y limpieza total posterior de los datos de prueba.
- **Estado de la base local (`prisma/dev.db`):** intacta (`2` usuarios, `7` clientes incluyendo `yerusa travel` id `cmx3s0vu40007f2c8kq5t9zm9`, `4` cotizaciones, `2` facturas, `2` hilos, `2` mensajes, `13` actividades, `quote_order_next_number = 8116`), sin ejecutar `db:seed`, sin tocar Neon ni redesplegar en Vercel.

---

## Fase 3 — Chat sin envío de fotos (cotizaciones sí) (01-dic-2026 ~01:45)

### 0. Motivo
Las fotos del chat se guardan en base64 en la base de datos y son lo único que puede llenar el almacenamiento (límite 5 GB en Railway Hobby); el texto no pesa nada. Decisión del usuario: desactivar el envío de fotos nuevas, mantener las cotizaciones compartidas y el texto. Las fotos ya enviadas (si las hay) se siguen viendo en solo lectura.

### 1. Cambios de código
- **`src/components/ChatWorkspace.tsx`:** eliminado el botón "Adjuntar foto" y su menú (galería/cámara), los inputs ocultos de archivo, la vista previa de foto antes de enviar, `handlePhotoSelected`, `clearPendingPhoto`, `PendingPhoto`, `MAX_PHOTO_BYTES` y todo el estado relacionado. Se mantiene: botón "Compartir cotización", selector, vista previa de cotización, tarjeta con "Abrir cotización", texto pre-llenado "Carlos, ayúdame con esta cotización", render de mensajes FOTO antiguos (burbuja + lightbox) y resumen "📷 Foto" en la lista de hilos.
- **`src/app/api/chat/threads/[id]/messages/route.ts`:** cualquier envío con foto (campo multipart `photo`/`file` o `imageData` en JSON) se rechaza con **400** "El envío de fotos está desactivado en el chat." Texto y cotizaciones siguen igual, con los mismos permisos (403 si la cotización es de otro vendedor). Se eliminaron las variables `photoDataUrl/photoName/photoSize`, la rama `messageType = "FOTO"` y el chequeo foto+cotización; el `create` pone `imageData/imageName/imageSize: null`.
- **`README.md`:** chat descrito sin fotos; nota de que el envío está desactivado en servidor (400) para no llenar la base de datos; fotos antiguas en solo lectura. Línea del árbol `chat.ts` actualizada.
- **No tocado:** marcado "BORRADOR SIMULADO DEMO — NO VÁLIDO ANTE LA DGII" y marcas de simulación fiscal; despliegue en vivo ni base Neon; no se redesplegó nada.

### 2. Verificación local (http://localhost:3000, sesión Mateo VENDEDOR)
- `npx tsc --noEmit`: limpio, exit 0. `npm run build`: exit 0, 29 rutas.
- API: POST foto multipart → **400** "El envío de fotos está desactivado en el chat."; POST JSON `imageData` → **400** mismo mensaje; POST texto → **201** TEXTO; compartir cotización propia COT-2026-0001 → **201** COTIZACION con tarjeta (COT-2026-0001, RD$78,470.00 DOP); compartir cotización ajena COT-2026-0004 → **403**. SSE `/api/chat/stream` → 200 `event: connected`.
- Playwright (desktop 1280×800 y móvil 390×844, `docs/evidencia/254-258`): compositor sin botón "Adjuntar foto" (0) ni inputs de foto (0), con botón "Compartir cotización" (1); selector, vista previa y tarjeta verificados por UI; `overflowPx: 0`; botones del compositor móvil todos ≥42px; 0 errores de consola y 0 errores de página (los `requestfailed` registrados son prefetches RSC abortados y el cierre del SSE al terminar, verificados: el stream responde 200). Capturas 254–258 + resumen `254-258-chat-sin-foto-resumen.txt`. Estado "antes": evidencia 179–188 (fase 1, con botón de foto).
- Limpieza: eliminados los 3 mensajes de prueba creados (2 por API + 1 por UI). Base local intacta: 2 usuarios, 7 clientes, 4 cotizaciones, 2 facturas, 2 mensajes.

### 3. Guía de usuario v3
- Sección 9 Mensajes actualizada en `guia-usuario-crm-yerusa-v3.html` (copia de la v2): "Las fotos no se pueden enviar por el chat" + flujo del botón Compartir cotización. La v2 queda intacta (v2.html restaurado, v2.pdf sin tocar, 139.578 bytes).
- PDF v3 renderizado con Chromium de Playwright (A4, pie numerado): 16 páginas, 140.866 bytes. Verificado: RNC 1×, "BORRADOR SIMULADO" 1×, contraseñas 0×; "foto" aparece 1 sola vez en todo el PDF, en la frase nueva que dice que no se pueden enviar; índice sin cambios (s9→12, resto igual); revisión visual de portada y pág. 12 (Mensajes) limpia, sin desbordes.

### 4. Despliegue a staging (agente principal, 30-nov ~20:56)
- CLI de Vercel reinstalado (68.0.0; la VM lo había borrado). Deploy --prod: crm-yerusa-staging-d6f6gdtmf, alias https://crm-yerusa-staging.vercel.app, listo en 56 s. Sin cambios de esquema (no hizo falta db push).
- Verificación en vivo: admin 200; clientes 13, "yerusa travel" exactamente 1; threads 200 con campo messageType; Mateo 200, 5 clientes, 403 en cliente de Carlos; POST foto como Mateo → **400 "El envío de fotos está desactivado en el chat."**; compartir cotización ajena como Mateo → **403**; detalle de factura con "BORRADOR SIMULADO" 1×; JS servido de /mensajes: "Adjuntar" 0×, "Compartir cotización" 3×, "Carlos, ayúdame con esta cotización" 1×, "Abrir cotización" 1× (cadenas con escapes \xf3/\xfa en el bundle); login sin contraseñas demo (Admin123 0×).
- El envío de cotización propia se verificó en local (201 + tarjeta en UI, escritorio y móvil); en vivo no se envió ninguna para no ensuciar el chat del equipo. La ruta es la misma del deploy anterior, ya verificada.
- Guía v3 entregada a Jaime: guia-usuario-crm-yerusa-v3.pdf (16 págs., A4, 140.866 bytes).
