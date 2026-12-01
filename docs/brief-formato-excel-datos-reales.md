# BRIEF — Formato de cotización según el Excel real de Carlos + datos reales de la empresa
## CRM Yerusa Traveler's (30-nov-2026) — SEGUNDA CORRIDA, sobre el trabajo ya hecho

## Contexto
Proyecto en `/home/hatch/workspace/crm-dgii-pipeline`. Stack: TypeScript strict + Next.js 14 App Router + Prisma 5.22 + SQLite demo (esquema compatible con PostgreSQL) + auth propia + RBAC por servidor. App local en puerto 3000. Staging público: https://crm-yerusa-staging.vercel.app (proyecto Vercel `crm-yerusa-staging`, deploy `--prod`). Diseño institucional premium (azul marino/bronce, Inter + Newsreader).

**Una corrida anterior YA implementó en este mismo árbol:** viajeros por cotización con tarifas por categoría, moneda dual DOP/USD, proyección a futuro, chat interno Mensajes y el pulido estético final (brief en `docs/brief-viajeros-moneda.md`). **NO rehagas esas partes.** Antes de tocar nada, verifica el estado actual: lee la sección de RUNLOG que dejó esa corrida, revisa que la app local compile y que las funciones (viajeros, moneda, proyección, chat) sigan en pie. Tu trabajo es SOLO lo de este brief, más re-pulir las pantallas que toques y re-verificar que todo sigue en verde.

Scripts: `npm run build`, `npm run start`, `db:generate`, `db:push` (no hay carpeta de migraciones; BD demo `prisma/dev.db`), `db:seed`. Relanzar local: `cd /home/hatch/workspace/crm-dgii-pipeline && PORT=3000 nohup npm run start > /tmp/crm-start.log 2>&1 &`.

## Lo que muestran las fotos (cotización real, 30-nov-2026, Orden SO 8112)
- Encabezado: logo Yerusa Traveler's + eslogan "SI TIRAS LA TOALLA, QUE SEA EN LA PLAYA" + dirección "C/ Penetración Norte, Edificio E-25, Res. Jardines del arroyo, Santo Domingo Norte" + web https://yerusatravelers.com + teléfonos 849-459-8092 / 829-594-3158 (WhatsApp).
- Bloque "Vendido A": nombre, compañía, dirección, ciudad y país, teléfono.
- Título "COTIZACION", Fecha, Orden # SO 8112, RNC 133-06837-2, Términos: Contra Entrega, Vendedor: JDJS (código de vendedor).
- Tabla: ARTICULO | DESCRIPCION | CANTIDAD | PRECIO UNIT. | MONTO. Ejemplo: ISLA SAONA MIX | Day pass all inclusive en el Hotel Coral Costa Caribe, jueves 26 de noviembre de 2026, desde las 10:30 hasta las 17:30 | 6 adultos | $70.00 | $420.00. Pie: "**** FIN DE LOS SERVICIOS ****".
- Moneda: DÓLARES ($). Cantidad expresada como "6 adultos". Numeración de órdenes: SO-#### secuencial (esta es la 8112).

## 1. Datos reales de la empresa (YA NO SON DEMO)
- RNC **133-06837-2** (dígitos: 133068372), dirección **C/ Penetración Norte, Edificio E-25, Res. Jardines del arroyo, Santo Domingo Norte**, teléfonos **849-459-8092 / 829-594-3158**, web **yerusatravelers.com**, eslogan **"SI TIRAS LA TOALLA, QUE SEA EN LA PLAYA"**.
- Reemplazar los marcadores demo en `src/lib/constants.ts` (`COMPANY_DEMO`: rnc "101000001", address "Av. Abraham Lincoln No. 402, Piantini...", phone "(809) 555-0190", email "reservas@yerusatravelers.do"), en la semilla (`prisma/seed.ts`: `issuerRnc`, `rncEmisor`), en el pie del login, en la barra superior (el pill "RNC DEMO 101000001" pasa a mostrar el RNC real) y en cualquier otro sitio visible (busca con grep `101000001`, `555-0190`, `reservas@`, `Abraham Lincoln` y reemplaza cada aparición visible). El valor por defecto `issuerRnc` del modelo Invoice pasa a "133068372". El RNC se muestra formateado "133-06837-2" donde se vea.
- La marca DEMO queda SOLO donde describe simulación real (envío e-CF simulado, datos de prueba), NO en la identidad de la empresa.
- Actualizar `docs/datos-reales-vs-demo.md` y marcar el RNC como ya entregado en el checklist de 10 pasos de `/configuracion`. Los demás pasos siguen pendientes: certificado .p12, certificación de emisor, secuencias NCF autorizadas, clave OFV.

## 2. Hoja imprimible de la cotización = su formato, mejorado
- Encabezado con logo + eslogan + dirección + teléfonos + web.
- Bloque "Vendido a" (nombre, compañía/contacto, dirección, teléfono del cliente — usa los campos que ya existen en el modelo Client; NO inventes ciudad/país si no hay campo para ello).
- Título COTIZACION; Fecha, Orden # (SO-####, ver punto 3), RNC de la empresa, Términos, Vendedor (ver punto 5).
- Tabla ARTICULO | DESCRIPCION | CANTIDAD | PRECIO UNIT. | MONTO; pie "FIN DE LOS SERVICIOS".
- Mantener el estilo institucional del CRM (azul marino/bronce, Inter + Newsreader), NO copiar el naranja del Excel.
- La cantidad muestra "6 adultos" cuando la línea tiene precios por categoría (con el desglose por categoría debajo o en la descripción, como ya está especificado para viajeros).
- La hoja debe servir para enviar al cliente tal cual, sin pasar por Excel.

## 2B. Tres mejoras del estudio del Excel (van en esta corrida, antes del pulido)

1. **Fecha y horario por SERVICIO (por línea), no solo fecha de viaje por cotización.** En el Excel, la fecha y el horario viven en la descripción del servicio: "Day pass all inclusive en el Hotel Coral Costa Caribe, jueves 26 de noviembre de 2026, desde las 10:30 hasta las 17:30". Un day pass tiene su fecha y sus horas; un hotel tiene entrada/salida. Añade a `QuoteItem` dos campos opcionales: fecha del servicio y horario (desde/hasta, texto libre corto). En el formulario de la línea se capturan junto a la descripción, y en la hoja imprimible se muestran dentro de la descripción, igual que en su Excel. La fecha de viaje de la cotización se mantiene como referencia general del viaje.
2. **La aritmética impresa debe ser idéntica a la de su Excel.** En su Excel: CANTIDAD × PRECIO UNIT. = MONTO por línea, sin línea de impuesto visible en la cotización (su ejemplo: 6 × $70 = $420, sin ITBIS desglosado). La hoja imprimible del CRM debe mostrar subtotal, ITBIS (solo cuando la línea es gravada) y total de forma que Carlos reconozca sus números: si la línea es exenta, no aparece ITBIS; si es gravada, el ITBIS se desglosa y el total cuadra. El cálculo interno ya existe (`computeQuoteTotals`); esto es solo presentación fiel en la hoja. Para líneas con precios por categoría, la cantidad muestra "6 adultos" (o "3 adultos, 2 niños") y el monto es el total compuesto, con el desglose por categoría visible.
3. **Bloque "Vendido a" completo en la hoja.** Nombre, compañía, dirección, ciudad y país, teléfono del cliente: verificar que todos esos datos del cliente salen en la hoja imprimible. El modelo Client tiene nombre, contacto/compañía, dirección (un solo campo de texto, que en la práctica contiene ciudad y país), teléfono, correo y RNC/cédula — NO hay campos separados de ciudad y país; muestra la dirección tal cual y NO inventes una separación. Si algún dato existente falta en la vista de impresión, añadirlo.

## 3. Numeración de cotizaciones SO-####
- Añadir en `/configuracion` (o en la creación de la cotización) prefijo y próximo número configurables: prefijo **SO**, próximo número **8113** (continúa su secuencia real; la 8112 ya existe en Excel). Persistencia: modelo `Setting` (clave/valor) o equivalente mínimo, con ruta API solo-admin y UI en `/configuracion`.
- La cotización lleva un número visible al cliente `orderNumber` (SO-8113, SO-8114...) generado desde esa configuración, secuencial y sin duplicados (generar en transacción). El número interno COT-2026-#### sigue existiendo como referencia interna. El número que ve el cliente (lista, detalle, hoja imprimible, encabezado "Orden #") es el SO-####.

## 4. Términos
El campo de términos de la cotización debe ofrecer **"Contra Entrega"** como opción habitual (además de texto libre; p. ej. datalist o selector con opción personalizada).

## 5. Vendedor: código/iniciales
- Añadir soporte de código/iniciales de vendedor en el perfil de usuario (campo `sellerCode` nullable en User, editable en `/usuarios`), visible en la hoja imprimible: "Vendedor: <nombre>" y "(<código>)" cuando exista.
- **NO inventar el nombre completo de JDJS: solo el código.** NO crear un usuario JDJS. En la semilla, dejar los códigos vacíos (no inventar códigos para los usuarios demo).

## 6. PROHIBIDO: sembrar la clienta de la foto
La cotización de la foto es de una clienta real (Sheila Raposo, Melcom SRL). **NO la copies a la semilla ni a ningún dato de prueba.** La demo sigue con sus clientes ficticios marcados (DEMO).

## 7. Re-pulido de las pantallas tocadas
Como este cambio llega después del pulido de la corrida anterior, re-aplica el pulido (mismas reglas: misma paleta, mismas tipografías, misma estructura; sin colores vivos, degradados, ilustraciones, emojis ni animaciones llamativas) a cada pantalla que toques: hoja imprimible, login, barra superior, `/configuracion`, lista y detalle de cotizaciones. Capturas antes/después de esas pantallas.

## Verificación exigida (no declares hecho lo que no verificaste)
1. **Capturas REALES** de cada pantalla tocada (escritorio 1280×800 y 1366×768 + móvil 390×844, con scroll) en `docs/evidencia/`, siguiendo la serie (NO sobrescribas evidencia existente; continúa la numeración), cada una con su `.txt` de telemetría (`overflowPx: 0`, `tableOverflows: []`, sin botones <42px en móvil). Mínimo: hoja imprimible con el formato nuevo (escritorio + móvil), login con datos reales, panel con RNC real en la barra superior, `/configuracion` con el RNC marcado como entregado y la numeración SO, detalle de cotización con Orden # SO-####.
2. **Comparación con la foto del Excel:** la hoja imprimible tiene el mismo contenido (encabezado, Vendido a, tabla, pie) con mejor presentación. Anótalo explícitamente en tu reporte. Verificar además: cada línea muestra su fecha y horario de servicio cuando los tiene; la aritmética impresa cuadra como en su Excel (cantidad × precio = monto; ITBIS solo si hay líneas gravadas; exentas sin ITBIS visible); el bloque "Vendido a" trae nombre, compañía, dirección, teléfono.
3. **RNC real:** verifica que 133-06837-2 aparece en la hoja, en la barra superior y en `/configuracion`, y que **101000001 ya NO aparece en ningún sitio visible** (grep en todo `src/` + capturas).
4. **Numeración:** verifica que el próximo número de orden es SO-8113 (crea una cotización de prueba y confirma el número; la prueba se elimina con el re-seed).
5. **Regresión completa en verde:** viajeros (3 adultos + 2 niños, RD$199.000 de control), moneda USD→factura DOP, proyección (números de control), chat (admin↔vendedor, 403 entre vendedores, badge de no leídos), login admin/vendedor, RBAC, sin errores HTTP ni de consola.
6. **Rebuild + reinicio local:** `npm run build`, arrancar en puerto 3000, `GET /login` → 200.
7. **Re-seed LIMPIO DESPUÉS de toda la regresión** (`npm run db:seed`). Verificar con captura que los datos reales aparecen y que la demo sigue con clientes (DEMO) sin Sheila Raposo.
8. **Redespliegue a la MISMA URL pública** (`crm-yerusa-staging`, https://crm-yerusa-staging.vercel.app, deploy `--prod`) con la base de datos re-seedeada. Verificar en vivo: `GET /login` → 200 y un marcador del nuevo CSS. Notas: el CLI de Vercel es efímero — si falta, `npm install -g vercel` y desplegar con `node /usr/lib/node_modules/vercel/dist/vc.js deploy --prod --yes`; el token vive en `~/.local/share/com.vercel.cli/auth.json` (usuario `flash5158`). Verificar el contenido en vivo después del deploy, no fiarse del exit code.
9. **Registro:** consolida en `RUNLOG.md` UNA SOLA sección "Viajeros por cotización + moneda dual + proyección + chat + formato Excel real + pulido final 30-nov" — reescribe/amplía la sección que dejó la corrida anterior para que toda la entrega lea como una sola sección, con la nota "Formato de cotización según el Excel real de Carlos (SO 8112, 30-nov-2026)". Actualiza `DELIVERY.md` si hace falta. **Un solo despliegue final y una sola sección de RUNLOG para las seis partes; no anuncies una entrega separada.**

## EL ESTÁNDAR
Nivel JPMorgan: elegancia sobria, todo alineado y medido, nada que grite ni que se vea barato. Y: **realista y útil en entornos reales** — la hoja imprimible debe reemplazar el Excel de Carlos, no ser un formato más.

## LÍMITES (estrictos)
- No cambies la lógica de negocio existente, ni la facturación DGII, ni los permisos por rol, ni las credenciales demo, ni el diseño premium salvo lo especificado, ni el esquema de la base de datos de forma incompatible con PostgreSQL.
- No generes otro logo: el oficial es `public/brand/logo.webp`.
- No inventes ningún dato real de Yerusa Traveler's ni de Carlos La Hoz más allá de los dados en este brief. No siembres a Sheila Raposo ni a Melcom SRL.
- Sin API de tasas en vivo. Sin cambios al XML e-CF.
- Si devuelves un error de cuota (429 RESOURCE_EXHAUSTED), NO inventes el resultado: detente y repórtalo tal cual.
