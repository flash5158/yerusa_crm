# BRIEF — Viajeros por cotización + moneda dual DOP/USD
## CRM Yerusa Traveler's (30-nov-2026)

## Contexto
Proyecto en `/home/hatch/workspace/crm-dgii-pipeline`. Stack: TypeScript strict + Next.js 14 App Router + Prisma 5.22 + SQLite demo (esquema compatible con PostgreSQL) + auth propia + RBAC por servidor. App local en puerto 3000. Staging público: https://crm-yerusa-staging.vercel.app (proyecto Vercel `crm-yerusa-staging`, deploy `--prod`). Diseño institucional premium recién entregado (azul marino/bronce, Inter + Newsreader): NO lo toques salvo para integrar la funcionalidad nueva con los mismos estilos y clases existentes (`.mobile-bottom-nav`, `.mobile-data-card`, `desktop-table-only` / `mobile-cards-only`).

Scripts: `npm run build`, `npm run start`, `db:generate` (prisma generate), `db:push` (prisma db push — NO hay carpeta de migraciones, la BD demo es `prisma/dev.db`), `db:seed` (tsx prisma/seed.ts). Relanzar local: `cd /home/hatch/workspace/crm-dgii-pipeline && PORT=3000 nohup npm run start > /tmp/crm-start.log 2>&1 &`.

## PARTE A — Viajeros por cotización, con tarifas por categoría

### A1. Modelo nuevo `QuoteTraveler` (Prisma; `prisma db push` para la demo; tipos compatibles PostgreSQL)
Campos: `id`, `quoteId` (relación con cascade), `fullName` (obligatorio), `docType` (CEDULA | PASAPORTE), `docNumber` (opcional), `birthDate` (DateTime, opcional), `category` (ADULTO | NINO | INFANTE), `relationship` (TITULAR | CONYUGE | HIJO | PADRE_MADRE | OTRO), `order` (Int). Añadir a `Quote`: relación `travelers QuoteTraveler[]` y `travelDate DateTime?` (opcional).
Regla de edad (a la fecha del viaje, o a la fecha de emisión si no hay fecha de viaje): ADULTO 12 años o más, NIÑO 2–11, INFANTE 0–1. La categoría es sugerida por la edad calculada pero editable manualmente (cambio manual permitido; si la categoría elegida no coincide con la edad, mostrar la edad calculada junto al selector, no bloquear).
Validaciones API: al menos 1 viajero por cotización en POST; documento único dentro de la misma cotización (mismo tipo + número no se repite; el documento puede repetirse en otra cotización distinta).

### A2. Tarifas por categoría en cada línea (`QuoteItem`)
Añadir `priceAdult Float?`, `priceChild Float?`, `priceInfant Float?` (opcionales, nullable).
Total de línea = adultos×priceAdult + niños×priceChild + infantes×priceInfant CUANDO los precios por categoría están definidos (al menos uno); si no lo están, comportamiento actual (precio único × cantidad). Los conteos de adultos/niños/infantes salen de la lista de viajeros de la cotización. El ITBIS se mantiene por línea (gravado 18% / exento) calculado sobre el total de la línea. Los totales de la cotización (subtotal gravado/exento, ITBIS, total) se recalculan igual que hoy, solo cambia cómo se compone cada línea.
**Punto único de matemática:** `computeQuoteTotals` en `src/lib/quotes.ts` es la fuente de verdad del servidor; `QuoteItemsEditor.tsx` la duplica en cliente — AMBAS deben aprender precios por categoría (y moneda, Parte B). No dejes dos matemáticas divergentes.

### A3. Titular sugerido
Si el cliente es PERSONA (Persona física / Viajero), el formulario sugiere al titular como primer viajero (nombre y documento del cliente, editable). Si el cliente es EMPRESA, la lista de viajeros empieza vacía (viaje corporativo: los viajeros son empleados).

### A4. API
- POST `/api/quotes` y PATCH `/api/quotes/[id]`: aceptar `travelers` anidados y `travelDate`; crear/reemplazar viajeros en la misma transacción que las partidas. PATCH sin array `travelers` NO toca los viajeros existentes; PATCH con array los reemplaza (validar ≥1 y documentos únicos). PATCH sigue bloqueando editar partidas si hay factura activa (regla existente, no la toques).
- GET (lista y detalle): incluir `travelers` ordenados + `travelDate` + moneda/tasa. Añadirlos a `findAuthorizedQuote` en `src/lib/access.ts` (hoy incluye client, createdBy, items, invoices).
- **Conversión cotización aceptada → factura (punto crítico, dos caminos):** la conversión principal es `src/app/api/quotes/[id]/convert/route.ts`: copia los totales guardados de la cotización (`subtotalTaxable`, `itbisAmount`, `total`) y cada línea con su `lineSubtotal/lineItbis/lineTotal` guardados, SIN recomputar cantidad×precio; el XML e-CF usa `lineSubtotal` como monto y `unitPrice` como precio unitario. Por eso, para una línea con precios por categoría, el `unitPrice` guardado debe cumplir cantidad×unitPrice = lineSubtotal (p. ej. cantidad 1 × precio = subtotal compuesto, con el desglose por categoría en la descripción), o la factura y el XML quedarían inconsistentes. Para cotizaciones USD, la ruta convert DEBE convertir línea por línea con la tasa guardada (regla de redondeo de B3) en vez de copiar los totales USD tal cual — una factura DOP con cifras USD sería un error fiscal. El segundo camino, `src/app/api/invoices/route.ts` con `quoteId`, SÍ revalida las líneas como `QuoteItemInput` y recomputa con `computeQuoteTotals`: adáptalo para que una línea con precios por categoría (o en USD) llegue con su total compuesto exacto. Verifica ambos caminos con el ejemplo de control. La factura sigue siendo por el titular como comprador (un comprobante, un RNC/cédula — norma DGII, no se toca). Los viajeros NO alteran la lógica DGII: ni NCF, ni tipos de comprobante, ni XML e-CF. Solo se puede añadir el conteo de viajeros a las notas de la factura si ya existe un campo de notas para ello; si no existe, no inventar cambios en la factura.

### A5. Interfaz (mismo sistema de diseño, sin cambiar paleta ni tipografía)
- Editor de viajeros dentro del formulario de cotización (`QuoteFormModal.tsx` + componente nuevo si hace falta): añadir/quitar, campos en línea (nombre, tipo+número de documento, fecha de nacimiento, categoría con edad calculada visible, parentesco), botón táctil.
- Resumen en el encabezado de la cotización: "5 viajeros: 3 adultos, 2 niños" (contar solo categorías presentes).
- Detalle de cotización (`QuoteDetailView.tsx`): tabla de viajeros (nombre, documento, edad a la fecha del viaje, categoría, parentesco) y en cada línea con precios por categoría el desglose (3× RD$45.000 + 2× RD$32.000).
- Hoja imprimible de la cotización: lista de viajeros con su tarifa por persona donde aplique.
- Móvil 390px: editor y lista como tarjetas apiladas, botones táctiles ≥44px, sin scroll horizontal (reutiliza los patrones `mobile-cards-only` / `.mobile-data-card`).

### A6. Demo (semilla)
Actualizar la cotización de ejemplo COT-2026-0001 "Familia Pérez Santana (DEMO)" (Paquete Punta Cana) con 4 viajeros demo marcados (2 adultos + 2 niños, nombres claramente de prueba con (DEMO)) y precios por categoría en su línea 1, **manteniendo los totales EXACTOS de hoy** (subtotal 66500, ITBIS 11970, total 78470; la factura FAC-2026-0001 de la semilla refleja esos mismos totales): línea 1 subtotal 58500 = 2×19500 (adultos) + 2×9750 (niños); línea 2 traslados 8000 queda con precio único (es por vehículo/grupo, no por persona). Fechas de nacimiento demo que den las edades correctas a la fecha de viaje (usa fecha de viaje = ~30 días desde la siembra). La cotización corporativa COT-2026-0002 (18 ejecutivos) también debe cumplir la validación de ≥1 viajero: añade 1–2 viajeros demo como delegados del grupo, marcados (DEMO). NO inventar datos reales de la empresa ni del cliente real. El re-seed debe seguir siendo limpio y documentado (`docs/datos-reales-vs-demo.md` si hace falta).

## PARTE B — Moneda dual DOP / USD

### B1. Selector de moneda en la cotización
Campo `currency` en `Quote`: DOP | USD, por defecto DOP. Toda la matemática de la cotización (líneas, tarifas por categoría, subtotales, ITBIS 18%, total) se hace en la moneda elegida y se muestra con su símbolo (RD$ / US$). Añade formato de moneda por símbolo donde hoy se usa `formatDOP` (sin romper las vistas existentes en DOP).

### B2. Tasa de cambio guardada en la cotización
Campo `exchangeRate Float?` en `Quote` (DOP por 1 USD). Cuando la moneda es USD, el formulario EXIGE la tasa y queda congelada en la cotización, para que la conversión no cambie después. NO se consulta ninguna tasa en vivo ni API: la agencia escribe la tasa del día. Poner una pista en el formulario de dónde sale la tasa (p. ej. "Tasa del día, Banco Central"), sin inventar valores ni precargar una tasa como si fuera real.

### B3. La factura siempre sale en DOP (norma DGII)
Al convertir una cotización USD aceptada → factura, los montos se convierten con la tasa guardada y la factura queda en DOP, dejando constancia del total original en USD y de la tasa usada (en las notas/campos de referencia de la factura si ya existen; si no existen, mostrarlo en el detalle de la factura sin tocar el XML e-CF). **Regla de redondeo: convertir línea por línea con la tasa, redondear a 2 decimales, y los totales son la suma de las líneas convertidas.** Documentar la regla en el código (comentario en `src/lib/quotes.ts` o donde se implemente) y verificarla con el ejemplo de control: cotización US$1.000 con tasa 62,50 → factura RD$62.500,00; y una línea con ITBIS para verificar que el ITBIS convertido cuadra (ITBIS en DOP = 18% del subtotal gravado convertido, con el redondeo línea por línea).

### B4. Panel y reportes
Los ingresos facturados siguen en DOP (las facturas son DOP por ley). Las cotizaciones se muestran agrupadas por moneda o con su equivalente en DOP usando la tasa guardada de cada una; no mezclar monedas en una sola cifra sin decirlo. Revisa DashboardView, QuotesList y ReportsView: si algún total mezcla cotizaciones DOP y USD, sepáralo por moneda o muestra el equivalente en DOP etiquetado como tal.

### B5. Demo
Añadir una cotización de ejemplo en USD (paquete Miami en dólares, marcada DEMO, con su tasa guardada — usa 62,50 como tasa demo, etiquetada como demo) junto a las de DOP. La cotización Punta Cana de viajeros queda en DOP.

### B6. Hoja imprimible
La hoja imprimible de la cotización muestra la moneda, la tasa y el equivalente en DOP cuando es USD.

### B7. Móvil 390px
El selector de moneda y el campo de tasa deben ser usables a pulgar (≥44px), sin scroll horizontal.

## PARTE C — Proyección a futuro (nueva sección del panel ADMIN, y en Reportes si encaja)

### C1. Dato honesto de partida (verificado en la base demo, NO lo ocultes)
NO hay meses de historia. Toda la demo son ~10 días (20–30 nov 2026): 2 facturas por RD$131.570, 3 cotizaciones por RD$875.470, 6 clientes. Por eso la gráfica de 12 semanas hoy tiene una sola barra. **NO inventes meses de historia falsos para rellenar la gráfica.** La proyección se calcula con lo que haya y dice claramente lo que le falta. **La semilla NO se amplía con historia inventada.**

### C2. Fuente de datos: la propia base (facturas reales del CRM)
Totales mensuales facturados (las facturas son DOP por ley), cierres por mes, valor del túnel activo por etapa, tasa de cierre histórica. Si una cotización USD se convierte, su factura ya quedó en DOP con su tasa guardada: la proyección es en DOP.

### C3. Fórmulas (mostrarlas en la pantalla, junto a la gráfica, para que cualquiera vea de dónde sale cada número)
- Promedio mensual facturado = Σ facturado / meses con facturación.
- Proyección próximos 6 meses a ritmo actual = promedio mensual × 6.
- Tendencia por regresión lineal (mínimos cuadrados) sobre los meses con datos, SOLO si hay 3 meses o más. Con menos de 3 meses, la gráfica muestra solo el ritmo actual y avisa: "La tendencia necesita al menos 3 meses de historia".
- Valor esperado del túnel = valor del túnel activo × tasa de cierre histórica (cerradas / (cerradas + perdidas)).
- Proyección combinada del próximo mes = ritmo mensual + valor esperado del túnel que puede cerrar.

### C4. Gráfica
Barras por mes real + meses proyectados en otro tono con marca "PROYECCIÓN", línea de tendencia cuando aplique, y aviso visible: "Estimación basada en el historial registrado. No es una promesa de ingresos." Mientras los datos sean demo, la sección lleva marca DEMO y la nota "Cifras con datos de prueba". Moneda: DOP.

### C5. Números de control (recalcúlalos y confírmalos con los datos demo actuales)
2 facturas, RD$131.570 en un solo mes → promedio = RD$131.570/mes; proyección 6 meses = RD$789.420 a ritmo actual; sin tendencia por falta de meses; valor esperado del túnel = RD$1.437.000 × 2/(2+1) = RD$958.000; proyección combinada del próximo mes = RD$131.570 + RD$958.000 = RD$1.089.570. Si tus consultas dan otros insumos (otros totales, otro conteo de cerradas/perdidas), anota los números reales que encontraste y explica la diferencia; no fuerces los números de control.

### C6. Móvil 390px
Gráfica y cifras legibles, sin scroll horizontal.

## PARTE D — Chat interno "Mensajes" (admin ↔ vendedores + grupal)

### D1. Hilos: dos tipos
- DIRECTO: admin (Carlos La Hoz) ↔ un vendedor, un hilo por vendedor.
- GRUPAL: un solo hilo "Equipo" con todos los usuarios activos.
- NO hay directos entre vendedores: cada vendedor solo habla con Carlos y con el grupo.

### D2. Permisos (servidor, en cada ruta API, como el resto del CRM)
El admin ve todos los hilos directos + el grupal. Cada vendedor ve SOLO su directo con Carlos + el grupal. Un vendedor que pida el hilo de otro vendedor recibe 403/404. Al desactivar un usuario, sus hilos quedan visibles para el admin pero el usuario desactivado ya no recibe ni envía (sus rutas devuelven 403).

### D3. Modelo (Prisma; `prisma db push`; compatible PostgreSQL)
- `ChatThread`: id, tipo DIRECTO|GRUPAL, createdAt. Los directos se identifican por la pareja (adminId, sellerId): no se duplica el hilo si ya existe (búsqueda por la pareja antes de crear; índice único sobre la pareja o chequeo en transacción).
- `ChatMessage`: id, threadId (cascade), senderId, texto, createdAt. Solo texto en esta versión (sin archivos ni voz).
- Lectura: marca de lectura por usuario e hilo (p. ej. `ChatThreadRead`: threadId, userId, lastReadAt) para el contador de no leídos; no leídos = mensajes del hilo posteriores a lastReadAt y no enviados por el propio usuario.

### D4. Funcionalidad
Enviar y leer mensajes, con hora y nombre del remitente, y contador de no leídos por hilo (badge en la lista y en la barra lateral). Actualización automática sin recargar la página: reutilizar el patrón que ya existe en el CRM (SSE de `/api/pipeline/stream/route.ts` + `src/lib/pipeline-events`) o polling corto, lo que encaje mejor con la arquitectura actual. Al abrir un hilo, los mensajes se marcan como leídos para ese usuario. La creación de hilos directos ocurre automáticamente al crear un vendedor (`src/app/api/users/route.ts`) o al primer mensaje; no hace falta pantalla de administración de hilos. El hilo grupal existe para todos los usuarios activos (un vendedor nuevo entra al grupal automáticamente).

### D5. Interfaz (mismo diseño institucional)
Nueva sección "Mensajes" en la barra lateral (`src/components/AppShell.tsx`, junto a las secciones existentes `navCommercial` / `navFiscal` / Administración), con badge de no leídos en bronce. El admin ve la lista: un hilo por vendedor (con su nombre) + "Equipo (grupal)". El vendedor ve: "Carlos La Hoz (Dirección)" + "Equipo (grupal)". Vista de conversación con burbujas sobrias, caja de texto y botón enviar. Ruta nueva (p. ej. `/mensajes`). En móvil 390px: lista de hilos primero, conversación a pantalla completa al entrar, botón para volver, teclado y botones táctiles (≥44px), sin scroll horizontal.

### D6. Demo (semilla)
Sembrar UN mensaje demo en el hilo grupal y UNO en el directo admin↔Mateo Almonte, ambos marcados (DEMO) y con contenido neutro de trabajo (ej. "Bienvenidos al chat del equipo (DEMO)"). No inventar conversaciones largas ni atribuir frases reales a Carlos.

## PARTE E — Pulido estético final (ESTE PASE VA AL FINAL, después de A–D, para que las pantallas nuevas también queden pulidas)

Es un pase de pulido sobre el diseño institucional actual, NO una nueva dirección: misma paleta (azul marino/bronce), mismas tipografías (Inter + Newsreader), misma estructura. El listón sigue siendo la puerta JPMorgan: todo debe sentirse como el terminal de una institución financiera seria.

1. **Jerarquía y ritmo:** escala de espaciado consistente, más aire donde hace falta, divisores finos (hairlines) en vez de bordes gruesos, secciones claramente separadas sin ruido.
2. **Tipografía:** afinar la escala (títulos serif, etiquetas en mayúsculas con tracking medido, cifras siempre con tabular-nums), alturas de línea y pesos consistentes en todas las pantallas.
3. **Tarjetas y superficies:** sombras sutiles en capas, radios consistentes, bordes refinados; los KPI con su delta/tendencia en color sobrio y discreto.
4. **Tablas y datos:** hover de fila sutil, encabezados fijos donde haya scroll, alineación numérica a la derecha, estados vacíos elegantes (sin ilustraciones decorativas).
5. **Botones y controles:** jerarquía clara (primario azul marino, secundario con borde, fantasma), alturas y radios consistentes, focus visible sobrio, transiciones cortas (150–200 ms, ease) sin rebotes ni efectos llamativos.
6. **Barra lateral y barra superior:** estados activos refinados, etiquetas de sección medidas, avatar/iniciales sobrias para usuarios (chat y equipo), punto de estado discreto, badges de no leídos en bronce.
7. **Gráficas:** un solo lenguaje de gráficas en toda la app (evolución de 12 semanas y proyección nueva): rejilla fina, etiquetas legibles, colores solo azul marino, bronce y un verde apagado para lo positivo.
8. **Inicio de sesión:** afinar espaciados y la tarjeta de credenciales demo, sin cambiar su contenido.
9. **Rendimiento ligero:** revisar la carga de fuentes (si Inter/Newsreader vienen de Google Fonts, pasar a next/font autoalojado), evitar saltos de layout al cargar, y que el logo webp siga optimizado. Sin cambiar arquitectura ni añadir dependencias pesadas.

**Prohibido en este pase:** colores vivos, degradados, ilustraciones decorativas, emojis, animaciones llamativas, cambiar la paleta, cambiar las tipografías o reordenar la estructura de las pantallas. Formalidad institucional ante todo.

## Verificación exigida (no declares hecho lo que no verificaste)
1. **Capturas REALES** de cada pantalla tocada (escritorio 1280×800 y 1366×768 + móvil 390×844, con scroll) en `docs/evidencia/`, siguiendo la serie (la última es la 75; NO sobrescribas la 50–75; usa 76 en adelante), cada una con su `.txt` de telemetría (`overflowPx: 0`, `tableOverflows: []`, sin botones <42px en móvil). Pantallas mínimas: formulario de cotización con editor de viajeros + selector de moneda, detalle de cotización con tabla de viajeros y desglose por categoría, hoja imprimible, lista de cotizaciones con moneda, sección de Proyección en el panel admin (escritorio y móvil, con fórmulas y aviso visibles), Mensajes: lista de hilos (admin y vendedor) y conversación (escritorio y móvil), móvil del formulario y del detalle. **Pulido (Parte E): capturas ANTES/DESPUÉS de cada pantalla pulida** (mismas vistas, mismo viewport) para que el cambio se vea.
2. **Regresión funcional sobre la app LOCAL** (la de Vercel tiene la BD en solo lectura; usa Playwright como en la corrida anterior o API + UI):
   - Crear cotización DOP con **3 adultos + 2 niños** y tarifas distintas por categoría; verificar la matemática línea por línea. **Ejemplo de control: 3 adultos × RD$45.000 + 2 niños × RD$32.000 = RD$199.000 en esa línea** (sin ITBIS si es exenta, o con ITBIS 18% = RD$35.820 si es gravada — verifica el caso que construyas y anota los números exactos).
   - Convertir a factura y verificar que el total de la factura es IDÉNTICO al de la cotización, línea por línea.
   - Verificar que un niño que cumple 12 años antes de la fecha del viaje cambia de categoría (sugerencia NIÑO → ADULTO).
   - Crear cotización **USD con 2 adultos + 1 niño** y tarifas por categoría; verificar la matemática en USD; convertir a factura y verificar que la factura en DOP es exactamente total USD × tasa con la regla de redondeo línea por línea (control: US$1.000 @ 62,50 → RD$62.500,00).
   - Verificar que una cotización DOP sin viajeros por categoría (precio único) sigue funcionando igual que antes.
   - Verificar la Proyección con los números de control de la Parte C (promedio, 6 meses, valor esperado del túnel, combinada del próximo mes; sin tendencia por falta de meses; aviso de estimación visible).
   - **Chat:** el admin envía un mensaje al vendedor y el vendedor lo ve; el vendedor responde y el admin lo ve; el vendedor NO puede abrir ni leer el hilo de otro vendedor (403/404 verificado); el mensaje grupal lo ven admin y vendedor; el badge de no leídos aparece y se limpia al abrir el hilo.
   - **Después del pulido (Parte E):** repetir la regresión funcional completa y que siga en verde (sin regresiones visuales ni funcionales).
   - Login admin y vendedor, bloqueo RBAC, sin errores HTTP ni de consola.
3. **Rebuild + reinicio local:** `npm run build` y arrancar en puerto 3000; verificar `GET /login` → 200.
4. **Re-seed LIMPIO DESPUÉS de toda la regresión** (`npm run db:seed` — borra las 12 tablas antes de recrear; los datos de prueba de la regresión no deben quedar). Verificar con captura que la cotización Punta Cana muestra 4 viajeros y la de Miami muestra USD con su tasa.
5. **Redespliegue a la MISMA URL pública** (`crm-yerusa-staging`, https://crm-yerusa-staging.vercel.app, deploy `--prod`) con la base de datos re-seedeada (dev.db se incluye vía `outputFileTracingIncludes`). Verificar en vivo: `GET /login` → 200 y un marcador del nuevo CSS. Notas: el CLI de Vercel es efímero (los restarts lo borran) — si falta, `npm install -g vercel` y desplegar con `node /usr/lib/node_modules/vercel/dist/vc.js deploy --prod --yes`; el token vive en `~/.local/share/com.vercel.cli/auth.json` (usuario `flash5158`). Verificar el contenido en vivo después del deploy, no fiarse del exit code.
6. **Registro:** añade a `RUNLOG.md` la sección "Viajeros por cotización + moneda dual + proyección + chat + pulido final 30-nov" (qué cambió, matemática y regla de redondeo, fórmulas de proyección, chat, pulido con antes/después, evidencia, resultado del testeo y de la regresión, re-seed y redespliegue). Actualiza `DELIVERY.md` si hace falta. **Un solo despliegue y una sola sección de RUNLOG para las cinco partes (viajeros + moneda + proyección + chat + pulido), no cinco entregas separadas.**

## EL ESTÁNDAR (orden central del usuario)
Nivel JPMorgan: elegancia sobria en cada pantalla, experiencia fluida sin fricción, todo alineado y medido, nada que grite ni que se vea barato. Al revisar cada captura, la pregunta es "¿esto se siente como un producto de JPMorgan?". Si la respuesta es no, se sigue puliendo. Y ahora además: **realista y útil en entornos reales** — el caso 3 adultos + 2 niños con tarifas distintas por categoría y pagos en dólares es el día a día de una agencia, no un caso de juguete.

## LÍMITES (estrictos)
- No cambies la lógica de negocio existente, ni la facturación DGII, ni los permisos por rol, ni las credenciales demo, ni el esquema de la base de datos de forma incompatible con PostgreSQL, ni el diseño premium. Solo lo necesario para esta funcionalidad.
- No generes otro logo: el oficial es `public/brand/logo.webp`.
- No inventes ningún dato real de Yerusa Traveler's ni de Carlos La Hoz.
- Sin API de tasas en vivo. Sin cambios al XML e-CF.
- Si devuelves un error de cuota (429 RESOURCE_EXHAUSTED), NO inventes el resultado: detente y repórtalo tal cual.
