# Informe de pruebas funcionales — CRM Yerusa Traveler's (DGII Pipeline)

- **Fecha de ejecución:** 30 de noviembre de 2026, 18:44–19:10 (America/New_York)
- **Entorno:** `http://localhost:3000`, build de producción (`next build` + `next start`, Next.js 14.2.28), SQLite local `prisma/dev.db`
- **Método:** Playwright + Chromium headless (`chromium-1248`) con clics reales de ratón, arrastre HTML5 real y verificación contra la base de datos (SQLite) tras cada acción. Capturas en `docs/evidencia/`.
- **Cuentas usadas:** Admin `admin@yerusatravelers.do` / Vendedor `vendedor@yerusatravelers.do` (Mateo Almonte)
- **Resultado global:** 9 de 9 pruebas obligatorias **PASA**. **0 bloqueantes. 0 bugs corregidos en código** (no hizo falta modificar la aplicación; todos los hallazgos son detalles menores de UX/etiqueta, listados abajo).

> **Nota de contexto (interferencia externa, no un fallo de la app):** a las ~18:52, en mitad de la sesión, otro proceso lanzó `next build` y reinició el servidor (`next start`, PID 9200). El servidor estuvo caído unos minutos y una de mis pruebas coincidió con esa ventana (ver incidente en prueba 5). Además, ese otro proceso creó datos de prueba propios (facturas FAC-2026-0003/0004/0005 y clientes `TEST-SEC`). Todas mis verificaciones filtraron por mis propios IDs (`TEST-FUNC`), por lo que los resultados no están contaminados; las cifras del dashboard que cito son posteriores a mis pruebas e incluyen ambos conjuntos, verificadas cifra por cifra contra la BD.

---

## 1. Login como ADMIN y dashboard — PASA

| Comprobación | Resultado |
|---|---|
| Login muestra el logo oficial de Yerusa Traveler's | PASA — `<img src="/brand/logo.webp">`, panel azul marino con eslogan «Si tiras la toalla, que sea en la playa» |
| Dashboard carga con «Mi progreso» y «Equipo» | PASA — pestañas visibles; vista «Equipo» con ranking y desglose por vendedor |
| Cifras reales | PASA — verificadas contra BD en la prueba 8 |

Evidencia: `evidencia/01-login.png`, `evidencia/02-dashboard-admin.png`, `evidencia/41-dashboard-admin-final.png`.

## 2. Login como VENDEDOR: alcance propio y `/usuarios` — PASA

- El vendedor Mateo Almonte ve **solo sus clientes**: dashboard personal («Progreso personal de Mateo Almonte»), sin pestaña «Equipo» y sin sección de usuarios en el menú.
- Al navegar directamente a `/usuarios`, el sistema **no muestra la gestión de usuarios**: redirige silenciosamente al dashboard (`/`). El acceso está bloqueado, aunque sin mensaje explícito de «acceso denegado» (ver detalle menor D-01).
- La API también protege el endpoint (ver prueba 7).

Evidencia: `evidencia/03-dashboard-vendedor.png`, `evidencia/04-usuarios-denegado-vendedor.png`.

## 3. Crear cliente nuevo como vendedor — PASA

- Cliente creado con clics reales en el formulario de `/clientes`: **«TEST-FUNC Familia Prueba Punta Cana»** (`cmx3mj30j0013lbgberktvtrg`), contacto TEST-FUNC Contacto, RNC ficticio **131000002** (válido por módulo 11 — el formulario lo confirma en verde: «Válido localmente (RNC módulo 11)»), teléfono (809) 555-0199, correo `test-func@ejemplo.do`, valor estimado RD$85,000, solicitud «Paquete Punta Cana 4 noches todo incluido para 2 personas, salida enero 2027».
- Tras crear, aparece en el pipeline en la columna **Sospechoso** y su ficha muestra «Historial de etapas: 1 · Sospechoso · Registro inicial · por Mateo Almonte».

Evidencia: `evidencia/09-modal-cliente-lleno.png`, `evidencia/10-cliente-creado.png`, `evidencia/12-ficha-cliente.png`.

## 4. Recorrido completo del túnel + Perdido con motivo — PASA

| Movimiento | Medio | Verificación en BD |
|---|---|---|
| Sospechoso → Dentro | **Arrastre real** HTML5 en el Kanban (`dragTo` de Playwright) | `stage=DENTRO` |
| Dentro → Contrato enviado | Selector de etapa en la ficha | `stage=CONTRATO_ENVIADO` |
| Contrato enviado → Cerrado | Selector de etapa en la ficha | `stage=CERRADO` |
| (2º cliente) Sospechoso → Perdido | Arrastre real al Kanban | `stage=PERDIDO`, `lossReason` guardado |

- **Historial completo en la ficha:** 4 entradas (Registro inicial → Dentro → Contrato enviado → Cerrado), cada una con fecha, etapa origen/destino y actor «por Mateo Almonte». El «Historial cronológico completo» (ActivityLog) registra los 4 eventos con hora exacta.
- **Perdido exige motivo:** al soltar la tarjeta en «Perdido» se abre el modal «Mover a Perdido» con motivos predefinidos («Presupuesto fuera de alcance», «Cambio de fecha del viaje», «Eligió otra agencia», «Sin respuesta tras seguimiento») y campo «Motivo de pérdida (obligatorio)». Confirmar **sin motivo no cambia la etapa** (sigue `SOSPECHOSO` en BD). Con motivo («Cliente eligió otra agencia por precio (prueba funcional)») la etapa cambia a `PERDIDO` y el motivo queda guardado y visible en la tarjeta del Kanban.

Evidencia: `evidencia/13-pipeline-dentro.png`, `evidencia/14-ficha-contrato-enviado.png`, `evidencia/15-ficha-cerrado.png`, `evidencia/16-modal-perdido.png`, `evidencia/17-modal-perdido-sin-motivo.png`, `evidencia/18-pipeline-perdido.png`.

## 5. Cotización: crear, enviar, aceptar y convertir a factura — PASA

- **Creación** (`COT-2026-0005`, estado inicial Borrador) desde la ficha del cliente TEST-FUNC; el cliente llega preseleccionado por `?new=1&clientId=…`.
- **Partidas y cálculo ITBIS 18% (verificado en BD y en pantalla):**

| Partida | Cant. | Precio | Tratamiento | Subtotal |
|---|---|---|---|---|
| Hotel Punta Cana 4 noches Todo Incluido (2 personas) | 1 | RD$60,000.00 | Gravado 18% | RD$60,000.00 |
| Traslado aeropuerto–hotel ida y vuelta (privado) | 1 | RD$8,500.00 | Gravado 18% | RD$8,500.00 |
| Seguro de viaje internacional (2 personas) | 1 | RD$5,000.00 | Exento | RD$5,000.00 |
| **Totales** | | | **Subtotal gravado RD$68,500.00 · Exento RD$5,000.00 · ITBIS 18% RD$12,330.00 · Total RD$85,830.00** | |

- **Envío y aceptación:** el cambio de estado se hace con el selector «Estado: …» del detalle (no existen botones separados «Enviar»/«Aceptar»; ver detalle menor D-02). `BORRADOR → ENVIADA → ACEPTADA`, verificado en BD tras cada cambio, con aviso «Listo: Estado actualizado a Aceptada».
- **Conversión:** el botón «Convertir a factura (B02 / E32)» abre el modal (radio B02/E32, condición de pago, notas) y «Emitir B02 (DEMO)» crea **FAC-2026-0006, NCF B0200000003, estado EMITIDA_LOCAL, total RD$85,830.00** (gravado 68,500 + ITBIS 12,330 + exento 5,000). La secuencia B02 avanzó de 2 a 3.
- **Vista imprimible:** el detalle de la cotización y de la factura muestran el logo oficial, filete azul marino/dorado, lema de marca, datos del emisor (RNC DEMO 101000001) y totales; botón «Imprimir / Guardar PDF» presente.

**Incidente no reproducible (no es bug de la app):** al pulsar «Nueva cotización» desde la ficha a las ~18:52, la app mostró una sola vez «Application error: a client-side exception has occurred». Esa pulsación coincidió exactamente con la ventana en que el servidor estaba siendo reconstruido/reiniciado por otro proceso (ver nota de contexto). Tras el reinicio, la misma ruta (`/cotizaciones?new=1&clientId=…`) abre el modal correctamente en todos los reintentos. No se pudo reproducir fuera de esa ventana.

Evidencia: `evidencia/19d-cotizaciones-new-param.png`, `evidencia/21-modal-cotizacion-llena.png`, `evidencia/22-cotizacion-detalle.png`, `evidencia/23-cotizacion-aceptada.png`, `evidencia/24-modal-convertir.png`, `evidencia/25-factura-creada.png`, `evidencia/26-factura-detalle.png`, `evidencia/42-cotizacion-vista-imprimible.png`.

## 6. Facturación: B01 física, XML e-CF, secuencias y nota de crédito — PASA

### 6a. Factura física B01 — PASA
- Creada desde `/facturacion/nueva` (Serie B → B01, cliente TEST-FUNC, partida «Paquete Punta Cana 3 noches» RD$40,000 gravado): **FAC-2026-0007, NCF B0100000002, EMITIDA_LOCAL, subtotal gravado RD$40,000, ITBIS RD$7,200, total RD$47,200.00**. Secuencia B01: `nextNumber` 2 → 3.

### 6b. e-CF E32 y XML descargable — PASA
- Creada **FAC-2026-0008, e-NCF E320000000003, estado inicial BORRADOR, total RD$23,600.00** (RD$20,000 + ITBIS RD$3,600).
- «Simular envío a DGII (DEMO)» → estado **SIMULADO_ENVIADO**, TrackId **SIMULADO-RFCE-E320000000003** (ruta RFCE, < DOP 250,000).
- «Descargar XML e-CF» descarga `E320000000003.xml` (guardado en evidencia). Contenido verificado: empieza con `<!-- BORRADOR SIMULADO DEMO — NO VÁLIDO ANTE LA DGII (RNC emisor ficticio 101000001) -->`, nota de ruta RFCE, estructura `<ECF><Encabezado><Version>1.0</Version><IdDoc><TipoeCF>32</TipoeCF><eNCF>E320000000003</eNCF>…`, emisor, comprador, totales e ítems.

### 6c. Gestión de secuencias — PASA
- `/facturacion/secuencias` muestra las 7 secuencias con rango, próximo NCF, disponibilidad y vencimiento, **coincidentes con la BD**: B01 1–50 próximo B0100000003 (48/50, 96%), B02 1–100 próximo B0200000004 (97%), B04 1–50 próximo B0400000002 (49/50), E31 1–100 (100/100), E32 1–200 próximo E320000000004 (197/200), E34 1–50 próximo E340000000002 (49/50), E45 1–20 próximo E450000000019 (**2 de 20, 10%, con alerta activa**). El vendedor la ve en «Solo lectura». El dashboard muestra la alerta «E45 (2 restantes de 20)».

### 6d. Nota de crédito — PASA
- Desde la factura B02 (FAC-2026-0006): modal con tipo (E34/B04), NCF modificado prellenado (B0200000003), código 1/2 y base RD$73,500. Emitida **B0400000001, código 1 («Anula el comprobante modificado»), motivo guardado, 0 días desde la emisión, `itbisReturned=true`**.
- **Cálculo fiscal correcto:** base RD$10,000 → ITBIS devuelto RD$1,677.55 → total RD$11,677.55. El ITBIS no es el 18% plano de 10,000 (RD$1,800) sino el **prorrateo por la proporción gravada de la factura original** (68,500 / 73,500 = 93,20% → 10,000 × 93,20% × 18% = 1,677.55). La regla de 30 días se muestra en el detalle («0 días desde la emisión (≤ 30 días: devuelve ITBIS)»).

Evidencia: `evidencia/28-nueva-factura-b01.png`, `evidencia/33-factura-b01-detalle.png`, `evidencia/34-factura-e32-detalle.png`, `evidencia/35-e32-simulado.png`, `evidencia/36-modal-nota-credito.png`, `evidencia/37-modal-nc-llena.png`, `evidencia/38-factura-con-nc.png`, `evidencia/39-secuencias.png`, `evidencia/E320000000003.xml`.

## 7. Prueba IDOR (crítica) — PASA

| Intento | Resultado |
|---|---|
| Vendedor abre por URL directa la ficha del cliente del admin (`/clientes/cmx3me2db000i9e34el6mr0lo`, Inversiones Cibao Norte SRL) | **Bloqueado:** página 404 de Next.js, sin datos |
| Vendedor pide la API del mismo cliente (`GET /api/clients/<id>`) | **Bloqueado:** HTTP **403** `{"error":"No tiene autorización para acceder a este cliente."}` |
| Vendedor abre el detalle de una factura del admin (FAC-2026-0005, E32) | **Bloqueado:** 404, sin datos |
| Admin abre la ficha del cliente de otro usuario | **Permitido:** ficha completa visible |

No hay fuga de datos por URL directa ni por API. La protección es por propietario en servidor (`findAuthorizedClient` / scope por vendedor), no solo ocultación en la UI.

Evidencia: `evidencia/05-idor-vendedor-cliente-admin.png`, `evidencia/05-idor-vendedor.txt`, `evidencia/06-admin-cliente-ajeno.png`.

## 8. Dashboard: conciliación con datos reales — PASA (0 descuadres)

Cifras capturadas del dashboard del vendedor **después** de todas las pruebas y contrastadas con consultas SQL directas a `dev.db`:

| Métrica (dashboard vendedor) | Valor mostrado | Valor en BD | |
|---|---|---|---|
| Mi cartera comercial | 7 | 7 clientes de Mateo | ✓ |
| Valor del túnel activo | RD$797,000.00 | DENTRO 312,000 + CONTRATO 485,000 | ✓ |
| Cerrado | RD$216,570.00 (3 cierres · 43%) | 78,470 + 53,100 + 85,000 (valores estimados) | ✓ |
| Ingresos facturados del mes | RD$288,200.00 (5 comprobantes) | 78,470 + 53,100 + 85,830 + 47,200 + 23,600 | ✓ |
| Cotizaciones | 3 / 4 aceptadas/enviadas | ACEPTADA 3, ENVIADA+ACEPTADA 4 | ✓ |
| Embudo | Perdido 2 × 195,000; Dentro 1 × 312,000; Contrato 1 × 485,000; Cerrado 3 × 216,570 | 145,000+50,000; 312,000; 485,000; 216,570 | ✓ |
| Conversión | Sospechoso→Dentro 71%, Dentro→Contrato 80%, Contrato→Cerrado 75%, cierre global 43% | 5/7, 4/5, 3/4, 3/7 | ✓ |
| Evolución 12 semanas | 23-nov 132k, 30-nov 157k, total período RD$288,200 | 131,570 demo + 156,630 TEST-FUNC | ✓ |
| Seguimientos pendientes | 2 | 2 de Mateo (el 3º es del cliente del admin) | ✓ |

Vista «Equipo» (admin): cartera total 9 clientes; ranking #1 Mateo (2 en túnel, 4 contratos, 3 cierres, 43%, túnel RD$797,000, ingresos RD$288,200) y #2 Yerusa Ramírez (2 en túnel, 0 cierres, túnel RD$640,000 = Inversiones Cibao, ingresos RD$1,180 = su B01); desglose por vendedor (Mateo 0/1/1/3/2; Yerusa 2/0/0/0/0) coincide con `GROUP BY stage`; facturación neta del período RD$289,380.00 = 288,200 + 1,180 (sin anuladas: las 2 anuladas, RD$236, quedan fuera). **Ningún descuadre.**

Evidencia: `evidencia/40-dashboard-vendedor-final.png`, `evidencia/40-dashboard-vendedor-final.txt`, `evidencia/41-dashboard-admin-final.png`, `evidencia/41-dashboard-admin.txt`.

## 9. Revisión visual — PASA con detalles menores

Revisadas visualmente login, dashboard (admin y vendedor), pipeline, ficha de cliente, cotización, factura y secuencias a 1440×900:

- **Se ve premium, no plantilla:** paleta anclada al logo (azul marino profundo `#10233f`, dorado apagado, fondo marfil), tipografía Georgia en títulos y cifras, logo oficial en login, barra lateral, cotizaciones, facturas y reportes; lema de marca en los documentos; textos en español dominicano natural («Sin prospectos nuevos en esta columna. Registra una oportunidad o arrastra una tarjeta aquí»).
- **Lo genérico/frío que se observó:** nada estructural. Solo los detalles menores D-03 y D-04 de abajo.

---

## Bugs y hallazgos

### Severidad: ninguno bloqueante, ninguno alto, ninguno medio

| ID | Severidad | Hallazgo | Evidencia |
|---|---|---|---|
| D-01 | Baja (UX) | `/usuarios` como vendedor redirige al dashboard **sin mensaje** de acceso denegado. El bloqueo funciona, pero el usuario no sabe por qué «desapareció» la página. Sugerencia: mostrar aviso «No tienes permiso para gestionar usuarios» o una pantalla 403. | `04-usuarios-denegado-vendedor.png` |
| D-02 | Baja (UX) | La cotización no tiene botones «Enviar» / «Aceptar»: el cambio de estado solo existe como **selector desplegable** «Estado: …» en el detalle. Funciona y registra auditoría, pero un usuario nuevo puede no descubrirlo. | `22-cotizacion-detalle.png` |
| D-03 | Baja (visual) | El Kanban a 1440 px de ancho **recorta la 5ª columna (Cerrado)**: hace falta scroll horizontal para verla completa. | `11-pipeline.png` |
| D-04 | Baja (visual) | En el gráfico «Evolución últimas 12 semanas» las etiquetas del eje X se **truncan** («14-s…», «21-s…», «23-n…», «30-n…»). | `02-dashboard-admin.png` |
| D-05 | Baja (etiqueta) | La alerta de secuencias dice «<10%», pero la regla real es **≤10% o ≤5 restantes** (`isLow = percentRemaining <= 10 || remaining <= 5` en `dashboard.ts`; `< 0.1 || remaining <= 5` en `invoices.ts`). E45 con exactamente 2/20 (10%) ya dispara la alerta. La alerta en sí es correcta; solo la etiqueta es imprecisa. | `39-secuencias.png` |
| D-06 | Baja (UX, observación) | Si la validación HTML5 del formulario de nueva factura bloquea el envío (p. ej. descripción de partida vacía, campo `required`), **no aparece ningún mensaje dentro de la app**: solo el globo nativo del navegador. En un entorno sin ese globo visible, el botón «Emitir» parece no hacer nada. Sugerencia: validar en `handleSubmit` o mostrar el `error-box` existente también en ese caso. Detectado durante las pruebas; no afecta al flujo normal con el formulario completo. | `32-b01-ui-real.png` |

### Corregidos por el probador
**Ninguno.** No se modificó ningún archivo de la aplicación; todas las pruebas pasaron sin necesidad de corrección.

### Pendientes (para el equipo)
- D-01 a D-06: detalles menores de UX/etiqueta, ninguno bloquea la entrega ni la operación en DEMO.
- Recordatorio (ya documentado en el README, no es hallazgo de estas pruebas): antes de producción, cambiar las credenciales demo, usar RNC real y completar la certificación e-CF ante la DGII.

---

## Datos de prueba creados (prefijo TEST-FUNC, propietario: Mateo Almonte)

| Entidad | ID / número | Estado final |
|---|---|---|
| Cliente | `cmx3mj30j0013lbgberktvtrg` — TEST-FUNC Familia Prueba Punta Cana | CERRADO |
| Cliente | `cmx3mkht0002albgbykpf2rkq` — TEST-FUNC Perdido Motivo | PERDIDO (motivo registrado) |
| Cotización | `COT-2026-0005` | ACEPTADA |
| Factura | `FAC-2026-0006` — B0200000003 | EMITIDA_LOCAL |
| Factura | `FAC-2026-0007` — B0100000002 | EMITIDA_LOCAL |
| Factura | `FAC-2026-0008` — E320000000003 | SIMULADO_ENVIADO |
| Nota de crédito | `B0400000001` sobre B0200000003 | EMITIDA_LOCAL |

Secuencias consumidas por estas pruebas: B01 ×1 (2→3), B02 ×1 (3→4), B04 ×1 (1→2), E32 ×1 (3→4). No se tocó ningún dato demo preexistente.

## Evidencia
Todas las capturas y textos volcados están en `docs/evidencia/` (58 archivos: 46 PNG, 11 TXT y 1 XML `E320000000003.xml`). Los scripts de Playwright usados para las pruebas quedaron fuera del proyecto (`/tmp/pwtest/`, no versionados).

## Veredicto
**APTO para demo/entrega.** Las 9 pruebas obligatorias pasan con clics reales, la seguridad por propietario (IDOR) funciona en página y API, los cálculos fiscales (ITBIS 18%, prorrata en nota de crédito, secuencias NCF) son correctos y el dashboard cuadra al céntimo con la base de datos. Quedan únicamente 6 detalles menores de UX/etiqueta (D-01–D-06), ninguno bloqueante.
