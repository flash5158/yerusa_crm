import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { clientOwnerScope, requireApiAuth } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { emitPipelineEvent } from "@/lib/pipeline-events";
import {
  PIPELINE_STAGES,
  STAGE_SHORT_LABELS,
  type PipelineStage,
  parsePagination,
  round2,
  validateRncOrCedula,
} from "@/lib/constants";

function cleanOptString(val: unknown): string | null {
  if (typeof val !== "string") return null;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export async function GET(request: NextRequest) {
  const { user, error } = await requireApiAuth();
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") ?? "").trim();
  const stageParam = (searchParams.get("stage") ?? "").trim();
  const vendorParam = (searchParams.get("vendorId") ?? "").trim();
  const { page, limit, skip } = parsePagination(searchParams);

  const scope = clientOwnerScope(user);
  const where: Prisma.ClientWhereInput = { ...scope };

  if (stageParam && (PIPELINE_STAGES as readonly string[]).includes(stageParam)) {
    where.stage = stageParam;
  }

  // Solo ADMIN puede filtrar por vendedor específico; VENDEDOR siempre queda restringido a su ID
  if (user.role === "ADMIN" && vendorParam) {
    where.assignedToId = vendorParam;
  }

  if (q) {
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { contactName: { contains: q, mode: "insensitive" } },
      { rncOrCedula: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
      { phone: { contains: q, mode: "insensitive" } },
      { requestSummary: { contains: q, mode: "insensitive" } },
      { source: { contains: q, mode: "insensitive" } },
    ];
  }

  const [total, clients] = await Promise.all([
    prisma.client.count({ where }),
    prisma.client.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      take: limit,
      skip,
      include: {
        assignedTo: { select: { id: true, name: true, email: true } },
        followUps: {
          where: { done: false },
          orderBy: { dueDate: "asc" },
          take: 1,
          select: { id: true, dueDate: true, note: true },
        },
        stageHistory: {
          orderBy: { createdAt: "desc" },
          take: 1,
          include: {
            changedBy: { select: { id: true, name: true } },
          },
        },
        _count: {
          select: {
            quotes: true,
            followUps: true,
            documents: true,
          },
        },
      },
    }),
  ]);

  return NextResponse.json({ clients, total, page, limit });
}

export async function POST(request: NextRequest) {
  const { user, error } = await requireApiAuth();
  if (error) return error;

  try {
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) {
      return NextResponse.json(
        { error: "El nombre del cliente o empresa es obligatorio." },
        { status: 400 }
      );
    }

    const clientType =
      body.clientType === "EMPRESA" ? "EMPRESA" : "PERSONA";

    const rawStage =
      typeof body.stage === "string" ? body.stage.trim() : "SOSPECHOSO";
    if (!(PIPELINE_STAGES as readonly string[]).includes(rawStage)) {
      return NextResponse.json(
        { error: "La etapa del túnel indicada no es válida." },
        { status: 400 }
      );
    }
    const stage = rawStage as PipelineStage;

    const lossReason = cleanOptString(body.lossReason);
    if (stage === "PERDIDO" && (!lossReason || lossReason.length < 3)) {
      return NextResponse.json(
        {
          error:
            "Debe indicar el motivo de descarte al registrar un cliente en etapa Descartado.",
        },
        { status: 400 }
      );
    }

    const estimatedRaw = Number(body.estimatedValue ?? 0);
    if (Number.isNaN(estimatedRaw) || estimatedRaw < 0) {
      return NextResponse.json(
        { error: "El valor estimado en DOP debe ser un número mayor o igual a cero." },
        { status: 400 }
      );
    }
    const estimatedValue = round2(estimatedRaw);

    let assignedToId = user.id;
    if (
      user.role === "ADMIN" &&
      typeof body.assignedToId === "string" &&
      body.assignedToId.trim()
    ) {
      const targetUser = await prisma.user.findUnique({
        where: { id: body.assignedToId.trim() },
        select: { id: true, active: true },
      });
      if (!targetUser || !targetUser.active) {
        return NextResponse.json(
          { error: "El vendedor asignado no existe o está inactivo." },
          { status: 400 }
        );
      }
      assignedToId = targetUser.id;
    }

    const rawRnc = cleanOptString(body.rncOrCedula);
    const rncCheck = rawRnc ? validateRncOrCedula(rawRnc) : null;

    const created = await prisma.$transaction(async (tx) => {
      const client = await tx.client.create({
        data: {
          name,
          contactName: cleanOptString(body.contactName),
          rncOrCedula: rawRnc ? rawRnc.replace(/[^0-9]/g, "") || rawRnc : null,
          clientType,
          phone: cleanOptString(body.phone),
          email: cleanOptString(body.email),
          address: cleanOptString(body.address),
          source: cleanOptString(body.source),
          stage,
          lossReason: stage === "PERDIDO" ? lossReason : null,
          estimatedValue,
          requestSummary: cleanOptString(body.requestSummary),
          notes: cleanOptString(body.notes),
          assignedToId,
        },
        include: {
          assignedTo: { select: { id: true, name: true, email: true } },
        },
      });

      await tx.stageHistory.create({
        data: {
          clientId: client.id,
          fromStage: null,
          toStage: stage,
          reason:
            stage === "PERDIDO"
              ? lossReason
              : "Registro inicial en el CRM",
          changedById: user.id,
        },
      });

      await recordActivity({
        actorId: user.id,
        action: "CLIENT_CREATED",
        entityType: "CLIENT",
        entityId: client.id,
        clientId: client.id,
        detail: `Registró al cliente "${client.name}" en etapa ${STAGE_SHORT_LABELS[stage]}.`,
        tx,
      });

      return client;
    });

    emitPipelineEvent({
      type: "client_created",
      clientId: created.id,
      assignedToId: created.assignedToId,
      toStage: created.stage,
      actorId: user.id,
      actorName: user.name,
    });

    return NextResponse.json(
      {
        client: created,
        rncWarning: rncCheck?.warning ?? null,
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "No se pudo registrar el cliente." },
      { status: 500 }
    );
  }
}
