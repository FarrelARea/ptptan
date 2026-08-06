// GET /api/v1/events/[id] — public masked seat map (docs B.5.1).
import { NextRequest, NextResponse } from "next/server";
import { getSiteEvent } from "@/lib/site-queries";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const res = await getSiteEvent(id);

  if (!res.ok) {
    const status = res.error === "NOT_FOUND" ? 404 : 500;
    return NextResponse.json({ ok: false, error: res.error }, { status });
  }

  return NextResponse.json({ ok: true, data: res.data });
}
