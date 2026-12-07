import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { clientOwnerScope } from "@/lib/auth";
import { requireChatApiAuth, type ChatQuoteCard } from "@/lib/chat";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { user, error } = await requireChatApiAuth();
  if (error || !user) return error!;

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") ?? "").trim();

  const ownerScope = clientOwnerScope(user);
  const searchConditions: Prisma.QuoteWhereInput[] = [
    { quoteNumber: { contains: q, mode: "insensitive" } },
    { orderNumber: { contains: q, mode: "insensitive" } },
    { notes: { contains: q, mode: "insensitive" } },
    { client: { name: { contains: q, mode: "insensitive" } } },
    { client: { contactName: { contains: q, mode: "insensitive" } } },
  ];
  // La búsqueda por NCF es solo para administradores.
  if (user.role === "ADMIN") {
    searchConditions.push({
      invoices: {
        some: { ncf: { contains: q, mode: "insensitive" } },
      },
    });
  }
  const where: Prisma.QuoteWhereInput = q
    ? {
        AND: [{ client: ownerScope }, { OR: searchConditions }],
      }
    : { client: ownerScope };

  const rows = await prisma.quote.findMany({
    where,
    orderBy: [{ issueDate: "desc" }, { createdAt: "desc" }],
    take: 30,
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

  const quotes: ChatQuoteCard[] = rows.map((item) => ({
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
