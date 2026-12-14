import React from "react";
import { requirePageUser } from "@/lib/auth";
import { findAuthorizedQuote } from "@/lib/access";
import { listAuthorizedThreadsForUser, type ChatQuoteCard } from "@/lib/chat";
import { AppShell } from "@/components/AppShell";
import { ChatWorkspace } from "@/components/ChatWorkspace";

export const dynamic = "force-dynamic";

export default async function MensajesPage({
  searchParams,
}: {
  searchParams?: { shareQuoteId?: string };
}) {
  const user = await requirePageUser();
  const { threads } = await listAuthorizedThreadsForUser(user);

  let initialShareQuote: ChatQuoteCard | null = null;
  const shareQuoteId = searchParams?.shareQuoteId?.trim();
  if (shareQuoteId) {
    const { quote } = await findAuthorizedQuote(shareQuoteId, user);
    if (quote) {
      initialShareQuote = {
        id: quote.id,
        quoteNumber: quote.quoteNumber,
        orderNumber: quote.orderNumber,
        clientId: quote.clientId,
        clientName: quote.client.name,
        status: quote.status,
        currency: quote.currency,
        total: quote.total,
      };
    }
  }

  return (
    <AppShell user={user}>
      <ChatWorkspace
        currentUser={user}
        initialThreads={threads}
        initialShareQuote={initialShareQuote}
      />
    </AppShell>
  );
}
