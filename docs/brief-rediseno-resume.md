# BRIEF RESUME — Rediseño premium CRM Yerusa Traveler's (30-nov-2026, continuación)

## Contexto: corrida anterior interrumpida
La primera corrida de AGY con el brief de rediseño (`docs/brief-rediseno-premium.md`)
fue interrumpida por un reinicio del runtime (SIGTERM) tras ~20 minutos. El
log en /tmp se perdió con el reinicio. NO empieces de cero: retoma desde el
estado que dejó.

## Lo que YA está hecho (no lo rehagas salvo que falle la verificación)
- Rediseño institucional implementado en: `src/app/globals.css`,
  `src/app/layout.tsx` (favicon `icons` → `/brand/logo.webp`),
  `src/components/AppShell.tsx`, `DashboardView.tsx`, `PipelineBoard.tsx`,
  `ClientsDirectory.tsx`, `ClientDossier.tsx`, `QuotesList.tsx`,
  `InvoiceDetailView.tsx`, `SequencesManager.tsx`, `ReportsView.tsx`,
  `src/app/login/page.tsx`, `src/app/clientes/page.tsx`.
- Build de producción limpia existe (`.next/BUILD_ID`).
- Suite de regresión funcional con Playwright corrió: un solo 404
  (`/favicon.ico`), corregido con el icono en `layout.tsx`.
- Capturas REALES ya guardadas en `docs/evidencia/` (serie 20–42, 42 archivos
  nuevos): login, panel admin y vendedor, túnel, clientes, ficha, cotizaciones,
  facturación, secuencias, usuarios, reportes, actividad, configuración,
  estados con scroll (ej. `22-dashboard-admin-scroll.png`) y móvil 390px
  (`36-movil-login`, `37-movil-dashboard`, `38-movil-menu`,
  `39-movil-pipeline`, `40-movil-actividad`).
- La semilla YA está corregida: `prisma/seed.ts` crea al administrador como
  "Carlos La Hoz (Dirección)". NO cambies ese nombre.
- `src/lib/constants.ts` YA marca los datos demo (RNC 101000001, dirección,
  teléfono 555, correo reservas@) como marcadores pendientes del dato real.
- Existe `docs/datos-reales-vs-demo.md` (inventario real vs. demo + re-seed
  limpio). No lo borres; referéncialo en RUNLOG/DELIVERY.

## Lo que FALTA (tu trabajo, en orden)
1. REVISIÓN VISUAL de las capturas 20–42 contra el estándar JPMorgan y la
   lista de bugs. Abre cada imagen y mírala: si una pantalla no se siente
   como un producto de JPMorgan, o tiene un bug, se corrige y se vuelve a
   capturar. No declares "premium" lo que no lo es.
2. PASE MÓVIL COMPLETO (requisito nuevo, no estaba en el brief original):
   en el teléfono tiene que ser tan útil y tan profesional como en
   escritorio. Navegación móvil real: la barra lateral se convierte en
   navegación inferior o menú desplegable usable con el pulgar; nada de
   menús cortados ni enlaces inalcanzables. Tablas y listas se convierten en
   tarjetas legibles en móvil, sin scroll horizontal forzado ni texto cortado
   por los bordes. El Kanban tiene que usarse en móvil (desplazamiento por
   columnas o vista de lista), con tarjetas táctiles y el cambio de etapa
   accesible sin arrastrar con precisión de ratón (selector de etapa visible
   en la tarjeta). Formularios y modales a ancho completo, botones con
   tamaño táctil real (mínimo 44px), KPIs apilados y legibles. Capturas
   reales a 390px de CADA pantalla (login, panel, túnel, clientes, ficha,
   cotizaciones, facturación, usuarios, reportes) con scroll. Si una
   pantalla en móvil no es útil, se rehace. El estándar JPMorgan aplica
   también en móvil.
3. CORREGIR LOS BUGS CONOCIDOS y verificarlos con captura: (a) sidebar
   FIJO y siempre visible al hacer scroll hasta abajo (marca + navegación +
   pie completos); (b) CERO overflow horizontal a 1280px y 1366px: nada
   cortado por la derecha (barra superior con "RNC DEMO..." y botón
   "Cerrar sesión" completos y visibles) ni por la izquierda (tarjetas de
   KPI completas); (c) lista de actividad sin texto cortado en el borde.
4. REBUILD + REINICIO local: `npm run build` y arrancar en puerto 3000
   (`PORT=3000 nohup npm run start > /tmp/crm-start.log 2>&1 &`). Verificar
   `GET /login` → 200 con el nuevo diseño.
5. REGRESIÓN FUNCIONAL final sobre la app LOCAL (la de Vercel tiene la BD
   en solo lectura): login admin y vendedor, mover un cliente por el túnel,
   crear un cliente, crear una cotización con ITBIS exacto, emitir una
   factura, ver secuencias. Si algo falla, se arregla antes de entregar.
6. RE-SEED LIMPIO (DESPUÉS de toda la regresión funcional, porque el
   re-seed borra los datos de prueba): `npm run db:seed` (`tsx
   prisma/seed.ts`, borra las 12 tablas antes de recrear). Verificar con
   captura que la barra superior muestra "Carlos La Hoz (Dirección)" y que
   el panel de equipo lo muestra a él. No cambies el nombre, el correo
   (`admin@yerusatravelers.do`) ni la contraseña demo (`[contraseña demo eliminada en la versión final]`).
7. REDESPLEGAR a la misma URL pública (`crm-yerusa-staging`,
   https://crm-yerusa-staging.vercel.app, deploy `--prod`) con la base de
   datos re-seedeada (dev.db se incluye vía `outputFileTracingIncludes`),
   para que el staging también muestre a Carlos La Hoz. Verificar en vivo:
   `GET /login` → 200, el HTML trae `rel="icon"` con el logo, y un marcador
   del nuevo CSS. Notas: el CLI de Vercel es efímero (los restarts lo
   borran) — si falta, `npm install -g vercel` y desplegar con
   `node /usr/lib/node_modules/vercel/dist/vc.js deploy --prod --yes`; el
   token vive en `~/.local/share/com.vercel.cli/auth.json` (usuario
   `flash5158`). Verificar el contenido en vivo después del deploy, no
   fiarse del exit code.
8. REGISTRO: añade a `RUNLOG.md` la sección "Rediseño premium 30-nov"
   (qué cambió, bugs corregidos con evidencia antes/después, resultado del
   testeo visual escritorio + móvil, resultado de la regresión funcional, y
   referencia a `docs/datos-reales-vs-demo.md`). Actualiza `DELIVERY.md` si
   hace falta (nuevo diseño, Carlos La Hoz, staging redesplegado).

## EL ESTÁNDAR (orden central del usuario): nivel JPMorgan
Elegancia sobria en cada pantalla, experiencia fluida sin fricción, todo
alineado y medido, nada que grite ni que se vea barato. ES EL ESTÁNDAR
CONTRA EL QUE SE JUZGA EL REDISEÑO. Puerta de salida: al revisar cada
captura, la pregunta es "¿esto se siente como un producto de JPMorgan?". Si
la respuesta es no, se sigue puliendo. Referencia estética: banca privada
institucional — azul marino profundo y sobrio, acentos dorados/bronce
discretos, tipografía precisa y sobria, tablas de datos limpias y densas
pero ordenadas, jerarquía clara, cero decoración gratuita, cero aspecto de
plantilla. La marca sigue siendo Yerusa Traveler's (su logo y su nombre).

## DATOS REALES vs. DEMO (orden del usuario, 30-nov)
Yerusa Traveler's es una empresa REAL y Carlos La Hoz es una persona REAL.
Nada de esto es ficticio. NO inventes ningún dato real de la empresa: ni
RNC, ni dirección, ni teléfono, ni correo real de Carlos. Lo que no te hayan
dado queda como dato de prueba claramente marcado (ver
`docs/datos-reales-vs-demo.md`). Las marcas DEMO/SIMULADO quedan solo donde
describen honestamente una simulación (el envío e-CF simulado). El checklist
de 10 pasos de `/configuracion` es la lista de datos reales que faltan del
cliente: no lo acortes ni lo maquilles.

## LÍMITES (estrictos)
- No cambies la lógica de negocio, ni la facturación DGII, ni los permisos
  por rol, ni las credenciales demo, ni el esquema de la base de datos
  (`prisma/schema.prisma`). Solo diseño, bugs visuales y arreglos de
  interfaz que no funcionen.
- No generes otro logo: el oficial es `public/brand/logo.webp`.
- Si devuelves un error de cuota (429 RESOURCE_EXHAUSTED), NO inventes el
  resultado: detente y repórtalo tal cual.

## Reporte final (al coordinador, en tu salida)
Qué se rediseñó, lista de bugs corregidos con su evidencia (capturas
antes/después con rutas), resultado del testeo visual pantalla por pantalla
(escritorio y móvil 390px), resultado del pase móvil, resultado de la
regresión funcional, confirmación del re-seed (Carlos La Hoz visible en
barra superior y equipo, local y staging), URL verificada en vivo con el
marcador del nuevo CSS, y cualquier limitación que quede.
