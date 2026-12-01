import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { findAuthorizedChatThread, requireChatApiAuth } from "@/lib/chat";

export async function POST(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  const { user, error } = await requireChatApiAuth();
  if (error || !user) return error!;

  const { thread, error: threadErr } = await findAuthorizedChatThread(
    params.id,
    user
  );
  if (threadErr || !thread) return threadErr!;

  const now = new Date();
  await prisma.chatThreadRead.upsert({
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

  return NextResponse.json({ ok: true, lastReadAt: now.toISOString() });
}
