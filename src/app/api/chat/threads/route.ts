import { NextResponse } from "next/server";
import {
  listAuthorizedThreadsForUser,
  requireChatApiAuth,
} from "@/lib/chat";

export const dynamic = "force-dynamic";

export async function GET() {
  const { user, error } = await requireChatApiAuth();
  if (error || !user) return error!;

  const { threads, totalUnread } = await listAuthorizedThreadsForUser(user);
  return NextResponse.json({ threads, totalUnread });
}
