// POST /api/v1/payments/simulate — mock webhook settlement.
// Disabled when a real gateway (MIDTRANS/XENDIT) is configured.
import { NextRequest, NextResponse } from "next/server";
import { settleBooking, gatewayIsConfigured } from "@/lib/booking-service";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (gatewayIsConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Simulasi tidak tersedia — gateway sudah dikonfigurasi" },
      { status: 404 }
    );
  }

  const body = (await req.json().catch(() => null)) as {
    booking_id?: string;
    payment_method?: string;
  } | null;

  if (!body?.booking_id) {
    return NextResponse.json(
      { ok: false, error: "booking_id wajib diisi" },
      { status: 400 }
    );
  }

  try {
    const result = await settleBooking(body.booking_id, body.payment_method ?? "qris");
    return NextResponse.json({ ok: true, data: result });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
