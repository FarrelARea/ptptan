import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin";
import { createEvent } from "@/lib/admin-service";

export const dynamic = "force-dynamic";

/** GET /api/admin/events — list events (admin only, x-admin-key). */
export async function GET(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  try {
    const events = await prisma.event.findMany({
      orderBy: [{ eventDate: "desc" }],
      select: {
        id: true,
        title: true,
        venueName: true,
        eventDate: true,
        endTime: true,
        pricePerPerson: true,
        capacity: true,
        status: true,
        createdAt: true,
      },
    });
    return NextResponse.json({ ok: true, data: events });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "DB error" },
      { status: 500 }
    );
  }
}

type CreateEventBody = {
  title?: string;
  venueName?: string;
  eventDate?: string;
  endTime?: string | null;
  pricePerPerson?: number | string;
  capacity?: number | string;
  inclusions?: string | null;
  terms?: string | null;
  status?: "draft" | "published";
};

/** POST /api/admin/events — create event (count-only capacity). */
export async function POST(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;

  const body = (await req.json().catch(() => null)) as CreateEventBody | null;
  if (!body) {
    return NextResponse.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const title = (body.title ?? "").trim();
  const venueName = (body.venueName ?? "").trim();
  if (!title || !venueName || !body.eventDate) {
    return NextResponse.json(
      { ok: false, error: "title, venueName dan eventDate wajib diisi" },
      { status: 400 }
    );
  }

  const endTime = body.endTime ?? null;
  if (endTime && new Date(endTime) <= new Date(body.eventDate)) {
    return NextResponse.json(
      { ok: false, error: "endTime harus setelah eventDate" },
      { status: 400 }
    );
  }

  const price = Number(body.pricePerPerson);
  const capacity = Number(body.capacity);
  if (!Number.isFinite(price) || price <= 0) {
    return NextResponse.json({ ok: false, error: "pricePerPerson harus > 0" }, { status: 400 });
  }
  if (!Number.isFinite(capacity) || capacity < 1) {
    return NextResponse.json(
      { ok: false, error: "capacity harus bilangan bulat minimal 1" },
      { status: 400 }
    );
  }

  try {
    const event = await createEvent({
      title,
      venueName,
      eventDate: body.eventDate,
      endTime,
      pricePerPerson: price,
      capacity,
      inclusions: body.inclusions ?? null,
      terms: body.terms ?? null,
      status: body.status ?? "draft",
    });
    return NextResponse.json({ ok: true, data: event }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "DB error" },
      { status: 500 }
    );
  }
}

