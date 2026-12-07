import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { hashPassword, requireApiAuth } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { USER_ROLES } from "@/lib/constants";
import { ensureChatThreads, ensureDirectThreadForSeller } from "@/lib/chat";

export async function GET() {
  const { error } = await requireApiAuth("ADMIN");
  if (error) return error;

  const users = await prisma.user.findMany({
    orderBy: [{ active: "desc" }, { name: "asc" }],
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
        select: {
          clients: true,
          quotes: true,
          invoices: true,
          activityLogs: true,
        },
      },
      activityLogs: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { createdAt: true },
      },
    },
  });

  const enriched = users.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    sellerCode: u.sellerCode,
    active: u.active,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
    counts: u._count,
    lastActivityAt: u.activityLogs[0]?.createdAt ?? null,
  }));

  return NextResponse.json({ users: enriched });
}

export async function POST(request: NextRequest) {
  const { user: admin, error } = await requireApiAuth("ADMIN");
  if (error || !admin) return error!;

  try {
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const roleRaw =
      typeof body.role === "string" ? body.role.trim().toUpperCase() : "VENDEDOR";
    const sellerCode =
      typeof body.sellerCode === "string" && body.sellerCode.trim()
        ? body.sellerCode.trim().toUpperCase().slice(0, 20)
        : null;

    if (!name || name.length < 2) {
      return NextResponse.json(
        { error: "El nombre completo del usuario es obligatorio." },
        { status: 400 }
      );
    }

    if (!email || !email.includes("@")) {
      return NextResponse.json(
        { error: "Debe indicar un correo electrónico válido." },
        { status: 400 }
      );
    }

    if (password.length < 10) {
      return NextResponse.json(
        { error: "La contraseña debe tener al menos 10 caracteres." },
        { status: 400 }
      );
    }

    if (!(USER_ROLES as readonly string[]).includes(roleRaw)) {
      return NextResponse.json(
        { error: "El rol indicado debe ser ADMIN o VENDEDOR." },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json(
        { error: "Ya existe una cuenta registrada con ese correo electrónico." },
        { status: 409 }
      );
    }

    // N-22: el servidor rechaza duplicados de sellerCode con 409; la
    // unicidad real en base de datos (índice único en User.sellerCode)
    // cierra la ventana de carrera (P2002 → 409 en el catch).
    if (sellerCode) {
      const dupCode = await prisma.user.findFirst({
        where: { sellerCode },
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

    const passwordHash = await hashPassword(password);

    const created = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash,
        role: roleRaw,
        sellerCode,
        active: true,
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

    if (created.role === "VENDEDOR") {
      await ensureDirectThreadForSeller(created.id);
    } else {
      await ensureChatThreads();
    }

    await recordActivity({
      actorId: admin.id,
      action: "USER_CREATED",
      entityType: "USER",
      entityId: created.id,
      detail: `Creó la cuenta de ${created.name} (${created.email}) con rol ${created.role}.`,
    });

    return NextResponse.json({ user: created }, { status: 201 });
  } catch (err) {
    // AUD-08: un JSON malformado es un 400 del cliente, no un 500.
    if (err instanceof SyntaxError) {
      return NextResponse.json(
        { error: "El cuerpo de la solicitud no es un JSON válido." },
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
      { error: "No se pudo crear el usuario." },
      { status: 500 }
    );
  }
}
