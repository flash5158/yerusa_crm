import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireApiAuth } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { formatCurrency, parsePagination } from "@/lib/constants";
import {
  MOVEMENT_CURRENCIES,
  MOVEMENT_TYPES,
  computeAccountingSummary,
  parseMovementPayload,
  toDateOnlyString,
  type MoneyMovementRow,
  type MovementCurrency,
  type MovementType,
} from "@/lib/accounting";

function serializeMovement(m: {
  id: string;
  type: string;
  date: Date;
  amount: number;
  currency: string;
  category: string | null;
  description: string | null;
  party: string | null;
  paymentMethod: string | null;
  reference: string | null;
  createdById: string;
  createdBy: { id: string; name: string };
  createdAt: Date;
  updatedAt: Date;
}): MoneyMovementRow {
  return {
    id: m.id,
    type: (m.type === "INGRESO" ? "INGRESO" : "GASTO") as MovementType,
    date: toDateOnlyString(m.date),
    amount: m.amount,
    currency: (m.currency === "USD" ? "USD" : "DOP") as MovementCurrency,
    category: m.category,
    description: m.description,
    party: m.party,
    paymentMethod: m.paymentMethod,
    reference: m.reference,
    createdById: m.createdById,
    createdByName: m.createdBy.name,
    createdAt: m.createdAt.toISOString(),
    updatedAt: m.updatedAt.toISOString(),
  };
}

export async function GET(request: NextRequest) {
  const { error } = await requireApiAuth("ADMIN");
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const typeParam = (searchParams.get("type") ?? "").trim().toUpperCase();
  const currencyParam = (searchParams.get("currency") ?? "").trim().toUpperCase();
  const categoryParam = (searchParams.get("category") ?? "").trim();
  const monthParam = (searchParams.get("month") ?? "").trim();
  const q = (searchParams.get("q") ?? "").trim();
  const { page, limit, skip } = parsePagination(searchParams);

  const where: Prisma.MoneyMovementWhereInput = {};

  if ((MOVEMENT_TYPES as readonly string[]).includes(typeParam)) {
    where.type = typeParam;
  }

  if ((MOVEMENT_CURRENCIES as readonly string[]).includes(currencyParam)) {
    where.currency = currencyParam;
  }

  if (categoryParam === "__NONE__") {
    where.category = null;
  } else if (categoryParam && categoryParam !== "ALL") {
    where.category = categoryParam;
  }

  if (/^\d{4}-\d{2}$/.test(monthParam)) {
    const [yearStr, monthStr] = monthParam.split("-");
    const year = Number.parseInt(yearStr, 10);
    const monthIndex = Number.parseInt(monthStr, 10) - 1;
    if (monthIndex >= 0 && monthIndex <= 11) {
      const start = new Date(Date.UTC(year, monthIndex, 1, 0, 0, 0, 0));
      const end = new Date(Date.UTC(year, monthIndex + 1, 1, 0, 0, 0, 0));
      where.date = { gte: start, lt: end };
    }
  }

  if (q) {
    where.OR = [
      { category: { contains: q, mode: "insensitive" } },
      { description: { contains: q, mode: "insensitive" } },
      { party: { contains: q, mode: "insensitive" } },
      { paymentMethod: { contains: q, mode: "insensitive" } },
      { reference: { contains: q, mode: "insensitive" } },
      { currency: { contains: q, mode: "insensitive" } },
      { type: { contains: q, mode: "insensitive" } },
    ];
  }

  const hasWhereFilters = Object.keys(where).length > 0;

  const summarySelect = {
    type: true,
    date: true,
    amount: true,
    currency: true,
    category: true,
  } as const;

  const [total, rowsRaw, summaryRowsRaw, allRowsRaw] = await Promise.all([
    prisma.moneyMovement.count({ where }),
    prisma.moneyMovement.findMany({
      where,
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      take: limit,
      skip,
      include: {
        createdBy: { select: { id: true, name: true } },
      },
    }),
    // Resumen calculado sobre TODO el universo filtrado (sin take/skip)
    prisma.moneyMovement.findMany({
      where,
      select: summarySelect,
    }),
    hasWhereFilters
      ? prisma.moneyMovement.findMany({
          select: summarySelect,
        })
      : Promise.resolve(null),
  ]);

  const toSummaryRows = (
    rows: Array<{
      type: string;
      date: Date;
      amount: number;
      currency: string;
      category: string | null;
    }>
  ) =>
    rows.map((r) => ({
      type: (r.type === "INGRESO" ? "INGRESO" : "GASTO") as MovementType,
      date: r.date,
      amount: r.amount,
      currency: (r.currency === "USD" ? "USD" : "DOP") as MovementCurrency,
      category: r.category,
    }));

  const movements = rowsRaw.map(serializeMovement);
  const summary = computeAccountingSummary(toSummaryRows(summaryRowsRaw));
  const globalSummary = allRowsRaw
    ? computeAccountingSummary(toSummaryRows(allRowsRaw))
    : summary;
  const totalAll = allRowsRaw ? allRowsRaw.length : total;

  return NextResponse.json({
    movements,
    summary,
    globalSummary,
    total,
    totalAll,
    page,
    limit,
  });
}

export async function POST(request: NextRequest) {
  const { user: admin, error } = await requireApiAuth("ADMIN");
  if (error || !admin) return error!;

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const parsed = parseMovementPayload(body);
    if (parsed.error || !parsed.data) {
      return NextResponse.json(
        { error: parsed.error ?? "Datos inválidos." },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const created = await prisma.moneyMovement.create({
      data: {
        type: data.type,
        date: data.date,
        amount: data.amount,
        currency: data.currency,
        category: data.category,
        description: data.description,
        party: data.party,
        paymentMethod: data.paymentMethod,
        reference: data.reference,
        createdById: admin.id,
      },
      include: {
        createdBy: { select: { id: true, name: true } },
      },
    });

    const catSuffix = created.category ? ` en ${created.category}` : "";
    await recordActivity({
      actorId: admin.id,
      action: "ACCOUNTING_CREATED",
      entityType: "MONEY_MOVEMENT",
      entityId: created.id,
      detail: `Registró ${created.type === "INGRESO" ? "ingreso" : "gasto"} de ${formatCurrency(
        created.amount,
        created.currency
      )}${catSuffix}.`,
    });

    return NextResponse.json(
      { movement: serializeMovement(created) },
      { status: 201 }
    );
  } catch (err) {
    // AUD-08: un JSON malformado es un 400 del cliente, no un 500.
    if (err instanceof SyntaxError) {
      return NextResponse.json(
        { error: "El cuerpo de la solicitud no es un JSON válido." },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "No se pudo registrar el movimiento contable." },
      { status: 500 }
    );
  }
}
