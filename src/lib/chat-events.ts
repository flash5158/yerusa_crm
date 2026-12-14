import { EventEmitter } from "node:events";

export interface ChatStreamEvent {
  type: "message_created";
  threadId: string;
  threadType: "DIRECTO" | "GRUPAL";
  adminId: string | null;
  sellerId: string | null;
  senderId: string;
  senderName: string;
  messageId: string;
  timestamp: string;
}

const EVENT_NAME = "chat:event";

const globalForChat = globalThis as unknown as {
  chatBus?: EventEmitter;
};

function getChatBus(): EventEmitter {
  if (!globalForChat.chatBus) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(200);
    globalForChat.chatBus = emitter;
  }
  return globalForChat.chatBus;
}

export function emitChatEvent(event: Omit<ChatStreamEvent, "timestamp">) {
  const payload: ChatStreamEvent = {
    ...event,
    timestamp: new Date().toISOString(),
  };
  getChatBus().emit(EVENT_NAME, payload);
}

export function subscribeChatEvents(
  listener: (event: ChatStreamEvent) => void
): () => void {
  const bus = getChatBus();
  bus.on(EVENT_NAME, listener);
  return () => {
    bus.off(EVENT_NAME, listener);
  };
}
