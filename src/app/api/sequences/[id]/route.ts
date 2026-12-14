import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiAuth } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { formatNcf } from "@/lib/constants";
import {
  computeSequenceHealth,
  isNeverExpiringNcfType,
} from "@/lib/invoices";

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const { user, error } = await requireApiAuth("ADMIN");
  if (error || !user) return error!;

  const existing = await prisma.ncfSequence.findUnique({
    where: { id: params.id },
    include: {
      _count: {
        select: {
          invoices: true,
          creditNotes: true,
        },
      },
    },
  });

  if (!existing) {
    return NextResponse.json(
      { error: "Secuencia NCF no encontrada." },
      { status: 404 }
    );
  }

  try {
    const body = await request.json();

    const description =
      typeof body.description === "string" && body.description.trim()
        ? body.description.trim()
        : existing.description;

    const rangeStart =
      body.rangeStart !== undefined
        ? Number.parseInt(String(body.rangeStart), 10)
        : existing.rangeStart;
    const rangeEnd =
      body.rangeEnd !== undefined
        ? Number.parseInt(String(body.rangeEnd), 10)
        : existing.rangeEnd;
    const nextNumber =
      body.nextNumber !== undefined
        ? Number.parseInt(String(body.nextNumber), 10)
        : existing.nextNumber;

    if (
      Number.isNaN(rangeStart) ||
      Number.isNaN(rangeEnd) ||
      rangeStart < 1 ||
      rangeEnd < rangeStart
    ) {
      return NextResponse.json(
        { error: "El rango desde–hasta no es válido." },
        { status: 400 }
      );
    }

    if (
      Number.isNaN(nextNumber) ||
      nextNumber < rangeStart ||
      nextNumber > rangeEnd + 1
    ) {
      return NextResponse.json(
        {
          error:
            "El siguiente número debe estar dentro del rango autorizado (o igual a hasta + 1 si está agotada).",
        },
        { status: 400 }
      );
    }

    const [issuedInvoices, issuedCreditNotes] = await Promise.all([
      prisma.invoice.findMany({
        where: { sequenceId: existing.id },
        select: { ncf: true },
      }),
      prisma.creditNote.findMany({
        where: { sequenceId: existing.id },
        select: { ncf: true },
      }),
    ]);

    let maxIssued = 0;
    for (const row of [...issuedInvoices, ...issuedCreditNotes]) {
      if (row.ncf.startsWith(existing.ncfType)) {
        const parsed = Number.parseInt(
          row.ncf.slice(existing.ncfType.length),
          10
        );
        if (!Number.isNaN(parsed) && parsed > maxIssued) {
          maxIssued = parsed;
        }
      }
    }

    if (maxIssued > 0 && nextNumber <= maxIssued) {
      return NextResponse.json(
        {
          error: `No se puede reducir el siguiente número a ${nextNumber} porque ya existen comprobantes emitidos hasta el #${maxIssued} en esta secuencia (mínimo permitido: ${maxIssued + 1}).`,
        },
        { status: 400 }
      );
    }

    const neverExpires = isNeverExpiringNcfType(existing.ncfType);
    let expiresAt: Date | null = existing.expiresAt;
    if (neverExpires) {
      expiresAt = null;
    } else if (body.expiresAt !== undefined) {
      if (body.expiresAt === null || body.expiresAt === "") {
        return NextResponse.json(
          {
            error: `El tipo ${existing.ncfType} requiere fecha de vencimiento.`,
          },
          { status: 400 }
        );
      }
      const parsed = new Date(String(body.expiresAt).trim());
      if (Number.isNaN(parsed.getTime())) {
        return NextResponse.json(
          { error: "La fecha de vencimiento no es válida." },
          { status: 400 }
        );
      }
      expiresAt = parsed;
    }

    const active =
      typeof body.active === "boolean" ? body.active : existing.active;

    const updated = await prisma.ncfSequence.update({
      where: { id: existing.id },
      data: {
        description,
        rangeStart,
        rangeEnd,
        nextNumber,
        expiresAt,
        active,
      },
      include: {
        _count: {
          select: {
            invoices: true,
            creditNotes: true,
          },
        },
      },
    });

    await recordActivity({
      actorId: user.id,
      action: "SEQUENCE_UPDATED",
      entityType: "SEQUENCE",
      entityId: updated.id,
      detail: `Actualizó secuencia ${updated.ncfType} (${updated.active ? "activa" : "inactiva"}, próximo #${updated.nextNumber}).`,
    });

    return NextResponse.json({
      sequence: {
        ...updated,
        neverExpires,
        nextNcfPreview:
          updated.nextNumber <= updated.rangeEnd
            ? formatNcf(updated.ncfType, updated.nextNumber)
            : null,
        health: computeSequenceHealth(updated),
      },
    });
  } catch {
    return NextResponse.json(
      { error: "No se pudo actualizar la secuencia NCF." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  const { error } = await requireApiAuth("ADMIN");
  if (error) return error;

  const existing = await prisma.ncfSequence.findUnique({
    where: { id: params.id },
    include: {
      _count: {
        select: {
          invoices: true,
          creditNotes: true,
        },
      },
    },
  });

  if (!existing) {
    return NextResponse.json(
      { error: "Secuencia NCF no encontrada." },
      { status: 404 }
    );
  }

  if (existing._count.invoices > 0 || existing._count.creditNotes > 0) {
    return NextResponse.json(
      {
        error:
          "No se puede eliminar una secuencia que ya tiene comprobantes emitidos. Desactívela en su lugar.",
      },
      { status: 409 }
    );
  }

  await prisma.ncfSequence.delete({ where: { id: existing.id } });
  return NextResponse.json({ deleted: true });
}
