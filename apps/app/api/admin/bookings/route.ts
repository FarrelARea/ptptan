import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin";

export const dynamic = "force-dynamic";

/** GET /api/admin/bookings?eventId=&status= — list bookings (admin only). */
export async function GET(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  try {
    const { searchParams } = req.nextUrl;
    const eventId = searchParams.get("eventId") ?? undefined;
    const status = searchParams.get("status") ?? undefined;

    const bookings = await prisma.booking.findMany({
      where: {
        ...(eventId ? { eventId } : {}),
        ...(status ? { bookingStatus: status as never } : {}),
      },
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { fullName: true, phoneNumber: true } },
        event: { select: { id: true, title: true } },
        slot: { include: { sofa: { select: { sofaName: true, position: true } } } },
        payments: { orderBy: { createdAt: "asc" } },
      },
    });
    return NextResponse.json({ ok: true, data: bookings });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "DB error" },
      { status: 500 }
    );
  }
}
