import { NextRequest } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import {
  subscribePipelineEvents,
  type PipelineStreamEvent,
} from "@/lib/pipeline-events";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const { user, error } = await requireApiAuth();
  if (error) return error;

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

      const unsubscribe = subscribePipelineEvents((event: PipelineStreamEvent) => {
        // Autorización en servidor: un vendedor solo recibe eventos de su propia cartera
        if (
          user.role !== "ADMIN" &&
          event.assignedToId !== user.id &&
          event.previousAssignedToId !== user.id
        ) {
          return;
        }
        safeEnqueue(`event: pipeline\ndata: ${JSON.stringify(event)}\n\n`);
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
          // stream ya cerrado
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
