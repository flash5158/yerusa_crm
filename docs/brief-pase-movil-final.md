# BRIEF — Control final: verificación RNC cero + pase móvil completo con interacción
## CRM Yerusa Traveler's (30-nov-2026) — TERCERA CORRIDA, control final

## Contexto
Proyecto en `/home/hatch/workspace/crm-dgii-pipeline`. Stack: TypeScript strict + Next.js 14 App Router + Prisma 5.22 + SQLite demo + auth propia + RBAC por servidor. App local en puerto 3000. Staging público: https://crm-yerusa-staging.vercel.app (proyecto Vercel `crm-yerusa-staging`, deploy `--prod`). Diseño institucional premium (azul marino/bronce, Inter + Newsreader).

**Dos corridas anteriores YA implementaron todo en este árbol:** viajeros con tarifas por categoría, moneda dual DOP/USD, proyección, chat interno, pulido estético, formato de cotización según el Excel real de Carlos (SO 8112), datos reales de la empresa (RNC 133-06837-2) y numeración SO-#### (briefs en `docs/brief-viajeros-moneda.md` y `docs/brief-formato-excel-datos-reales.md`). **NO rehagas funcionalidad.** Tu trabajo es SOLO: verificar el bloqueo del RNC, ejecutar el pase móvil completo con interacción real, corregir lo que el pase encuentre, y dejar constancia en RUNLOG.

## 0. BLOQUEANTE: verificación RNC cero (hacer PRIMERO)
- En el código: `grep -r "101000001" src/ prisma/seed.ts` debe dar **cero** ocurrencias visibles. (Al lanzar esta corrida quedaban: `src/components/InvoicesList.tsx:223` y `prisma/seed.ts:775, 821, 856` — si la corrida anterior no las corrigió, corrígelas tú: RNC real sin formato `133068372`, formateado `133-06837-2` donde se vea.)
- En vivo: el HTML servido de staging (`GET /login` y al menos una página con la barra superior) debe dar **cero** ocurrencias de `101000001` y al menos una de `133-06837-2` (o `133068372` donde el formato sea sin guiones). La palabra DEMO no debe aparecer junto al RNC.
- Si la verificación NO da cero: corrige, re-seed limpio, rebuild, redespliegue a la misma URL y vuelve a verificar hasta que dé cero. **No se entrega con el RNC falso visible.**

## 1. Pase móvil completo con interacción real (Playwright, viewport 390×844)
No solo capturas: **interacción real con el pulgar** en la app local (staging es solo lectura) y verificación en vivo en staging de lo que se pueda leer. Pantallas e interacciones mínimas:
- **Editor de viajeros:** abrir el modal de cotización en móvil y **añadir un viajero** (nombre, documento, fecha de nacimiento, categoría) con el teclado táctil; confirmar que se guarda y se ve en el resumen.
- **Selector de moneda y tasa:** **cambiar la moneda a USD**, escribir la tasa, confirmar que los totales se recalculan en US$ y que el campo de tasa no se corta.
- **Proyección:** abrir el panel admin y **desplazarse hasta abajo** de la sección; fórmulas y aviso legibles.
- **Chat:** abrir la lista de hilos, entrar a una conversación, **enviar un mensaje** y confirmar que aparece; volver a la lista con el botón de volver.
- **Hoja imprimible:** abrirla en móvil y verificar que se lee completa (encabezado, Vendido a, tabla, pie "FIN DE LOS SERVICIOS").
- **Detalle de cotización:** abrir y desplazarse; tabla de viajeros legible.
- **Barra superior y login en móvil:** re-capturar ambas vistas en móvil (el fix del RNC las tocó) y confirmar el RNC real visible.

## 2. Criterios de aceptación del pase
- `overflowPx: 0` en todas las pantallas (sin scroll horizontal), sin botones < 42px, sin texto cortado por los bordes, sin modales que se salgan.
- Cada pantalla con su captura real a 390×844 con scroll + su `.txt` de telemetría en `docs/evidencia/` (continúa la serie, no sobrescribas evidencia existente).
- Si el pase encuentra un bug: corrígelo con el mismo diseño institucional, re-verifica esa pantalla con interacción, y si el código cambió, rebuild + redespliegue a la misma URL y verificación en vivo.
- La regresión funcional completa debe seguir en verde después de cualquier corrección.

## 3. Registro y cierre
- Registrar el resultado del pase móvil (pantalla por pantalla, con interacción verificada) en la misma sección de RUNLOG ("Viajeros por cotización + moneda dual + proyección + chat + formato Excel real + pulido final 30-nov"). Actualizar `DELIVERY.md` si hace falta.
- Verificación final en vivo: `GET /login` → 200 en staging, RNC cero, y marcador del CSS actual.
- **Un solo despliegue final si hubo correcciones; si el pase sale limpio sin cambios de código, no redesplegar por redesplegar.**

## LÍMITES (estrictos)
- No cambies la lógica de negocio, ni la facturación DGII, ni los permisos por rol, ni las credenciales demo, ni el diseño premium salvo arreglos que el pase móvil exija, ni el esquema de forma incompatible con PostgreSQL.
- No generes otro logo. No inventes datos reales. No siembres a la clienta real ni a su empresa.
- Si devuelves un error de cuota (429 RESOURCE_EXHAUSTED), NO inventes el resultado: detente y repórtalo tal cual.
