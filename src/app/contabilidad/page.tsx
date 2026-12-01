import React from "react";
import { redirect } from "next/navigation";
import { requirePageUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AppShell } from "@/components/AppShell";
import { AccountingWorkspace } from "@/components/AccountingWorkspace";
import {
  toDateOnlyString,
  type MoneyMovementRow,
  type MovementCurrency,
  type MovementType,
} from "@/lib/accounting";

export const dynamic = "force-dynamic";

export default async function ContabilidadPage() {
  const user = await requirePageUser();
  if (user.role !== "ADMIN") {
    redirect("/");
  }

  const movementsRaw = await prisma.moneyMovement.findMany({
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    include: {
      createdBy: { select: { id: true, name: true } },
    },
  });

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

  return (
    <AppShell user={user}>
      <AccountingWorkspace initialMovements={initialMovements} />
    </AppShell>
  );
}
