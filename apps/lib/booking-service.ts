// Core domain logic for customer bookings: hold slot + settle payment.
// Structured so mock simulate and real webhook share the same settleBooking() path.

import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { generateBookingCode } from "@/lib/codes";

// ---------------------------------------------------------------------------
// Gateway check — mock endpoints disabled when real gateway is configured
// ---------------------------------------------------------------------------

export function gatewayIsConfigured(): boolean {
  return !!(process.env.MIDTRANS_SERVER_KEY || process.env.XENDIT_CALLBACK_TOKEN);
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type HoldInput = {
  eventId: string;
  slotId: string;
  fullName: string;
  phoneNumber: string;
  paymentType: "dp" | "full";
  isSecret?: boolean;
};

export type HoldResult = {
  bookingId: string;
  bookingCode: string;
  paymentType: "dp" | "full";
  totalAmount: number;
  payableAmount: number;
  expiresAt: Date;
};

export type SettleResult = {
  bookingId: string;
  bookingCode: string;
  eventTitle: string;
  seatLabel: string;
  fullName: string;
  isSecret: boolean;
  paymentType: "dp" | "full";
  totalAmount: number;
  paidAmount: number;
  bookingStatus: string;
  slotId: string;
  phoneNumber: string;
};

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

const PHONE_RE = /^\+?[1-9]\d{8,14}$/;

export function validateHoldInput(input: Partial<HoldInput>): { ok: true } | { ok: false; error: string } {
  if (!input.eventId) return { ok: false, error: "eventId wajib diisi" };
  if (!input.slotId) return { ok: false, error: "slotId wajib diisi" };
  if (!input.fullName || input.fullName.trim().length < 2 || input.fullName.trim().length > 120) {
    return { ok: false, error: "Nama lengkap harus 2–120 karakter" };
  }
  if (!input.phoneNumber || !PHONE_RE.test(input.phoneNumber)) {
    return { ok: false, error: "Nomor WhatsApp tidak valid (contoh: +6281234567890)" };
  }
  if (input.paymentType !== "dp" && input.paymentType !== "full") {
    return { ok: false, error: "paymentType harus dp atau full" };
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// holdSlot — atomic slot claim (docs C.2.1a)
// ---------------------------------------------------------------------------

export async function holdSlot(input: HoldInput): Promise<HoldResult> {
  // 1) Find-or-create user by phone (guest mode)
  const user = await prisma.user.upsert({
    where: { phoneNumber: input.phoneNumber },
    update: { fullName: input.fullName.trim() },
    create: {
      fullName: input.fullName.trim(),
      phoneNumber: input.phoneNumber,
      role: "guest",
    },
  });

  // 2) Load event to compute payable amount + validate status
  const event = await prisma.event.findUnique({ where: { id: input.eventId } });
  if (!event) throw new Error("Event tidak ditemukan");
  if (event.status !== "published" && event.status !== "active") {
    throw new Error("Event tidak tersedia untuk pemesanan");
  }

  const totalAmount = event.pricePerPerson;
  const payableAmount = input.paymentType === "dp" ? event.minDpAmount : totalAmount;

  return prisma.$transaction(async (tx) => {
    // 3) Atomic slot claim (docs C.2.1a)
    const claim = await tx.slot.updateMany({
      where: {
        id: input.slotId,
        OR: [
          { status: "available" },
          { status: "locked", lockedUntil: { lt: new Date() } },
        ],
      },
      data: {
        status: "locked",
        lockedUntil: new Date(Date.now() + 15 * 60 * 1000),
        version: { increment: 1 },
      },
    });

    if (claim.count === 0) {
      throw Object.assign(new Error("Kursi ini baru saja diambil orang lain."), { code: "slot_taken" });
    }

    // 4) Create booking (status hold)
    const booking = await tx.booking.create({
      data: {
        bookingCode: generateBookingCode(),
        userId: user.id,
        eventId: input.eventId,
        slotId: input.slotId,
        paymentType: input.paymentType,
        isSecret: input.isSecret ?? false,
        totalAmount,
        paidAmount: 0,
        bookingStatus: "hold",
      },
    });

    // 5) Create payment (initialized)
    await tx.payment.create({
      data: {
        bookingId: booking.id,
        idempotencyKey: crypto.randomUUID(),
        amount: payableAmount,
        status: "initialized",
      },
    });

    // 6) Audit trail
    await tx.bookingAudit.create({
      data: {
        bookingId: booking.id,
        action: "hold_created",
        payload: { fullName: input.fullName, phone: input.phoneNumber },
      },
    });

    return {
      bookingId: booking.id,
      bookingCode: booking.bookingCode,
      paymentType: input.paymentType,
      totalAmount,
      payableAmount,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    };
  });
}

// ---------------------------------------------------------------------------
// settleBooking — idempotent settlement (shared by mock + future webhook)
// ---------------------------------------------------------------------------

export async function settleBooking(
  bookingId: string,
  paymentMethod = "qris"
): Promise<SettleResult> {
  return prisma.$transaction(async (tx) => {
    // 1) Load booking with related data
    const booking = await tx.booking.findUnique({
      where: { id: bookingId },
      include: { event: true, user: true, slot: { include: { sofa: true } } },
    });
    if (!booking) throw new Error("Booking tidak ditemukan");

    // 2) Idempotent: if already confirmed, no-op
    if (booking.bookingStatus === "confirmed") {
      return buildSettleResult(booking, paymentMethod);
    }

    // 3) Find the first pending/initialized payment for this booking
    const payment = await tx.payment.findFirst({
      where: { bookingId, status: { in: ["initialized", "pending"] } },
    });
    if (!payment) throw new Error("Tidak ada payment yang bisa diproses");

    const now = new Date();

    // 4) Mark payment settled
    await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: "settled",
        paymentMethod,
        paidAt: now,
      },
    });

    // 5) Compute new paid total + confirm if ≥ minDp
    const newPaid = Math.min(booking.totalAmount, booking.paidAmount + payment.amount);
    const confirmed = newPaid >= booking.event.minDpAmount;

    // 6) Update booking
    await tx.booking.update({
      where: { id: bookingId },
      data: {
        bookingStatus: confirmed ? "confirmed" : "pending_payment",
        paidAmount: newPaid,
        confirmedAt: confirmed ? now : null,
      },
    });

    // 7) Mark slot as booked
    if (confirmed) {
      await tx.slot.update({
        where: { id: booking.slotId },
        data: { status: "booked", isSecret: booking.isSecret },
      });
    }

    // 8) Create WA outbox entry
    if (confirmed) {
      await tx.waOutbox.create({
        data: {
          bookingId,
          template: "e_ticket",
          toPhone: booking.user.phoneNumber,
        },
      });
    }

    // 9) Audit trail
    await tx.bookingAudit.create({
      data: { bookingId, action: "payment_settled", payload: { paymentMethod, amount: payment.amount } },
    });
    if (confirmed) {
      await tx.bookingAudit.create({
        data: { bookingId, action: "booking_confirmed", payload: {} },
      });
    }

    return buildSettleResult(
      { ...booking, bookingStatus: confirmed ? "confirmed" : "pending_payment", paidAmount: newPaid },
      paymentMethod
    );
  });
}

function buildSettleResult(
  booking: {
    id: string;
    bookingCode: string;
    paymentType: string;
    totalAmount: number;
    paidAmount: number;
    bookingStatus: string;
    slotId: string;
    isSecret: boolean;
    event: { title: string };
    user: { fullName: string; phoneNumber: string };
    slot: { sofa: { sofaName: string; position: number }; slotNumber: number };
  },
  paymentMethod: string
): SettleResult {
  return {
    bookingId: booking.id,
    bookingCode: booking.bookingCode,
    eventTitle: booking.event.title,
    seatLabel: `${booking.slot.sofa.sofaName} · Seat ${String(booking.slot.slotNumber).padStart(2, "0")}`,
    fullName: booking.user.fullName,
    isSecret: booking.isSecret,
    paymentType: booking.paymentType as "dp" | "full",
    totalAmount: booking.totalAmount,
    paidAmount: booking.paidAmount,
    bookingStatus: booking.bookingStatus,
    slotId: booking.slotId,
    phoneNumber: booking.user.phoneNumber,
  };
}
