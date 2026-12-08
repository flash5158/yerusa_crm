import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import type { SessionUser } from "./auth";
import { SESSION_COOKIE_NAME, verifySessionToken } from "./session";
import { listOnlineUserIds } from "./chat-presence";

export type ChatMessageType = "TEXTO" | "FOTO" | "COTIZACION";

export interface ChatQuoteCard {
  id: string;
  quoteNumber: string;
  orderNumber: string | null;
  clientId: string;
  clientName: string;
  status: string;
  currency: string;
  total: number;
}

export interface ChatThreadReadItem {
  userId: string;
  lastReadAt: string;
}

export interface ChatThreadSummary {
  id: string;
  type: "DIRECTO" | "GRUPAL";
  title: string;
  subtitle: string;
  participantId: string | null;
  participantName: string;
  participantActive: boolean;
  participantOnline: boolean;
  onlineCount: number;
  unreadCount: number;
  lastMessage: {
    id: string;
    messageType: ChatMessageType;
    body: string;
    quoteNumber: string | null;
    senderId: string;
    senderName: string;
    createdAt: string;
  } | null;
  updatedAt: string;
}

export interface ChatMessageItem {
  id: string;
  threadId: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  messageType: ChatMessageType;
  body: string;
  imageData: string | null;
  imageName: string | null;
  imageSize: number | null;
  quoteId: string | null;
  quote: ChatQuoteCard | null;
  createdAt: string;
}

export function normalizeChatMessageType(raw: string | null | undefined): ChatMessageType {
  if (raw === "FOTO" || raw === "COTIZACION") return raw;
  return "TEXTO";
}

// N-13: límite de envío de mensajes de chat por usuario (ventana deslizante
// en memoria: 20 mensajes por minuto). El despliegue real es una sola
// instancia persistente (Railway), así que el contador en memoria cubre el
// caso real; si algún día hay varias instancias, habría que moverlo a la
// base de datos o a un almacén compartido.
const CHAT_RATE_LIMIT_WINDOW_MS = 60_000;
const CHAT_RATE_LIMIT_MAX = 20;
const chatMessageTimestamps = new Map<string, number[]>();

export function checkChatMessageRateLimit(userId: string):
  | { allowed: true; retryAfterSeconds?: never }
  | { allowed: false; retryAfterSeconds: number } {
  const now = Date.now();
  const recent = (chatMessageTimestamps.get(userId) ?? []).filter(
    (t) => now - t < CHAT_RATE_LIMIT_WINDOW_MS
  );
  if (recent.length >= CHAT_RATE_LIMIT_MAX) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((recent[0] + CHAT_RATE_LIMIT_WINDOW_MS - now) / 1000)
    );
    chatMessageTimestamps.set(userId, recent);
    return { allowed: false, retryAfterSeconds };
  }
  recent.push(now);
  chatMessageTimestamps.set(userId, recent);
  return { allowed: true };
}

export interface RawChatMessageRow {
  id: string;
  threadId: string;
  senderId: string;
  messageType: string;
  body: string;
  imageData: string | null;
  imageName: string | null;
  imageSize: number | null;
  quoteId: string | null;
  createdAt: Date;
  sender: { id: string; name: string; role: string };
  quote: {
    id: string;
    quoteNumber: string;
    orderNumber: string | null;
    clientId: string;
    status: string;
    currency: string;
    total: number;
    client: { name: string };
  } | null;
}

export function formatChatMessageItem(m: RawChatMessageRow): ChatMessageItem {
  return {
    id: m.id,
    threadId: m.threadId,
    senderId: m.senderId,
    senderName: m.sender.name,
    senderRole: m.sender.role,
    messageType: normalizeChatMessageType(m.messageType),
    body: m.body,
    imageData: m.imageData,
    imageName: m.imageName,
    imageSize: m.imageSize,
    quoteId: m.quoteId,
    quote: m.quote
      ? {
          id: m.quote.id,
          quoteNumber: m.quote.quoteNumber,
          orderNumber: m.quote.orderNumber,
          clientId: m.quote.clientId,
          clientName: m.quote.client.name,
          status: m.quote.status,
          currency: m.quote.currency,
          total: m.quote.total,
        }
      : null,
    createdAt: m.createdAt.toISOString(),
  };
}

/**
 * Autenticación estricta para rutas de Mensajes:
 * - Sin sesión válida -> 401
 * - Usuario desactivado (active = false) -> 403 (no puede leer ni enviar)
 */
export async function requireChatApiAuth(): Promise<
  | { user: SessionUser; error: null }
  | { user: null; error: NextResponse }
> {
  const token = cookies().get(SESSION_COOKIE_NAME)?.value;
  const payload = await verifySessionToken(token);
  if (!payload) {
    return {
      user: null,
      error: NextResponse.json({ error: "No autorizado" }, { status: 401 }),
    };
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: payload.userId },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      active: true,
      tokenVersion: true,
    },
  });

  if (!dbUser || payload.ver !== dbUser.tokenVersion) {
    return {
      user: null,
      error: NextResponse.json({ error: "No autorizado" }, { status: 401 }),
    };
  }

  if (!dbUser.active) {
    return {
      user: null,
      error: NextResponse.json(
        {
          error:
            "Tu cuenta está desactivada y no tiene permiso para leer o enviar mensajes.",
        },
        { status: 403 }
      ),
    };
  }

  return {
    user: {
      id: dbUser.id,
      email: dbUser.email,
      name: dbUser.name,
      role: dbUser.role === "ADMIN" ? "ADMIN" : "VENDEDOR",
    },
    error: null,
  };
}

export async function ensureDirectThreadForSeller(sellerId: string) {
  const primaryAdmin = await prisma.user.findFirst({
    where: { role: "ADMIN", active: true },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  if (!primaryAdmin) return null;

  const existing = await prisma.chatThread.findFirst({
    where: {
      type: "DIRECTO",
      adminId: primaryAdmin.id,
      sellerId,
    },
  });
  if (existing) return existing;

  try {
    return await prisma.chatThread.create({
      data: {
        type: "DIRECTO",
        adminId: primaryAdmin.id,
        sellerId,
      },
    });
  } catch {
    return prisma.chatThread.findFirst({
      where: {
        type: "DIRECTO",
        adminId: primaryAdmin.id,
        sellerId,
      },
    });
  }
}

export async function ensureChatThreads() {
  let groupThread = await prisma.chatThread.findFirst({
    where: { type: "GRUPAL" },
  });

  if (!groupThread) {
    // N-08: dos peticiones concurrentes llegaban aquí a la vez y creaban dos
    // hilos GRUPAL (el @@unique([adminId, sellerId]) no protege el grupal:
    // ambos campos son NULL). Como el DIRECTO, reintentar leyendo de nuevo.
    try {
      groupThread = await prisma.chatThread.create({
        data: {
          type: "GRUPAL",
          title: "Equipo (grupal)",
        },
      });
    } catch {
      // Creado concurrentemente por otra petición; no se crea en seed.
      groupThread = await prisma.chatThread.findFirst({
        where: { type: "GRUPAL" },
      });
    }
  }

  const primaryAdmin = await prisma.user.findFirst({
    where: { role: "ADMIN", active: true },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });

  if (primaryAdmin) {
    const activeSellers = await prisma.user.findMany({
      where: { role: "VENDEDOR", active: true },
      select: { id: true },
    });

    const existingDirectThreads = await prisma.chatThread.findMany({
      where: {
        type: "DIRECTO",
        adminId: primaryAdmin.id,
      },
      select: { sellerId: true },
    });

    const existingSellerIds = new Set(
      existingDirectThreads
        .map((t) => t.sellerId)
        .filter((id): id is string => Boolean(id))
    );

    const missingSellers = activeSellers.filter(
      (seller) => !existingSellerIds.has(seller.id)
    );

    if (missingSellers.length > 0) {
      await prisma.chatThread.createMany({
        data: missingSellers.map((seller) => ({
          type: "DIRECTO",
          adminId: primaryAdmin.id,
          sellerId: seller.id,
        })),
        skipDuplicates: true,
      });
    }
  }
}

export async function findAuthorizedChatThread(
  threadId: string,
  user: SessionUser
) {
  const thread = await prisma.chatThread.findUnique({
    where: { id: threadId },
    include: {
      admin: { select: { id: true, name: true, active: true } },
      seller: { select: { id: true, name: true, active: true } },
    },
  });

  if (!thread) {
    return {
      thread: null,
      error: NextResponse.json(
        { error: "Hilo de mensajes no encontrado." },
        { status: 404 }
      ),
    };
  }

  if (thread.type === "DIRECTO" && user.role !== "ADMIN") {
    if (thread.sellerId !== user.id) {
      return {
        thread: null,
        error: NextResponse.json(
          { error: "No tienes autorización para acceder a esta conversación." },
          { status: 403 }
        ),
      };
    }
  }

  return { thread, error: null };
}

export async function listAuthorizedThreadsForUser(
  user: SessionUser
): Promise<{ threads: ChatThreadSummary[]; totalUnread: number }> {
  await ensureChatThreads();

  const where =
    user.role === "ADMIN"
      ? {}
      : {
          OR: [{ type: "GRUPAL" }, { type: "DIRECTO", sellerId: user.id }],
        };

  const threadsRaw = await prisma.chatThread.findMany({
    where,
    include: {
      admin: { select: { id: true, name: true, active: true } },
      seller: { select: { id: true, name: true, active: true } },
      messages: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          id: true,
          messageType: true,
          body: true,
          senderId: true,
          createdAt: true,
          sender: { select: { id: true, name: true } },
          quote: { select: { quoteNumber: true } },
        },
      },
      reads: {
        where: { userId: user.id },
        select: { lastReadAt: true },
      },
    },
  });

  const threadIds = threadsRaw.map((t) => t.id);
  const unreadMap = new Map<string, number>();
  if (threadIds.length > 0) {
    const unreadRows = await prisma.$queryRaw<
      Array<{ threadId: string; unreadCount: bigint | number }>
    >`
      SELECT m."threadId" AS "threadId", COUNT(*)::int AS "unreadCount"
      FROM "ChatMessage" m
      LEFT JOIN "ChatThreadRead" r
        ON r."threadId" = m."threadId" AND r."userId" = ${user.id}
      WHERE m."threadId" IN (${Prisma.join(threadIds)})
        AND m."senderId" <> ${user.id}
        AND (r."lastReadAt" IS NULL OR m."createdAt" > r."lastReadAt")
      GROUP BY m."threadId"
    `;
    for (const row of unreadRows) {
      unreadMap.set(row.threadId, Number(row.unreadCount));
    }
  }

  const onlineUserIds = listOnlineUserIds();
  const onlineUserSet = new Set(onlineUserIds);

  const summaries: ChatThreadSummary[] = threadsRaw.map((t) => {
    const unreadCount = unreadMap.get(t.id) ?? 0;

    const isGroup = t.type === "GRUPAL";
    const lastMsg = t.messages[0] ?? null;

    let title = "Equipo (grupal)";
    let subtitle = "Canal grupal del equipo activo";
    let participantId: string | null = null;
    let participantName = "Equipo";
    let participantActive = true;
    let participantOnline = onlineUserSet.size > 0;
    let onlineCount = onlineUserSet.size;

    if (!isGroup) {
      if (user.role === "ADMIN") {
        participantId = t.sellerId ?? t.seller?.id ?? null;
        participantName = t.seller?.name ?? "Vendedor";
        participantActive = t.seller?.active ?? false;
        title = participantName;
        subtitle = participantActive
          ? "Conversación directa · Vendedor"
          : "Conversación directa · Usuario inactivo";
      } else {
        participantId = t.adminId ?? t.admin?.id ?? null;
        participantName = t.admin?.name ?? "Carlos Lahoz (Dirección)";
        participantActive = t.admin?.active ?? true;
        title = participantName;
        subtitle = "Conversación directa · Dirección";
      }
      participantOnline = Boolean(
        participantId && participantActive && onlineUserSet.has(participantId)
      );
      onlineCount = participantOnline ? 1 : 0;
    }

    return {
      id: t.id,
      type: isGroup ? "GRUPAL" : "DIRECTO",
      title,
      subtitle,
      participantId,
      participantName,
      participantActive,
      participantOnline,
      onlineCount,
      unreadCount,
      lastMessage: lastMsg
        ? {
            id: lastMsg.id,
            messageType: normalizeChatMessageType(lastMsg.messageType),
            body: lastMsg.body,
            quoteNumber: lastMsg.quote?.quoteNumber ?? null,
            senderId: lastMsg.senderId,
            senderName: lastMsg.sender.name,
            createdAt: lastMsg.createdAt.toISOString(),
          }
        : null,
      updatedAt: (lastMsg?.createdAt ?? t.updatedAt).toISOString(),
    };
  });

  summaries.sort((a, b) => {
    if (a.type === "GRUPAL" && b.type !== "GRUPAL") return -1;
    if (a.type !== "GRUPAL" && b.type === "GRUPAL") return 1;
    return (
      new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime() ||
      a.title.localeCompare(b.title)
    );
  });

  const totalUnread = summaries.reduce((sum, th) => sum + th.unreadCount, 0);

  return { threads: summaries, totalUnread };
}
