import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { getDashboardSummary } from "@/lib/dashboard";

export async function GET() {
  const { user, error } = await requireApiAuth();
  if (error) return error;

  const summary = await getDashboardSummary(user);
  return NextResponse.json(summary);
}
