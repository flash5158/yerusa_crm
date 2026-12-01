# CRM Yerusa Traveler's — Gestión Comercial y Facturación DGII

Sistema CRM a medida para **Yerusa Traveler's** (agencia de viajes, República Dominicana).
Túnel de ventas en tiempo real, expedientes de clientes, cotizaciones imprimibles
en DOP y USD con ITBIS (18%), facturación fiscal DGII (Serie B y e-CF XML v1.0),
chat interno, auditoría de actividad, gestión de usuarios y reportes exportables.

> **Versión final, sin datos de demostración.** El seed crea únicamente la cuenta
> del administrador. Los comprobantes electrónicos se generan como
> **borradores simulados** (ver la sección DGII) hasta completar la certificación
> como emisor electrónico.

---

## Datos de la empresa

| Dato | Valor |
| --- | --- |
| Empresa | Yerusa Traveler's |
| RNC | 133-06837-2 |
| Dirección | C/ Penetración Norte, Edificio E-25, Res. Jardines del arroyo, Santo Domingo Norte |
| Teléfonos | 849-459-8092 / 829-594-3158 |
| Web | https://yerusatravelers.com |
| Eslogan | SI TIRAS LA TOALLA, QUE SEA EN LA PLAYA |

---

## Stack

- **Next.js 14** (App Router) + **React 18** + **TypeScript** estricto
- **Prisma 5.22** + **PostgreSQL** (Neon en staging/producción)
- Autenticación propia: sesiones httpOnly firmadas con HMAC-SHA256, contraseñas
  con bcryptjs, RBAC en servidor en cada ruta de API
- Tiempo real con SSE (túnel de ventas y chat interno)
- Tipografías Inter + Newsreader (Google Fonts)

## Funcionalidad

- **Resumen ejecutivo**: Mi progreso, Equipo y ranking (solo Dirección),
  conversión, evolución de 12 semanas y proyección de ventas con sus fórmulas.
- **Túnel de ventas (Kanban)**: Nuevo contacto → En negociación → Propuesta
  enviada → Venta cerrada / Descartado (el descarte exige el motivo).
- **Clientes y prospectos**: expediente con validación de RNC/cédula, documentos,
  seguimientos programados e historial.
- **Cotizaciones**: viajeros por categoría (Adulto 12+, Niño 2–11, Infante 0–1),
  precios por categoría, moneda DOP o USD con tasa guardada, ITBIS 18% por
  línea gravada, numeración secuencial SO, hoja imprimible con el formato de
  la agencia. La factura siempre se emite en DOP.
- **Facturación DGII**: conversión de cotización aceptada a factura, secuencias
  NCF con alertas, notas de crédito E34/B04 con regla de 30 días, RFCE para
  E32 menores de DOP 250,000. Solo tipos e-CF oficiales (E31–E34, E41, E43–E47).
- **Mensajes**: chat directo Dirección ↔ cada vendedor y canal grupal Equipo.
  Tarjetas de cotización compartidas con el mensaje «Carlos, ayúdame con esta
  cotización». El envío de fotos está desactivado (el servidor lo rechaza) para
  no llenar la base de datos con imágenes. Los mensajes se guardan y no se borran.
- **Privacidad por vendedor**: cada vendedor ve solo sus clientes, cotizaciones,
  facturas y reportes. Solo la Dirección ve todo el equipo.
- **Usuarios, actividad y reportes**: gestión de cuentas y reasignación (solo
  ADMIN), bitácora de auditoría y exportación CSV.
- **Configuración**: checklist de 10 pasos para ir en vivo con la DGII.

## Estructura del proyecto

```text
crm-yerusa-travelers/
├── docs/                          # Briefs, investigación normativa DGII, diseño y entrega
├── prisma/
│   ├── schema.prisma              # Esquema PostgreSQL
│   └── seed.ts                    # Seed final: solo crea al administrador (sin datos demo)
├── public/brand/logo.webp         # Logo oficial (colocar aparte; no va en este snapshot)
└── src/
    ├── middleware.ts              # Protección de rutas (salvo /login y /api/auth/login)
    ├── lib/
    │   ├── access.ts              # Autorización por propietario/rol en servidor
    │   ├── activity.ts            # Registro de auditoría (ActivityLog)
    │   ├── auth.ts                # Sesión httpOnly, bcryptjs y scope por vendedor
    │   ├── chat.ts                # Mensajes y tarjetas de cotización
    │   ├── constants.ts           # Datos reales de la empresa, catálogo NCF/e-CF, RNC
    │   ├── dashboard.ts           # Métricas (Mi progreso, Equipo, ranking, proyección)
    │   ├── db.ts                  # Cliente Prisma singleton
    │   ├── invoices.ts            # Generador XML e-CF v1.0, RFCE y regla 30 días
    │   ├── pipeline-events.ts     # Bus de eventos en memoria para SSE
    │   ├── quotes.ts              # Cálculos de ITBIS 18% por partida
    │   └── session.ts             # Firma y verificación HMAC-SHA256
    └── app/
        ├── login/                 # Inicio de sesión
        ├── page.tsx               # Resumen ejecutivo
        ├── pipeline/              # Kanban en tiempo real (SSE) + vista de lista
        ├── clientes/              # Directorio y expediente (/clientes/[id])
        ├── cotizaciones/          # Lista, editor e impresión (/cotizaciones/[id])
        ├── facturacion/           # Facturas B y e-CF, nueva factura, detalle y secuencias
        ├── mensajes/              # Chat interno (directo + grupal)
        ├── actividad/             # Bitácora de auditoría filtrable
        ├── reportes/              # Reporte imprimible + descarga CSV
        ├── usuarios/              # Gestión de cuentas y reasignación (solo ADMIN)
        ├── configuracion/         # Checklist "Para ir en vivo con la DGII"
        └── api/                   # Endpoints REST + SSE + exportación CSV
```

## Instalación local

Requisitos: **Node.js 20+** y **npm**. Base de datos **PostgreSQL** (local o
Neon). No se usa SQLite: es de solo lectura en Vercel y los writes fallan.

```bash
# 1. Instalar dependencias
npm install

# 2. Variables de entorno (ver .env.example)
cp .env.example .env
# Editar .env con los valores reales.

# 3. Aplicar el esquema a la base de datos
npx prisma db push

# 4. Crear la cuenta del administrador (solo si no existe)
npm run db:seed

# 5. Desarrollo / producción local
npm run dev      # http://localhost:3000
npm run build
npm run start
```

### Variables de entorno

| Variable | Uso |
| --- | --- |
| `DATABASE_URL` | Cadena de conexión PostgreSQL (obligatoria). |
| `SESSION_SECRET` | Secreto de firma de sesiones, mínimo 32 caracteres. Sin él (o si es corto) el servidor no arranca. Generarlo con `openssl rand -hex 32`. |
| `ADMIN_INITIAL_PASSWORD` | Solo para el seed: contraseña inicial del administrador. Obligatoria para sembrar; no tiene valor por defecto. |

> Cambie la contraseña inicial tras el primer inicio de sesión, desde
> `/usuarios` (solo ADMIN).

## Despliegue

### Vercel (actual en staging)

Proyecto enlazado con `.vercel/project.json`. La integración de Neon define
`DATABASE_URL`. El build es `next build` y el `postinstall` ejecuta
`prisma generate`. Para aplicar cambios de esquema en la base de Neon, correr
`npx prisma db push` dentro del build una única vez (o desde un entorno con
acceso a la base).

### Railway

1. Crear un servicio de base de datos **PostgreSQL** en el proyecto.
2. En el servicio web, definir `DATABASE_URL` con la cadena del Postgres de
   Railway y `SESSION_SECRET` (mínimo 32 caracteres).
3. Aplicar el esquema una vez: `npx prisma db push`.
4. Crear el administrador: `npm run db:seed` con `ADMIN_INITIAL_PASSWORD`.

## DGII — qué falta para ir en vivo

Los comprobantes que emite el sistema son **borradores simulados**: cada XML
lleva el aviso `BORRADOR SIMULADO DEMO — NO VÁLIDO ANTE LA DGII` y ningún
comprobante se transmite a la DGII. **Ese aviso no debe quitarse** hasta
completar la certificación; quitarlo haría pasar los documentos por e-CF
reales sin validez fiscal. Para operar con validez real falta:

1. **Clave de Oficina Virtual (OFV)** custodiada por el contribuyente o contador.
2. **Certificado digital para procedimiento tributario (`.p12`)** emitido por
   una entidad acreditada por INDOTEL a nombre del Usuario Administrador e-CF.
3. **Certificación como Emisor Electrónico (`FI-GDF-016`)** ante la DGII
   (set de pruebas en el Portal de Certificación y Declaración Jurada).
4. **Secuencias reales autorizadas** en la OFV por cada tipo de comprobante
   (`E31`, `E32`, `E34`, y según la operación `E41`/`E43`/`E44`/`E45`/`E47`).
5. **Firma digital XMLDSig** real de los XML e-CF v1.0, integración con el
   Servicio Web de Autenticación y Recepción de la DGII (ambientes `TesteCF` →
   `CerteCF` → `eCF`) y registro en el Directorio de Facturadores Electrónicos.
6. **Validación tributaria final con el contador** sobre el tratamiento de
   ITBIS en boletos aéreos internacionales, seguros de viaje y paquetes
   turísticos.

El detalle está también en `/configuracion` dentro de la aplicación.

## Seguridad

- `SESSION_SECRET` de al menos 32 caracteres, obligatorio; sin él el servidor
  no arranca (nunca hay secreto por defecto).
- Sesiones httpOnly con firma HMAC-SHA256; RBAC en servidor en todas las
  rutas de API; los vendedores solo acceden a sus propios datos (403 ante
  registros ajenos).
- Nunca se suben secretos al repositorio: `.env` está en `.gitignore`.
  El envío de fotos en el chat está desactivado en servidor (400) para no
  llenar la base de datos con imágenes en base64; las fotos antiguas, si las
  hay, se siguen viendo en solo lectura.
- El tiempo real del túnel usa un bus en memoria; para despliegue
  multi-instancia, sustituir `src/lib/pipeline-events.ts` por Redis Pub/Sub
  o `LISTEN/NOTIFY` de PostgreSQL.
