import React from "react";
import { requirePageUser } from "@/lib/auth";
import { listAuthorizedThreadsForUser } from "@/lib/chat";
import { AppShell } from "@/components/AppShell";
import { ChatWorkspace } from "@/components/ChatWorkspace";

export const dynamic = "force-dynamic";

export default async function MensajesPage() {
  const user = await requirePageUser();
  const { threads } = await listAuthorizedThreadsForUser(user);

  return (
    <AppShell user={user}>
      <ChatWorkspace currentUser={user} initialThreads={threads} />
    </AppShell>
  );
}
