// GET /api/auth/me — returns the current logged-in user (or null). Client-safe.
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/dal";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: true, data: null });
  return NextResponse.json({ ok: true, data: user });
}
