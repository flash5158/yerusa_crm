# Brief de construcción — CRM Yerusa Traveler's (agencia de viajes, Rep. Dom.)

Lee ANTES de escribir código: `docs/investigacion-dgii.md` (846 líneas, base normativa DGII) y `BRAND.md`.

## Stack (fijo, no cambiar sin justificar en RUNLOG.md)
- TypeScript + Next.js 14 App Router (sin Turbopack problemático; `next build` debe pasar).
- Prisma + **SQLite** para la demo local (archivo `prisma/dev.db`); el schema debe ser compatible con PostgreSQL para producción (tipos estándar, sin funciones SQLite-específicas). Documenta el cambio a PostgreSQL en README.md.
- Auth propia: sesiones con cookie httpOnly + bcryptjs. Roles ADMIN y VENDEDOR. Solo ADMIN crea usuarios y asigna rol. Sin NextAuth (evita dependencias frágiles).
- Estilos: CSS propio en `app/globals.css` (sin Tailwind, para evitar fallos de build). Paleta sobria y elegante, de lujo, que NO se vea hecha con IA: fondo marfil/blanco roto, tinta azul marino profundo (#10233F aprox.), acento dorado apagado, tipografía serif para títulos (Georgia) + sans sistema para cuerpo. PROHIBIDO: degradados morado-azul, emojis, clichés de plantilla.
- PDF de cotización y factura física: página de impresión HTML/CSS (`@media print`) + botón Imprimir/Guardar PDF del navegador. NO uses librerías de PDF pesadas.
- Kanban con arrastrar y soltar HTML5 nativo (sin librerías externas).
- NO despliegues nada. NO llames a la DGII real. Todo e-CF es BORRADOR/SIMULADO.

## Datos y reglas de negocio (obligatorias)
- Empresa: Yerusa Traveler's, RNC emisor DEMO ficticio `101000001` (marcar DEMO en todas partes). Moneda DOP, ITBIS 18%.
- Etapas del túnel (exactas, en este orden): `SOSPECHOSO` (Prospecto/Oportunidad – Sospechoso), `PERDIDO` (terminal; al mover aquí pedir motivo de pérdida obligatorio), `DENTRO`, `CONTRATO_ENVIADO`, `CERRADO`.
- Historial: cada cambio de etapa queda registrado (StageHistory: cliente, etapa anterior, etapa nueva, motivo, usuario, fecha).
- Permisos EN EL SERVIDOR: cada ruta API filtra por vendedor. ADMIN ve todos los clientes; VENDEDOR solo los suyos (assignedToId = su id). Nunca confíes solo en ocultar botones.
- Cliente: nombre, contacto, rncOCedula, telefono, email, direccion, origen, vendedor asignado, notas, solicitud (qué necesita resolver), documentos (nombre + URL/nota simple), seguimientos (fecha, nota, hecho).
- Cotización: enlazada a cliente; partidas (descripcion, cantidad, precioUnitario, tratamiento ITBIS: gravado18 / exento); ITBIS 18% solo sobre líneas gravadas; estados BORRADOR, ENVIADA, ACEPTADA, RECHAZADA, VENCIDA; cotización ACEPTADA se puede convertir a factura. PDF imprimible elegante con marca Yerusa Traveler's.
- Facturación DGII (seguir investigacion-dgii.md al pie de la letra):
  - Tipos NCF serie B: B01, B02, B03, B04, B11, B13, B14, B15, B16, B17 (B12 sin par E). Tipos E (solo 10): E31, E32, E33, E34, E41, E43, E44, E45, E46, E47. NO existe E42 ni E35–E40: no ofrecerlos jamás.
  - Secuencias NCF por tipo (desde–hasta, vencimiento, siguiente número), con alertas de agotamiento (<10% restante) y bloqueo de emisión fuera de rango o vencida. E32/B02 y E34/B04 no vencen.
  - Factura física imprimible (Norma 06-2018): NCF, RNC emisor y cliente, desglose ITBIS.
  - Factura electrónica: generar XML e-CF (Encabezado/IdDoc/Emisor/Comprador/Totales/DetallesItems, Version 1.0, TipoeCF 31/32/33/34/41/43/44/45/46/47, eNCF 13 caracteres, FechaVencimientoSecuencia DD-MM-AAAA, FechaEmision DD-MM-AAAA, montos con punto decimal sin separador de miles) descargable. Estados internos: BORRADOR → SIMULADO_ENVIADO (nunca "Aceptado por DGII"). Marcar con claridad que para ir en vivo faltan: certificado digital para procedimiento tributario, registro como emisor electrónico, secuencias autorizadas reales. NO finjar envío real ni inventar TrackId real (si se simula, TrackId debe decir SIMULADO).
  - E32 < DOP 250,000: ruta RFCE (resumen) indicada en la interfaz.
  - Notas de crédito E34/B04: referencian NCF modificado, código de modificación 1 (anula) o 2 (corrige texto), regla de 30 días para devolución de ITBIS (advertir si pasaron 30 días: solo se devuelve el precio sin ITBIS).
  - Validación RNC: 9 dígitos módulo 11 (pesos 7,9,8,6,5,4,3,2; resto 0→2, 1→1, si no 11−resto); 11 dígitos Luhn. Solo advertencia, no bloqueo absoluto.
- Dashboard: KPIs (clientes por etapa, valor del túnel, ventas del mes), embudo, ventas por vendedor (solo ADMIN), seguimientos pendientes.
- Seed realista dominicano marcado DEMO: usuarios admin@yerusatravelers.do / [contraseña demo eliminada en la versión final] (ADMIN) y vendedor@yerusatravelers.do / [contraseña demo eliminada en la versión final] (VENDEDOR); clientes (ej. familia Pérez, Punta Cana 4 noches; empresa que compra paquete corporativo), cotizaciones, una factura B02 y una E32 simulada, secuencias demo por tipo. RNC ficticios.

## Páginas y API (mínimo)
- `/login`, `/` (dashboard), `/pipeline` (Kanban + lista), `/clientes`, `/clientes/[id]`, `/cotizaciones`, `/cotizaciones/[id]` (imprimir), `/facturacion` (lista + nueva + detalle con XML/imprimir), `/facturacion/secuencias`, `/usuarios` (solo ADMIN), `/configuracion` (aviso "para ir en vivo con DGII").
- API bajo `/api/...`: auth (login/logout/me), users, clients, quotes, invoices, sequences, dashboard. Todo con verificación de sesión y filtro por rol/vendedor en el servidor.
- Middleware que protege todas las rutas salvo /login y /api/auth/login.

## Calidad
- `npm run build` sin errores; `npm run dev` arranca y las páginas responden 200 tras login.
- `npm run db:seed` siembra la demo. `.env` con DATABASE_URL="file:./dev.db" y SESSION_SECRET.
- Escribe README.md (instalación, arranque, credenciales demo con aviso de cambiarlas, estructura, cambio a PostgreSQL) y RUNLOG.md (stack, decisiones, problemas).
- Código en español para etiquetas de UI; comentarios mínimos y útiles.
