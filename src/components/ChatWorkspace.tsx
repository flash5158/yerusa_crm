"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type {
  ChatMessageItem,
  ChatQuoteCard,
  ChatThreadSummary,
} from "@/lib/chat";
import {
  formatCurrency,
  getUserInitials,
  type QuoteStatus,
} from "@/lib/constants";
import { QUOTE_STATUS_BADGE, QUOTE_STATUS_LABELS } from "@/lib/quotes";

interface ChatWorkspaceProps {
  currentUser: {
    id: string;
    name: string;
    role: "ADMIN" | "VENDEDOR";
  };
  initialThreads: ChatThreadSummary[];
  initialShareQuote?: ChatQuoteCard | null;
}

const TZ_DO = "America/Santo_Domingo";
const DEFAULT_QUOTE_MESSAGE_SELLER = "Carlos, ayúdame con esta cotización";
const DEFAULT_QUOTE_MESSAGE_ADMIN = "Te comparto esta cotización";

function getDayKeyDO(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ_DO,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

function formatDateSeparatorDO(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  if (getDayKeyDO(d) === getDayKeyDO(new Date())) {
    return "Hoy";
  }
  return new Intl.DateTimeFormat("es-DO", {
    timeZone: TZ_DO,
    day: "numeric",
    month: "short",
    year: "numeric",
  })
    .format(d)
    .replace(/\./g, "");
}

function formatTimeDO(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("es-DO", {
    timeZone: TZ_DO,
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

function formatThreadTimeDO(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  if (getDayKeyDO(d) === getDayKeyDO(new Date())) {
    return formatTimeDO(d);
  }
  return new Intl.DateTimeFormat("es-DO", {
    timeZone: TZ_DO,
    day: "numeric",
    month: "short",
  })
    .format(d)
    .replace(/\./g, "");
}

function formatThreadLastMessagePreview(
  lastMessage: NonNullable<ChatThreadSummary["lastMessage"]>
): string {
  if (lastMessage.messageType === "FOTO") {
    return lastMessage.body ? `📷 Foto · ${lastMessage.body}` : "📷 Foto";
  }
  if (lastMessage.messageType === "COTIZACION") {
    const label = lastMessage.quoteNumber
      ? `📄 ${lastMessage.quoteNumber}`
      : "📄 Cotización";
    return lastMessage.body ? `${label} · ${lastMessage.body}` : label;
  }
  return lastMessage.body;
}

function getQuoteStatusBadge(status: string): {
  label: string;
  badgeClass: string;
} {
  const key = status as QuoteStatus;
  return {
    label: QUOTE_STATUS_LABELS[key] ?? status,
    badgeClass: QUOTE_STATUS_BADGE[key] ?? "badge-info",
  };
}

export function ChatWorkspace({
  currentUser,
  initialThreads,
  initialShareQuote = null,
}: ChatWorkspaceProps) {
  const defaultQuoteMsg =
    currentUser.role === "ADMIN"
      ? DEFAULT_QUOTE_MESSAGE_ADMIN
      : DEFAULT_QUOTE_MESSAGE_SELLER;

  const initialDirectThread =
    initialShareQuote
      ? initialThreads.find((t) => t.type === "DIRECTO") ?? initialThreads[0]
      : initialThreads[0];

  const [threads, setThreads] = useState<ChatThreadSummary[]>(initialThreads);
  const [activeThreadId, setActiveThreadId] = useState<string>(
    initialDirectThread?.id ?? ""
  );
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [loadingMessages, setLoadingMessages] = useState<boolean>(true);
  const [draft, setDraft] = useState(
    initialShareQuote && initialDirectThread?.type === "DIRECTO"
      ? defaultQuoteMsg
      : ""
  );
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorTarget, setErrorTarget] = useState<
    "messages" | "threads" | "send" | null
  >(null);
  const [threadsError, setThreadsError] = useState<string | null>(null);
  const [liveStatus, setLiveStatus] = useState<"live" | "polling">("polling");
  // En móvil 390px: lista de hilos primero, conversación al entrar (o directo si viene a compartir cotización)
  const [mobileShowThread, setMobileShowThread] = useState(
    Boolean(initialShareQuote && initialDirectThread?.type === "DIRECTO")
  );

  // Adjuntos: solo cotización. El envío de fotos está desactivado para no
  // llenar la base de datos con imágenes en base64.
  const [pendingQuote, setPendingQuote] = useState<ChatQuoteCard | null>(
    initialShareQuote && initialDirectThread?.type === "DIRECTO"
      ? initialShareQuote
      : null
  );
  const [quoteModalOpen, setQuoteModalOpen] = useState(false);
  const [quoteSearch, setQuoteSearch] = useState("");
  const [quoteOptions, setQuoteOptions] = useState<ChatQuoteCard[]>([]);
  const [loadingQuotes, setLoadingQuotes] = useState(false);
  const [quotesError, setQuotesError] = useState<string | null>(null);

  const messagesScrollRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const activeThreadIdRef = useRef(activeThreadId);
  activeThreadIdRef.current = activeThreadId;
  const mobileShowThreadRef = useRef(mobileShowThread);
  mobileShowThreadRef.current = mobileShowThread;
  const syncQueueRef = useRef<Promise<void>>(Promise.resolve());
  const lastScrolledKeyRef = useRef<string>("");
  const forceScrollRef = useRef<boolean>(true);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(false);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 900px)");
    const syncViewport = () => setIsMobileViewport(mq.matches);
    syncViewport();
    mq.addEventListener("change", syncViewport);
    return () => mq.removeEventListener("change", syncViewport);
  }, []);

  const canMarkActiveThreadRead = useCallback(() => {
    if (typeof window === "undefined") return false;
    const isMobile = window.matchMedia("(max-width: 900px)").matches;
    return !isMobile || mobileShowThreadRef.current;
  }, []);

  const runSerializedSync = useCallback((fn: () => Promise<void>) => {
    syncQueueRef.current = syncQueueRef.current.then(fn, fn);
    return syncQueueRef.current;
  }, []);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) ?? null,
    [threads, activeThreadId]
  );

  const messageGroups = useMemo(() => {
    const groups: {
      dayKey: string;
      label: string;
      items: ChatMessageItem[];
    }[] = [];
    for (const msg of messages) {
      const dayKey = getDayKeyDO(msg.createdAt);
      const last = groups[groups.length - 1];
      if (!last || last.dayKey !== dayKey) {
        groups.push({
          dayKey,
          label: formatDateSeparatorDO(msg.createdAt),
          items: [msg],
        });
      } else {
        last.items.push(msg);
      }
    }
    return groups;
  }, [messages]);

  // Cerrar selector de cotizaciones con Escape
  useEffect(() => {
    if (!quoteModalOpen) return;
    function handleKeyDown(ev: KeyboardEvent) {
      if (ev.key === "Escape") {
        setQuoteModalOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [quoteModalOpen]);

  const notifyShellUnread = useCallback(() => {
    window.dispatchEvent(new CustomEvent("yerusa:chat-updated"));
  }, []);

  const refreshThreads = useCallback(
    async (silent = true) => {
      try {
        const res = await fetch("/api/chat/threads", { cache: "no-store" });
        if (!res.ok) {
          if (!silent) {
            setThreadsError("No se pudieron actualizar las conversaciones.");
          }
          return;
        }
        const data = await res.json();
        if (Array.isArray(data.threads)) {
          setThreads(data.threads);
        }
        setThreadsError(null);
        notifyShellUnread();
      } catch {
        if (!silent) {
          setThreadsError("Error de conexión al cargar las conversaciones.");
        }
      }
    },
    [notifyShellUnread]
  );

  const loadThreadMessages = useCallback(
    async (threadId: string, markRead: boolean) => {
      if (!threadId) {
        setMessages([]);
        setLoadingMessages(false);
        return;
      }
      try {
        const res = await fetch(
          `/api/chat/threads/${threadId}/messages${markRead ? "?markRead=1" : ""}`,
          { cache: "no-store" }
        );
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          setError(errData.error || "No se pudieron cargar los mensajes.");
          setErrorTarget("messages");
          setLoadingMessages(false);
          return;
        }
        const data = await res.json();
        if (activeThreadIdRef.current !== threadId) return;
        setMessages(data.messages ?? []);
        setError(null);
        setErrorTarget(null);
        if (markRead) {
          setThreads((prev) =>
            prev.map((t) => (t.id === threadId ? { ...t, unreadCount: 0 } : t))
          );
          notifyShellUnread();
        }
      } catch {
        setError("Error de conexión al cargar la conversación.");
        setErrorTarget("messages");
      } finally {
        setLoadingMessages(false);
      }
    },
    [notifyShellUnread]
  );

  const fetchShareableQuotes = useCallback(async (search: string) => {
    setLoadingQuotes(true);
    setQuotesError(null);
    try {
      const qs = search.trim()
        ? `?q=${encodeURIComponent(search.trim())}`
        : "";
      const res = await fetch(`/api/chat/quotes${qs}`, { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setQuotesError(data.error || "No se pudieron cargar las cotizaciones.");
        setQuoteOptions([]);
        return;
      }
      setQuoteOptions(Array.isArray(data.quotes) ? data.quotes : []);
    } catch {
      setQuotesError("Error de conexión al buscar cotizaciones.");
      setQuoteOptions([]);
    } finally {
      setLoadingQuotes(false);
    }
  }, []);

  useEffect(() => {
    if (!quoteModalOpen) return;
    const timer = window.setTimeout(() => {
      void fetchShareableQuotes(quoteSearch);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [quoteModalOpen, quoteSearch, fetchShareableQuotes]);

  // Carga inicial / cambio de hilo / apertura en móvil
  useEffect(() => {
    forceScrollRef.current = true;
    if (activeThreadId) {
      const shouldMarkRead = !isMobileViewport || mobileShowThread;
      if (isMobileViewport && !mobileShowThread) {
        // En móvil, mientras se muestra la lista de hilos no abrir ni marcar leído
        setLoadingMessages(false);
        return;
      }
      setLoadingMessages(true);
      void runSerializedSync(async () => {
        await loadThreadMessages(activeThreadId, shouldMarkRead);
      });
    } else {
      setLoadingMessages(false);
    }
  }, [
    activeThreadId,
    mobileShowThread,
    isMobileViewport,
    loadThreadMessages,
    runSerializedSync,
  ]);

  // Auto-scroll fiable al último mensaje al abrir hilo, llegar SSE o enviar
  const lastMessageId = messages[messages.length - 1]?.id ?? "";
  useEffect(() => {
    if (loadingMessages) return;
    const scrollKey = `${activeThreadId}:${lastMessageId}:${messages.length}`;
    if (!forceScrollRef.current && lastScrolledKeyRef.current === scrollKey) {
      return;
    }
    forceScrollRef.current = false;
    lastScrolledKeyRef.current = scrollKey;

    const raf = window.requestAnimationFrame(() => {
      const container = messagesScrollRef.current;
      if (container) {
        container.scrollTop = container.scrollHeight;
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [activeThreadId, lastMessageId, messages.length, loadingMessages]);

  // SSE en vivo + fallback polling cada 6s (serializados para evitar carrera en unreadCount)
  useEffect(() => {
    const es = new EventSource("/api/chat/stream");
    es.addEventListener("connected", () => {
      setLiveStatus("live");
    });
    es.addEventListener("chat", (ev) => {
      let threadIdFromEvent: string | undefined;
      try {
        const parsed = JSON.parse((ev as MessageEvent).data) as {
          threadId?: string;
        };
        threadIdFromEvent = parsed.threadId;
      } catch {
        threadIdFromEvent = undefined;
      }
      void runSerializedSync(async () => {
        const currentThreadId = activeThreadIdRef.current;
        const shouldMarkRead = canMarkActiveThreadRead();
        if (
          threadIdFromEvent &&
          threadIdFromEvent === currentThreadId &&
          shouldMarkRead
        ) {
          forceScrollRef.current = true;
          await loadThreadMessages(threadIdFromEvent, true);
        }
        await refreshThreads(true);
      });
    });
    es.onerror = () => {
      setLiveStatus("polling");
    };

    const interval = setInterval(() => {
      void runSerializedSync(async () => {
        const currentThreadId = activeThreadIdRef.current;
        if (currentThreadId && canMarkActiveThreadRead()) {
          await loadThreadMessages(currentThreadId, true);
        }
        await refreshThreads(true);
      });
    }, 6000);

    return () => {
      es.close();
      clearInterval(interval);
    };
  }, [
    canMarkActiveThreadRead,
    loadThreadMessages,
    refreshThreads,
    runSerializedSync,
  ]);

  function handleSelectThread(threadId: string) {
    setError(null);
    setErrorTarget(null);
    const target = threads.find((t) => t.id === threadId);
    if (target?.type === "GRUPAL") {
      setPendingQuote(null);
      setDraft((prev) =>
        prev === DEFAULT_QUOTE_MESSAGE_SELLER ||
        prev === DEFAULT_QUOTE_MESSAGE_ADMIN
          ? ""
          : prev
      );
    }
    if (threadId !== activeThreadId) {
      setMessages([]);
      setLoadingMessages(true);
    }
    forceScrollRef.current = true;
    mobileShowThreadRef.current = true;
    setActiveThreadId(threadId);
    setMobileShowThread(true);
    if (!isMobileViewport) {
      window.requestAnimationFrame(() => {
        composerRef.current?.focus();
      });
    }
  }

  function handleRetryMessages() {
    if (!activeThreadId) return;
    setError(null);
    setErrorTarget(null);
    setLoadingMessages(true);
    forceScrollRef.current = true;
    void runSerializedSync(async () => {
      await loadThreadMessages(activeThreadId, canMarkActiveThreadRead());
    });
  }

  function handleOpenQuotePicker() {
    setQuoteSearch("");
    setQuotesError(null);
    setQuoteModalOpen(true);
  }

  function handlePickQuote(quote: ChatQuoteCard) {
    setPendingQuote(quote);
    setQuoteModalOpen(false);
    setError(null);
    setErrorTarget(null);
    setDraft((prev) => (prev.trim() ? prev : defaultQuoteMsg));
    window.requestAnimationFrame(() => {
      if (composerRef.current) {
        composerRef.current.focus();
        composerRef.current.style.height = "auto";
        composerRef.current.style.height = `${Math.min(
          composerRef.current.scrollHeight,
          112
        )}px`;
      }
    });
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!activeThreadId || sending) return;
    if (!text && !pendingQuote) return;

    setSending(true);
    setError(null);
    setErrorTarget(null);

    try {
      let res: Response;
      if (pendingQuote) {
        res = await fetch(`/api/chat/threads/${activeThreadId}/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messageType: "COTIZACION",
            quoteId: pendingQuote.id,
            body: text,
          }),
        });
      } else {
        res = await fetch(`/api/chat/threads/${activeThreadId}/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messageType: "TEXTO",
            body: text,
          }),
        });
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "No se pudo enviar el mensaje.");
        setErrorTarget("send");
        setSending(false);
        return;
      }

      setDraft("");
      setPendingQuote(null);
      if (composerRef.current) {
        composerRef.current.style.height = "";
      }
      forceScrollRef.current = true;
      if (data.message) {
        setMessages((prev) =>
          prev.some((m) => m.id === data.message.id)
            ? prev
            : [...prev, data.message]
        );
      }
      await runSerializedSync(() => refreshThreads(true));
    } catch {
      setError("Error de conexión al enviar el mensaje.");
      setErrorTarget("send");
    } finally {
      setSending(false);
    }
  }

  const totalUnread = useMemo(
    () => threads.reduce((sum, t) => sum + t.unreadCount, 0),
    [threads]
  );

  const canSend =
    !sending && Boolean(draft.trim() || pendingQuote);

  return (
    <div
      className={`chat-page-wrap ${
        mobileShowThread ? "is-mobile-conversation" : "is-mobile-list"
      }`}
    >
      <div className="chat-page-header">
        <div className="chat-page-heading">
          <div className="chat-page-eyebrow">
            Comunicación interna ·{" "}
            {currentUser.role === "ADMIN" ? "Dirección y equipo" : "Canal comercial"}
          </div>
          <h1 className="chat-page-title">Mensajes</h1>
          <p className="chat-page-subtitle">
            {currentUser.role === "ADMIN"
              ? "Hilos directos con cada vendedor y canal grupal del equipo."
              : "Canal directo con Carlos Lahoz (Dirección) y chat grupal del equipo."}
          </p>
        </div>
        <div className="toolbar-actions">
          <span
            className={`live-sync-pill ${
              liveStatus === "live" ? "is-live" : "is-offline"
            }`}
          >
            <span className="live-dot" />
            {liveStatus === "live" ? "Tiempo real activo" : "Actualización automática"}
          </span>
          {totalUnread > 0 && (
            <span className="badge badge-gold tabular">
              {totalUnread} {totalUnread === 1 ? "no leído" : "no leídos"}
            </span>
          )}
        </div>
      </div>

      {error && (
        <div className="error-box chat-error-banner" role="alert">
          <span>{error}</span>
          {errorTarget === "messages" && activeThreadId && (
            <button
              type="button"
              className="btn btn-outline btn-sm chat-retry-btn"
              onClick={handleRetryMessages}
            >
              Reintentar
            </button>
          )}
        </div>
      )}

      <div
        className={`chat-workspace card ${
          mobileShowThread ? "mobile-show-conversation" : "mobile-show-list"
        }`}
      >
        {/* Columna izquierda: lista de hilos */}
        <aside className="chat-threads-pane" aria-label="Hilos de conversación">
          <div className="chat-pane-header">
            <span className="card-title">Conversaciones</span>
            <span className="badge badge-info tabular">{threads.length}</span>
          </div>

          {threadsError && (
            <div className="chat-threads-error" role="alert">
              <span>{threadsError}</span>
              <button
                type="button"
                className="btn btn-outline btn-sm chat-retry-btn"
                onClick={() => void refreshThreads(false)}
              >
                Reintentar
              </button>
            </div>
          )}

          <div className="chat-thread-list">
            {threads.length === 0 ? (
              <div className="empty-inline-note" style={{ padding: 16 }}>
                No hay conversaciones disponibles todavía.
              </div>
            ) : (
              threads.map((th) => {
                const isActive = th.id === activeThreadId;
                return (
                  <button
                    key={th.id}
                    type="button"
                    className={`chat-thread-item ${isActive ? "active" : ""} ${
                      th.unreadCount > 0 ? "has-unread" : ""
                    }`}
                    onClick={() => handleSelectThread(th.id)}
                  >
                    <span className="chat-thread-avatar-wrap" aria-hidden="true">
                      <span
                        className={`user-avatar-initials ${
                          th.type === "GRUPAL" ? "is-group" : ""
                        }`}
                      >
                        {th.type === "GRUPAL" ? "EQ" : getUserInitials(th.title)}
                      </span>
                      {th.type === "DIRECTO" && (
                        <span
                          className={`chat-presence-dot ${
                            th.participantActive ? "" : "is-offline"
                          }`}
                        />
                      )}
                    </span>
                    <span className="chat-thread-meta">
                      <span className="chat-thread-top">
                        <span className="chat-thread-title">{th.title}</span>
                        {th.lastMessage && (
                          <span className="chat-thread-time tabular">
                            {formatThreadTimeDO(th.lastMessage.createdAt)}
                          </span>
                        )}
                      </span>
                      <span className="chat-thread-bottom">
                        <span className="chat-thread-sub">
                          {th.lastMessage
                            ? `${
                                th.lastMessage.senderId === currentUser.id
                                  ? "Tú"
                                  : th.lastMessage.senderName.split(" ")[0]
                              }: ${formatThreadLastMessagePreview(th.lastMessage)}`
                            : th.subtitle}
                        </span>
                        {th.unreadCount > 0 && (
                          <span className="nav-unread-badge tabular">
                            {th.unreadCount}
                          </span>
                        )}
                      </span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Columna derecha: conversación */}
        <section className="chat-conversation-pane" aria-label="Mensajes del hilo">
          {activeThread ? (
            <>
              <div className="chat-conv-header">
                <div className="chat-conv-header-left">
                  <button
                    type="button"
                    className="btn btn-outline btn-sm chat-mobile-back-btn"
                    onClick={() => setMobileShowThread(false)}
                  >
                    ← Hilos
                  </button>
                  <span className="chat-conv-avatar-wrap" aria-hidden="true">
                    <span
                      className={`user-avatar-initials ${
                        activeThread.type === "GRUPAL" ? "is-group" : ""
                      }`}
                    >
                      {activeThread.type === "GRUPAL"
                        ? "EQ"
                        : getUserInitials(activeThread.title)}
                    </span>
                    {activeThread.type === "DIRECTO" && (
                      <span
                        className={`chat-presence-dot ${
                          activeThread.participantActive ? "" : "is-offline"
                        }`}
                      />
                    )}
                  </span>
                  <div className="chat-conv-identity">
                    <div className="chat-conv-title">{activeThread.title}</div>
                    <div className="chat-conv-sub">{activeThread.subtitle}</div>
                  </div>
                </div>

                {!activeThread.participantActive &&
                  activeThread.type === "DIRECTO" && (
                    <span className="badge badge-danger">Usuario inactivo</span>
                  )}
              </div>

              <div className="chat-messages-scroll" ref={messagesScrollRef}>
                {loadingMessages ? (
                  <div className="empty-inline-note" style={{ padding: 20 }}>
                    Cargando conversación...
                  </div>
                ) : errorTarget === "messages" && messages.length === 0 ? (
                  <div className="chat-empty-retry">
                    <p>{error}</p>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm chat-retry-btn"
                      onClick={handleRetryMessages}
                    >
                      Reintentar
                    </button>
                  </div>
                ) : messages.length === 0 ? (
                  <div className="chat-empty-state">
                    <span className="chat-empty-icon" aria-hidden="true">
                      <svg
                        width="30"
                        height="30"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                      </svg>
                    </span>
                    <div className="chat-empty-title">
                      Aún no hay mensajes en este hilo
                    </div>
                    <p className="chat-empty-text">
                      Escribe el primer mensaje debajo para iniciar la
                      conversación.
                    </p>
                  </div>
                ) : (
                  <div className="chat-bubbles-list">
                    {messageGroups.map((group) => (
                      <React.Fragment key={group.dayKey}>
                        <div
                          className="chat-date-separator"
                          role="separator"
                          aria-label={group.label}
                        >
                          <span>{group.label}</span>
                        </div>
                        {group.items.map((msg) => {
                          const isMine = msg.senderId === currentUser.id;
                          const timeLabel = formatTimeDO(msg.createdAt);
                          const hasPhoto =
                            msg.messageType === "FOTO" && Boolean(msg.imageData);
                          const hasQuote = msg.messageType === "COTIZACION";
                          const quoteBadge = msg.quote
                            ? getQuoteStatusBadge(msg.quote.status)
                            : null;

                          return (
                            <div
                              key={msg.id}
                              className={`chat-bubble-row ${
                                isMine ? "is-mine" : "is-other"
                              }`}
                            >
                              <div
                                className={`chat-bubble ${
                                  isMine ? "is-mine" : "is-other"
                                } ${hasPhoto || hasQuote ? "has-attachment" : ""}`}
                              >
                                <div className="chat-bubble-sender">
                                  {isMine ? "Tú" : msg.senderName}
                                </div>

                                {hasPhoto && msg.imageData && (
                                  /* eslint-disable-next-line @next/next/no-img-element */
                                  <img
                                    src={msg.imageData}
                                    alt={msg.imageName ?? "Foto compartida en chat"}
                                    className="chat-bubble-photo"
                                  />
                                )}

                                {hasQuote && (
                                  <div className="chat-quote-card">
                                    {msg.quote && quoteBadge ? (
                                      <>
                                        <div className="chat-quote-card-top">
                                          <div className="chat-quote-number tabular">
                                            {msg.quote.orderNumber ?? msg.quote.quoteNumber}
                                          </div>
                                          <span
                                            className={`badge ${quoteBadge.badgeClass}`}
                                          >
                                            {quoteBadge.label}
                                          </span>
                                        </div>
                                        <div className="chat-quote-client">
                                          {msg.quote.clientName}
                                          {msg.quote.orderNumber ? (
                                            <span
                                              className="tabular"
                                              style={{
                                                fontSize: 11,
                                                color: "var(--ink-muted)",
                                                marginLeft: 6,
                                                fontWeight: 400,
                                              }}
                                            >
                                              ({msg.quote.quoteNumber})
                                            </span>
                                          ) : null}
                                        </div>
                                        <div className="chat-quote-meta">
                                          <span className="chat-quote-total tabular">
                                            {formatCurrency(
                                              msg.quote.total,
                                              msg.quote.currency
                                            )}
                                          </span>
                                          <span className="chat-quote-currency">
                                            {msg.quote.currency}
                                          </span>
                                        </div>
                                        <Link
                                          href={`/cotizaciones/${msg.quote.id}`}
                                          className="btn btn-primary btn-sm chat-quote-open-btn"
                                        >
                                          Abrir cotización
                                        </Link>
                                      </>
                                    ) : (
                                      <div className="chat-quote-missing">
                                        Cotización compartida ya no está disponible.
                                      </div>
                                    )}
                                  </div>
                                )}

                                {msg.body ? (
                                  <div className="chat-bubble-body">
                                    <span>{msg.body}</span>
                                    <span
                                      className="chat-bubble-time-spacer"
                                      aria-hidden="true"
                                    >
                                      {timeLabel}
                                    </span>
                                    <span className="chat-bubble-time tabular">
                                      {timeLabel}
                                    </span>
                                  </div>
                                ) : (
                                  <div className="chat-bubble-media-time tabular">
                                    {timeLabel}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </React.Fragment>
                    ))}
                    <div ref={messagesEndRef} />
                  </div>
                )}
              </div>

              {/* Vista previa de cotización antes de enviar */}
              {pendingQuote && (
                <div
                  className="chat-attachment-preview"
                  aria-label="Vista previa del adjunto"
                >
                  <div className="chat-preview-card">
                    <div className="chat-preview-quote-icon" aria-hidden="true">
                      COT
                    </div>
                    <div className="chat-preview-meta">
                      <div className="chat-preview-title tabular">
                        {pendingQuote.orderNumber ?? pendingQuote.quoteNumber} ·{" "}
                        {pendingQuote.clientName}
                      </div>
                      <div className="chat-preview-sub tabular">
                        {formatCurrency(
                          pendingQuote.total,
                          pendingQuote.currency
                        )}{" "}
                        ({pendingQuote.currency}) ·{" "}
                        {getQuoteStatusBadge(pendingQuote.status).label}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm chat-preview-remove-btn"
                      aria-label="Quitar cotización"
                      onClick={() => {
                        setPendingQuote(null);
                        setDraft((prev) =>
                          prev === DEFAULT_QUOTE_MESSAGE_SELLER ||
                          prev === DEFAULT_QUOTE_MESSAGE_ADMIN
                            ? ""
                            : prev
                        );
                      }}
                    >
                      Quitar
                    </button>
                  </div>
                </div>
              )}

              <form onSubmit={handleSend} className="chat-composer">
                {activeThread.type !== "GRUPAL" && (
                  <button
                    type="button"
                    className={`chat-attach-btn ${
                      pendingQuote ? "is-active" : ""
                    }`}
                    aria-label="Compartir cotización"
                    title="Compartir cotización"
                    disabled={sending}
                    onClick={handleOpenQuotePicker}
                  >
                    <svg
                      width="19"
                      height="19"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                      <polyline points="14 2 14 8 20 8" />
                      <line x1="8" y1="13" x2="16" y2="13" />
                      <line x1="8" y1="17" x2="13" y2="17" />
                    </svg>
                  </button>
                )}

                <textarea
                  ref={composerRef}
                  rows={1}
                  className="field-input chat-composer-input"
                  placeholder={
                    pendingQuote
                      ? "Edita el mensaje o envía..."
                      : "Escribir mensaje..."
                  }
                  aria-label={`Escribir mensaje en ${activeThread.title}`}
                  value={draft}
                  disabled={sending}
                  onChange={(e) => {
                    setDraft(e.target.value);
                    e.target.style.height = "auto";
                    e.target.style.height = `${Math.min(
                      e.target.scrollHeight,
                      112
                    )}px`;
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void handleSend(e);
                    }
                  }}
                />
                <button
                  type="submit"
                  className="chat-send-btn"
                  aria-label={sending ? "Enviando mensaje" : "Enviar"}
                  title="Enviar"
                  disabled={!canSend}
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <line x1="22" y1="2" x2="11" y2="13" />
                    <polygon points="22 2 15 22 11 13 2 9 22 2" />
                  </svg>
                  <span className="sr-only">
                    {sending ? "Enviando..." : "Enviar"}
                  </span>
                </button>
              </form>
            </>
          ) : (
            <div className="chat-empty-state">
              <span className="chat-empty-icon" aria-hidden="true">
                <svg
                  width="30"
                  height="30"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                </svg>
              </span>
              <div className="chat-empty-title">Selecciona una conversación</div>
              <p className="chat-empty-text">
                Elige un hilo de la lista para ver los mensajes.
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Modal buscador de cotizaciones propias */}
      {quoteModalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="chat-quote-picker-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setQuoteModalOpen(false);
          }}
        >
          <div className="modal-card chat-quote-modal">
            <div className="modal-header">
              <div>
                <h2 id="chat-quote-picker-title" className="card-title">
                  Compartir cotización
                </h2>
                <p className="chat-modal-subtitle">
                  {currentUser.role === "ADMIN"
                    ? "Selecciona cualquier cotización registrada."
                    : "Solo aparecen tus cotizaciones asignadas."}
                </p>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm chat-modal-close-btn"
                aria-label="Cerrar selector de cotizaciones"
                onClick={() => setQuoteModalOpen(false)}
              >
                Cerrar
              </button>
            </div>

            <div className="modal-body">
              <div className="field-group" style={{ marginBottom: 12 }}>
                <label htmlFor="chat-quote-search" className="sr-only">
                  Buscar cotización
                </label>
                <input
                  id="chat-quote-search"
                  type="search"
                  className="field-input"
                  placeholder="Buscar por orden (SO-...), COT-... o cliente..."
                  value={quoteSearch}
                  autoFocus
                  onChange={(e) => setQuoteSearch(e.target.value)}
                />
              </div>

              {quotesError && (
                <div className="error-box" style={{ marginBottom: 12 }}>
                  {quotesError}
                </div>
              )}

              <div className="chat-quote-picker-list">
                {loadingQuotes ? (
                  <div className="empty-inline-note" style={{ padding: 16 }}>
                    Buscando cotizaciones...
                  </div>
                ) : quoteOptions.length === 0 ? (
                  <div className="empty-inline-note" style={{ padding: 16 }}>
                    No se encontraron cotizaciones con ese criterio.
                  </div>
                ) : (
                  quoteOptions.map((qItem) => {
                    const badge = getQuoteStatusBadge(qItem.status);
                    return (
                      <button
                        key={qItem.id}
                        type="button"
                        className="chat-quote-picker-item"
                        onClick={() => handlePickQuote(qItem)}
                      >
                        <div className="chat-quote-picker-top">
                          <span className="chat-quote-number tabular">
                            {qItem.orderNumber ?? qItem.quoteNumber}
                            {qItem.orderNumber ? (
                              <span
                                style={{
                                  fontSize: 11,
                                  color: "var(--ink-muted)",
                                  marginLeft: 6,
                                  fontWeight: 400,
                                }}
                              >
                                ({qItem.quoteNumber})
                              </span>
                            ) : null}
                          </span>
                          <span className={`badge ${badge.badgeClass}`}>
                            {badge.label}
                          </span>
                        </div>
                        <div className="chat-quote-picker-client">
                          {qItem.clientName}
                        </div>
                        <div className="chat-quote-picker-bottom tabular">
                          <span>
                            {formatCurrency(qItem.total, qItem.currency)}
                          </span>
                          <span className="chat-quote-currency">
                            {qItem.currency}
                          </span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
