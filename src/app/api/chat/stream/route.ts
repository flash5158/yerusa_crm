import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { requireChatApiAuth } from "@/lib/chat";
import {
  emitPresenceEvent,
  subscribeChatEvents,
  subscribePresenceEvents,
  type ChatPresenceEvent,
  type ChatStreamEvent,
} from "@/lib/chat-events";
import {
  registerPresenceConnection,
  unregisterPresenceConnection,
} from "@/lib/chat-presence";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const { user, error } = await requireChatApiAuth();
  if (error || !user) return error!;

  const encoder = new TextEncoder();
  const connectionId = randomUUID();

  let cleanup = () => {};

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      let registered = false;
      let heartbeat: ReturnType<typeof setInterval> | null = null;
      let unsubscribeChat: (() => void) | null = null;
      let unsubscribePresence: (() => void) | null = null;

      cleanup = () => {
        if (closed) return;
        closed = true;
        request.signal.removeEventListener("abort", cleanup);
        if (heartbeat) {
          clearInterval(heartbeat);
          heartbeat = null;
        }
        if (unsubscribeChat) {
          unsubscribeChat();
          unsubscribeChat = null;
        }
        if (unsubscribePresence) {
          unsubscribePresence();
          unsubscribePresence = null;
        }
        if (registered) {
          registered = false;
          const { changed, onlineUserIds } = unregisterPresenceConnection(
            user.id,
            connectionId
          );
          if (changed) {
            emitPresenceEvent(onlineUserIds);
          }
        }
        try {
          controller.close();
        } catch {
          // stream cerrado
        }
      };

      const safeEnqueue = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup();
        }
      };

      // Si el cliente abortó antes de iniciar el stream, no registrar presencia.
      if (request.signal.aborted) {
        cleanup();
        return;
      }

      request.signal.addEventListener("abort", cleanup);

      // Registrar la conexión SSE activa para la presencia en tiempo real.
      registered = true;
      const { changed: presenceChanged, onlineUserIds } =
        registerPresenceConnection(user.id, connectionId);

      safeEnqueue(
        `event: connected\ndata: ${JSON.stringify({
          userId: user.id,
          role: user.role,
          connectedAt: new Date().toISOString(),
        })}\n\n`
      );

      // Enviar al cliente recién conectado la foto actual de usuarios en línea.
      safeEnqueue(
        `event: presence\ndata: ${JSON.stringify({
          onlineUserIds,
          timestamp: new Date().toISOString(),
        })}\n\n`
      );

      if (closed) return;

      // Si el usuario pasó de 0 a 1 conexiones, difundir a todos los demás clientes.
      if (presenceChanged) {
        emitPresenceEvent(onlineUserIds);
      }

      unsubscribePresence = subscribePresenceEvents(
        (event: ChatPresenceEvent) => {
          safeEnqueue(`event: presence\ndata: ${JSON.stringify(event)}\n\n`);
        }
      );

      unsubscribeChat = subscribeChatEvents((event: ChatStreamEvent) => {
        if (
          event.threadType === "DIRECTO" &&
          user.role !== "ADMIN" &&
          event.sellerId !== user.id
        ) {
          return;
        }
        safeEnqueue(`event: chat\ndata: ${JSON.stringify(event)}\n\n`);
      });

      heartbeat = setInterval(() => {
        safeEnqueue(": ping\n\n");
      }, 25000);
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
