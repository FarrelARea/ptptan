// POST /api/v1/bookings/hold — atomic slot lock (docs C.2.1a, C.4).
import { NextRequest, NextResponse } from "next/server";
import { holdSlot, validateHoldInput } from "@/lib/booking-service";

export const dynamic = "force-dynamic";

type HoldBody = {
  event_id?: string;
  slot_id?: string;
  full_name?: string;
  phone_number?: string;
  payment_type?: "dp" | "full";
  is_secret?: boolean;
};

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as HoldBody | null;
  if (!body) {
    return NextResponse.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const input = {
    eventId: body.event_id,
    slotId: body.slot_id,
    fullName: body.full_name,
    phoneNumber: body.phone_number,
    paymentType: body.payment_type,
    isSecret: body.is_secret ?? false,
  };

  const validation = validateHoldInput(input);
  if (!validation.ok) {
    return NextResponse.json({ ok: false, error: validation.error }, { status: 422 });
  }

  // Validation guarantees required fields are present
  const holdInput = input as import("@/lib/booking-service").HoldInput;

  try {
    const result = await holdSlot(holdInput);
    return NextResponse.json(
      { ok: true, data: result },
      { status: 201 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const code = (err as { code?: string }).code;

    if (code === "slot_taken") {
      return NextResponse.json(
        { ok: false, error: "Kursi ini baru saja diambil orang lain.", code: "slot_taken" },
        { status: 409 }
      );
    }

    return NextResponse.json(
      { ok: false, error: message },
      { status: 400 }
    );
  }
}
