import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";

export async function GET() {
  const { user, error } = await requireApiAuth();
  if (error) return error;
  return NextResponse.json({ user });
}
