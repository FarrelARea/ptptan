// GET /api/v1/bookings/resume?booking_id=... — resume an active hold / pending payment.
// Lets a customer (guest via localStorage, or logged-in via account) pick up an
// in-progress booking and continue to payment without restarting the flow.
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const bookingId = req.nextUrl.searchParams.get("booking_id");
  if (!bookingId) {
    return NextResponse.json(
      { ok: false, error: "booking_id wajib diisi" },
      { status: 400 }
    );
  }

  try {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: { event: true },
    });
    if (!booking) {
      return NextResponse.json({ ok: false, error: "Booking tidak ditemukan" }, { status: 404 });
    }

    const remaining = Math.max(0, booking.totalAmount - booking.paidAmount);

    return NextResponse.json({
      ok: true,
      data: {
        bookingId: booking.id,
        bookingCode: booking.bookingCode,
        quantity: booking.quantity,
        totalAmount: booking.totalAmount,
        paidAmount: booking.paidAmount,
        payableAmount: remaining,
        expiresAt: booking.expiredAt?.toISOString() ?? null,
        bookingStatus: booking.bookingStatus,
        event: {
          id: booking.event.id,
          title: booking.event.title,
          venueName: booking.event.venueName,
          eventDate: booking.event.eventDate.toISOString(),
          pricePerPerson: booking.event.pricePerPerson,
        },
      },
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "DB error" },
      { status: 500 }
    );
  }
}
