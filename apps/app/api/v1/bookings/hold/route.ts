// POST /api/v1/bookings/hold — atomic capacity-constrained booking (count-only).
import { NextRequest, NextResponse } from "next/server";
import { holdBooking, validateHoldInput } from "@/lib/booking-service";

export const dynamic = "force-dynamic";

type HoldBody = {
  event_id?: string;
  quantity?: number;
  full_name?: string;
  phone_number?: string;
};

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as HoldBody | null;
  if (!body) {
    return NextResponse.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const input = {
    eventId: body.event_id,
    quantity: typeof body.quantity === "number" ? body.quantity : Number(body.quantity) || undefined,
    fullName: body.full_name,
    phoneNumber: body.phone_number,
  };

  const validation = validateHoldInput(input);
  if (!validation.ok) {
    return NextResponse.json({ ok: false, error: validation.error }, { status: 422 });
  }

  // Validation guarantees required fields are present
  const holdInput = input as import("@/lib/booking-service").HoldInput;

  try {
    const result = await holdBooking(holdInput);
    return NextResponse.json(
      { ok: true, data: result },
      { status: 201 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const code = (err as { code?: string }).code;

    if (code === "capacity_exceeded") {
      return NextResponse.json(
        { ok: false, error: message, code: "capacity_exceeded" },
        { status: 409 }
      );
    }

    return NextResponse.json(
      { ok: false, error: message },
      { status: 400 }
    );
  }
}
