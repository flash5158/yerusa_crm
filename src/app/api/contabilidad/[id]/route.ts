import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiAuth } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { formatCurrency } from "@/lib/constants";
import {
  PAYMENT_METHODS,
  parseMovementPayload,
  toDateOnlyString,
  type MoneyMovementRow,
  type MovementCurrency,
  type MovementType,
  type ParsedMovementPayload,
  type PaymentMethod,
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

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  const { error } = await requireApiAuth("ADMIN");
  if (error) return error;

  const existing = await prisma.moneyMovement.findUnique({
    where: { id: params.id },
    include: {
      createdBy: { select: { id: true, name: true } },
    },
  });

  if (!existing) {
    return NextResponse.json(
      { error: "Movimiento contable no encontrado." },
      { status: 404 }
    );
  }

  return NextResponse.json({ movement: serializeMovement(existing) });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const { user: admin, error } = await requireApiAuth("ADMIN");
  if (error || !admin) return error!;

  const existing = await prisma.moneyMovement.findUnique({
    where: { id: params.id },
  });

  if (!existing) {
    return NextResponse.json(
      { error: "Movimiento contable no encontrado." },
      { status: 404 }
    );
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const existingPaymentMethod =
      PAYMENT_METHODS.find((m) => m === existing.paymentMethod) ?? null;

    const fallback: ParsedMovementPayload = {
      type: existing.type === "INGRESO" ? "INGRESO" : "GASTO",
      date: existing.date,
      amount: existing.amount,
      currency: existing.currency === "USD" ? "USD" : "DOP",
      category: existing.category,
      description: existing.description,
      party: existing.party,
      paymentMethod: existingPaymentMethod as PaymentMethod | null,
      reference: existing.reference,
    };

    const parsed = parseMovementPayload(body, fallback);
    if (parsed.error || !parsed.data) {
      return NextResponse.json(
        { error: parsed.error ?? "Datos inválidos." },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const updated = await prisma.moneyMovement.update({
      where: { id: existing.id },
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
      },
      include: {
        createdBy: { select: { id: true, name: true } },
      },
    });

    const catSuffix = updated.category ? ` en ${updated.category}` : "";
    await recordActivity({
      actorId: admin.id,
      action: "ACCOUNTING_UPDATED",
      entityType: "MONEY_MOVEMENT",
      entityId: updated.id,
      detail: `Actualizó ${updated.type === "INGRESO" ? "ingreso" : "gasto"} de ${formatCurrency(
        updated.amount,
        updated.currency
      )}${catSuffix}.`,
    });

    return NextResponse.json({ movement: serializeMovement(updated) });
  } catch (err) {
    // AUD-08: un JSON malformado es un 400 del cliente, no un 500.
    if (err instanceof SyntaxError) {
      return NextResponse.json(
        { error: "El cuerpo de la solicitud no es un JSON válido." },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "No se pudo actualizar el movimiento contable." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  const { user: admin, error } = await requireApiAuth("ADMIN");
  if (error || !admin) return error!;

  const existing = await prisma.moneyMovement.findUnique({
    where: { id: params.id },
  });

  if (!existing) {
    return NextResponse.json(
      { error: "Movimiento contable no encontrado." },
      { status: 404 }
    );
  }

  await prisma.moneyMovement.delete({
    where: { id: existing.id },
  });

  const catSuffix = existing.category ? ` (${existing.category})` : "";
  await recordActivity({
    actorId: admin.id,
    action: "ACCOUNTING_DELETED",
    entityType: "MONEY_MOVEMENT",
    entityId: existing.id,
    detail: `Eliminó ${existing.type === "INGRESO" ? "ingreso" : "gasto"} de ${formatCurrency(
      existing.amount,
      existing.currency
    )}${catSuffix}.`,
  });

  return NextResponse.json({ deleted: true });
}
