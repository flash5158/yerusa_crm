# Datos reales vs. datos de demostración — CRM Yerusa Traveler's (30-nov-2026)

## Aclaración del usuario (30-nov-2026)
Yerusa Traveler's es una empresa REAL y Carlos La Hoz es una persona REAL.
Nada de esto es ficticio. Esta nota es la referencia de qué datos del sistema
son reales y cuáles son marcadores de prueba pendientes de reemplazo.

## Datos REALES (no son marcadores)
- **Empresa:** Yerusa Traveler's, agencia de viajes (Rep. Dom.).
- **Director:** Carlos La Hoz (Dirección). Usuario administrador de
  demostración: `admin@yerusatravelers.do` (la contraseña demo `[contraseña demo eliminada en la versión final]`
  es solo una credencial de acceso para la demo, no una credencial real).
- **Vendedor demo:** Mateo Almonte (`vendedor@yerusatravelers.do`) es un
  usuario de demostración; su nombre se usa solo para las pruebas.
- **Marca:** el logo oficial en `public/brand/logo.webp` y el nombre
  "Yerusa Traveler's" son reales.

## Datos DEMO / marcadores de prueba (NO son datos reales del cliente)
Todo lo siguiente es inventado o provisional y está marcado como demo en el
código. Ninguno debe presentarse al cliente como dato real:
- **RNC del emisor:** `101000001` — RNC ficticio. Ver `src/lib/constants.ts`
  (`COMPANY_DEMO.rnc`). Solo aparece dentro de documentos marcados
  "BORRADOR SIMULADO DEMO — NO VÁLIDO ANTE LA DGII".
- **Dirección de la empresa:** "Av. Abraham Lincoln No. 402, Piantini,
  Santo Domingo" — dirección demo, pendiente la real.
- **Teléfono de la empresa:** `(809) 555-0190` — número en rango 555
  (ficticio), pendiente el real.
- **Correo de contacto:** `reservas@yerusatravelers.do` — correo demo,
  pendiente el real. NO es el correo personal de Carlos La Hoz; no se
  inventó ni se usa ningún correo personal suyo.
- **Clientes, cotizaciones, facturas y secuencias de la semilla:** todos
  llevan el sufijo `(DEMO)` en el nombre o son datos de prueba. Los datos
  `TEST-FUNC` / `TEST-SEC` fueron creados por las pruebas automatizadas
  (funcionales y de seguridad), no son datos del negocio.
- **Envío e-CF:** simulado. El XML lleva el comentario "BORRADOR SIMULADO
  DEMO — NO VÁLIDO ANTE LA DGII". No hay envío real a la DGII.

## Qué falta del cliente (datos reales pendientes)
La lista completa e íntegra es el checklist de 10 pasos en
`/configuracion` del sistema (no se acorta ni se maquilla):
1. RNC real y activo de Yerusa Traveler's
2. Clave de acceso a la Oficina Virtual (OFV)
3. Alta NCF activa
4. Certificado digital para procedimiento tributario (.p12)
5. Certificación como emisor electrónico (FI-GDF-016)
6. Secuencias reales autorizadas por tipo
7. Clasificación del contribuyente y fecha límite e-CF
8. Token de autenticación del servicio web DGII
9. URLs del Directorio de Facturadores Electrónicos
10. Decisión de vía de emisión con cliente y contador

Además: dirección real, teléfono real y correo real de contacto de la
empresa, y confirmación de si Mateo Almonte es un vendedor real o solo un
usuario de demostración.

## Re-seed limpio (reemplazar la demo por datos reales)
El camino limpio ya existe y está probado por diseño:
1. Editar `prisma/seed.ts` con los datos reales (o sustituir la semilla por
   la carga real de datos del cliente) y `src/lib/constants.ts`
   (`COMPANY_DEMO`) con RNC, dirección, teléfono y correo reales.
2. Ejecutar `npm run db:seed` (`tsx prisma/seed.ts`).
3. La semilla empieza con `deleteMany()` en las 16 tablas (`chatThreadRead`,
   `chatMessage`, `chatThread`, `activityLog`, `creditNote`, `invoiceItem`,
   `invoice`, `quoteTraveler`, `quoteItem`, `quote`, `document`, `followUp`,
   `stageHistory`, `ncfSequence`, `client`, `user`): borra TODOS los datos de
   prueba, incluidos los `TEST-*`, antes de crear los datos nuevos. No queda
   ningún rastro de la demo en la base de datos.
4. Cambiar las contraseñas demo (`[contraseña demo eliminada en la versión final]` / `[contraseña demo eliminada en la versión final]`) por
   contraseñas reales y desactivar o eliminar los usuarios de prueba que no
   correspondan.
5. Reconstruir y redesplegar (`npm run build` + `npm run start` en local;
   `vercel deploy --prod` para el staging).

Antes de entregar el sistema al cliente, el re-seed limpio es obligatorio:
ningún dato `TEST-FUNC` / `TEST-SEC` ni ningún cliente `(DEMO)` debe quedar
en la base de datos de producción.
