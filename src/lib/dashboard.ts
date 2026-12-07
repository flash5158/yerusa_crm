import "server-only";
import { prisma } from "./db";
import { activityOwnerScope, type SessionUser } from "./auth";
import {
  PIPELINE_STAGES,
  RD_TIME_ZONE,
  getRdDateParts,
  rdMidnightUtc,
  type PipelineStage,
  round2,
} from "./constants";

export interface StageMetric {
  stage: PipelineStage;
  count: number;
  value: number;
}

export interface ConversionRates {
  toDentroPct: number;
  toContratoPct: number;
  toCerradoPct: number;
  overallWinPct: number;
}

export interface EvolutionPoint {
  key: string;
  label: string;
  rangeHint: string;
  newClients: number;
  closedClients: number;
  quotesCount: number;
  invoicedDop: number;
}

export interface PendingFollowUpRow {
  id: string;
  dueDate: string;
  note: string;
  clientId: string;
  clientName: string;
  clientStage: string;
  assignedName: string;
  isOverdue: boolean;
}

export interface ExpiringQuoteRow {
  id: string;
  quoteNumber: string;
  clientId: string;
  clientName: string;
  status: string;
  validUntil: string;
  currency: string;
  exchangeRate: number | null;
  dopEquivalent: number;
  total: number;
  daysLeft: number;
}

export interface ProjectionMonthPoint {
  key: string;
  label: string;
  rangeHint: string;
  invoicedDop: number;
  trendDop: number | null;
  invoiceCount: number;
  isProjected: boolean;
}

export interface FinancialProjection {
  monthsWithInvoices: number;
  totalInvoicedDop: number;
  monthlyAverageDop: number;
  sixMonthPaceDop: number;
  activePipelineValueDop: number;
  closedCount: number;
  lostCount: number;
  historicalCloseRate: number;
  expectedPipelineDop: number;
  combinedNextMonthDop: number;
  hasTrend: boolean;
  trendSlopeDop: number | null;
  trendSixMonthDop: number | null;
  hasDemoData: boolean;
  series: ProjectionMonthPoint[];
}

export interface RecentInvoiceRow {
  id: string;
  invoiceNumber: string;
  ncf: string;
  ncfType: string;
  buyerName: string;
  total: number;
  status: string;
  isElectronic: boolean;
  isRfce: boolean;
  issueDate: string;
}

export interface ActivityFeedRow {
  id: string;
  actorId: string;
  actorName: string;
  action: string;
  entityType: string;
  entityId: string | null;
  clientId: string | null;
  clientName: string | null;
  detail: string;
  createdAt: string;
}

export interface SequenceAlertRow {
  id: string;
  ncfType: string;
  description: string;
  remaining: number;
  totalRange: number;
  percentRemaining: number;
  expiresAt: string | null;
  isExpired: boolean;
  isLow: boolean;
}

export interface VendorMetricRow {
  vendorId: string;
  vendorName: string;
  vendorEmail: string;
  role: string;
  active: boolean;
  totalClients: number;
  activeClients: number;
  stageCounts: Record<PipelineStage, number>;
  quotesSent: number;
  quotesAccepted: number;
  quotesTotal: number;
  contractsSent: number;
  closures: number;
  closedValue: number;
  pipelineValue: number;
  invoicedTotal: number;
  conversionRates: ConversionRates;
  rank: number;
}

export interface DashboardScopeMetrics {
  totalClients: number;
  activePipelineCount: number;
  pipelineValue: number;
  closedCount: number;
  closedValue: number;
  lostCount: number;
  contractsCount: number;
  monthlySales: number;
  monthlyInvoiceCount: number;
  totalInvoiced: number;
  totalInvoiceCount: number;
  quotesTotal: number;
  quotesSentCount: number;
  quotesAcceptedCount: number;
  pendingQuotesCount: number;
  quotesAcceptedValue: number;
  pendingFollowUpsCount: number;
  conversionRates: ConversionRates;
  stageMetrics: StageMetric[];
  weeklyEvolution: EvolutionPoint[];
  monthlyEvolution: EvolutionPoint[];
  pendingFollowUps: PendingFollowUpRow[];
  expiringQuotes: ExpiringQuoteRow[];
  recentInvoices: RecentInvoiceRow[];
  recentActivity: ActivityFeedRow[];
}

export interface DashboardSummary {
  role: "ADMIN" | "VENDEDOR";
  personal: DashboardScopeMetrics;
  team:
    | (DashboardScopeMetrics & {
        vendorMetrics: VendorMetricRow[];
        ranking: VendorMetricRow[];
        projection: FinancialProjection;
      })
    | null;
  sequenceAlerts: SequenceAlertRow[];
}

function startOfWeekMonday(date: Date): Date {
  // NEW-DATE-02: la semana empieza el lunes en fecha RD, no en fecha del
  // servidor: se calcula el día de semana sobre la fecha RD y se devuelve
  // la medianoche RD (04:00 UTC) de ese lunes.
  const { year, month, day } = getRdDateParts(date);
  const probe = new Date(Date.UTC(year, month - 1, day, 12, 0, 0, 0));
  const weekday = probe.getUTCDay();
  const diff = weekday === 0 ? -6 : 1 - weekday;
  return rdMidnightUtc(year, month, day + diff);
}

function formatShortDayMonth(date: Date): string {
  return new Intl.DateTimeFormat("es-DO", {
    day: "2-digit",
    month: "short",
    timeZone: RD_TIME_ZONE,
  })
    .format(date)
    .replace(".", "");
}

function formatShortMonthYear(date: Date): string {
  return new Intl.DateTimeFormat("es-DO", {
    month: "short",
    year: "2-digit",
    timeZone: RD_TIME_ZONE,
  })
    .format(date)
    .replace(".", "");
}

/**
 * AUD-03: ingreso neto de una factura = total menos notas de crédito.
 * Se descuentan TODAS las notas de crédito de la factura, con el mismo
 * criterio que el tope acumulado de la ruta de notas de crédito (que suma
 * todas sin filtrar por estado): al crearse ya consumen numeración NCF y
 * reducen lo acreditable, así que también reducen el ingreso del mes.
 */
export function netInvoiceTotal(inv: {
  total: number;
  creditNotes?: Array<{ totalAmount: number }>;
}): number {
  const credited = (inv.creditNotes ?? []).reduce(
    (sum, cn) => sum + cn.totalAmount,
    0
  );
  return round2(inv.total - credited);
}

function computeConversionRates(
  clients: Array<{
    id: string;
    stage: string;
    stageHistory: Array<{ toStage: string }>;
  }>
): ConversionRates {
  const total = clients.length;
  if (total === 0) {
    return {
      toDentroPct: 0,
      toContratoPct: 0,
      toCerradoPct: 0,
      overallWinPct: 0,
    };
  }

  let reachedDentro = 0;
  let reachedContrato = 0;
  let closed = 0;

  for (const c of clients) {
    const stagesSeen = new Set<string>([
      c.stage,
      ...c.stageHistory.map((h) => h.toStage),
    ]);
    const isDentroOrBeyond =
      stagesSeen.has("DENTRO") ||
      stagesSeen.has("CONTRATO_ENVIADO") ||
      stagesSeen.has("CERRADO");
    const isContratoOrBeyond =
      stagesSeen.has("CONTRATO_ENVIADO") || stagesSeen.has("CERRADO");

    if (isDentroOrBeyond) reachedDentro += 1;
    if (isContratoOrBeyond) reachedContrato += 1;
    if (c.stage === "CERRADO") closed += 1;
  }

  return {
    toDentroPct: Math.round((reachedDentro / total) * 100),
    toContratoPct:
      reachedDentro > 0 ? Math.round((reachedContrato / reachedDentro) * 100) : 0,
    toCerradoPct:
      reachedContrato > 0 ? Math.round((closed / reachedContrato) * 100) : 0,
    overallWinPct: Math.round((closed / total) * 100),
  };
}

interface RawScopeData {
  clients: Array<{
    id: string;
    name: string;
    stage: string;
    estimatedValue: number;
    assignedToId: string;
    createdAt: Date;
    stageHistory: Array<{ toStage: string; createdAt: Date }>;
  }>;
  quotes: Array<{
    id: string;
    quoteNumber: string;
    clientId: string;
    clientName: string;
    status: string;
    issueDate: Date;
    validUntil: Date | null;
    currency: string;
    exchangeRate: number | null;
    total: number;
  }>;
  invoices: Array<{
    id: string;
    invoiceNumber: string;
    ncf: string;
    ncfType: string;
    buyerName: string;
    total: number;
    netTotal: number;
    status: string;
    isElectronic: boolean;
    isRfce: boolean;
    isDemo?: boolean;
    issueDate: Date;
  }>;
  followUps: Array<{
    id: string;
    dueDate: Date;
    note: string;
    clientId: string;
    clientName: string;
    clientStage: string;
    assignedName: string;
  }>;
  activities: ActivityFeedRow[];
}

function buildScopeMetrics(data: RawScopeData, now: Date): DashboardScopeMetrics {
  // NEW-DATE-02: el mes en curso empieza a las 00:00 RD (04:00 UTC), no a
  // medianoche del servidor: ventas entre las 20:00 y las 23:59 RD ya no
  // caen en el mes siguiente.
  const rdNow = getRdDateParts(now);
  const monthStart = rdMidnightUtc(rdNow.year, rdNow.month, 1);
  const nextMonthStart = rdMidnightUtc(rdNow.year, rdNow.month + 1, 1);

  const stageMap = new Map<PipelineStage, { count: number; value: number }>();
  for (const s of PIPELINE_STAGES) {
    stageMap.set(s, { count: 0, value: 0 });
  }

  let activePipelineCount = 0;
  let pipelineValue = 0;
  let closedCount = 0;
  let closedValue = 0;
  let lostCount = 0;
  let contractsCount = 0;

  for (const c of data.clients) {
    const stage = (
      PIPELINE_STAGES.includes(c.stage as PipelineStage)
        ? c.stage
        : "SOSPECHOSO"
    ) as PipelineStage;
    const entry = stageMap.get(stage)!;
    entry.count += 1;
    entry.value = round2(entry.value + c.estimatedValue);

    if (
      stage === "SOSPECHOSO" ||
      stage === "DENTRO" ||
      stage === "CONTRATO_ENVIADO"
    ) {
      activePipelineCount += 1;
      pipelineValue = round2(pipelineValue + c.estimatedValue);
      if (stage === "CONTRATO_ENVIADO") {
        contractsCount += 1;
      }
    } else if (stage === "CERRADO") {
      closedCount += 1;
      closedValue = round2(closedValue + c.estimatedValue);
    } else if (stage === "PERDIDO") {
      lostCount += 1;
    }
  }

  const stageMetrics: StageMetric[] = PIPELINE_STAGES.map((stage) => {
    const entry = stageMap.get(stage)!;
    return { stage, count: entry.count, value: entry.value };
  });

  const activeInvoices = data.invoices.filter((inv) => inv.status !== "ANULADA");
  const monthlyInvoices = activeInvoices.filter(
    (inv) => inv.issueDate >= monthStart && inv.issueDate < nextMonthStart
  );
  // AUD-03: las ventas del mes y el total facturado son NETOS de notas de
  // crédito parciales; antes sumaban el total bruto de la factura.
  const monthlySales = round2(
    monthlyInvoices.reduce((acc, inv) => acc + inv.netTotal, 0)
  );
  const totalInvoiced = round2(
    activeInvoices.reduce((acc, inv) => acc + inv.netTotal, 0)
  );

  const quotesSentCount = data.quotes.filter(
    (q) => q.status === "ENVIADA"
  ).length;
  const quotesAccepted = data.quotes.filter((q) => q.status === "ACEPTADA");
  const pendingQuotesCount = data.quotes.filter(
    (q) => q.status === "BORRADOR" || q.status === "ENVIADA"
  ).length;
  const quotesAcceptedValue = round2(
    quotesAccepted.reduce((acc, q) => {
      const equiv =
        q.currency === "USD" && q.exchangeRate && q.exchangeRate > 0
          ? round2(q.total * q.exchangeRate)
          : q.total;
      return acc + equiv;
    }, 0)
  );

  const pendingFollowUps: PendingFollowUpRow[] = data.followUps
    .slice(0, 10)
    .map((f) => ({
      id: f.id,
      dueDate: f.dueDate.toISOString(),
      note: f.note,
      clientId: f.clientId,
      clientName: f.clientName,
      clientStage: f.clientStage,
      assignedName: f.assignedName,
      isOverdue: f.dueDate.getTime() < now.getTime(),
    }));

  const fourteenDaysAhead = now.getTime() + 14 * 24 * 60 * 60 * 1000;
  const expiringQuotes: ExpiringQuoteRow[] = data.quotes
    .filter(
      (q) =>
        (q.status === "BORRADOR" || q.status === "ENVIADA") &&
        q.validUntil !== null &&
        q.validUntil.getTime() <= fourteenDaysAhead
    )
    .sort((a, b) => a.validUntil!.getTime() - b.validUntil!.getTime())
    .slice(0, 8)
    .map((q) => {
      const daysLeft = Math.ceil(
        (q.validUntil!.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
      );
      const dopEquivalent =
        q.currency === "USD" && q.exchangeRate && q.exchangeRate > 0
          ? round2(q.total * q.exchangeRate)
          : q.total;
      return {
        id: q.id,
        quoteNumber: q.quoteNumber,
        clientId: q.clientId,
        clientName: q.clientName,
        status: q.status,
        validUntil: q.validUntil!.toISOString(),
        currency: q.currency,
        exchangeRate: q.exchangeRate,
        dopEquivalent,
        total: q.total,
        daysLeft,
      };
    });

  // Evolución últimas 12 semanas
  const currentWeekStart = startOfWeekMonday(now);
  const weeklyEvolution: EvolutionPoint[] = [];
  for (let i = 11; i >= 0; i--) {
    // Aritmética en milisegundos sobre medianoche RD: `setDate` local
    // dependería de la TZ del servidor.
    const wkStart = new Date(currentWeekStart.getTime() - i * 7 * 86400000);
    const wkEnd = new Date(wkStart.getTime() + 7 * 86400000);
    const wkEndDisplay = new Date(wkEnd.getTime() - 1);

    const newClients = data.clients.filter(
      (c) => c.createdAt >= wkStart && c.createdAt < wkEnd
    ).length;

    const closedIds = new Set<string>();
    for (const c of data.clients) {
      if (
        c.stage === "CERRADO" &&
        c.stageHistory.some(
          (h) =>
            h.toStage === "CERRADO" &&
            h.createdAt >= wkStart &&
            h.createdAt < wkEnd
        )
      ) {
        closedIds.add(c.id);
      }
    }

    const quotesCount = data.quotes.filter(
      (q) => q.issueDate >= wkStart && q.issueDate < wkEnd
    ).length;

    const invoicedDop = round2(
      activeInvoices
        .filter((inv) => inv.issueDate >= wkStart && inv.issueDate < wkEnd)
        .reduce((acc, inv) => acc + inv.netTotal, 0)
    );

    weeklyEvolution.push({
      key: wkStart.toISOString().slice(0, 10),
      label: formatShortDayMonth(wkStart),
      rangeHint: `${formatShortDayMonth(wkStart)} – ${formatShortDayMonth(wkEndDisplay)}`,
      newClients,
      closedClients: closedIds.size,
      quotesCount,
      invoicedDop,
    });
  }

  // Evolución últimos 6 meses
  const monthlyEvolution: EvolutionPoint[] = [];
  for (let i = 5; i >= 0; i--) {
    // NEW-DATE-02: los cortes mensuales son medianoche RD (04:00 UTC).
    const monthIndex = rdNow.year * 12 + (rdNow.month - 1) - i;
    const mYear = Math.floor(monthIndex / 12);
    const mMonth = (monthIndex % 12) + 1;
    const mStart = rdMidnightUtc(mYear, mMonth, 1);
    const mEnd = rdMidnightUtc(mYear, mMonth + 1, 1);

    const newClients = data.clients.filter(
      (c) => c.createdAt >= mStart && c.createdAt < mEnd
    ).length;

    const closedIds = new Set<string>();
    for (const c of data.clients) {
      if (
        c.stage === "CERRADO" &&
        c.stageHistory.some(
          (h) =>
            h.toStage === "CERRADO" &&
            h.createdAt >= mStart &&
            h.createdAt < mEnd
        )
      ) {
        closedIds.add(c.id);
      }
    }

    const quotesCount = data.quotes.filter(
      (q) => q.issueDate >= mStart && q.issueDate < mEnd
    ).length;

    const invoicedDop = round2(
      activeInvoices
        .filter((inv) => inv.issueDate >= mStart && inv.issueDate < mEnd)
        .reduce((acc, inv) => acc + inv.netTotal, 0)
    );

    const label = formatShortMonthYear(mStart);
    monthlyEvolution.push({
      key: `${mYear}-${String(mMonth).padStart(2, "0")}`,
      label: label.charAt(0).toUpperCase() + label.slice(1),
      rangeHint: new Intl.DateTimeFormat("es-DO", {
        month: "long",
        year: "numeric",
        timeZone: RD_TIME_ZONE,
      }).format(mStart),
      newClients,
      closedClients: closedIds.size,
      quotesCount,
      invoicedDop,
    });
  }

  const recentInvoices: RecentInvoiceRow[] = data.invoices
    .slice(0, 6)
    .map((inv) => ({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      ncf: inv.ncf,
      ncfType: inv.ncfType,
      buyerName: inv.buyerName,
      total: inv.total,
      status: inv.status,
      isElectronic: inv.isElectronic,
      isRfce: inv.isRfce,
      issueDate: inv.issueDate.toISOString(),
    }));

  return {
    totalClients: data.clients.length,
    activePipelineCount,
    pipelineValue,
    closedCount,
    closedValue,
    lostCount,
    contractsCount,
    monthlySales,
    monthlyInvoiceCount: monthlyInvoices.length,
    totalInvoiced,
    totalInvoiceCount: activeInvoices.length,
    quotesTotal: data.quotes.length,
    quotesSentCount,
    quotesAcceptedCount: quotesAccepted.length,
    pendingQuotesCount,
    quotesAcceptedValue,
    pendingFollowUpsCount: data.followUps.length,
    conversionRates: computeConversionRates(data.clients),
    stageMetrics,
    weeklyEvolution,
    monthlyEvolution,
    pendingFollowUps,
    expiringQuotes,
    recentInvoices,
    recentActivity: data.activities.slice(0, 12),
  };
}

export function computeFinancialProjection(params: {
  invoices: Array<{
    total: number;
    status: string;
    isDemo?: boolean;
    issueDate: Date | string;
  }>;
  clients: Array<{
    stage: string;
    estimatedValue: number;
  }>;
  now?: Date;
}): FinancialProjection {
  const now = params.now ?? new Date();
  const activeInvoices = params.invoices.filter((inv) => inv.status !== "ANULADA");
  const hasDemoData = activeInvoices.some((inv) => Boolean(inv.isDemo));

  const monthBuckets = new Map<
    string,
    { date: Date; invoicedDop: number; invoiceCount: number }
  >();

  for (const inv of activeInvoices) {
    const d =
      typeof inv.issueDate === "string" ? new Date(inv.issueDate) : inv.issueDate;
    if (Number.isNaN(d.getTime())) continue;
    // NEW-DATE-02: la clave YYYY-MM es la del mes RD, no la del servidor.
    const rdParts = getRdDateParts(d);
    const key = `${rdParts.year}-${String(rdParts.month).padStart(2, "0")}`;
    const existing = monthBuckets.get(key);
    if (existing) {
      existing.invoicedDop = round2(existing.invoicedDop + inv.total);
      existing.invoiceCount += 1;
    } else {
      monthBuckets.set(key, {
        date: rdMidnightUtc(rdParts.year, rdParts.month, 1),
        invoicedDop: round2(inv.total),
        invoiceCount: 1,
      });
    }
  }

  const sortedKeys = Array.from(monthBuckets.keys()).sort();
  const monthsWithInvoices = sortedKeys.length;
  const totalInvoicedDop = round2(
    activeInvoices.reduce((acc, inv) => acc + inv.total, 0)
  );
  const monthlyAverageDop =
    monthsWithInvoices > 0 ? round2(totalInvoicedDop / monthsWithInvoices) : 0;
  const sixMonthPaceDop = round2(monthlyAverageDop * 6);

  let activePipelineValueDop = 0;
  let closedCount = 0;
  let lostCount = 0;
  for (const c of params.clients) {
    if (
      c.stage === "SOSPECHOSO" ||
      c.stage === "DENTRO" ||
      c.stage === "CONTRATO_ENVIADO"
    ) {
      activePipelineValueDop = round2(activePipelineValueDop + c.estimatedValue);
    } else if (c.stage === "CERRADO") {
      closedCount += 1;
    } else if (c.stage === "PERDIDO") {
      lostCount += 1;
    }
  }

  const decidedCount = closedCount + lostCount;
  const historicalCloseRate = decidedCount > 0 ? closedCount / decidedCount : 0;
  const expectedPipelineDop = round2(
    activePipelineValueDop * historicalCloseRate
  );
  const combinedNextMonthDop = round2(monthlyAverageDop + expectedPipelineDop);

  // Tendencia por mínimos cuadrados SOLO si hay >= 3 meses con datos
  const hasTrend = monthsWithInvoices >= 3;
  let rawSlope = 0;
  let trendSlopeDop: number | null = null;
  let trendIntercept = 0;

  if (hasTrend) {
    const n = monthsWithInvoices;
    const meanX = (n - 1) / 2;
    const meanY = totalInvoicedDop / n;
    let num = 0;
    let den = 0;
    for (let i = 0; i < n; i++) {
      const y = monthBuckets.get(sortedKeys[i])!.invoicedDop;
      const dx = i - meanX;
      num += dx * (y - meanY);
      den += dx * dx;
    }
    rawSlope = den > 0 ? num / den : 0;
    trendSlopeDop = round2(rawSlope);
    trendIntercept = meanY - rawSlope * meanX;
  }

  const series: ProjectionMonthPoint[] = [];

  for (let i = 0; i < sortedKeys.length; i++) {
    const key = sortedKeys[i];
    const bucket = monthBuckets.get(key)!;
    const labelRaw = formatShortMonthYear(bucket.date);
    const label = labelRaw.charAt(0).toUpperCase() + labelRaw.slice(1);
    series.push({
      key,
      label,
      rangeHint: new Intl.DateTimeFormat("es-DO", {
        month: "long",
        year: "numeric",
        timeZone: RD_TIME_ZONE,
      }).format(bucket.date),
      invoicedDop: bucket.invoicedDop,
      trendDop: hasTrend
        ? Math.max(0, round2(trendIntercept + rawSlope * i))
        : null,
      invoiceCount: bucket.invoiceCount,
      isProjected: false,
    });
  }

  // NEW-DATE-02: el ancla es el inicio del mes RD en curso.
  const rdNowParts = getRdDateParts(now);
  const currentMonthStart = rdMidnightUtc(rdNowParts.year, rdNowParts.month, 1);
  const baseAnchor =
    sortedKeys.length > 0
      ? monthBuckets.get(sortedKeys[sortedKeys.length - 1])!.date
      : currentMonthStart;
  const startMonth =
    baseAnchor.getTime() > currentMonthStart.getTime()
      ? baseAnchor
      : currentMonthStart;

  let trendSixMonthDop: number | null = hasTrend ? 0 : null;

  for (let k = 1; k <= 6; k++) {
    // Meses futuros sobre medianoche RD (getters UTC: estas fechas se
    // construyen como 04:00 UTC y los getters locales dependerían del servidor).
    const futureDate = new Date(
      Date.UTC(
        startMonth.getUTCFullYear(),
        startMonth.getUTCMonth() + k,
        1,
        4,
        0,
        0,
        0
      )
    );
    const key = `${futureDate.getUTCFullYear()}-${String(
      futureDate.getUTCMonth() + 1
    ).padStart(2, "0")}`;
    const labelRaw = formatShortMonthYear(futureDate);
    const label = labelRaw.charAt(0).toUpperCase() + labelRaw.slice(1);

    let trendVal: number | null = null;
    if (hasTrend) {
      trendVal = Math.max(
        0,
        round2(trendIntercept + rawSlope * (monthsWithInvoices - 1 + k))
      );
      trendSixMonthDop = round2((trendSixMonthDop ?? 0) + trendVal);
    }

    series.push({
      key,
      label,
      rangeHint: `${new Intl.DateTimeFormat("es-DO", {
        month: "long",
        year: "numeric",
        timeZone: RD_TIME_ZONE,
      }).format(futureDate)} (Proyección)`,
      invoicedDop: monthlyAverageDop,
      trendDop: trendVal,
      invoiceCount: 0,
      isProjected: true,
    });
  }

  return {
    monthsWithInvoices,
    totalInvoicedDop,
    monthlyAverageDop,
    sixMonthPaceDop,
    activePipelineValueDop,
    closedCount,
    lostCount,
    historicalCloseRate,
    expectedPipelineDop,
    combinedNextMonthDop,
    hasTrend,
    trendSlopeDop,
    trendSixMonthDop,
    hasDemoData,
    series,
  };
}

export async function getDashboardSummary(
  user: SessionUser
): Promise<DashboardSummary> {
  const now = new Date();
  const isAdmin = user.role === "ADMIN";
  const clientFilter = isAdmin ? {} : { assignedToId: user.id };
  const activityFilter = activityOwnerScope(user);

  const [
    clientsRaw,
    quotesRaw,
    invoicesRaw,
    followUpsRaw,
    activitiesRaw,
    sequences,
    usersRaw,
  ] = await Promise.all([
    prisma.client.findMany({
      where: clientFilter,
      select: {
        id: true,
        name: true,
        stage: true,
        estimatedValue: true,
        assignedToId: true,
        createdAt: true,
        stageHistory: {
          select: { toStage: true, createdAt: true },
        },
      },
    }),
    prisma.quote.findMany({
      where: { client: clientFilter },
      orderBy: { issueDate: "desc" },
      select: {
        id: true,
        quoteNumber: true,
        clientId: true,
        status: true,
        issueDate: true,
        validUntil: true,
        currency: true,
        exchangeRate: true,
        total: true,
        client: { select: { name: true, assignedToId: true } },
      },
    }),
    isAdmin
      ? prisma.invoice.findMany({
          where: { client: clientFilter },
          orderBy: [{ issueDate: "desc" }, { createdAt: "desc" }],
          select: {
            id: true,
            invoiceNumber: true,
            ncf: true,
            ncfType: true,
            buyerName: true,
            total: true,
            status: true,
            isElectronic: true,
            isRfce: true,
            isDemo: true,
            issueDate: true,
            // AUD-03: las notas de crédito para calcular el ingreso neto.
            creditNotes: { select: { totalAmount: true } },
            client: { select: { assignedToId: true } },
          },
        })
      : Promise.resolve([]),
    prisma.followUp.findMany({
      where: { done: false, client: clientFilter },
      orderBy: { dueDate: "asc" },
      include: {
        client: {
          select: { id: true, name: true, stage: true, assignedToId: true },
        },
        user: { select: { name: true } },
      },
    }),
    prisma.activityLog.findMany({
      where: activityFilter,
      orderBy: { createdAt: "desc" },
      take: 25,
      include: {
        actor: { select: { id: true, name: true } },
        client: { select: { id: true, name: true } },
      },
    }),
    isAdmin
      ? prisma.ncfSequence.findMany({
          where: { active: true },
          orderBy: { ncfType: "asc" },
        })
      : Promise.resolve([]),
    isAdmin
      ? prisma.user.findMany({
          orderBy: { name: "asc" },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            active: true,
          },
        })
      : Promise.resolve([]),
  ]);

  const mapActivity = (a: (typeof activitiesRaw)[number]): ActivityFeedRow => ({
    id: a.id,
    actorId: a.actorId,
    actorName: a.actor.name,
    action: a.action,
    entityType: a.entityType,
    entityId: a.entityId,
    clientId: a.clientId,
    clientName: a.client?.name ?? null,
    detail: a.detail,
    createdAt: a.createdAt.toISOString(),
  });

  const allActivities = activitiesRaw.map(mapActivity);

  const personalData: RawScopeData = {
    clients: clientsRaw.filter((c) => c.assignedToId === user.id),
    quotes: quotesRaw
      .filter((q) => q.client.assignedToId === user.id)
      .map((q) => ({
        id: q.id,
        quoteNumber: q.quoteNumber,
        clientId: q.clientId,
        clientName: q.client.name,
        status: q.status,
        issueDate: q.issueDate,
        validUntil: q.validUntil,
        currency: q.currency,
        exchangeRate: q.exchangeRate,
        total: q.total,
      })),
    invoices: invoicesRaw
      .filter((inv) => inv.client.assignedToId === user.id)
      .map((inv) => ({ ...inv, netTotal: netInvoiceTotal(inv) })),
    followUps: followUpsRaw
      .filter((f) => f.client.assignedToId === user.id)
      .map((f) => ({
        id: f.id,
        dueDate: f.dueDate,
        note: f.note,
        clientId: f.client.id,
        clientName: f.client.name,
        clientStage: f.client.stage,
        assignedName: f.user.name,
      })),
    activities: allActivities.filter((a) => a.actorId === user.id),
  };

  const personal = buildScopeMetrics(personalData, now);

  const sequenceAlerts: SequenceAlertRow[] = isAdmin
    ? sequences
        .map((seq) => {
          const totalRange = Math.max(1, seq.rangeEnd - seq.rangeStart + 1);
          const remaining = Math.max(0, seq.rangeEnd - seq.nextNumber + 1);
          const percentRemaining = Math.round((remaining / totalRange) * 100);
          const isExpired = seq.expiresAt
            ? seq.expiresAt.getTime() < now.getTime()
            : false;
          const isLow = percentRemaining <= 10 || remaining <= 5;
          return {
            id: seq.id,
            ncfType: seq.ncfType,
            description: seq.description,
            remaining,
            totalRange,
            percentRemaining,
            expiresAt: seq.expiresAt ? seq.expiresAt.toISOString() : null,
            isExpired,
            isLow,
          };
        })
        .filter((s) => s.isLow || s.isExpired)
    : [];

  if (!isAdmin) {
    return {
      role: "VENDEDOR",
      personal,
      team: null,
      sequenceAlerts: [],
    };
  }

  const teamData: RawScopeData = {
    clients: clientsRaw,
    quotes: quotesRaw.map((q) => ({
      id: q.id,
      quoteNumber: q.quoteNumber,
      clientId: q.clientId,
      clientName: q.client.name,
      status: q.status,
      issueDate: q.issueDate,
      validUntil: q.validUntil,
      currency: q.currency,
      exchangeRate: q.exchangeRate,
      total: q.total,
    })),
    invoices: invoicesRaw.map((inv) => ({
      ...inv,
      netTotal: netInvoiceTotal(inv),
    })),
    followUps: followUpsRaw.map((f) => ({
      id: f.id,
      dueDate: f.dueDate,
      note: f.note,
      clientId: f.client.id,
      clientName: f.client.name,
      clientStage: f.client.stage,
      assignedName: f.user.name,
    })),
    activities: allActivities,
  };

  const teamSummary = buildScopeMetrics(teamData, now);

  const vendorRowsUnsorted: Omit<VendorMetricRow, "rank">[] = usersRaw
    .filter(
      (u) =>
        u.active || clientsRaw.some((c) => c.assignedToId === u.id)
    )
    .map((u) => {
      const vClients = clientsRaw.filter((c) => c.assignedToId === u.id);
      const vQuotes = quotesRaw.filter((q) => q.client.assignedToId === u.id);
      const vInvoices = invoicesRaw.filter(
        (inv) => inv.client.assignedToId === u.id && inv.status !== "ANULADA"
      );

      const stageCounts: Record<PipelineStage, number> = {
        SOSPECHOSO: 0,
        PERDIDO: 0,
        DENTRO: 0,
        CONTRATO_ENVIADO: 0,
        CERRADO: 0,
      };

      let activeClients = 0;
      let pipelineValue = 0;
      let closedValue = 0;

      for (const cl of vClients) {
        const st = (
          PIPELINE_STAGES.includes(cl.stage as PipelineStage)
            ? cl.stage
            : "SOSPECHOSO"
        ) as PipelineStage;
        stageCounts[st] += 1;

        if (st === "CERRADO") {
          closedValue = round2(closedValue + cl.estimatedValue);
        } else if (st !== "PERDIDO") {
          activeClients += 1;
          pipelineValue = round2(pipelineValue + cl.estimatedValue);
        }
      }

      const contractsSent = vClients.filter(
        (cl) =>
          cl.stage === "CONTRATO_ENVIADO" ||
          cl.stage === "CERRADO" ||
          cl.stageHistory.some((h) => h.toStage === "CONTRATO_ENVIADO")
      ).length;

      const quotesSent = vQuotes.filter(
        (q) => q.status === "ENVIADA" || q.status === "ACEPTADA"
      ).length;
      const quotesAccepted = vQuotes.filter(
        (q) => q.status === "ACEPTADA"
      ).length;
      // AUD-03: facturado por vendedor, neto de notas de crédito.
      const invoicedTotal = round2(
        vInvoices.reduce((sum, inv) => sum + netInvoiceTotal(inv), 0)
      );

      return {
        vendorId: u.id,
        vendorName: u.name,
        vendorEmail: u.email,
        role: u.role,
        active: u.active,
        totalClients: vClients.length,
        activeClients,
        stageCounts,
        quotesSent,
        quotesAccepted,
        quotesTotal: vQuotes.length,
        contractsSent,
        closures: stageCounts.CERRADO,
        closedValue,
        pipelineValue,
        invoicedTotal,
        conversionRates: computeConversionRates(vClients),
      };
    });

  const ranking = [...vendorRowsUnsorted]
    .sort((a, b) => {
      if (b.invoicedTotal !== a.invoicedTotal) {
        return b.invoicedTotal - a.invoicedTotal;
      }
      if (b.closures !== a.closures) {
        return b.closures - a.closures;
      }
      return b.pipelineValue - a.pipelineValue;
    })
    .map((row, idx) => ({
      ...row,
      rank: idx + 1,
    }));

  const projection = computeFinancialProjection({
    // AUD-03: la proyección parte del ingreso NETO de notas de crédito.
    invoices: invoicesRaw.map((inv) => ({
      total: netInvoiceTotal(inv),
      status: inv.status,
      isDemo: inv.isDemo,
      issueDate: inv.issueDate,
    })),
    clients: clientsRaw,
    now,
  });

  return {
    role: "ADMIN",
    personal,
    team: {
      ...teamSummary,
      vendorMetrics: ranking,
      ranking,
      projection,
    },
    sequenceAlerts,
  };
}
