// Shared admin mutation logic. Plain module: imported by API route handlers
// (guarded by x-admin-key) and by Server Actions (run server-side, so the
// ADMIN_KEY env never reaches the browser).
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getOrCreateAdminUser } from "@/lib/admin";

export type CreateEventInput = {
  title: string;
  venueName: string;
  eventDate: string;
  endTime?: string | null;
  pricePerPerson: number;
  minDpAmount: number;
  inclusions?: string | null;
  terms?: string | null;
  status?: "draft" | "published";
  sofas?: { sofaName?: string; capacity?: number }[];
};

export type PatchEventInput = {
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

export type OverrideAction = "settle" | "release" | "cancel" | "refund";

export async function createEvent(input: CreateEventInput) {
  const admin = await getOrCreateAdminUser();
  return prisma.$transaction(async (tx) => {
    const sofas = Array.isArray(input.sofas) && input.sofas.length > 0
      ? input.sofas
      : [{ sofaName: "SOFA 1", capacity: 8 }];

    return tx.event.create({
      data: {
        createdBy: admin.id,
        title: input.title,
        venueName: input.venueName,
        eventDate: new Date(input.eventDate),
        endTime: input.endTime ? new Date(input.endTime) : null,
        pricePerPerson: input.pricePerPerson,
        minDpAmount: input.minDpAmount,
        inclusions: input.inclusions?.trim() || null,
        terms: input.terms?.trim() || null,
        status: input.status ?? "draft",
        sofas: {
          create: sofas.map((sofa, i) => {
            const capacity = Math.min(50, Math.max(1, Math.round(sofa.capacity ?? 1)));
            return {
              sofaName: (sofa.sofaName ?? "").trim() || `SOFA ${i + 1}`,
              capacity,
              position: i,
              slots: {
                create: Array.from({ length: capacity }, (_, j) => ({
                  slotNumber: j + 1,
                })),
              },
            };
          }),
        },
      },
      include: { sofas: { include: { _count: { select: { slots: true } } } } },
    });
  });
}

export async function updateEvent(id: string, patch: PatchEventInput) {
  return prisma.event.update({
    where: { id },
    data: {
      ...(patch.status ? { status: patch.status } : {}),
      ...(patch.title !== undefined ? { title: patch.title } : {}),
      ...(patch.venueName !== undefined ? { venueName: patch.venueName } : {}),
      ...(patch.eventDate ? { eventDate: new Date(patch.eventDate) } : {}),
      ...(patch.endTime !== undefined
        ? { endTime: patch.endTime ? new Date(patch.endTime) : null }
        : {}),
      ...(patch.pricePerPerson !== undefined ? { pricePerPerson: patch.pricePerPerson } : {}),
      ...(patch.minDpAmount !== undefined ? { minDpAmount: patch.minDpAmount } : {}),
      ...(patch.inclusions !== undefined ? { inclusions: patch.inclusions } : {}),
      ...(patch.terms !== undefined ? { terms: patch.terms } : {}),
    },
  });
}

export async function deleteEvent(id: string) {
  return prisma.event.delete({ where: { id } });
}

/**
 * Auto-close events whose end time has passed. Called lazily on admin reads and
 * periodically by the cron route (`/api/cron/close-expired-events`). A single
 * `updateMany` — no-op when nothing is expired, idempotent by construction.
 */
export async function autoCloseExpiredEvents() {
  const now = new Date();
  return prisma.event.updateMany({
    where: { status: { in: ["published", "active"] }, endTime: { lte: now } },
    data: { status: "closed" },
  });
}

/** Admin override with audit trail, per docs/03-concurrency-api.md §C.5. */
export async function overrideBooking(id: string, action: OverrideAction, note = "") {
  const booking = await prisma.booking.findUnique({
    where: { id },
    include: { slot: true },
  });
  if (!booking) throw new Error("Booking not found");

  const now = new Date();
  const audit = (tx: Prisma.TransactionClient, a: string) =>
    tx.bookingAudit.create({
      data: { bookingId: id, action: a as never, payload: { note, via: "admin" } },
    });

  switch (action) {
    case "settle": {
      return prisma.$transaction(async (tx) => {
        await tx.payment.updateMany({
          where: { bookingId: id, status: { in: ["pending", "initialized"] } },
          data: { status: "settled", paidAt: now },
        });
        await tx.booking.update({
          where: { id },
          data: { bookingStatus: "confirmed", paidAmount: booking.totalAmount, confirmedAt: now },
        });
        await tx.slot.update({
          where: { id: booking.slotId },
          data: { status: "booked", isSecret: booking.isSecret },
        });
        await audit(tx, "payment_settled");
        await audit(tx, "booking_confirmed");
        await audit(tx, "admin_override");
      });
    }
    case "release": {
      return prisma.$transaction(async (tx) => {
        await tx.booking.update({ where: { id }, data: { bookingStatus: "cancelled" } });
        await tx.slot.update({
          where: { id: booking.slotId },
          data: { status: "available", lockedUntil: null },
        });
        await audit(tx, "hold_released");
      });
    }
    case "cancel": {
      return prisma.$transaction(async (tx) => {
        await tx.booking.update({ where: { id }, data: { bookingStatus: "cancelled" } });
        await tx.slot.update({
          where: { id: booking.slotId },
          data: { status: "available", lockedUntil: null },
        });
        await audit(tx, "booking_cancelled");
      });
    }
    case "refund": {
      return prisma.$transaction(async (tx) => {
        await tx.payment.updateMany({
          where: { bookingId: id, status: "settled" },
          data: { status: "refunded" },
        });
        await tx.booking.update({ where: { id }, data: { bookingStatus: "refunded" } });
        await tx.slot.update({
          where: { id: booking.slotId },
          data: { status: "available", lockedUntil: null },
        });
        await audit(tx, "refund_issued");
        await audit(tx, "admin_override");
      });
    }
  }
}
