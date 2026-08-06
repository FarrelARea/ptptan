import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin";
import { deleteEvent, updateEvent } from "@/lib/admin-service";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/admin/events/:id — single event + sofas + slots. */
export async function GET(_req: NextRequest, ctx: Ctx) {
  const denied = requireAdmin(_req);
  if (denied) return denied;
  const { id } = await ctx.params;
  try {
    const event = await prisma.event.findUnique({
      where: { id },
      include: {
        sofas: {
          orderBy: { position: "asc" },
          include: { slots: { orderBy: { slotNumber: "asc" } } },
        },
      },
    });
    if (!event) return NextResponse.json({ ok: false, error: "Event not found" }, { status: 404 });
    return NextResponse.json({ ok: true, data: event });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "DB error" },
      { status: 500 }
    );
  }
}

type PatchEventBody = {
  status?: "draft" | "published" | "active" | "closed" | "cancelled";
  title?: string;
  venueName?: string;
  eventDate?: string;
  endTime?: string | null;
  pricePerPerson?: number;
  minDpAmount?: number;
  inclusions?: string | null;
  terms?: string | null;
};

/** PATCH /api/admin/events/:id — update status (publish/close/cancel) or fields. */
export async function PATCH(req: NextRequest, ctx: Ctx) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => null)) as PatchEventBody | null;
  if (!body) return NextResponse.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });

  try {
    const event = await updateEvent(id, body);
    return NextResponse.json({ ok: true, data: event });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "DB error" },
      { status: 500 }
    );
  }
}

/** DELETE /api/admin/events/:id — cascade deletes sofas/slots (and bookings). */
export async function DELETE(req: NextRequest, ctx: Ctx) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const { id } = await ctx.params;
  try {
    await deleteEvent(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "DB error" },
      { status: 500 }
    );
  }
}

