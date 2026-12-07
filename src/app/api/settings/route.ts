import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiAuth } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import {
  SETTING_KEYS,
  formatOrderNumber,
  getQuoteOrderSettings,
  normalizeOrderPrefix,
} from "@/lib/settings";

export async function GET() {
  const { error } = await requireApiAuth("ADMIN");
  if (error) return error;

  const quoteOrder = await getQuoteOrderSettings();
  return NextResponse.json({ quoteOrder });
}

export async function PATCH(request: NextRequest) {
  const { user: admin, error } = await requireApiAuth("ADMIN");
  if (error || !admin) return error!;

  try {
    const body = await request.json();

    const rawPrefix =
      typeof body.prefix === "string" ? body.prefix.trim().toUpperCase() : "";
    if (!rawPrefix || !/^[A-Z0-9-]{1,10}$/.test(rawPrefix)) {
      return NextResponse.json(
        {
          error:
            "El prefijo debe tener entre 1 y 10 caracteres alfanuméricos o guiones (ej.: SO).",
        },
        { status: 400 }
      );
    }
    const prefix = normalizeOrderPrefix(rawPrefix);

    const parsedNext = Number(body.nextNumber);
    if (
      !Number.isInteger(parsedNext) ||
      parsedNext < 1 ||
      parsedNext > 99999999
    ) {
      return NextResponse.json(
        {
          error:
            "El próximo número de orden debe ser un entero positivo (ej.: 8113).",
        },
        { status: 400 }
      );
    }

    await prisma.$transaction([
      prisma.setting.upsert({
        where: { key: SETTING_KEYS.QUOTE_ORDER_PREFIX },
        create: { key: SETTING_KEYS.QUOTE_ORDER_PREFIX, value: prefix },
        update: { value: prefix },
      }),
      prisma.setting.upsert({
        where: { key: SETTING_KEYS.QUOTE_ORDER_NEXT_NUMBER },
        create: {
          key: SETTING_KEYS.QUOTE_ORDER_NEXT_NUMBER,
          value: String(parsedNext),
        },
        update: { value: String(parsedNext) },
      }),
    ]);

    const preview = formatOrderNumber(prefix, parsedNext);

    await recordActivity({
      actorId: admin.id,
      action: "SETTINGS_UPDATED",
      entityType: "SETTING",
      detail: `Actualizó la numeración de cotizaciones (Orden #): próximo número ${preview}.`,
    });

    return NextResponse.json({
      quoteOrder: {
        prefix,
        nextNumber: parsedNext,
        preview,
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
    return NextResponse.json(
      { error: "No se pudo guardar la configuración de numeración." },
      { status: 500 }
    );
  }
}
