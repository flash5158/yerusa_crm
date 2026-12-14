import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiAuth } from "@/lib/auth";
import {
  COMPANY_INFO,
  STAGE_LABELS,
  type PipelineStage,
  formatDateDO,
  formatDateTimeDO,
  round2,
} from "@/lib/constants";

function csvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "";
  }
  if (typeof value === "boolean") {
    return String(value);
  }
  let str = value;
  const trimmedStart = str.replace(/^[ \u00A0]+/, "");
  if (/^[=+\-@\t\r]/.test(trimmedStart)) {
    str = `'${str}`;
  }
  if (/[",\n\r;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function csvRow(cells: Array<string | number | boolean | null | undefined>): string {
  return cells.map(csvCell).join(",");
}

export async function GET(request: NextRequest) {
  const { user, error } = await requireApiAuth();
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const rawScope = (searchParams.get("scope") ?? "").trim().toLowerCase();
  const requestedUserId = (searchParams.get("userId") ?? "").trim();
  const formato = (searchParams.get("formato") ?? "csv").trim().toLowerCase();
  const fromParam = (searchParams.get("from") ?? "").trim();
  const toParam = (searchParams.get("to") ?? "").trim();

  const fromDate = /^\d{4}-\d{2}-\d{2}$/.test(fromParam)
    ? new Date(`${fromParam}T00:00:00.000Z`)
    : null;
  const toDate = /^\d{4}-\d{2}-\d{2}$/.test(toParam)
    ? new Date(`${toParam}T23:59:59.999Z`)
    : null;
  const dateFilter =
    fromDate || toDate
      ? {
          ...(fromDate ? { gte: fromDate } : {}),
          ...(toDate ? { lte: toDate } : {}),
        }
      : undefined;

  if (formato !== "csv") {
    return NextResponse.json(
      { error: "Formato no soportado. Use formato=csv o imprima desde /reportes." },
      { status: 400 }
    );
  }

  // Regla estricta en servidor: VENDEDOR solo puede exportar su propia cartera
  if (user.role !== "ADMIN") {
    if (
      rawScope === "equipo" ||
      (requestedUserId && requestedUserId !== user.id)
    ) {
      return NextResponse.json(
        {
          error:
            "Solo los administradores pueden exportar reportes del equipo u otros vendedores.",
        },
        { status: 403 }
      );
    }
  }

  let effectiveScope: "equipo" | "vendedor" =
    user.role === "ADMIN" && rawScope !== "vendedor" ? "equipo" : "vendedor";
  let targetUserId = user.id;

  if (user.role === "ADMIN") {
    if (requestedUserId) {
      effectiveScope = "vendedor";
      targetUserId = requestedUserId;
    } else if (rawScope === "vendedor") {
      effectiveScope = "vendedor";
      targetUserId = user.id;
    } else {
      effectiveScope = "equipo";
    }
  }

  const clientWhere =
    effectiveScope === "equipo" ? {} : { assignedToId: targetUserId };

  let scopeLabel = "Todo el equipo";
  if (effectiveScope === "vendedor") {
    const targetUser = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: { name: true, email: true },
    });
    scopeLabel = targetUser
      ? `${targetUser.name} (${targetUser.email})`
      : user.name;
  }

  const [clients, quotes, invoices] = await Promise.all([
    prisma.client.findMany({
      where: {
        ...clientWhere,
        ...(dateFilter ? { createdAt: dateFilter } : {}),
      },
      orderBy: [{ stage: "asc" }, { name: "asc" }],
      include: {
        assignedTo: { select: { name: true } },
      },
    }),
    prisma.quote.findMany({
      where: {
        client: clientWhere,
        ...(dateFilter ? { issueDate: dateFilter } : {}),
      },
      orderBy: [{ issueDate: "desc" }, { quoteNumber: "desc" }],
      include: {
        client: {
          select: { name: true, assignedTo: { select: { name: true } } },
        },
      },
    }),
    user.role === "ADMIN"
      ? prisma.invoice.findMany({
          where: {
            client: clientWhere,
            ...(dateFilter ? { issueDate: dateFilter } : {}),
          },
          orderBy: [{ issueDate: "desc" }, { invoiceNumber: "desc" }],
          include: {
            client: { select: { assignedTo: { select: { name: true } } } },
          },
        })
      : Promise.resolve([]),
  ]);

  const activePipelineValue = round2(
    clients
      .filter((c) => c.stage !== "CERRADO" && c.stage !== "PERDIDO")
      .reduce((s, c) => s + c.estimatedValue, 0)
  );
  const closedCount = clients.filter((c) => c.stage === "CERRADO").length;
  const closedValue = round2(
    clients
      .filter((c) => c.stage === "CERRADO")
      .reduce((s, c) => s + c.estimatedValue, 0)
  );
  const activeInvoices = invoices.filter((inv) => inv.status !== "ANULADA");
  const totalInvoicedDop = round2(
    activeInvoices.reduce((s, inv) => s + inv.total, 0)
  );
  const acceptedQuotesCount = quotes.filter(
    (q) => q.status === "ACEPTADA"
  ).length;

  const lines: string[] = [];
  lines.push(
    csvRow([
      user.role === "ADMIN"
        ? `${COMPANY_INFO.name} — Reporte Comercial y Fiscal DGII (DEMO)`
        : `${COMPANY_INFO.name} — Reporte Comercial`,
    ])
  );
  lines.push(
    csvRow(["RNC Emisor", COMPANY_INFO.rncFormatted, "Moneda", "DOP"])
  );
  lines.push(csvRow(["Alcance", scopeLabel, "Generado por", user.name]));
  lines.push(csvRow(["Fecha de emisión", formatDateTimeDO(new Date())]));
  lines.push("");

  lines.push(csvRow(["=== 1. RESUMEN EJECUTIVO ==="]));
  lines.push(csvRow(["Indicador", "Valor"]));
  lines.push(csvRow(["Total de clientes y prospectos", clients.length]));
  lines.push(csvRow(["Valor en túnel activo (DOP)", activePipelineValue.toFixed(2)]));
  lines.push(csvRow(["Negocios cerrados", closedCount]));
  lines.push(csvRow(["Valor estimado cerrado (DOP)", closedValue.toFixed(2)]));
  lines.push(csvRow(["Cotizaciones emitidas", quotes.length]));
  lines.push(csvRow(["Cotizaciones aceptadas", acceptedQuotesCount]));
  if (user.role === "ADMIN") {
    lines.push(csvRow(["Facturas activas (sin anuladas)", activeInvoices.length]));
    lines.push(
      csvRow(["Total facturado DOP (sin anuladas)", totalInvoicedDop.toFixed(2)])
    );
  }
  lines.push("");

  lines.push(csvRow(["=== 2. CARTERA DE CLIENTES Y PROSPECTOS ==="]));
  lines.push(
    csvRow([
      "Cliente",
      "Contacto",
      "Tipo",
      "RNC / Cédula",
      "Teléfono",
      "Correo",
      "Origen",
      "Etapa",
      "Valor Estimado (DOP)",
      "Motivo Pérdida",
      "Asesor",
      "Fecha Alta",
    ])
  );
  for (const c of clients) {
    lines.push(
      csvRow([
        c.name,
        c.contactName ?? "",
        c.clientType,
        c.rncOrCedula ?? "",
        c.phone ?? "",
        c.email ?? "",
        c.source ?? "",
        STAGE_LABELS[c.stage as PipelineStage] ?? c.stage,
        c.estimatedValue.toFixed(2),
        c.lossReason ?? "",
        c.assignedTo.name,
        formatDateDO(c.createdAt),
      ])
    );
  }
  lines.push("");

  lines.push(csvRow(["=== 3. COTIZACIONES ==="]));
  lines.push(
    csvRow([
      "Número",
      "Fecha Emisión",
      "Vigencia",
      "Cliente",
      "Estado",
      "Moneda",
      "Tasa Cambio",
      "Gravado (Moneda)",
      "Exento (Moneda)",
      "ITBIS 18% (Moneda)",
      "Total (Moneda)",
      "Equiv. Total (DOP)",
      "Asesor",
    ])
  );
  for (const q of quotes) {
    const equivDop =
      q.currency === "USD" && q.exchangeRate
        ? round2(q.total * q.exchangeRate)
        : q.total;
    lines.push(
      csvRow([
        q.quoteNumber,
        formatDateDO(q.issueDate),
        q.validUntil ? formatDateDO(q.validUntil) : "Sin vencimiento",
        q.client.name,
        q.status,
        q.currency,
        q.exchangeRate ? q.exchangeRate.toFixed(2) : "",
        q.subtotalTaxable.toFixed(2),
        q.subtotalExempt.toFixed(2),
        q.itbisAmount.toFixed(2),
        q.total.toFixed(2),
        equivDop.toFixed(2),
        q.client.assignedTo.name,
      ])
    );
  }
  lines.push("");

  if (user.role === "ADMIN") {
    lines.push(csvRow(["=== 4. FACTURACIÓN Y COMPROBANTES DGII (DEMO) ==="]));
    lines.push(
      csvRow([
        "Factura",
        "NCF / e-NCF",
        "Serie",
        "Tipo",
        "Fecha Emisión",
        "Comprador",
        "RNC / Cédula Comprador",
        "Estado",
        "Ruta RFCE",
        "TrackId Simulado",
        "Gravado (DOP)",
        "Exento (DOP)",
        "ITBIS (DOP)",
        "Total (DOP)",
        "Asesor",
      ])
    );
    for (const inv of invoices) {
      lines.push(
        csvRow([
          inv.invoiceNumber,
          inv.ncf,
          inv.ncfSeries,
          inv.ncfType,
          formatDateDO(inv.issueDate),
          inv.buyerName,
          inv.buyerRncOrCedula ?? "",
          inv.status,
          inv.isRfce ? "Sí (<250k)" : "No",
          inv.simulatedTrackId ?? "",
          inv.subtotalTaxable.toFixed(2),
          inv.subtotalExempt.toFixed(2),
          inv.itbisAmount.toFixed(2),
          inv.total.toFixed(2),
          inv.client.assignedTo.name,
        ])
      );
    }
  }

  const csvBody = "\uFEFF" + lines.join("\r\n");
  const dateStamp = new Date().toISOString().slice(0, 10);
  const fileScope = effectiveScope === "equipo" ? "equipo" : "vendedor";
  const filename = `yerusa-reporte-${fileScope}-${dateStamp}.csv`;

  return new NextResponse(csvBody, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
