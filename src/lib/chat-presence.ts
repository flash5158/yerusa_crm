/**
 * Presencia real en memoria del servidor basada en conexiones SSE activas
 * (`/api/chat/stream`).
 *
 * El despliegue corre en una sola réplica (Railway), por lo que el estado en
 * `globalThis` (igual que el bus de eventos de `src/lib/chat-events.ts`) es la
 * fuente de verdad: si un usuario no tiene al menos una conexión SSE activa,
 * nunca se reporta como en línea.
 */

const globalForChatPresence = globalThis as unknown as {
  chatPresence?: Map<string, Set<string>>;
};

function getPresenceMap(): Map<string, Set<string>> {
  if (!globalForChatPresence.chatPresence) {
    globalForChatPresence.chatPresence = new Map<string, Set<string>>();
  }
  return globalForChatPresence.chatPresence;
}

/**
 * Devuelve la lista de `userId` que actualmente tienen al menos una conexión
 * SSE activa.
 */
export function listOnlineUserIds(): string[] {
  const map = getPresenceMap();
  const online: string[] = [];
  map.forEach((connections, userId) => {
    if (connections.size > 0) {
      online.push(userId);
    }
  });
  return online;
}

/**
 * Comprueba si un usuario tiene al menos una conexión SSE activa.
 */
export function isUserOnline(userId: string): boolean {
  const connections = getPresenceMap().get(userId);
  return Boolean(connections && connections.size > 0);
}

/**
 * Registra una conexión SSE activa para un usuario.
 * `changed` es `true` únicamente cuando el usuario pasa de 0 a 1 conexiones.
 */
export function registerPresenceConnection(
  userId: string,
  connectionId: string
): { changed: boolean; onlineUserIds: string[] } {
  const map = getPresenceMap();
  let connections = map.get(userId);
  const wasOnline = Boolean(connections && connections.size > 0);

  if (!connections) {
    connections = new Set<string>();
    map.set(userId, connections);
  }
  connections.add(connectionId);

  return {
    changed: !wasOnline && connections.size > 0,
    onlineUserIds: listOnlineUserIds(),
  };
}

/**
 * Elimina una conexión SSE al cerrarse el stream.
 * `changed` es `true` únicamente cuando el usuario pasa de 1 a 0 conexiones.
 */
export function unregisterPresenceConnection(
  userId: string,
  connectionId: string
): { changed: boolean; onlineUserIds: string[] } {
  const map = getPresenceMap();
  const connections = map.get(userId);
  if (!connections) {
    return { changed: false, onlineUserIds: listOnlineUserIds() };
  }

  const deleted = connections.delete(connectionId);
  let changed = false;
  if (deleted && connections.size === 0) {
    map.delete(userId);
    changed = true;
  }

  return {
    changed,
    onlineUserIds: listOnlineUserIds(),
  };
}
