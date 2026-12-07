import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { clientOwnerScope, requirePageUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AppShell } from "@/components/AppShell";
import { COMPANY_INFO } from "@/lib/constants";
import { getQuoteOrderSettings } from "@/lib/settings";
import { QuoteOrderSettingsCard } from "@/components/QuoteOrderSettingsCard";

export const dynamic = "force-dynamic";

const LIVE_CHECKLIST_ITEMS = [
  {
    num: 1,
    done: true,
    title: "RNC real y activo de Yerusa Traveler's",
    detail: `Registrado en el sistema: RNC ${COMPANY_INFO.rncFormatted} (${COMPANY_INFO.rnc}), dirección ${COMPANY_INFO.address} y teléfonos ${COMPANY_INFO.phone}.`,
    source: "DGII — Registro Nacional de Contribuyentes",
  },
  {
    num: 2,
    done: false,
    title: "Clave de acceso a la Oficina Virtual (OFV)",
    detail:
      "Credencial oficial del contribuyente o su contador para tramitar solicitudes, secuencias y mantenimientos. Nunca debe guardarse en texto plano en el CRM.",
    source: "DGII — Oficina Virtual (OFV)",
  },
  {
    num: 3,
    done: false,
    title: "Alta NCF activa",
    detail:
      "Autorización vigente en el RNC del contribuyente para emitir comprobantes fiscales ante la DGII.",
    source: "DGII — OFV / Estado de RNC",
  },
  {
    num: 4,
    done: false,
    title: "Certificado digital para procedimiento tributario (.p12)",
    detail:
      "Emitido por entidad acreditada por INDOTEL (ej. Viafirma, Digifirma) a nombre de la persona física vinculada al RNC como Usuario Administrador e-CF. Vigencia anual; clave privada custodiada cifrada.",
    source: "Entidad de certificación autorizada por INDOTEL",
  },
  {
    num: 5,
    done: false,
    title: "Certificación como emisor electrónico (FI-GDF-016)",
    detail:
      "Completar formulario FI-GDF-016 en OFV, set de pruebas en Portal de Certificación y Declaración Jurada firmada (salvo si el cliente opta por el Facturador Gratuito de la DGII).",
    source: "DGII — Portal de Certificación e-CF",
  },
  {
    num: 6,
    done: false,
    title: "Secuencias reales autorizadas por tipo",
    detail:
      "Rangos reales desde–hasta y vencimientos autorizados en la OFV (al menos E31, E32 y E34; y según operación E41/E43/E44/E45/E47). Respuesta OFV habitual: 24 horas.",
    source: "DGII — OFV → Solicitudes → Comprobantes Fiscales",
  },
  {
    num: 7,
    done: false,
    title: "Clasificación del contribuyente y fecha límite e-CF",
    detail:
      "Verificar en el RNC si Yerusa Traveler's figura como Grande Nacional, Grande Local/Mediano o Pequeño/Micro, para confirmar si debe emitir solo e-CF o mantiene convivencia transitoria con serie B.",
    source: "DGII — Consulta RNC / ecf.dgii.gov.do",
  },
  {
    num: 8,
    done: false,
    title: "Token de autenticación del servicio web DGII",
    detail:
      "Autenticación en vivo mediante firma del archivo base con el certificado digital real (Servicio Web 4.1) en ambientes TesteCF / CerteCF / eCF.",
    source: "DGII — Servicio Web Autenticación e-CF",
  },
  {
    num: 9,
    done: false,
    title: "URLs del Directorio de Facturadores Electrónicos",
    detail:
      "Registrar en la OFV las URLs de recepción, aprobación comercial y autenticación propias del emisor para el intercambio con otros receptores electrónicos (Servicio 4.8).",
    source: "DGII — Mantenimiento Directorio e-CF en OFV",
  },
  {
    num: 10,
    done: false,
    title: "Decisión de vía de emisión con cliente y contador",
    detail:
      "Confirmar por escrito si emitirá con software propio certificado (este CRM), mediante un PSFE homologado, o con el Facturador Gratuito de la DGII.",
    source: "Dirección de Yerusa Traveler's + Contador",
  },
];

const CANNOT_SIMULATE_LIMITS = [
  "Aceptación fiscal real de la DGII: un e-CF guardado como borrador (sin envío a DGII) no tiene validez tributaria.",
  "TrackId y código de seguridad reales: los códigos de borrador sirven solo para validar formato y flujo de interfaz.",
  "Validación del RNC contra el padrón diario de la DGII: el dígito verificador local (módulo 11 / Luhn) solo advierte errores de captura, no confirma estado Activo/Suspendido.",
  "Certificación técnica oficial: el set de pruebas de la DGII debe superarse con certificado real y URLs registradas.",
  "Secuencias fiscales reales: los rangos de borrador no pueden usarse ni duplicarse ante clientes reales.",
  "Firma XMLDSig con certificado vigente: sin .p12 para procedimiento tributario no existe integridad jurídica del XML.",
];

const OPEN_ACCOUNTANT_QUESTIONS = [
  `¿Yerusa Traveler's (RNC ${COMPANY_INFO.rncFormatted}) mantiene clasificación de Pequeño/Micro contribuyente y cuál es su fecha límite e-CF ante la DGII?`,
  "¿Quién es la persona física designada como Usuario Administrador e-CF y cuándo vence su certificado digital?",
  "¿Emitirá directamente desde el CRM certificado, vía PSFE o vía Facturador Gratuito DGII?",
  "¿Qué tratamiento exacto de ITBIS aplica el contador a boletos aéreos internacionales, seguros de viaje, traslados independientes y paquetes todo incluido?",
  "¿Qué tipos de comprobantes requiere en operación diaria (E31, E32, E34, y si vende al Estado E45 o regímenes especiales E44)?",
];

export default async function ConfigurationPage() {
  const user = await requirePageUser();
  if (user.role !== "ADMIN") {
    redirect("/");
  }
  const isAdmin = user.role === "ADMIN";
  const scope = clientOwnerScope(user);

  const [sequencesCount, invoicesCount, electronicCount, quoteOrderSettings] =
    await Promise.all([
      prisma.ncfSequence.count({ where: { active: true } }),
      prisma.invoice.count({ where: { client: scope } }),
      prisma.invoice.count({ where: { isElectronic: true, client: scope } }),
      getQuoteOrderSettings(),
    ]);

  const doneCount = LIVE_CHECKLIST_ITEMS.filter((i) => i.done).length;
  const pendingCount = LIVE_CHECKLIST_ITEMS.length - doneCount;

  return (
    <AppShell user={user}>
      <div className="page-header">
        <div>
          <div className="page-eyebrow">Configuración y cumplimiento DGII</div>
          <h1 className="page-title">Configuración y salida en vivo DGII</h1>
          <p className="page-subtitle">
            Numeración de cotizaciones, identidad fiscal real de{" "}
            {COMPANY_INFO.name} y requisitos para activar la facturación
            electrónica oficial.
          </p>
        </div>

        <div className="toolbar-actions">
          {isAdmin && (
            <Link href="/facturacion/secuencias" className="btn btn-outline">
              Revisar secuencias
            </Link>
          )}
          <Link href="/facturacion" className="btn btn-primary">
            Ir a Facturación
          </Link>
        </div>
      </div>

      <div className="alert-banner" role="status">
        <div>
          <strong>Identidad real cargada · Emisión e-CF en borrador (sin envío a DGII).</strong>{" "}
          {COMPANY_INFO.name} opera con su RNC real{" "}
          <strong className="tabular">{COMPANY_INFO.rncFormatted}</strong>,
          dirección y teléfonos oficiales. La transmisión electrónica e-CF
          permanece en borrador (sin envío a DGII) hasta completar los {pendingCount}{" "}
          requisitos pendientes ante la DGII (certificado .p12, certificación,
          secuencias autorizadas y clave OFV).
        </div>
        <span className="badge badge-gold">e-CF en borrador</span>
      </div>

      <section className="kpi-grid kpi-grid-3" style={{ marginBottom: 24 }}>
        <div className="kpi-card">
          <div className="kpi-label">Identidad fiscal real</div>
          <div className="kpi-value tabular" style={{ fontSize: 22 }}>
            RNC {COMPANY_INFO.rncFormatted}
          </div>
          <div className="kpi-note">
            {COMPANY_INFO.name} · {COMPANY_INFO.phone}
          </div>
        </div>

        <div className="kpi-card accent-gold">
          <div className="kpi-label">Secuencias de borrador activas</div>
          <div className="kpi-value tabular">{sequencesCount}</div>
          <div className="kpi-note">
            Incluye B01, B02, B04, E31, E32, E34 y E45 de prueba
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            {isAdmin
              ? "Comprobantes guardados (borradores)"
              : "Mis comprobantes guardados (borradores)"}
          </div>
          <div className="kpi-value tabular">{invoicesCount}</div>
          <div className="kpi-note">
            {electronicCount} electrónicos (XML v1.0 en borrador)
          </div>
        </div>
      </section>

      <QuoteOrderSettingsCard
        initialSettings={quoteOrderSettings}
        isAdmin={user.role === "ADMIN"}
      />

      <section className="card" style={{ marginBottom: 24 }}>
        <div className="card-header">
          <h2 className="card-title">
            Checklist obligatorio: 10 requisitos para salida a producción
          </h2>
          <span className="badge badge-gold">
            {doneCount} entregado · {pendingCount} pendientes del cliente
          </span>
        </div>
        <div className="card-body">
          <div className="checklist-grid">
            {LIVE_CHECKLIST_ITEMS.map((item) => (
              <div key={item.num} className="checklist-item">
                <div className="checklist-num tabular">
                  {String(item.num).padStart(2, "0")}
                </div>
                <div style={{ flex: 1 }}>
                  <div className="checklist-title-row">
                    <h3 className="checklist-title">{item.title}</h3>
                    <span
                      className={`badge ${
                        item.done ? "badge-ok" : "badge-warn"
                      }`}
                    >
                      {item.done ? "Entregado" : "Pendiente en vivo"}
                    </span>
                  </div>
                  <p className="checklist-desc">{item.detail}</p>
                  <div className="checklist-source">Fuente: {item.source}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="dashboard-grid">
        <section className="card">
          <div className="card-header">
            <h2 className="card-title">Límites duros: qué NO se simula</h2>
            <span className="badge badge-danger">Bloqueadores reales</span>
          </div>
          <div className="card-body">
            <div className="list-stack">
              {CANNOT_SIMULATE_LIMITS.map((limit, idx) => (
                <div key={idx} className="list-item">
                  <p className="list-item-note">{limit}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <h2 className="card-title">
              Preguntas abiertas para cliente y contador
            </h2>
            <span className="badge badge-info">Definición tributaria</span>
          </div>
          <div className="card-body">
            <div className="list-stack">
              {OPEN_ACCOUNTANT_QUESTIONS.map((q, idx) => (
                <div key={idx} className="list-item">
                  <div className="list-item-title" style={{ marginBottom: 3 }}>
                    Consulta #{idx + 1}
                  </div>
                  <p className="list-item-note">{q}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
