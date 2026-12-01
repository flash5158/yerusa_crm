import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/session";

export async function POST(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const payload = await verifySessionToken(token);
  if (payload?.userId) {
    await prisma.user.updateMany({
      where: { id: payload.userId },
      data: { tokenVersion: { increment: 1 } },
    });
  }

  const forwardedProto = request.headers.get("x-forwarded-proto");
  const isHttps =
    forwardedProto === "https" || request.url.startsWith("https://");

  const response = NextResponse.json({ ok: true });
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure:
      isHttps ||
      process.env.COOKIE_SECURE === "true" ||
      process.env.NODE_ENV === "production",
    maxAge: 0,
  });
  return response;
}
