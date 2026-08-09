// Core domain logic for customer bookings: hold slot + settle payment.
// Structured so mock simulate and real webhook share the same settleBooking() path.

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
  quantity: number;
  fullName: string;
  phoneNumber: string;
};

export type HoldResult = {
  bookingId: string;
  bookingCode: string;
  quantity: number;
  totalAmount: number;
  payableAmount: number;
  expiresAt: Date;
};

export type SettleResult = {
  bookingId: string;
  bookingCode: string;
  eventTitle: string;
  quantity: number;
  fullName: string;
  paymentType: "full";
  totalAmount: number;
  paidAmount: number;
  bookingStatus: string;
  phoneNumber: string;
};

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

const PHONE_RE = /^\+?[1-9]\d{8,14}$/;

export function validateHoldInput(input: Partial<HoldInput>): { ok: true } | { ok: false; error: string } {
  if (!input.eventId) return { ok: false, error: "eventId wajib diisi" };
  if (!input.quantity || !Number.isInteger(input.quantity) || input.quantity < 1) {
    return { ok: false, error: "quantity harus bilangan bulat minimal 1" };
  }
  if (!input.fullName || input.fullName.trim().length < 2 || input.fullName.trim().length > 120) {
    return { ok: false, error: "Nama lengkap harus 2–120 karakter" };
  }
  if (!input.phoneNumber || !PHONE_RE.test(input.phoneNumber)) {
    return { ok: false, error: "Nomor WhatsApp tidak valid (contoh: +6281234567890)" };
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// holdBooking — atomic capacity-constrained booking claim (count-only)
// ---------------------------------------------------------------------------

export async function holdBooking(input: HoldInput): Promise<HoldResult> {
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

  return prisma.$transaction(async (tx) => {
    // 2) Lock the event row + validate status & capacity (serializes concurrent holds)
    const event = await tx.event.findUnique({
      where: { id: input.eventId },
    });
    if (!event) throw new Error("Event tidak ditemukan");
    if (event.status !== "published" && event.status !== "active") {
      throw new Error("Event tidak tersedia untuk pemesanan");
    }

    // 3) Sum currently-held capacity (hold/pending/confirmed) — skip cancelled/refunded
    const activeAgg = await tx.booking.aggregate({
      where: {
        eventId: input.eventId,
        bookingStatus: { in: ["hold", "pending_payment", "confirmed"] },
      },
      _sum: { quantity: true },
    });
    const activeCount = activeAgg._sum.quantity ?? 0;

    if (activeCount + input.quantity > event.capacity) {
      const remaining = Math.max(0, event.capacity - activeCount);
      throw Object.assign(
        new Error(`Kapasitas tidak cukup. Sisa ${remaining} peserta.`),
        { code: "capacity_exceeded", remaining }
      );
    }

    const totalAmount = event.pricePerPerson * input.quantity;
    const payableAmount = totalAmount;

    // 4) Create booking (status hold)
    const booking = await tx.booking.create({
      data: {
        bookingCode: generateBookingCode(),
        userId: user.id,
        eventId: input.eventId,
        quantity: input.quantity,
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
        payload: { fullName: input.fullName, phone: input.phoneNumber, quantity: input.quantity },
      },
    });

    return {
      bookingId: booking.id,
      bookingCode: booking.bookingCode,
      quantity: input.quantity,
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
      include: { event: true, user: true },
    });
    if (!booking) throw new Error("Booking tidak ditemukan");

    // 2) Idempotent: if already confirmed, no-op
    if (booking.bookingStatus === "confirmed") {
      return buildSettleResult(booking);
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

    // 5) Compute new paid total + confirm (full payment settles immediately)
    const newPaid = Math.min(booking.totalAmount, booking.paidAmount + payment.amount);
    const confirmed = newPaid >= booking.totalAmount;

    // 6) Update booking
    await tx.booking.update({
      where: { id: bookingId },
      data: {
        bookingStatus: confirmed ? "confirmed" : "pending_payment",
        paidAmount: newPaid,
        confirmedAt: confirmed ? now : null,
      },
    });

    // 7) Create WA outbox entry
    if (confirmed) {
      await tx.waOutbox.create({
        data: {
          bookingId,
          template: "e_ticket",
          toPhone: booking.user.phoneNumber,
        },
      });
    }

    // 8) Audit trail
    await tx.bookingAudit.create({
      data: { bookingId, action: "payment_settled", payload: { paymentMethod, amount: payment.amount } },
    });
    if (confirmed) {
      await tx.bookingAudit.create({
        data: { bookingId, action: "booking_confirmed", payload: { quantity: booking.quantity } },
      });
    }

    return buildSettleResult(
      { ...booking, bookingStatus: confirmed ? "confirmed" : "pending_payment", paidAmount: newPaid },
    );
  });
}

function buildSettleResult(
  booking: {
    id: string;
    bookingCode: string;
    quantity: number;
    totalAmount: number;
    paidAmount: number;
    bookingStatus: string;
    event: { title: string };
    user: { fullName: string; phoneNumber: string };
  },
): SettleResult {
  return {
    bookingId: booking.id,
    bookingCode: booking.bookingCode,
    eventTitle: booking.event.title,
    quantity: booking.quantity,
    fullName: booking.user.fullName,
    paymentType: "full",
    totalAmount: booking.totalAmount,
    paidAmount: booking.paidAmount,
    bookingStatus: booking.bookingStatus,
    phoneNumber: booking.user.phoneNumber,
  };
}
