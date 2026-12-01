# Brief — Auditoría completa del CRM Yerusa Traveler's: poco intuitivo, muy IA/simulado, bugs gráficos

## Contexto y estado (30-nov-2026, ~16:48 EST)

Proyecto: `~/workspace/crm-dgii-pipeline`. Stack: TypeScript strict + Next.js 14 (App Router) + Prisma + SQLite local (`prisma/dev.db`) + auth propia + RBAC + SSE. Estilo institucional: neutros `#f4f6f9/#ffffff`, azul marino `#071120/#0b182b`, bronce `#9a7428/#c5a35a`, Inter + Newsreader. Servidor local en `http://localhost:3000` (`GET /login` → `200`).

Contexto de la ronda: en paralelo corre otra corrida AGY (pulido de `/mensajes` estilo Telegram + pase móvil + RUNLOG consolidado, brief `docs/brief-chat-ui-movil-cierre.md`, evidencia desde la 111) y están escritos los briefs de adjuntos del chat (`docs/brief-chat-adjuntos.md`, fotos y cotizaciones compartidas) y de privacidad de vendedores (`docs/brief-privacidad-vendedores.md`). ORDEN DE EJECUCIÓN: primero la corrida del chat, después privacidad, después adjuntos, y ESTA AUDITORÍA LA ÚLTIMA, para auditar el estado final con los adjuntos incluidos y la privacidad verificada. NO empieces hasta que las TRES corridas hayan terminado (sus logs deben mostrar el resumen final) y parte de su estado. NO toques sus archivos mientras esas corridas no hayan terminado: `src/components/ChatWorkspace.tsx`, `prisma/schema.prisma`, las rutas de `src/app/api/chat/`, las rutas de API de clientes/cotizaciones/facturas si la corrida de privacidad las está corrigiendo, y la sección de RUNLOG que están escribiendo.

Lo YA corregido antes (no re-abrir): etapas renombradas (`Nuevo contacto / En negociación / Propuesta enviada / Venta cerrada / Descartado`, cero `Sospechoso` en `src/`); RNC real `133-06837-2`; pie de hoja imprimible `FIN DE LOS SERVICIOS` en negrita real sin asteriscos (`QuoteDetailView.tsx:1111`); chat con persistencia y seed no destructivo; migración a Neon en Vercel (no tocar desde esta VM).

## REGLAS DURAS

1. **NO redesplegar.** Nada de `vercel deploy`, nada de variables en Vercel. El usuario está PRESENTANDO el sistema.
2. **Solo local.** Rebuild + reinicio del servidor local en el puerto 3000. Verificación contra `http://localhost:3000`.
3. **NO tocar Neon desde esta VM** (el proxy bloquea el puerto 5432).
4. **NO ejecutar `npm run db:seed`**: es destructivo y borraría el cliente local `yerusa travel` (id `cmx3s0vu40007f2c8kq5t9zm9`). **NO volver a crear el cliente `yerusa travel`.** Los datos de prueba que crees por API/UI los limpias tú mismo al final.
5. Si un 429 RESOURCE_EXHAUSTED aparece: parar y reportar, nunca inventar resultados.
6. Evidencia en `docs/evidencia/` con pares `.png` + `.txt` (telemetría). Numeración: continuar desde el número más alto que exista en `docs/evidencia/` cuando empieces (la corrida del chat usa desde la 111).

## Alcance — pantalla por pantalla

Auditar con la app local, en escritorio (1280 y 1366) y móvil (390px), con capturas: login, resumen ejecutivo (incluida la Proyección), túnel de ventas (Kanban), clientes y dossier, cotizaciones (lista, modal, detalle, hoja imprimible DOP y USD), facturas y e-CF, secuencias NCF, estado DGII, usuarios y roles, registro de actividad, reportes, configuración, mensajes.

## Tres categorías de hallazgos (cada uno con captura y severidad: alta / media / baja)

### 1. Poco intuitivo
Etiquetas que un agente de viajes no entiende a la primera (como pasó con `Sospechoso`), flujos confusos, callejones sin salida, falta de confirmación al guardar, estados vacíos que no explican qué hacer, botones que no dejan claro qué pasará, datos que se muestran sin contexto. Proponer la redacción o el flujo correcto y aplicarlo. Ejemplos del tipo de cosa a buscar (no limitarse a estos): textos de ayuda ausentes en campos con formato estricto (RNC, documentos), acciones destructivas sin confirmación, filtros sin estado visible, números sin unidad ni explicación.

### 2. Muy IA / simulado / no de un entorno real
Textos que suenan a plantilla, datos o etiquetas que se sienten de maqueta, marcas de demo donde debería haber comportamiento real, textos genéricos sin contenido propio de la agencia.

**LÍMITE DE HONESTIDAD, no negociable**: NO quitar las marcas que protegen de engaño:
- Los e-CF siguen diciendo `BORRADOR SIMULADO DEMO — NO VÁLIDO ANTE LA DGII` (XML, vistas de factura y comprobante).
- Los datos de prueba siguen identificándose como datos de prueba donde puedan confundirse con reales (p. ej. la proyección dice que usa datos de prueba; los clientes/cotizaciones demo llevan `(DEMO)`).
Lo que se quita es el aspecto de maqueta del trabajo diario, no la verdad sobre qué es simulado. Si un hallazgo de esta categoría choca con esa regla, NO lo cambies: apúntalo en el reporte como decisión pendiente del usuario, con su captura y su severidad.

### 3. Bugs gráficos
Desbordamientos, textos cortados o solapados, alineaciones rotas, contrastes malos, tablas que se rompen, modales que se salen, cualquier cosa que se vea rota a 1280/1366/390. Antes/después con captura. Exigir `overflowPx: 0` y ningún botón `< 42px` en móvil tras la corrección.

## Método

1. **Inventario primero**: recorrer todas las pantallas y listar cada hallazgo con captura, categoría, severidad y ubicación exacta (archivo/línea si es texto, pantalla si es visual). No corregir todavía.
2. **Correcciones**: aplicarlas por severidad (alta primero). Cada corrección con su captura del después.
3. **Re-verificación**: regresión funcional local con Playwright (`0` errores HTTP/consola): crear cliente (dato de prueba, limpiar al final), cotización con viajeros, moneda USD con tasa, enviar mensaje de chat y recargar (persiste), túnel, hoja imprimible. Y re-captura de cada pantalla corregida.

## RUNLOG

Añadir una sección en `RUNLOG.md` (después de la sección consolidada que escribe la corrida del chat) con el inventario completo (tabla: hallazgo, categoría, severidad, pantalla, estado) y las correcciones aplicadas, más las decisiones pendientes del usuario (categoría 2 que chocan con el límite de honestidad).

## Entrega (resumen final para el coordinador)

1. Inventario de hallazgos (cantidad por categoría y severidad, con la lista).
2. Qué se corrigió y dónde (archivos y líneas clave) + qué quedó como decisión pendiente del usuario.
3. Evidencia de la regresión local y de las re-capturas (nombres de archivos en `docs/evidencia/` + telemetría).
4. Confirmación de que `npm run build` compila y el servidor local responde `GET /login → 200`.
5. La frase exacta **AUDITORÍA LISTA PARA DESPLEGAR** cuando todo esté verificado. Sin redespliegue.
