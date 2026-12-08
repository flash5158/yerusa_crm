import { EventEmitter } from "node:events";

export interface ChatMessageCreatedEvent {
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

export interface ChatThreadReadEvent {
  type: "thread_read";
  threadId: string;
  threadType: "DIRECTO" | "GRUPAL";
  adminId: string | null;
  sellerId: string | null;
  userId: string;
  lastReadAt: string;
  timestamp: string;
}

export type ChatStreamEvent = ChatMessageCreatedEvent | ChatThreadReadEvent;

export type ChatStreamEventInput =
  | Omit<ChatMessageCreatedEvent, "timestamp">
  | Omit<ChatThreadReadEvent, "timestamp">;

export interface ChatPresenceEvent {
  onlineUserIds: string[];
  timestamp: string;
}

const EVENT_NAME = "chat:event";
const PRESENCE_EVENT_NAME = "chat:presence";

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

export function emitChatEvent(event: ChatStreamEventInput) {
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

export function emitPresenceEvent(onlineUserIds: string[]) {
  const payload: ChatPresenceEvent = {
    onlineUserIds,
    timestamp: new Date().toISOString(),
  };
  getChatBus().emit(PRESENCE_EVENT_NAME, payload);
}

export function subscribePresenceEvents(
  listener: (event: ChatPresenceEvent) => void
): () => void {
  const bus = getChatBus();
  bus.on(PRESENCE_EVENT_NAME, listener);
  return () => {
    bus.off(PRESENCE_EVENT_NAME, listener);
  };
}
