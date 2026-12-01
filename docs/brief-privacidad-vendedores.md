# Brief — Privacidad de vendedores: nadie ve los proyectos de otro (solo Carlos ve todo)

## Contexto y estado (30-nov-2026, ~16:51 EST)

Proyecto: `~/workspace/crm-dgii-pipeline`. Stack: TypeScript strict + Next.js 14 (App Router) + Prisma + auth propia + RBAC + SSE. Servidor local en `http://localhost:3000` (`GET /login` → `200`).

Orden del usuario, repetida tres veces, prioridad máxima: **"Los vendedores no pueden ver los proyectos de otro vendedor. Solo Carlos puede verlos todos. A los vendedores no le debe aparecer lo del otro."**

"Proyectos" = clientes, cotizaciones, facturas, túnel, reportes, resumen y actividad: nada de otro vendedor debe aparecerle a un vendedor. Solo Carlos (ADMIN, `admin@yerusatravelers.do`) ve todo.

Lo que el coordinador YA verificó en el código (en el papel está bien; ahora hay que PROBARLO como vendedor real): las listas (clientes, cotizaciones, facturas, túnel) usan `clientOwnerScope` (vendedor = solo `assignedToId` propio); los detalles por ID usan `findAuthorizedClient/Quote/Invoice` (403 si es de otro); el resumen separa `equipo=null` para vendedor; actividad y reportes/export están limitados a su cartera; `/usuarios` es solo ADMIN. El usuario lo repite, así que algo debe estar viéndose: hay que encontrarlo.

Contexto de la ronda: corre la corrida AGY del pulido de `/mensajes` (estilo Telegram, brief `docs/brief-chat-ui-movil-cierre.md`, evidencia desde la 111) y están escritos los briefs de adjuntos del chat (`docs/brief-chat-adjuntos.md`) y de la auditoría completa (`docs/brief-auditoria-web-completa.md`). ORDEN DE EJECUCIÓN: primero la corrida del chat, después ESTA (privacidad), después adjuntos, y la auditoría LA ÚLTIMA. NO empieces hasta que la corrida del chat haya terminado (su log debe mostrar el resumen final). NO toques sus archivos mientras no haya terminado.

## REGLAS DURAS

1. **NO redesplegar.** Nada de `vercel deploy`, nada de variables en Vercel. El usuario está PRESENTANDO el sistema.
2. **Solo local.** Rebuild + reinicio del servidor local en el puerto 3000 si hace falta. Verificación contra `http://localhost:3000`.
3. **NO tocar Neon desde esta VM** (el proxy bloquea el puerto 5432).
4. **NO ejecutar `npm run db:seed`**: es destructivo y borraría el cliente local `yerusa travel` (id `cmx3s0vu40007f2c8kq5t9zm9`). **NO volver a crear el cliente `yerusa travel`.** Los datos de prueba que crees por API/UI los limpias tú mismo al final.
5. Si un 429 RESOURCE_EXHAUSTED aparece: parar y reportar, nunca inventar resultados.
6. Evidencia en `docs/evidencia/` con pares `.png` + `.txt` (telemetría). Numeración: continuar desde el número más alto que exista en `docs/evidencia/` cuando empieces.

## 1. Probar como vendedor real (Mateo Almonte)

Iniciar sesión como vendedor demo (`vendedor@yerusatravelers.do` / `[contraseña demo eliminada en la versión final]`, Mateo Almonte) y recorrer TODAS las pantallas, con capturas en escritorio (1280) y móvil (390px):
resumen, túnel, clientes (lista y dossier), cotizaciones (lista y detalle), facturas (lista y detalle), reportes (incluido export CSV), actividad, mensajes, configuración.

En cada una, buscar cualquier rastro de otro vendedor:
- Nombres en filtros o desplegables de "Vendedor".
- Totales del equipo, ranking, comparativas.
- Clientes o cotizaciones ajenas en búsquedas o listados.
- Enlaces que lleven a un registro ajeno.
- La pestaña "Equipo" del resumen (verificar que el vendedor no la ve).

## 2. Acceso directo por URL/ID (la prueba decisiva)

Con consultas de solo lectura a la base local, identificar un cliente, una cotización y una factura cuyo propietario sea Carlos (ADMIN) u otro vendedor, y una de Mateo. Como Mateo, intentar abrir por URL directa y por API el cliente, la cotización y la factura ajenos: debe dar **403** (o redirección sin dato), NUNCA el dato. Probar también el acceso por API (`GET /api/clients/[id]`, `/api/quotes/[id]`, `/api/invoices/[id]`) con la sesión de Mateo. Anotar el status exacto de cada intento.

## 3. Corrección de fugas

Cada fuga que aparezca se corrige **EN EL SERVIDOR** (el filtro no es solo esconder en la UI: la ruta API debe denegar o filtrar), con prueba de antes/después (captura + status antes y después).

## 4. Verificar que Carlos sigue viendo TODO

Iniciar sesión como admin (`admin@yerusatravelers.do` / `[contraseña demo eliminada en la versión final]`, Carlos La Hoz) y confirmar que ve todos los clientes, cotizaciones, facturas, el túnel completo, el resumen con equipo, los reportes y la actividad sin cambios (capturas de control).

## 5. Chat y selector de cotizaciones

- El chat grupal "Equipo" es comunicación del equipo y ahí los vendedores sí se ven entre ellos **por diseño**; los "proyectos" (datos de trabajo) son lo que queda prohibido.
- Si algún dato de proyecto se cuela en el chat grupal, eso SÍ es fuga y se corrige.
- El selector de cotizaciones para compartir en el chat (función nueva, brief `docs/brief-chat-adjuntos.md`, aún no implementada cuando corre esta prueba) debe listar SOLO las cotizaciones propias del vendedor; un intento de compartir una ajena da 403. Esa verificación corresponde a la corrida de adjuntos; aquí solo se deja constancia del requisito y se verifica que el modelo de propiedad de cotizaciones lo permite (campo de propietario del modelo Quote).

## RUNLOG

Añadir una sección en `RUNLOG.md` (después de la sección consolidada de la corrida del chat) con: la lista de pantallas probadas con el resultado de cada una, las fugas encontradas y corregidas (antes/después), la confirmación de que Carlos sigue viendo todo, y el requisito del selector de cotizaciones.

## Entrega (resumen final para el coordinador)

1. Lista de pantallas probadas con el resultado de cada una.
2. Fugas encontradas y corregidas (con evidencia de antes/después) o confirmación de que no había ninguna.
3. Capturas de la sesión de Mateo antes/después + control de Carlos.
4. Confirmación de que `npm run build` compila y el servidor local responde `GET /login → 200`.
5. La frase exacta **PRIVACIDAD VERIFICADA** cuando todo esté comprobado. Sin redespliegue.
