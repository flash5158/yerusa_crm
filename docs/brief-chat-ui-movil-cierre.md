# Brief — Cierre CRM Yerusa Traveler's: pulido de /mensajes + pase móvil + RUNLOG consolidado

## Contexto y estado verificado por el coordinador (30-nov-2026, ~16:34 EST)

Proyecto: `~/workspace/crm-dgii-pipeline`. Stack: TypeScript strict + Next.js 14 (App Router) + Prisma + SQLite local (`prisma/dev.db`) + auth propia + RBAC + SSE. Estilo institucional: neutros `#f4f6f9/#ffffff`, azul marino `#071120/#0b182b`, bronce `#9a7428/#c5a35a`, Inter + Newsreader. Servidor local corriendo en `http://localhost:3000` (`GET /login` → `200`).

Lo YA hecho y verificado (NO rehacer, NO romper):
- Partes A–E (RUNLOG.md §166): viajeros por cotización, moneda dual DOP/USD, proyección, chat interno, pulido final. Evidencia `docs/evidencia/76`–`110`.
- RNC real `133-06837-2`, dirección, teléfonos y web reales de Yerusa Traveler's en `src/lib/constants.ts`. Cero `101000001` en `src/`.
- Etapas renombradas en etiquetas visibles: `SOSPECHOSO → "Nuevo contacto"`, `DENTRO → "En negociación"`, `CONTRATO_ENVIADO → "Propuesta enviada"`, `CERRADO → "Venta cerrada"`, `PERDIDO → "Descartado"` (`src/lib/constants.ts:49-59`). Cero `Sospechoso` en `src/`. Los valores internos del enum NO cambiaron.
- Seed de chat NO destructivo (`prisma/seed.ts:1054` verifica `existingChatThreads` antes de sembrar). Los mensajes se guardan de forma permanente; no hay endpoint de borrado de hilos/mensajes.
- Migración a Neon Postgres en Vercel (proyecto `crm-yerusa-staging`, `DATABASE_URL` en variables de Vercel, provider `postgresql` en `prisma/schema.prisma:11`). Cliente `yerusa travel` registrado en la web (id `cmx3s0vu40007f2c8kq5t9zm9`) y en local (misma id, etapa `SOSPECHOSO` interna, etiqueta "Nuevo contacto").

## REGLAS DURAS DE ESTA RONDA

1. **NO redesplegar.** Nada de `vercel deploy`, nada de cambios de variables en Vercel. El usuario está PRESENTANDO el sistema: un redespliegue a mitad de su presentación ya le rompió la sesión una vez.
2. **Solo local.** Rebuild + reinicio del servidor local en el puerto 3000. Verificación contra `http://localhost:3000`.
3. **NO tocar Neon desde esta VM**: el proxy bloquea el puerto 5432. La verificación en vivo en staging queda para el despliegue que el coordinador autorice después.
4. **NO ejecutar `npm run db:seed`**: es destructivo (borra las 16 tablas) y borraría el cliente local `yerusa travel`. **NO volver a crear el cliente `yerusa travel`.** La regresión usa los datos locales existentes; los datos de prueba que crees por API/UI los limpias tú mismo al final (sin tocar `yerusa travel` ni los datos demo).
5. Si un 429 RESOURCE_EXHAUSTED aparece: parar y reportar, nunca inventar resultados.
6. Evidencia en `docs/evidencia/` con pares `.png` + `.txt` (telemetría), numeración continuada desde la **111** (`111-antes-...`, `112-despues-...`, etc.).

## Parte 1 — Pulido del frontend de /mensajes

Archivo principal: `src/components/ChatWorkspace.tsx` (400 líneas) + estilos `.chat-*` en `src/app/globals.css` (~líneas 3023–3260, móvil ~3569+).

Lo que YA existe (verificado en el código): burbujas `is-mine`/`is-other` (las propias HOY son azul marino oscuro, casi negras — ESTA PALETA QUEDA ANULADA por orden del usuario, ver "Paleta Telegram" abajo), nombre del remitente + hora en `.chat-bubble-meta`, compositor con Enter para enviar, SSE en vivo (`/api/chat/stream`), botón de volver en móvil, lista con avatar de iniciales e insignia de no leídos, estado vacío.

Lo que falta / hay que pulir:
- **Separadores de fecha** entre mensajes cuando cambia el día: `Hoy` para el día actual, si no fecha corta (p. ej. `29 nov 2026`). Agrupar los mensajes por día al renderizar.
- **Hora EN LÍNEA al final de la última línea del mensaje** (ver "Caza de bugs gráficos" abajo): pequeña y gris, nunca en una fila aparte que apriete ni solapando el borde. El remitente sigue arriba en pequeño y azul Telegram.
- **Nombre del remitente** en pequeño sobre cada burbuja AJENA (ya está en meta; verificar que se ve bien y no se corta). Propias: `Tú`.
- **Reintentar al fallar la carga**: hoy el error de carga de mensajes solo muestra una franja (`error-box`, ~línea 225) sin acción. Añadir botón **Reintentar** que recargue los mensajes del hilo activo (y también para la lista de hilos si falla).
- **Auto-scroll al último mensaje**: verificar que `messagesEndRef` baja al final al abrir el hilo, al llegar un mensaje nuevo por SSE y tras enviar. Arreglar si no lo hace de forma fiable.
- **Compositor fijo abajo** del panel de conversación (que no se desplace con el scroll de mensajes). Campo amplio, botón **Enviar** visible, Enter envía, Shift+Enter salto de línea.
- **Lista de conversaciones**: insignia de no leídos en BRONCE (verificar `.nav-unread-badge`), vista previa del último mensaje CON su hora, hilo activo marcado. Avatar con iniciales (ya existe).
- **Estado vacío** claro (ya existe: "Aún no hay mensajes en este hilo...").
- **Paleta Telegram (ORDEN DEL USUARIO — la paleta azul marino oscuro de las burbujas propias queda ANULADA)**: el usuario vio las burbujas casi negras y no le gustan. SOLO el chat cambia de paleta; el resto del sistema mantiene su paleta institucional (marino y bronce).
  - Fondo de la conversación claro: blanco o gris azulado muy claro estilo Telegram, no oscuro.
  - Burbujas propias: azul claro Telegram (tono `#d6e9f8` aprox.), texto oscuro (no blancas sobre azul marino).
  - Burbujas ajenas: blancas con borde fino o sombra muy sutil, texto oscuro.
  - Nombre del remitente en azul Telegram (`#2481cc` aprox.), hora en gris pequeño.
  - Barra para escribir blanca y redondeada, botón Enviar circular en azul Telegram.
  - Sin colores vivos, sin gradientes, sin emojis. Nada de cambios de tipografía del sistema.

### Caza de bugs gráficos en /mensajes (orden del usuario: "Y tiene bugs gráficos, testea")

Además del cambio de paleta, cazar y corregir defectos gráficos con capturas en escritorio (1280 y 1366) y móvil (390px), ANTES y DESPUÉS. Enumerar cada defecto encontrado con su captura, corregirlo y volver a capturar para demostrar el antes/después.

Defectos que YA se ven en la captura del usuario (verificarlos todos):
- La hora (`29/11/2026, 04:33 p. m.`) queda apretada en la esquina superior derecha de la burbuja, casi fuera del borde.
- La fila `Tú + hora` se amontona.
- El texto de la burbuja envuelve raro.
- En el estilo Telegram la hora va **EN LÍNEA al final de la última línea del mensaje**, pequeña y gris, nunca solapando el borde ni en una fila aparte que apriete. (Esto sustituye el `.chat-bubble-meta` actual con remitente + hora arriba: el remitente sigue arriba en pequeño y azul; la hora pasa a ir en línea al final del texto.)

Revisar también: vista previa del último mensaje truncada en la lista (que no se corte a mitad ni se solape), insignia de no leídos alineada, barra superior con el nombre del usuario, campo de escritura y botón Enviar, alineación de los avatares con iniciales, y que nada se corte ni se solape a 390px ni a 1280px. Cada defecto: captura del antes, corrección, captura del después.
- Móvil 390px: conversación a pantalla completa con botón para volver a la lista (ya existe `mobile-show-conversation` / `.chat-mobile-back-btn`); verificar y pulir.

## Parte 2 — Pase móvil completo (390×844, Playwright, local puerto 3000)

Capturas con Playwright como en las rondas anteriores (series 76–110 con telemetría `.txt`: `Viewport`, `docScrollWidth`, `overflowPx`, `scrollHeight`, `Botones < 42px`). Si Playwright no está instalado, usa el Chromium de `~/.cache/ms-playwright` o instálalo; no inventes capturas.

Pantallas (todas con INTERACCIÓN real, no solo captura estática):
1. Editor de viajeros (modal de cotización: añadir un viajero).
2. Selector de moneda y tasa (cambiar a USD, verificar que la tasa se muestra).
3. Sección de proyección (desplazar hasta abajo).
4. Chat: lista y conversación (enviar un mensaje real y verificar que aparece como burbuja propia con hora; recargar y verificar que persiste).
5. Hoja imprimible de cotización.
6. Túnel (Kanban) con los nombres nuevos de etapa.
7. Detalle de cotización DOP y USD.

Exigir en TODAS: `overflowPx: 0` y ningún botón `< 42px`. Corregir lo que falle y re-capturar. Evidencia numerada desde la 111, con pares `.png` + `.txt`.

Evidencia de paleta del chat: capturar la conversación a 1280 y a 390px ANTES del cambio (burbujas oscuras actuales) y DESPUÉS (estilo Telegram claro), para demostrar el cambio frente a la captura del usuario.

## Parte 3 — RUNLOG consolidado

Añadir UNA sola sección nueva en `RUNLOG.md` (al final) que cubra TODO lo de hoy 30-nov-2026, sin duplicar el detalle que ya está en la §166 (resumir las Partes A–E en pocas líneas y referenciarla):
- A–E resumidas: viajeros, moneda dual, proyección, chat, pulido.
- F. Formato Excel de Carlos + datos reales de la empresa (RNC `133-06837-2`, dirección `C/ Penetración Norte, Edificio E-25, Res. Jardines del arroyo, Santo Domingo Norte`, teléfonos `849-459-8092 / 829-594-3158`, web `yerusatravelers.com`, eslogan, numeración `SO-8113`, términos `Contra Entrega`, código de vendedor).
- G. Corrección del RNC (de `101000001` a `133-06837-2` en `COMPANY_DEMO.rnc`, `InvoicesList.tsx`, `seed.ts`, pie del login; cero `101000001` en lo visible).
- H. Migración a Neon: causa raíz — SQLite de solo lectura en Vercel: lecturas `200`, escrituras `500` (`POST /api/clients` → `{"error":"No se pudo registrar el cliente."}`); reproducido: mismo payload en local → `201`, en staging → `500`. Solución: store Neon Postgres vía integración de Vercel, `DATABASE_URL`, provider `postgresql`, `db push`, seed, redespliegue. Cliente `yerusa travel` registrado en la web (verificar su `createdAt` con `GET /api/clients?q=yerusa` en staging, lectura HTTPS; si no puedes verificarlo, usa la hora reportada por el coordinador: 16:31:40 EST, y márcala como tal).
- I. Renombre de etapas (etiquetas, cero `Sospechoso`, por defecto "Nuevo contacto").
- J. Persistencia del chat (seed no destructivo, sin borrado, mensajes permanentes).
- K. Pulido del chat de esta ronda (Parte 1) + resultado del pase móvil (Parte 2).
- Números de control verificados: proyección (promedio `RD$131,570`/mes, 6 meses `RD$789,420`, valor esperado `RD$1,437,000 × 2/3 = RD$958,000`, combinada `RD$1,089,570`); cotización DOP de control `3 adultos × RD$45,000 + 2 niños × RD$32,000 = RD$199,000`; USD `US$1,000 @ 62.50 → RD$62,500.00`; `COT-2026-0001` `RD$78,470` (2 adultos × 19,500 + 2 niños × 9,750 + traslados 8,000).

## Parte 4 — Regresión funcional local (después del cambio de chat)

Playwright contra `http://localhost:3000`, `0` errores HTTP/consola. Login admin (`admin@yerusatravelers.do` / `[contraseña demo eliminada en la versión final]`, Carlos La Hoz) y vendedor (`vendedor@yerusatravelers.do` / `[contraseña demo eliminada en la versión final]`, Mateo Almonte). Probar: crear cliente (dato de prueba, limpiar al final), cotización con viajeros (categorías y tarifas), moneda USD con tasa, números de proyección, enviar mensaje de chat y recargar (persiste), túnel con nombres nuevos, hoja imprimible. Anotar el resultado de cada prueba en el reporte.

## Adenda — Asteriscos en la hoja imprimible (aplicado por el coordinador, 30-nov ~16:47 EST)

El pie de la hoja imprimible mostraba literal `**** FIN DE LOS SERVICIOS ****` (`src/components/QuoteDetailView.tsx:1111`). Corrección aplicada directamente por el coordinador (no por AGY): pie ahora `FIN DE LOS SERVICIOS` con `style={{ fontWeight: 700 }}` (negrita real por CSS), sin asteriscos, resto del formato igual. Auditoría completa: ningún otro `**`/`****` visible en `src/` (solo aperturas JSDoc `/**` en `constants.ts:201`, `quotes.ts:462`, `chat.ts:35`, `settings.ts:64`, que no se muestran) ni en `prisma/seed.ts`. Verificación pendiente: las capturas de la hoja imprimible DOP y USD de esta ronda deben mostrar el pie sin asteriscos; la vista de factura también debe verificarse. Incluirlo en la sección de RUNLOG (si la sección consolidada ya está escrita cuando se lea esto, añadir la línea ahí).

## Entrega (resumen final para el coordinador)

1. Qué cambió y dónde (archivos y líneas clave).
2. Evidencia de la regresión local y del pase móvil (nombres de archivos en `docs/evidencia/` + valores de telemetría).
3. Confirmación de que `npm run build` compila y el servidor local responde `GET /login → 200`.
4. La frase exacta **LISTO PARA DESPLEGAR** cuando todo esté verificado. Sin redespliegue.
