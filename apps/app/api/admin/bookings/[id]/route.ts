import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { overrideBooking, type OverrideAction } from "@/lib/admin-service";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

type OverrideBody = { action?: OverrideAction; note?: string };

/**
 * PATCH /api/admin/bookings/:id — admin override with audit trail
 * (docs/03-concurrency-api.md §C.5). Settle / release / cancel / refund.
 */
export async function PATCH(req: NextRequest, ctx: Ctx) {
  const denied = requireAdmin(req);
  if (denied) return denied;

  const { id } = await ctx.params;
  const body = (await req.json().catch(() => null)) as OverrideBody | null;
  const action = body?.action;
  if (!action || !["settle", "release", "cancel", "refund"].includes(action)) {
    return NextResponse.json(
      { ok: false, error: "action harus salah satu dari settle/release/cancel/refund" },
      { status: 400 }
    );
  }

  try {
    await overrideBooking(id, action, body?.note);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const isNotFound = err instanceof Error && err.message === "Booking not found";
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "DB error" },
      { status: isNotFound ? 404 : 500 }
    );
  }
}

