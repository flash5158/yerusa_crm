import { NextRequest, NextResponse } from "next/server";
import { prisma, runSerializableTransaction } from "@/lib/db";
import { requireApiAuth } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { USER_ROLES } from "@/lib/constants";

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  const { error } = await requireApiAuth("ADMIN");
  if (error) return error;

  const target = await prisma.user.findUnique({
    where: { id: params.id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      sellerCode: true,
      active: true,
      createdAt: true,
      updatedAt: true,
      _count: {
        select: { clients: true, quotes: true, invoices: true },
      },
    },
  });

  if (!target) {
    return NextResponse.json(
      { error: "Usuario no encontrado." },
      { status: 404 }
    );
  }

  return NextResponse.json({ user: target });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const { user: admin, error } = await requireApiAuth("ADMIN");
  if (error || !admin) return error!;

  const existing = await prisma.user.findUnique({
    where: { id: params.id },
  });
  if (!existing) {
    return NextResponse.json(
      { error: "Usuario no encontrado." },
      { status: 404 }
    );
  }

  try {
    const body = await request.json();

    const name =
      typeof body.name === "string" ? body.name.trim() : existing.name;
    if (!name || name.length < 2) {
      return NextResponse.json(
        { error: "El nombre del usuario no puede quedar vacío." },
        { status: 400 }
      );
    }

    const email =
      typeof body.email === "string"
        ? body.email.trim().toLowerCase()
        : existing.email;
    if (!email || !email.includes("@")) {
      return NextResponse.json(
        { error: "El correo electrónico no es válido." },
        { status: 400 }
      );
    }

    if (email !== existing.email) {
      const duplicate = await prisma.user.findUnique({ where: { email } });
      if (duplicate) {
        return NextResponse.json(
          { error: "Otro usuario ya utiliza ese correo electrónico." },
          { status: 409 }
        );
      }
    }

    const role =
      typeof body.role === "string"
        ? body.role.trim().toUpperCase()
        : existing.role;
    if (!(USER_ROLES as readonly string[]).includes(role)) {
      return NextResponse.json(
        { error: "El rol indicado no es válido." },
        { status: 400 }
      );
    }

    const active =
      typeof body.active === "boolean" ? body.active : existing.active;
    const sellerCode =
      body.sellerCode !== undefined
        ? typeof body.sellerCode === "string" && body.sellerCode.trim()
          ? body.sellerCode.trim().toUpperCase().slice(0, 20)
          : null
        : existing.sellerCode;

    if (existing.id === admin.id && !active) {
      return NextResponse.json(
        { error: "No puedes desactivar tu propia cuenta mientras estás en sesión." },
        { status: 400 }
      );
    }

    if (existing.id === admin.id && role !== "ADMIN") {
      return NextResponse.json(
        { error: "No puedes quitarte el rol Administrador a ti mismo." },
        { status: 400 }
      );
    }

    // N-22: el servidor rechaza duplicados de sellerCode con 409; la
    // unicidad real en base de datos (índice único en User.sellerCode)
    // cierra la ventana de carrera (P2002 → 409 en el catch).
    if (sellerCode) {
      const dupCode = await prisma.user.findFirst({
        where: { sellerCode, id: { not: existing.id } },
        select: { id: true, name: true },
      });
      if (dupCode) {
        return NextResponse.json(
          {
            error: `El código de vendedor "${sellerCode}" ya lo usa ${dupCode.name}.`,
          },
          { status: 409 }
        );
      }
    }

    const shouldRevokeSessions = role !== existing.role || !active;

    // N-22: la degradación del último admin se ejecuta dentro de la misma
    // transacción serializable que re-comprueba el conteo, para que el
    // conteo y la escritura sean atómicos ante concurrencia.
    const updated = await runSerializableTransaction(async (tx) => {
      if (
        existing.role === "ADMIN" &&
        existing.active &&
        (role !== "ADMIN" || !active)
      ) {
        const otherActiveAdmins = await tx.user.count({
          where: {
            role: "ADMIN",
            active: true,
            id: { not: existing.id },
          },
        });
        if (otherActiveAdmins === 0) {
          throw new Error("LAST_ADMIN");
        }
      }
      return tx.user.update({
        where: { id: existing.id },
        data: {
          name,
          email,
          role,
          sellerCode,
          active,
          ...(shouldRevokeSessions ? { tokenVersion: { increment: 1 } } : {}),
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          sellerCode: true,
          active: true,
          createdAt: true,
          updatedAt: true,
        },
      });
    });

    if (active !== existing.active) {
      await recordActivity({
        actorId: admin.id,
        action: "USER_STATUS_CHANGED",
        entityType: "USER",
        entityId: updated.id,
        detail: `${active ? "Reactivó" : "Desactivó"} la cuenta de ${updated.name} (${updated.email}).`,
      });
    } else {
      await recordActivity({
        actorId: admin.id,
        action: "USER_UPDATED",
        entityType: "USER",
        entityId: updated.id,
        detail: `Editó los datos de ${updated.name} (${updated.email} · rol ${updated.role}).`,
      });
    }

    return NextResponse.json({ user: updated });
  } catch (err) {
    // AUD-08: un JSON malformado es un 400 del cliente, no un 500.
    if (err instanceof SyntaxError) {
      return NextResponse.json(
        { error: "El cuerpo de la solicitud no es un JSON válido." },
        { status: 400 }
      );
    }
    if (err instanceof Error && err.message === "LAST_ADMIN") {
      return NextResponse.json(
        {
          error:
            "Debe quedar al menos un administrador activo en el sistema.",
        },
        { status: 400 }
      );
    }
    // N-22: la unicidad real en base de datos cierra la ventana de
    // carrera; si dos peticiones concurrentes pasan la comprobación
    // previa, Prisma devuelve P2002 y se responde 409, no 500.
    if (
      err &&
      typeof err === "object" &&
      "code" in err &&
      (err as { code?: unknown }).code === "P2002"
    ) {
      return NextResponse.json(
        {
          error:
            "Ya existe un usuario con ese correo electrónico o código de vendedor.",
        },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: "No se pudo actualizar el usuario." },
      { status: 500 }
    );
  }
}
