import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { findAuthorizedQuote } from "@/lib/access";
import { emitChatEvent } from "@/lib/chat-events";
import {
  checkChatMessageRateLimit,
  findAuthorizedChatThread,
  formatChatMessageItem,
  requireChatApiAuth,
  type ChatMessageItem,
  type ChatMessageType,
  type ChatThreadReadItem,
} from "@/lib/chat";

export const dynamic = "force-dynamic";

const MESSAGE_INCLUDE = {
  sender: { select: { id: true, name: true, role: true } },
  quote: {
    select: {
      id: true,
      quoteNumber: true,
      orderNumber: true,
      clientId: true,
      status: true,
      currency: true,
      total: true,
      client: { select: { name: true, assignedToId: true } },
    },
  },
} as const;

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const { user, error } = await requireChatApiAuth();
  if (error || !user) return error!;

  const { thread, error: threadErr } = await findAuthorizedChatThread(
    params.id,
    user
  );
  if (threadErr || !thread) return threadErr!;

  const { searchParams } = new URL(request.url);
  const markRead = searchParams.get("markRead") === "1";

  // Se traen los 250 mensajes MÁS RECIENTES y se invierte el orden para
  // mostrarlos cronológicamente; antes se traían los 250 más antiguos y
  // los nuevos desaparecían al recargar.
  const messagesRawDesc = await prisma.chatMessage.findMany({
    where: { threadId: thread.id },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 250,
    include: MESSAGE_INCLUDE,
  });
  const messagesRaw = messagesRawDesc.reverse();

  // Lecturas registradas en este hilo (sirven tanto para detectar cambio de
  // lastReadAt del usuario actual como para devolver readBy de los demás).
  const existingReads = await prisma.chatThreadRead.findMany({
    where: { threadId: thread.id },
    select: { userId: true, lastReadAt: true },
  });
  const prevOwnRead = existingReads.find((r) => r.userId === user.id) ?? null;

  if (markRead) {
    // N-07: lastReadAt es el último mensaje realmente leído (el más
    // reciente de los devueltos), no "ahora": un mensaje que llegue entre la
    // lectura y el upsert no debe quedar marcado como leído sin verse.
    const lastRead = messagesRaw.length > 0
      ? messagesRaw[messagesRaw.length - 1]
      : null;
    if (lastRead) {
      await prisma.chatThreadRead.upsert({
        where: {
          threadId_userId: { threadId: thread.id, userId: user.id },
        },
        create: {
          threadId: thread.id,
          userId: user.id,
          lastReadAt: lastRead.createdAt,
        },
        update: {
          lastReadAt: lastRead.createdAt,
        },
      });

      const prevReadMs = prevOwnRead?.lastReadAt.getTime() ?? null;
      const nextReadMs = lastRead.createdAt.getTime();
      if (prevReadMs === null || prevReadMs !== nextReadMs) {
        emitChatEvent({
          type: "thread_read",
          threadId: thread.id,
          threadType: thread.type === "GRUPAL" ? "GRUPAL" : "DIRECTO",
          adminId: thread.adminId,
          sellerId: thread.sellerId,
          userId: user.id,
          lastReadAt: lastRead.createdAt.toISOString(),
        });
      }
    }
  }

  const readBy: ChatThreadReadItem[] = existingReads
    .filter((r) => r.userId !== user.id)
    .map((r) => ({
      userId: r.userId,
      lastReadAt: r.lastReadAt.toISOString(),
    }));

  const messages: ChatMessageItem[] = messagesRaw.map((m) => {
    const formatted = formatChatMessageItem(m);
    // SEC-05: un vendedor no debe ver la tarjeta de una cotización de otro
    // vendedor, en ningún tipo de hilo (antes solo se redactaba en GRUPAL
    // y solo el nombre y el total; el resto de metadatos quedaba expuesto).
    if (
      user.role !== "ADMIN" &&
      m.quote &&
      m.quote.client.assignedToId !== user.id &&
      formatted.quote
    ) {
      formatted.quote = null;
    }
    return formatted;
  });

  return NextResponse.json({
    thread: {
      id: thread.id,
      type: thread.type,
      title:
        thread.type === "GRUPAL"
          ? "Equipo (grupal)"
          : user.role === "ADMIN"
            ? thread.seller?.name ?? "Vendedor"
            : thread.admin?.name ?? "Carlos Lahoz (Dirección)",
    },
    messages,
    readBy,
  });
}

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const { user, error } = await requireChatApiAuth();
  if (error || !user) return error!;

  const { thread, error: threadErr } = await findAuthorizedChatThread(
    params.id,
    user
  );
  if (threadErr || !thread) return threadErr!;

  // N-13: límite de envío por usuario (20 mensajes por minuto).
  const rateLimit = checkChatMessageRateLimit(user.id);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        error:
          "Estás enviando mensajes demasiado rápido. Espera unos segundos e inténtalo de nuevo.",
      },
      {
        status: 429,
        headers: { "Retry-After": String(rateLimit.retryAfterSeconds) },
      }
    );
  }

  try {
    const contentType = request.headers.get("content-type") ?? "";
    let rawBody = "";
    let rawQuoteId = "";
    let requestedMessageType = "";

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const bodyEntry = form.get("body") ?? form.get("text");
      rawBody = typeof bodyEntry === "string" ? bodyEntry.trim() : "";

      const quoteEntry = form.get("quoteId");
      rawQuoteId = typeof quoteEntry === "string" ? quoteEntry.trim() : "";

      const typeEntry = form.get("messageType");
      requestedMessageType =
        typeof typeEntry === "string" ? typeEntry.trim().toUpperCase() : "";

      // El envío de fotos está desactivado: las imágenes en base64 son lo
      // único que puede llenar el almacenamiento de la base de datos.
      const fileEntry = form.get("photo") ?? form.get("file");
      if (fileEntry && typeof fileEntry !== "string") {
        return NextResponse.json(
          { error: "El envío de fotos está desactivado en el chat." },
          { status: 400 }
        );
      }
    } else {
      const payload = await request.json();
      rawBody =
        typeof payload?.body === "string"
          ? payload.body.trim()
          : typeof payload?.text === "string"
            ? payload.text.trim()
            : "";
      rawQuoteId =
        typeof payload?.quoteId === "string" ? payload.quoteId.trim() : "";
      requestedMessageType =
        typeof payload?.messageType === "string"
          ? payload.messageType.trim().toUpperCase()
          : "";

      // El envío de fotos está desactivado: las imágenes en base64 son lo
      // único que puede llenar el almacenamiento de la base de datos.
      if (typeof payload?.imageData === "string" && payload.imageData.trim()) {
        return NextResponse.json(
          { error: "El envío de fotos está desactivado en el chat." },
          { status: 400 }
        );
      }
    }

    if (rawBody.length > 2000) {
      return NextResponse.json(
        { error: "El mensaje no puede superar los 2,000 caracteres." },
        { status: 400 }
      );
    }

    if (
      thread.type === "GRUPAL" &&
      (rawQuoteId || requestedMessageType === "COTIZACION")
    ) {
      return NextResponse.json(
        { error: "No se pueden compartir cotizaciones en el chat grupal" },
        { status: 400 }
      );
    }

    let messageType: ChatMessageType = "TEXTO";
    let authorizedQuoteId: string | null = null;

    if (rawQuoteId) {
      const { quote, error: quoteErr } = await findAuthorizedQuote(
        rawQuoteId,
        user
      );
      if (quoteErr || !quote) return quoteErr!;
      // SEC-05: en un hilo DIRECTO con un vendedor, solo se pueden
      // compartir cotizaciones de clientes de ese vendedor; antes el ADMIN
      // podía compartirle la cotización de otro vendedor y el GET no la
      // redactaba en hilos DIRECTO.
      if (
        thread.type === "DIRECTO" &&
        thread.sellerId &&
        quote.client.assignedToId !== thread.sellerId
      ) {
        return NextResponse.json(
          {
            error:
              "La cotización no pertenece al vendedor de este hilo y no puede compartirse aquí.",
          },
          { status: 400 }
        );
      }
      messageType = "COTIZACION";
      authorizedQuoteId = quote.id;
    } else if (!rawBody) {
      return NextResponse.json(
        { error: "El mensaje no puede estar vacío." },
        { status: 400 }
      );
    }

    const now = new Date();

    const message = await prisma.$transaction(async (tx) => {
      const created = await tx.chatMessage.create({
        data: {
          threadId: thread.id,
          senderId: user.id,
          messageType,
          body: rawBody,
          imageData: null,
          imageName: null,
          imageSize: null,
          quoteId: authorizedQuoteId,
          createdAt: now,
        },
        include: MESSAGE_INCLUDE,
      });

      await tx.chatThread.update({
        where: { id: thread.id },
        data: { updatedAt: now },
      });

      await tx.chatThreadRead.upsert({
        where: {
          threadId_userId: { threadId: thread.id, userId: user.id },
        },
        create: {
          threadId: thread.id,
          userId: user.id,
          lastReadAt: now,
        },
        update: {
          lastReadAt: now,
        },
      });

      return created;
    });

    emitChatEvent({
      type: "message_created",
      threadId: thread.id,
      threadType: thread.type === "GRUPAL" ? "GRUPAL" : "DIRECTO",
      adminId: thread.adminId,
      sellerId: thread.sellerId,
      senderId: user.id,
      senderName: user.name,
      messageId: message.id,
    });

    const formatted = formatChatMessageItem(message);

    return NextResponse.json({ message: formatted }, { status: 201 });
  } catch (err) {
    // AUD-08: un JSON malformado es un 400 del cliente, no un 500.
    if (err instanceof SyntaxError) {
      return NextResponse.json(
        { error: "El cuerpo de la solicitud no es un JSON válido." },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "No se pudo enviar el mensaje." },
      { status: 500 }
    );
  }
}
