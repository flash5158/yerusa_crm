# Brief — Chat con fotos y cotizaciones compartidas (CRM Yerusa Traveler's)

## Contexto y estado (30-nov-2026, ~16:49 EST)

Proyecto: `~/workspace/crm-dgii-pipeline`. Stack: TypeScript strict + Next.js 14 (App Router) + Prisma + auth propia + RBAC + SSE (`/api/chat/stream`). Servidor local en `http://localhost:3000` (`GET /login` → `200`).

Contexto de la ronda: corre en paralelo la corrida AGY del pulido de `/mensajes` (estilo Telegram, brief `docs/brief-chat-ui-movil-cierre.md`, evidencia desde la 111, log `docs/agy-chat-ui-movil-cierre.log`) y están escritos los briefs de privacidad de vendedores (`docs/brief-privacidad-vendedores.md`) y de la auditoría completa (`docs/brief-auditoria-web-completa.md`). ORDEN DE EJECUCIÓN: primero la corrida del chat, después privacidad, después ESTA (adjuntos), y la auditoría LA ÚLTIMA. NO empieces hasta que la corrida del chat Y la de privacidad hayan terminado (sus logs deben mostrar el resumen final) y parte de su estado: el chat ya está en estilo Telegram (fondo claro, burbujas propias azul claro `#d6e9f8` con texto oscuro, ajenas blancas, nombre en azul `#2481cc`, hora en gris en línea al final del mensaje, compositor blanco redondeado con botón Enviar circular azul) y la privacidad de vendedores ya está verificada (si la corrida de privacidad encontró y corrigió fugas, respeta sus correcciones: el selector de cotizaciones y el envío deben aplicar el mismo modelo de propiedad).

Lo YA hecho (no rehacer): chat con persistencia permanente y seed no destructivo; etapas renombradas; RNC real `133-06837-2`; migración a Neon Postgres en Vercel (proyecto `crm-yerusa-staging`, `DATABASE_URL` en Vercel, provider `postgresql` en `prisma/schema.prisma:11`).

## REGLAS DURAS

1. **NO redesplegar.** Nada de `vercel deploy`, nada de variables en Vercel. El usuario está PRESENTANDO el sistema.
2. **Solo local.** Rebuild + reinicio del servidor local en el puerto 3000. Verificación contra `http://localhost:3000`.
3. **NO tocar Neon desde esta VM** (el proxy bloquea el puerto 5432).
4. **NO ejecutar `npm run db:seed`**: es destructivo y borraría el cliente local `yerusa travel` (id `cmx3s0vu40007f2c8kq5t9zm9`). **NO volver a crear el cliente `yerusa travel`.** Los datos de prueba que crees por API/UI los limpias tú mismo al final.
5. Si un 429 RESOURCE_EXHAUSTED aparece: parar y reportar, nunca inventar resultados.
6. Evidencia en `docs/evidencia/` con pares `.png` + `.txt` (telemetría). Numeración: continuar desde el número más alto que exista en `docs/evidencia/` cuando empieces.

## Entorno local y base de datos (leer primero, antes de migrar)

La migración del modelo va con `prisma db push` (mismo flujo que Neon). Antes de tocar el esquema, determina cómo se conecta el servidor local a su base de datos: lee `src/lib/db.ts`, el `DATABASE_URL` de `.env` y comprueba si `127.0.0.1:5433` responde como proxy Postgres local. Aplica `prisma db push` contra la base local que corresponda. Si la base local es inalcanzable desde esta VM, PARA y reporta exactamente eso (qué intentaste y qué error dio); no finjas la verificación y no devuelvas la app a SQLite por tu cuenta.

## 1. Enviar fotos en el chat

- Botón de adjuntar (clip/cámara) en la barra de escritura de `src/components/ChatWorkspace.tsx`: elegir foto de la galería o tomarla con la cámara en móvil (`input type=file accept="image/*"`, con `capture` en móvil).
- Vista previa de la foto antes de enviar (con opción de quitarla).
- La foto se muestra dentro de la burbuja; tocarla la amplía (visor simple / modal).
- Límite de 5 MB por foto, aplicado en cliente y en servidor (rechazar con mensaje claro si se pasa).
- **Almacenamiento**: lo más simple que funcione en staging (Vercel + Neon) sin pasos manuales de panel. Si Vercel Blob se puede provisionar como se hizo con Neon (vía integración de Vercel, comprobable con `vercel env ls` / API), bien. Si no, guardar la imagen en la base de datos (base64) con el límite de 5 MB y documentarlo en RUNLOG. Nunca inventar un servicio de almacenamiento que no existe.

## 2. Compartir una cotización en el chat

- Botón para elegir una cotización propia en la barra de escritura: lista buscable de las cotizaciones del vendedor.
- Al compartirla, el mensaje lleva una **tarjeta** con: número de cotización, cliente, total y moneda, estado, y botón **"Abrir cotización"** (navega al detalle de la cotización).
- Al compartir, el campo de texto se pre-llena con `Carlos, ayúdame con esta cotización` (editable antes de enviar).
- **Permisos (servidor, no solo UI)**: cada vendedor solo puede compartir SUS cotizaciones; el admin ve todas. Reforzar en la ruta de envío de mensajes: verificar que la cotización pertenece al remitente (campo de propietario del modelo Quote, el que use: `assignedTo`/`createdBy`/equivalente) salvo `ADMIN`; si no, `403`. La lista del selector también debe devolver solo las cotizaciones propias del vendedor (admin: todas).

## 3. Modelo de datos

- `ChatMessage` gana tipo (`TEXTO | FOTO | COTIZACION`) con referencia opcional a la cotización (`quoteId`) y campo para la foto (según la decisión de almacenamiento del punto 1). La migración va con `prisma db push`.
- Las fotos y las tarjetas deben persistir igual que los mensajes de texto (regla del usuario: los chats se guardan y no se borran). El seed no destructivo sigue sin borrar mensajes.

## 4. Tiempo real (alcance honesto)

- El mensaje con la foto o la cotización llega al instante por el canal SSE que ya existe (`/api/chat/stream`); Carlos lo abre desde el chat, edita la cotización y el vendedor ve los cambios al abrirla.
- **NO es co-edición simultánea con cursores en vivo**: eso queda fuera de esta ronda y el reporte debe decirlo así, sin prometerlo.

## 5. Verificación (local, Playwright, `0` errores HTTP/consola)

- Enviar una foto (imagen de prueba pequeña) y compartir una cotización; recargar la página y confirmar que ambas siguen ahí y que la tarjeta abre la cotización correcta.
- Verificar que un vendedor NO puede compartir una cotización de otro (`403`): intentar el POST con la sesión del vendedor sobre una cotización ajena y comprobar el `403`.
- Capturas en escritorio (1280) y móvil (390px): compositor con botones de adjuntar/compartir, vista previa, burbuja con foto, tarjeta de cotización, visor ampliado. `overflowPx: 0`, ningún botón `< 42px` en móvil.
- Registrarlo en RUNLOG (sección nueva, después de la sección consolidada de la corrida del chat): qué se implementó, decisión de almacenamiento y por qué, permisos, alcance honesto (sin co-edición), verificación.

## Entrega (resumen final para el coordinador)

1. Qué cambió y dónde (archivos y líneas clave, incluido el esquema).
2. Decisión de almacenamiento de fotos y su justificación.
3. Evidencia de la verificación local (capturas + `403` comprobado + persistencia tras recarga).
4. Confirmación de que `npm run build` compila y el servidor local responde `GET /login → 200`.
5. La frase exacta **ADJUNTOS LISTOS PARA DESPLEGAR** cuando todo esté verificado. Sin redespliegue.
