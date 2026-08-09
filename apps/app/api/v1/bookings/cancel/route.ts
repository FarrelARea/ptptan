// POST /api/v1/bookings/cancel — customer releases their own hold / pending booking.
// Frees the held capacity immediately (cancelled bookings are excluded from the
// active-capacity aggregation). Ownership is verified by phone number.
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

type CancelBody = {
  booking_id?: string;
  phone_number?: string;
};

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as CancelBody | null;
  if (!body?.booking_id || !body.phone_number) {
    return NextResponse.json(
      { ok: false, error: "booking_id dan phone_number wajib diisi" },
      { status: 400 }
    );
  }

  try {
    const booking = await prisma.booking.findUnique({
      where: { id: body.booking_id },
      include: { user: true },
    });
    if (!booking) {
      return NextResponse.json({ ok: false, error: "Booking tidak ditemukan" }, { status: 404 });
    }

    // Ownership check
    if (booking.user.phoneNumber !== body.phone_number) {
      return NextResponse.json(
        { ok: false, error: "Booking ini bukan milikmu" },
        { status: 403 }
      );
    }

    if (booking.bookingStatus === "confirmed" || booking.bookingStatus === "refunded") {
      return NextResponse.json(
        { ok: false, error: "Booking sudah lunas / selesai, tidak bisa dibatalkan" },
        { status: 409 }
      );
    }

    // No-op if already cancelled
    if (booking.bookingStatus !== "cancelled") {
      const action = booking.bookingStatus === "hold" ? "hold_released" : "booking_cancelled";
      await prisma.$transaction(async (tx) => {
        await tx.booking.update({ where: { id: booking.id }, data: { bookingStatus: "cancelled" } });
        await tx.bookingAudit.create({
          data: { bookingId: booking.id, action, payload: { via: "customer" } },
        });
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "DB error" },
      { status: 500 }
    );
  }
}
