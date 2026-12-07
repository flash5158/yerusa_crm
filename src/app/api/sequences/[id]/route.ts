import { NextRequest, NextResponse } from "next/server";
import { prisma, runSerializableTransaction } from "@/lib/db";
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

    // AUD-05: mismo tope de dígitos DGII / Int32 que en POST.
    const patchSeries = existing.ncfType.startsWith("E") ? "E" : "B";
    const maxRangeEnd = patchSeries === "B" ? 99_999_999 : 2_147_483_647;
    if (rangeEnd > maxRangeEnd) {
      return NextResponse.json(
        {
          error:
            patchSeries === "B"
              ? "La serie B admite como máximo 8 dígitos (hasta 99.999.999) según la DGII."
              : "La serie E admite como máximo 2.147.483.647 en este sistema (límite Int32 de la base de datos); un rango mayor requiere migrar los campos a BigInt.",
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

    // AUD-05: el rango no puede encogerse por debajo de un comprobante ya emitido.
    if (maxIssued > 0 && rangeEnd < maxIssued) {
      return NextResponse.json(
        {
          error: `No se puede reducir el límite final a ${rangeEnd} porque ya existen comprobantes emitidos hasta el #${maxIssued} en esta secuencia.`,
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

    // AUD-05: solapamiento (excluyendo esta secuencia) y tope de emitidos
    // se re-verifican dentro de la transacción serializable, junto con la
    // actualización; dos PATCH concurrentes ya no pueden solaparse.
    const updated = await runSerializableTransaction(async (tx) => {
      const overlappingSeq = await tx.ncfSequence.findFirst({
        where: {
          ncfType: existing.ncfType,
          id: { not: existing.id },
          rangeStart: { lte: rangeEnd },
          rangeEnd: { gte: rangeStart },
        },
        select: {
          description: true,
          rangeStart: true,
          rangeEnd: true,
        },
      });
      if (overlappingSeq) {
        throw new Error(
          `OVERLAP:El rango se solapa con la secuencia existente ${overlappingSeq.description} (${overlappingSeq.rangeStart}–${overlappingSeq.rangeEnd}).`
        );
      }

      const [issuedInv, issuedCn] = await Promise.all([
        tx.invoice.findMany({
          where: { sequenceId: existing.id },
          select: { ncf: true },
        }),
        tx.creditNote.findMany({
          where: { sequenceId: existing.id },
          select: { ncf: true },
        }),
      ]);
      let maxIssuedInside = 0;
      for (const row of [...issuedInv, ...issuedCn]) {
        if (row.ncf.startsWith(existing.ncfType)) {
          const parsed = Number.parseInt(
            row.ncf.slice(existing.ncfType.length),
            10
          );
          if (!Number.isNaN(parsed) && parsed > maxIssuedInside) {
            maxIssuedInside = parsed;
          }
        }
      }
      if (maxIssuedInside > 0 && rangeEnd < maxIssuedInside) {
        throw new Error(
          `ISSUED:No se puede reducir el límite final a ${rangeEnd} porque ya existen comprobantes emitidos hasta el #${maxIssuedInside} en esta secuencia.`
        );
      }
      if (maxIssuedInside > 0 && nextNumber <= maxIssuedInside) {
        throw new Error(
          `ISSUED:No se puede reducir el siguiente número a ${nextNumber} porque ya existen comprobantes emitidos hasta el #${maxIssuedInside} en esta secuencia (mínimo permitido: ${maxIssuedInside + 1}).`
        );
      }

      return tx.ncfSequence.update({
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
  } catch (err) {
    // AUD-08: un JSON malformado es un 400 del cliente, no un 500.
    if (err instanceof SyntaxError) {
      return NextResponse.json(
        { error: "El cuerpo de la solicitud no es un JSON válido." },
        { status: 400 }
      );
    }
    const message = err instanceof Error ? err.message : "";
    if (message.startsWith("OVERLAP:") || message.startsWith("ISSUED:")) {
      return NextResponse.json(
        { error: message.slice(message.indexOf(":") + 1) },
        { status: 400 }
      );
    }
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

  if (existing._count.invoices > 0 || existing._count.creditNotes > 0) {
    return NextResponse.json(
      {
        error:
          "No se puede eliminar una secuencia que ya tiene comprobantes emitidos. Desactívela en su lugar.",
      },
      { status: 409 }
    );
  }

  // AUD-06: la verificación de uso y el borrado van en la misma
  // transacción serializable; un comprobante emitido entre ambas ya no
  // puede dejar la secuencia borrada con comprobantes huérfanos.
  try {
    await runSerializableTransaction(async (tx) => {
      const fresh = await tx.ncfSequence.findUnique({
        where: { id: existing.id },
        include: {
          _count: {
            select: {
              invoices: true,
              creditNotes: true,
            },
          },
        },
      });
      if (!fresh) {
        throw new Error("NOT_FOUND:Secuencia NCF no encontrada.");
      }
      if (fresh._count.invoices > 0 || fresh._count.creditNotes > 0) {
        throw new Error(
          "IN_USE:No se puede eliminar una secuencia que ya tiene comprobantes emitidos. Desactívela en su lugar."
        );
      }
      await tx.ncfSequence.delete({ where: { id: existing.id } });
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    if (message.startsWith("NOT_FOUND:")) {
      return NextResponse.json(
        { error: message.slice("NOT_FOUND:".length) },
        { status: 404 }
      );
    }
    if (message.startsWith("IN_USE:")) {
      return NextResponse.json(
        { error: message.slice("IN_USE:".length) },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: "No se pudo eliminar la secuencia NCF." },
      { status: 500 }
    );
  }

  await recordActivity({
    actorId: user.id,
    action: "SEQUENCE_DELETED",
    entityType: "SEQUENCE",
    entityId: existing.id,
    detail: `Eliminó la secuencia ${existing.ncfType} (rango ${existing.rangeStart}–${existing.rangeEnd}).`,
  });

  return NextResponse.json({ deleted: true });
}
