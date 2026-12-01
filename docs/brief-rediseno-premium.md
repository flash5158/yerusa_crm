# BRIEF — Rediseño premium institucional CRM Yerusa Traveler's (30-nov-2026)

## Contexto
- Proyecto: `~/workspace/crm-dgii-pipeline/` — Next.js 14 + TypeScript + Prisma, SQLite demo (esquema compatible con PostgreSQL). Staging en Vercel: proyecto `crm-yerusa-staging`, URL pública https://crm-yerusa-staging.vercel.app, deploy `--prod`.
- La app local corre en puerto 3000 (`http://localhost:3000`). Si murió, relanzar: `cd ~/workspace/crm-dgii-pipeline && PORT=3000 nohup npm run start > /tmp/crm-start.log 2>&1 &` (primero `npm run build` si cambió el código).
- Credenciales demo (NO cambiar): admin `admin@yerusatravelers.do` / `[contraseña demo eliminada en la versión final]` (Carlos La Hoz, Dirección); vendedor `vendedor@yerusatravelers.do` / `[contraseña demo eliminada en la versión final]` (Mateo Almonte).
- CORRECCIÓN DE DATO REAL (30-nov, orden del usuario): la Dirección de Yerusa Traveler's la lleva **Carlos La Hoz**. El usuario administrador de demostración se llama **"Carlos La Hoz (Dirección)"** (antes "Yerusa Ramírez (Dirección)", nombre incorrecto). La semilla `prisma/seed.ts` ya está corregida. Al re-seedear, el cambio debe verse en la barra superior (donde hoy dice "Yerusa Ramírez (Dirección)") y en el panel de equipo. Es un dato real del cliente, no un dato de prueba: no lo reemplaces por otro nombre inventado. Correo y contraseña demo se mantienen.
- ACLARACIÓN (30-nov, orden del usuario): Yerusa Traveler's es una empresa REAL y Carlos La Hoz es una persona REAL. Nada de esto es ficticio. NO inventes ningún dato real de la empresa: ni RNC, ni dirección, ni teléfono, ni correo real de Carlos. Lo que no te hayan dado queda como dato de prueba CLARAMENTE MARCADO (ver `docs/datos-reales-vs-demo.md`: el RNC 101000001, la dirección de Av. Abraham Lincoln, el teléfono (809) 555-0190 y el correo reservas@yerusatravelers.do son marcadores demo, solo se usan dentro de documentos marcados BORRADOR SIMULADO DEMO). Las marcas DEMO/SIMULADO quedan solo donde describen honestamente una simulación (el envío e-CF simulado), no como excusa para datos falsos. El checklist de 10 pasos de `/configuracion` es la lista de datos reales que faltan del cliente: no la acortes ni la maquilles. El re-seed limpio (`npm run db:seed`, que borra las 12 tablas antes de recrear) es el camino documentado para reemplazar la demo por datos reales; antes de entregar al cliente no debe quedar ningún dato TEST-FUNC / TEST-SEC ni ningún cliente (DEMO).
- Desbordamientos confirmados por foto del usuario (incluir en la verificación visual): la barra superior se corta por la derecha ("Cerrar sesión" fuera de pantalla) y las tarjetas de KPI se cortan por la izquierda. Ambas cosas deben quedar perfectas a 1280px y 1366px.
- El archivo de estilos actual es `src/app/globals.css` (paleta crema #f8f6f1 + azul marino #10233f + dorado #a6843e, Georgia para títulos, sans de sistema para el cuerpo, radios de 4-6px, sombras mínimas). El `.sidebar` NO tiene position sticky — esa es la causa del bug del scroll.
- La revisión de diseño anterior fue solo a nivel de código, sin pase visual en vivo. ESTA VEZ la verificación es con capturas reales de cada pantalla, sin excepción.

## Lo que el usuario reportó en vivo (con fotos de su laptop)
1. La paleta de colores y la estética están muy feas.
2. Las tipografías se ven inconsistentes.
3. Los botones necesitan suavizado.
4. BUG: la barra azul de la izquierda (sidebar) se pierde al bajar con el scroll — al bajar, la navegación desaparece y solo queda el fondo azul vacío.
5. Contenido cortado por la derecha (la barra superior "RNC DEMO..." y las filas de actividad se cortan en el borde derecho; la página es más ancha que la pantalla).
6. "Etc": otros defectos visuales del mismo tipo.

## EL ESTÁNDAR NUEVO (orden del usuario, repetida como orden central): nivel JPMorgan — ES EL ESTÁNDAR CONTRA EL QUE SE JUZGA EL REDISEÑO, no una referencia más.
El usuario subió el listón: quiere un software súper premium que parezca del mismísimo JPMorgan, de tan profesional estéticamente, y también en funcionalidad. Elegancia sobria en cada pantalla, experiencia fluida sin fricción, todo alineado y medido, nada que grite ni que se vea barato.
- REFERENCIA ESTÉTICA: banca privada institucional. Azul marino profundo y sobrio, acentos dorados/bronce discretos, tipografía precisa y sobria, tablas de datos limpias y densas pero ordenadas, jerarquía clara, cero decoración gratuita, cero aspecto de plantilla. Que al abrirlo se sienta como un terminal de una institución financiera seria, no como un panel de administración genérico. La marca sigue siendo Yerusa Traveler's (su logo y su nombre), pero con la presencia y el acabado de un producto institucional.
- FUNCIONALIDAD AL MISMO NIVEL: todo tiene que funcionar con precisión de institución: respuestas rápidas, cifras exactas y conciliadas con la base de datos, estados claros en cada acción, sin errores de interfaz, sin textos cortados, sin botones que no hacen nada, sin pantallas a medias. Si algo no funciona perfecto, se arregla antes de entregar.
- PUERTA DE SALIDA: al revisar cada captura antes de dar por terminado, la pregunta es: ¿esto se siente como un producto de JPMorgan? Si la respuesta es no, se sigue puliendo. No se entrega nada que no pase esa pregunta.
- REFERENCIA ESTÉTICA: banca privada institucional. Azul marino profundo y sobrio, acentos dorados/bronce discretos, tipografía precisa y sobria, tablas de datos limpias y densas pero ordenadas, jerarquía clara, cero decoración gratuita, cero aspecto de plantilla. Que al abrirlo se sienta como un terminal de una institución financiera seria, no como un panel de administración genérico. La marca sigue siendo Yerusa Traveler's (su logo y su nombre), pero con la presencia y el acabado de un producto institucional.
- FUNCIONALIDAD AL MISMO NIVEL: todo tiene que funcionar con precisión de institución: respuestas rápidas, cifras exactas y conciliadas con la base de datos, estados claros en cada acción, sin errores de interfaz, sin textos cortados, sin botones que no hacen nada, sin pantallas a medias. Si algo no funciona perfecto, se arregla antes de entregar.
- Estándar para darlo por terminado: que un cliente exigente lo vea y piense que lo hizo un equipo de diseño de un banco grande. Verificar eso con las capturas reales antes de reportar.

## Tu trabajo
1. REDISEÑO VISUAL PREMIUM completo, sin tocar la funcionalidad ni los datos: paleta refinada y coherente anclada al logo (azul marino profundo, dorado/bronce discreto, neutros limpios fríos — NADA de beige amarillento sucio), UN solo sistema tipográfico coherente (una familia display sobria para marca/títulos + una sans limpia y precisa para la interfaz, con escala y pesos consistentes en TODAS las pantallas), botones suaves y refinados (radio mayor y consistente, sombras sutiles, estados hover/focus claros, padding generoso), tarjetas, tablas, Kanban, modales y formularios con el mismo lenguaje. Nada de degradados morado-azul, nada de emojis, nada de aspecto de plantilla ni hecho con IA.
2. CORREGIR EL BUG DEL SIDEBAR: la barra lateral (marca + navegación + pie) debe quedar FIJA y siempre visible mientras el contenido hace scroll (position sticky/fixed con su propio scroll interno si hace falta). Verificar con captura con scroll: al bajar hasta el final del panel, el sidebar sigue completo y visible.
3. CORREGIR EL OVERFLOW HORIZONTAL: a 1280px y 1366px de ancho, NADA se corta por la derecha. Las tablas y listas deben envolver el texto o desplazar internamente, sin empujar la página más ancha que la ventana. Verificar la barra superior (RNC DEMO...) y la lista de actividad.
4. FUNCIONALIDAD A NIVEL INSTITUCIONAL: repasa cada pantalla y corrige todo lo que no funcione perfecto: botones muertos, textos cortados, estados sin feedback, cifras que no cuadren con la base de datos. Haz una pasada de regresión funcional sobre la app LOCAL (la de Vercel tiene la BD en solo lectura y no admite escrituras): login admin y vendedor, mover un cliente por el túnel, crear un cliente, crear una cotización con ITBIS exacto, emitir una factura, ver secuencias. Si algo falla, se arregla antes de entregar.
5. TESTEO VISUAL: verifica con capturas REALES (Playwright + Chromium, con clics reales y sesión iniciada) cada pantalla — login, panel admin y vendedor, túnel, clientes, ficha de cliente, cotizaciones, facturación, secuencias, usuarios, reportes, actividad, configuración — en escritorio, con scroll hasta abajo, y en móvil (390px). Guarda las capturas nuevas en `docs/evidencia/` (serie 20+: `20-login.png`, `21-dashboard-admin.png`, etc., más `.txt` con lo verificado por captura). Si una pantalla sigue viéndose fea o con un bug, se corrige y se vuelve a capturar. NO se da por terminado sin evidencia visual. En tu reporte, sé honesto: si algo quedó imperfecto, dilo; no declares "premium" lo que no lo es.
6. REDESPLEGAR a la misma URL pública (`crm-yerusa-staging`, deploy `--prod`) y verificar en vivo: `GET /login` → 200 y que el HTML servido ya lleve el nuevo diseño (verifica un marcador del nuevo CSS). La app local también debe quedar corriendo con el nuevo diseño. Notas de despliegue: el CLI de Vercel es efímero y se borra con los restarts — si falta, reinstalar con `npm install -g vercel` y desplegar con `node /usr/lib/node_modules/vercel/dist/vc.js deploy --prod --yes` desde un dir limpio con el contenido de la build; el token vive en `~/.local/share/com.vercel.cli/auth.json` (si caducó, el CLI lo refresca solo; el usuario es `flash5158`). Verifica el contenido en vivo después del deploy (no fiarse del exit code).
7. REGISTRO: actualiza `RUNLOG.md` con una sección "Rediseño premium 30-nov" (qué cambió, qué bugs se corrigieron, evidencia, resultado del testeo visual) y `DELIVERY.md` si hace falta. Documenta también el antes/después con las capturas.

## UIX MÓVIL COMPLETO (30-nov, orden del usuario)
No basta con que "se adapte": en el teléfono tiene que ser tan útil y tan
profesional como en escritorio. Concreto:
- Navegación móvil real: la barra lateral se convierte en navegación
  inferior o menú desplegable usable con el pulgar; nada de menús cortados
  ni enlaces inalcanzables.
- Tablas y listas se convierten en tarjetas legibles en móvil, sin scroll
  horizontal forzado ni texto cortado por los bordes.
- El Kanban tiene que usarse en móvil (desplazamiento por columnas o vista
  de lista), con tarjetas táctiles y el cambio de etapa accesible sin
  arrastrar con precisión de ratón (selector de etapa visible en la
  tarjeta).
- Formularios y modales a ancho completo, botones con tamaño táctil real
  (mínimo 44px), KPIs apilados y legibles.
- Verificación con capturas reales a 390px de CADA pantalla (login, panel,
  túnel, clientes, ficha, cotizaciones, facturación, usuarios, reportes),
  con scroll, antes de dar el móvil por terminado. Si una pantalla en móvil
  no es útil, se rehace. El estándar JPMorgan aplica también en móvil.

## LÍMITES (estrictos)
- No cambies la lógica de negocio, ni la facturación DGII, ni los permisos por rol, ni las credenciales demo, ni el esquema de la base de datos. Solo diseño, bugs visuales y arreglos de interfaz que no funcionen (botones muertos, estados, textos cortados).
- No toques `prisma/schema.prisma` ni los datos demo salvo re-seed si hace falta para las pruebas.
- No generes otro logo: el oficial es `public/brand/logo.webp`.
- Si devuelves un error de cuota (429 RESOURCE_EXHAUSTED), NO inventes el resultado: detente y repórtalo tal cual.

## Reporte final (al coordinador, en tu salida)
Qué se rediseñó, lista de bugs corregidos con su evidencia (capturas antes/después con rutas), resultado del testeo visual pantalla por pantalla, resultado de la regresión funcional, URL verificada en vivo con el marcador del nuevo CSS, y cualquier limitación que quede.
