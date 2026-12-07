import { NextRequest } from "next/server";
import { requireChatApiAuth } from "@/lib/chat";
import { subscribeChatEvents, type ChatStreamEvent } from "@/lib/chat-events";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const { user, error } = await requireChatApiAuth();
  if (error || !user) return error!;

  const encoder = new TextEncoder();

  let cleanup = () => {};

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;

      const safeEnqueue = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup();
          closed = true;
        }
      };

      safeEnqueue(
        `event: connected\ndata: ${JSON.stringify({
          userId: user.id,
          role: user.role,
          connectedAt: new Date().toISOString(),
        })}\n\n`
      );

      const unsubscribe = subscribeChatEvents((event: ChatStreamEvent) => {
        if (
          event.threadType === "DIRECTO" &&
          user.role !== "ADMIN" &&
          event.sellerId !== user.id
        ) {
          return;
        }
        safeEnqueue(`event: chat\ndata: ${JSON.stringify(event)}\n\n`);
      });

      const heartbeat = setInterval(() => {
        safeEnqueue(": ping\n\n");
      }, 25000);

      cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // stream cerrado
        }
      };

      request.signal.addEventListener("abort", cleanup);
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
