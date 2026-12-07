import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { activityOwnerScope, requireApiAuth } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const { user, error } = await requireApiAuth();
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const actorParam = (searchParams.get("actorId") ?? "").trim();
  const entityTypeParam = (searchParams.get("entityType") ?? "").trim().toUpperCase();
  const actionParam = (searchParams.get("action") ?? "").trim().toUpperCase();
  const q = (searchParams.get("q") ?? "").trim();
  const limitRaw = Number.parseInt(searchParams.get("limit") ?? "120", 10);
  const limit = Number.isNaN(limitRaw)
    ? 120
    : Math.min(Math.max(limitRaw, 10), 300);

  const where: Prisma.ActivityLogWhereInput = {
    ...activityOwnerScope(user),
  };

  if (user.role === "ADMIN" && actorParam) {
    where.actorId = actorParam;
  }

  // Los filtros por parámetro van dentro de AND para que nunca puedan
  // sobrescribir la exclusión fiscal del alcance del vendedor.
  const and: Prisma.ActivityLogWhereInput[] = [];
  if (entityTypeParam) {
    and.push({ entityType: entityTypeParam });
  }
  if (actionParam) {
    and.push({ action: actionParam });
  }
  if (q) {
    and.push({
      OR: [
        { detail: { contains: q, mode: "insensitive" } },
        { action: { contains: q, mode: "insensitive" } },
        { entityType: { contains: q, mode: "insensitive" } },
        { actor: { name: { contains: q, mode: "insensitive" } } },
        { client: { name: { contains: q, mode: "insensitive" } } },
      ],
    });
  }
  if (and.length > 0) {
    where.AND = and;
  }

  const logs = await prisma.activityLog.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: limit,
    include: {
      actor: { select: { id: true, name: true, email: true, role: true } },
      client: { select: { id: true, name: true } },
    },
  });

  return NextResponse.json({ activities: logs });
}
