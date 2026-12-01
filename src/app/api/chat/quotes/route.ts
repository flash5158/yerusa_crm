import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { clientOwnerScope } from "@/lib/auth";
import { requireChatApiAuth, type ChatQuoteCard } from "@/lib/chat";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { user, error } = await requireChatApiAuth();
  if (error || !user) return error!;

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") ?? "").trim().toLowerCase();

  const rows = await prisma.quote.findMany({
    where: {
      client: clientOwnerScope(user),
    },
    orderBy: [{ issueDate: "desc" }, { createdAt: "desc" }],
    take: 60,
    select: {
      id: true,
      quoteNumber: true,
      orderNumber: true,
      clientId: true,
      status: true,
      currency: true,
      total: true,
      issueDate: true,
      client: {
        select: {
          name: true,
          contactName: true,
        },
      },
    },
  });

  const filtered = q
    ? rows.filter((item) => {
        const haystack = [
          item.quoteNumber,
          item.orderNumber ?? "",
          item.client.name,
          item.client.contactName ?? "",
        ]
          .join(" ")
          .toLowerCase();
        return haystack.includes(q);
      })
    : rows;

  const quotes: ChatQuoteCard[] = filtered.slice(0, 30).map((item) => ({
    id: item.id,
    quoteNumber: item.quoteNumber,
    orderNumber: item.orderNumber,
    clientId: item.clientId,
    clientName: item.client.name,
    status: item.status,
    currency: item.currency,
    total: item.total,
  }));

  return NextResponse.json({ quotes });
}
