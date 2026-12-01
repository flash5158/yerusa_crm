import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "./db";
import type { SessionUser } from "./auth";
import { SESSION_COOKIE_NAME, verifySessionToken } from "./session";

export type ChatMessageType = "TEXTO" | "FOTO" | "COTIZACION";

export const MAX_CHAT_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_CHAT_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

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

export interface ChatThreadSummary {
  id: string;
  type: "DIRECTO" | "GRUPAL";
  title: string;
  subtitle: string;
  participantName: string;
  participantActive: boolean;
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

function hasValidImageMagicBytes(buf: Buffer, mime: string): boolean {
  if (buf.length < 12) return false;
  if (mime === "image/jpeg") {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mime === "image/png") {
    return (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47
    );
  }
  if (mime === "image/gif") {
    const header = buf.subarray(0, 6).toString("ascii");
    return header === "GIF87a" || header === "GIF89a";
  }
  if (mime === "image/webp") {
    return (
      buf.subarray(0, 4).toString("ascii") === "RIFF" &&
      buf.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  return false;
}

export function validateAndEncodeChatPhoto(
  buf: Buffer,
  rawMime: string,
  rawName?: string | null
):
  | {
      ok: true;
      imageData: string;
      imageName: string;
      imageSize: number;
    }
  | { ok: false; error: string } {
  const mime = rawMime === "image/jpg" ? "image/jpeg" : rawMime.toLowerCase();
  if (!ALLOWED_CHAT_IMAGE_MIMES.has(mime)) {
    return {
      ok: false,
      error: "Formato de imagen no válido. Usa JPG, PNG, WebP o GIF.",
    };
  }
  if (buf.length === 0) {
    return { ok: false, error: "La imagen está vacía." };
  }
  if (buf.length > MAX_CHAT_PHOTO_BYTES) {
    return {
      ok: false,
      error: "La foto supera el límite máximo de 5 MB.",
    };
  }
  if (!hasValidImageMagicBytes(buf, mime)) {
    return {
      ok: false,
      error: "El archivo no corresponde a una imagen válida.",
    };
  }
  const safeName = (rawName ?? "foto.jpg")
    .trim()
    .replace(/[^\w.\- ()áéíóúÁÉÍÓÚñÑ]/g, "_")
    .slice(0, 120) || "foto.jpg";

  return {
    ok: true,
    imageData: `data:${mime};base64,${buf.toString("base64")}`,
    imageName: safeName,
    imageSize: buf.length,
  };
}

export function validateChatPhotoDataUrl(
  dataUrl: string,
  rawName?: string | null
) {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(
    dataUrl.trim()
  );
  if (!match) {
    return {
      ok: false as const,
      error: "La imagen adjunta no tiene un formato válido.",
    };
  }
  const mime = match[1].toLowerCase();
  const base64Clean = match[2].replace(/\s+/g, "");
  const approxBytes = Math.floor((base64Clean.length * 3) / 4);
  if (approxBytes > MAX_CHAT_PHOTO_BYTES + 16) {
    return {
      ok: false as const,
      error: "La foto supera el límite máximo de 5 MB.",
    };
  }
  const buf = Buffer.from(base64Clean, "base64");
  return validateAndEncodeChatPhoto(buf, mime, rawName);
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
    select: { id: true, email: true, name: true, role: true, active: true },
  });

  if (!dbUser) {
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
    groupThread = await prisma.chatThread.create({
      data: {
        type: "GRUPAL",
        title: "Equipo (grupal)",
      },
    });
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

    for (const seller of activeSellers) {
      const existing = await prisma.chatThread.findFirst({
        where: {
          type: "DIRECTO",
          adminId: primaryAdmin.id,
          sellerId: seller.id,
        },
        select: { id: true },
      });
      if (!existing) {
        try {
          await prisma.chatThread.create({
            data: {
              type: "DIRECTO",
              adminId: primaryAdmin.id,
              sellerId: seller.id,
            },
          });
        } catch {
          // Creado concurrentemente por otra petición
        }
      }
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

  const summaries: ChatThreadSummary[] = await Promise.all(
    threadsRaw.map(async (t) => {
      const lastReadAt = t.reads[0]?.lastReadAt ?? null;
      const unreadCount = await prisma.chatMessage.count({
        where: {
          threadId: t.id,
          senderId: { not: user.id },
          ...(lastReadAt ? { createdAt: { gt: lastReadAt } } : {}),
        },
      });

      const isGroup = t.type === "GRUPAL";
      const lastMsg = t.messages[0] ?? null;

      let title = "Equipo (grupal)";
      let subtitle = "Canal grupal del equipo activo";
      let participantName = "Equipo";
      let participantActive = true;

      if (!isGroup) {
        if (user.role === "ADMIN") {
          participantName = t.seller?.name ?? "Vendedor";
          participantActive = t.seller?.active ?? false;
          title = participantName;
          subtitle = participantActive
            ? "Conversación directa · Vendedor"
            : "Conversación directa · Usuario inactivo";
        } else {
          participantName = t.admin?.name ?? "Carlos La Hoz (Dirección)";
          participantActive = t.admin?.active ?? true;
          title = participantName;
          subtitle = "Conversación directa · Dirección";
        }
      }

      return {
        id: t.id,
        type: isGroup ? "GRUPAL" : "DIRECTO",
        title,
        subtitle,
        participantName,
        participantActive,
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
    })
  );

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
