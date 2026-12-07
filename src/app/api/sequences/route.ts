import { NextRequest, NextResponse } from "next/server";
import { prisma, runSerializableTransaction } from "@/lib/db";
import { requireApiAuth, sequenceUsageCountSelect } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { formatNcf } from "@/lib/constants";
import {
  computeSequenceHealth,
  getNcfTypeInfo,
  isNeverExpiringNcfType,
  isValidNcfTypeForSeries,
} from "@/lib/invoices";

export async function GET() {
  const { user, error } = await requireApiAuth("ADMIN");
  if (error || !user) return error!;

  const sequences = await prisma.ncfSequence.findMany({
    orderBy: [{ series: "asc" }, { ncfType: "asc" }, { createdAt: "desc" }],
    include: {
      _count: {
        select: sequenceUsageCountSelect(user),
      },
    },
  });

  const now = new Date();
  const enriched = sequences.map((seq) => {
    const health = computeSequenceHealth(seq, now);
    return {
      ...seq,
      neverExpires: isNeverExpiringNcfType(seq.ncfType),
      nextNcfPreview:
        seq.nextNumber <= seq.rangeEnd
          ? formatNcf(seq.ncfType, seq.nextNumber)
          : null,
      health,
    };
  });

  return NextResponse.json({ sequences: enriched });
}

export async function POST(request: NextRequest) {
  const { user, error } = await requireApiAuth("ADMIN");
  if (error || !user) return error!;

  try {
    const body = await request.json();
    const seriesRaw =
      typeof body.series === "string" ? body.series.trim().toUpperCase() : "";
    const ncfType =
      typeof body.ncfType === "string" ? body.ncfType.trim().toUpperCase() : "";

    const series: "B" | "E" =
      seriesRaw === "E" || ncfType.startsWith("E") ? "E" : "B";

    if (!ncfType || !isValidNcfTypeForSeries(series, ncfType)) {
      return NextResponse.json(
        {
          error:
            "El tipo NCF/e-NCF no es válido para la serie indicada. Recuerde: solo existen los 10 tipos E (E31–E34, E41, E43–E47); jamás E42 ni E35–E40.",
        },
        { status: 400 }
      );
    }

    const typeInfo = getNcfTypeInfo(ncfType);
    const description =
      typeof body.description === "string" && body.description.trim()
        ? body.description.trim()
        : `${typeInfo?.name ?? ncfType} (borrador)`;

    const rangeStart = Number.parseInt(String(body.rangeStart), 10);
    const rangeEnd = Number.parseInt(String(body.rangeEnd), 10);
    const nextNumber =
      body.nextNumber !== undefined && body.nextNumber !== ""
        ? Number.parseInt(String(body.nextNumber), 10)
        : rangeStart;

    if (
      Number.isNaN(rangeStart) ||
      Number.isNaN(rangeEnd) ||
      rangeStart < 1 ||
      rangeEnd < rangeStart
    ) {
      return NextResponse.json(
        {
          error:
            "El rango desde–hasta debe ser numérico, positivo y con límite final mayor o igual al inicial.",
        },
        { status: 400 }
      );
    }

    if (
      Number.isNaN(nextNumber) ||
      nextNumber < rangeStart ||
      nextNumber > rangeEnd
    ) {
      return NextResponse.json(
        {
          error:
            "El siguiente número debe estar dentro del rango autorizado (desde–hasta).",
        },
        { status: 400 }
      );
    }

    // AUD-05: tope de dígitos DGII. Serie B: 8 dígitos (máx. 99.999.999).
    // Serie E: 10 dígitos según DGII, pero los campos son Int (Int32) en
    // Prisma/PostgreSQL (máx. 2.147.483.647); un rango E mayor exige migrar
    // a BigInt. El tope también hace válida la comparación lexicográfica
    // de NCF (formatNcf rellena a 8/10 dígitos).
    const maxRangeEnd = series === "B" ? 99_999_999 : 2_147_483_647;
    if (rangeEnd > maxRangeEnd) {
      return NextResponse.json(
        {
          error:
            series === "B"
              ? "La serie B admite como máximo 8 dígitos (hasta 99.999.999) según la DGII."
              : "La serie E admite como máximo 2.147.483.647 en este sistema (límite Int32 de la base de datos); un rango mayor requiere migrar los campos a BigInt.",
        },
        { status: 400 }
      );
    }

    const neverExpires = isNeverExpiringNcfType(ncfType);
    let expiresAt: Date | null = null;
    if (!neverExpires) {
      if (typeof body.expiresAt === "string" && body.expiresAt.trim()) {
        expiresAt = new Date(body.expiresAt.trim());
        if (Number.isNaN(expiresAt.getTime())) {
          return NextResponse.json(
            { error: "La fecha de vencimiento de la secuencia no es válida." },
            { status: 400 }
          );
        }
      } else {
        return NextResponse.json(
          {
            error: `El tipo ${ncfType} requiere fecha de vencimiento (solo B02/E32, B04/E34 y B12 no vencen).`,
          },
          { status: 400 }
        );
      }
    }

    const active = body.active === false ? false : true;
    const isDemo = body.isDemo === false ? false : true;

    // AUD-05: el chequeo de solapamiento y la creación van en la misma
    // transacción serializable; dos POST concurrentes ya no pueden pasar
    // el chequeo a la vez y crear rangos solapados.
    const created = await runSerializableTransaction(async (tx) => {
      const overlappingSeq = await tx.ncfSequence.findFirst({
        where: {
          ncfType,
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

      const startNcf = formatNcf(ncfType, rangeStart);
      const endNcf = formatNcf(ncfType, rangeEnd);
      const [conflictingInvoice, conflictingCreditNote] = await Promise.all([
        tx.invoice.findFirst({
          where: {
            ncfType,
            ncf: { gte: startNcf, lte: endNcf },
          },
          select: { ncf: true },
        }),
        tx.creditNote.findFirst({
          where: {
            ncfType,
            ncf: { gte: startNcf, lte: endNcf },
          },
          select: { ncf: true },
        }),
      ]);
      const conflictingNcf =
        conflictingInvoice?.ncf ?? conflictingCreditNote?.ncf;
      if (conflictingNcf) {
        throw new Error(
          `OVERLAP:El rango se solapa con el comprobante ya emitido ${conflictingNcf}.`
        );
      }

      return tx.ncfSequence.create({
        data: {
          series,
          ncfType,
          description,
          rangeStart,
          rangeEnd,
          nextNumber,
          expiresAt,
          active,
          isDemo,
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
      action: "SEQUENCE_CREATED",
      entityType: "SEQUENCE",
      entityId: created.id,
      detail: `Registró secuencia ${created.ncfType} (rango ${created.rangeStart}–${created.rangeEnd}).`,
    });

    return NextResponse.json(
      {
        sequence: {
          ...created,
          neverExpires,
          nextNcfPreview:
            created.nextNumber <= created.rangeEnd
              ? formatNcf(created.ncfType, created.nextNumber)
              : null,
          health: computeSequenceHealth(created),
        },
      },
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
    const message = err instanceof Error ? err.message : "";
    if (message.startsWith("OVERLAP:")) {
      return NextResponse.json(
        { error: message.slice("OVERLAP:".length) },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "No se pudo crear la secuencia NCF." },
      { status: 500 }
    );
  }
}
