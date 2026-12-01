import React from "react";
import { redirect } from "next/navigation";
import { requirePageUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AppShell } from "@/components/AppShell";
import { AccountingWorkspace } from "@/components/AccountingWorkspace";
import {
  computeAccountingSummary,
  toDateOnlyString,
  type MoneyMovementRow,
  type MovementCurrency,
  type MovementType,
} from "@/lib/accounting";

export const dynamic = "force-dynamic";

const INITIAL_PAGE_LIMIT = 50;

export default async function ContabilidadPage() {
  const user = await requirePageUser();
  if (user.role !== "ADMIN") {
    redirect("/");
  }

  const [total, movementsRaw, summaryRowsRaw] = await Promise.all([
    prisma.moneyMovement.count(),
    prisma.moneyMovement.findMany({
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      take: INITIAL_PAGE_LIMIT,
      include: {
        createdBy: { select: { id: true, name: true } },
      },
    }),
    prisma.moneyMovement.findMany({
      select: {
        type: true,
        date: true,
        amount: true,
        currency: true,
        category: true,
      },
    }),
  ]);

  const initialMovements: MoneyMovementRow[] = movementsRaw.map((m) => ({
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
  }));

  const initialSummary = computeAccountingSummary(
    summaryRowsRaw.map((r) => ({
      type: (r.type === "INGRESO" ? "INGRESO" : "GASTO") as MovementType,
      date: r.date,
      amount: r.amount,
      currency: (r.currency === "USD" ? "USD" : "DOP") as MovementCurrency,
      category: r.category,
    }))
  );

  return (
    <AppShell user={user}>
      <AccountingWorkspace
        initialMovements={initialMovements}
        initialTotal={total}
        initialSummary={initialSummary}
        initialLimit={INITIAL_PAGE_LIMIT}
      />
    </AppShell>
  );
}
