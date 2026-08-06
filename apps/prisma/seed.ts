// PTPT Party — demo seed data for the admin panel.
// Run: npm run db:seed  (after npm run db:deploy)
import "dotenv/config";
import { PrismaClient } from "../generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { generateBookingCode } from "../lib/codes";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL ?? "" }),
});

async function main() {
  // Wipe in dependency order
  await prisma.waOutbox.deleteMany();
  await prisma.bookingAudit.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.booking.deleteMany();
  await prisma.slot.deleteMany();
  await prisma.sofa.deleteMany();
  await prisma.event.deleteMany();
  await prisma.user.deleteMany();

  // Users
  const admin = await prisma.user.create({
    data: { fullName: "Admin PTPT", phoneNumber: "+6280000000000", role: "admin" },
  });
  const fajar = await prisma.user.create({ data: { fullName: "Fajar", phoneNumber: "+6281234560001" } });
  const rina = await prisma.user.create({ data: { fullName: "Rina", phoneNumber: "+6281234560002" } });
  const mega = await prisma.user.create({ data: { fullName: "Mega", phoneNumber: "+6281234560003" } });
  const citra = await prisma.user.create({ data: { fullName: "Citra", phoneNumber: "+6281234560004" } });
  const tono = await prisma.user.create({ data: { fullName: "Tono", phoneNumber: "+6281234560005" } });

  // Event 1 — active, fully configured
  const eventDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);

  const event1 = await prisma.event.create({
    data: {
      createdBy: admin.id,
      title: "PARTY BANDUNG — Tech House Night",
      venueName: "Gedung Sate Hall, Bandung",
      eventDate,
      endTime: new Date(eventDate.getTime() + 6 * 60 * 60 * 1000),
      pricePerPerson: 175000,
      minDpAmount: 100000,
      inclusions: "1 Bottle + Mixer + Welcome Drink",
      terms: "Tidak termasuk gate fee. No cancel < 24 jam.",
      status: "active",
      sofas: {
        create: [8, 8, 6].map((capacity, i) => ({
          sofaName: `SOFA ${i + 1}`,
          capacity,
          position: i,
          slots: {
            create: Array.from({ length: capacity }, (_, j) => ({
              slotNumber: j + 1,
            })),
          },
        })),
      },
    },
    include: { sofas: { include: { slots: { orderBy: { slotNumber: "asc" } } } } },
  });

  const [s1, s2, s3] = event1.sofas;

  type BookingInput = {
    user: { id: string };
    sofaSlots: { id: string }[];
    slotIndex: number;
    paymentType: "dp" | "full";
    bookingStatus: "hold" | "pending_payment" | "confirmed" | "cancelled";
    paidAmount?: number;
    paymentStatus?: "initialized" | "pending" | "settled";
    paymentAmount?: number;
    paymentMethod?: string | null;
    isSecret?: boolean;
  };

  const createBooking = async (input: BookingInput) => {
    const slot = input.sofaSlots[input.slotIndex];
    const booking = await prisma.booking.create({
      data: {
        bookingCode: generateBookingCode(),
        userId: input.user.id,
        eventId: event1.id,
        slotId: slot.id,
        paymentType: input.paymentType,
        isSecret: input.isSecret ?? false,
        totalAmount: event1.pricePerPerson,
        paidAmount: input.paidAmount ?? 0,
        bookingStatus: input.bookingStatus,
        confirmedAt: input.bookingStatus === "confirmed" ? new Date() : null,
        payments:
          input.paymentStatus && input.paymentAmount !== undefined
            ? {
                create: {
                  gatewayTransactionId: `seed-${Math.random().toString(36).slice(2, 12)}`,
                  paymentMethod: input.paymentMethod ?? "qris",
                  amount: input.paymentAmount,
                  status: input.paymentStatus,
                  idempotencyKey: `seed-${Math.random().toString(36).slice(2, 14)}`,
                  paidAt:
                    input.paymentStatus === "settled" || input.paymentStatus === "pending"
                      ? new Date()
                      : null,
                },
              }
            : undefined,
      },
    });
    return booking;
  };

  // Fajar — full paid, S1·01
  await createBooking({
    user: fajar, sofaSlots: s1.slots, slotIndex: 0,
    paymentType: "full", bookingStatus: "confirmed", paidAmount: 175000,
    paymentStatus: "settled", paymentAmount: 175000, paymentMethod: "qris",
  });
  // Rina — DP paid, secret, S1·02
  await createBooking({
    user: rina, sofaSlots: s1.slots, slotIndex: 1,
    paymentType: "dp", bookingStatus: "confirmed", paidAmount: 100000, isSecret: true,
    paymentStatus: "settled", paymentAmount: 100000, paymentMethod: "bca_va",
  });
  // Mega — confirmed, DP only (sisa 75k), S2·01
  await createBooking({
    user: mega, sofaSlots: s2.slots, slotIndex: 0,
    paymentType: "dp", bookingStatus: "confirmed", paidAmount: 100000,
    paymentStatus: "settled", paymentAmount: 100000, paymentMethod: "bca_va",
  });
  // Citra — active hold, S3·01
  await createBooking({
    user: citra, sofaSlots: s3.slots, slotIndex: 0,
    paymentType: "dp", bookingStatus: "hold",
    paymentStatus: "initialized", paymentAmount: 100000, paymentMethod: null,
  });
  // Tono — pending payment (invoice unpaid), S3·02
  await createBooking({
    user: tono, sofaSlots: s3.slots, slotIndex: 1,
    paymentType: "full", bookingStatus: "pending_payment",
    paymentStatus: "pending", paymentAmount: 175000, paymentMethod: "qris",
  });

  // Denormalize slot states + audit trail for the seed bookings
  const seedBookings = await prisma.booking.findMany({
    where: { eventId: event1.id },
    include: { slot: true },
  });
  for (const b of seedBookings) {
    if (b.bookingStatus === "confirmed") {
      await prisma.slot.update({
        where: { id: b.slotId },
        data: { status: "booked", isSecret: b.isSecret },
      });
      await prisma.bookingAudit.create({
        data: { bookingId: b.id, action: "booking_confirmed", payload: { via: "seed" } },
      });
    } else if (b.bookingStatus === "hold") {
      await prisma.slot.update({
        where: { id: b.slotId },
        data: { status: "locked", lockedUntil: new Date(Date.now() + 15 * 60 * 1000) },
      });
      await prisma.bookingAudit.create({
        data: { bookingId: b.id, action: "hold_created", payload: { via: "seed" } },
      });
    } else if (b.bookingStatus === "pending_payment") {
      await prisma.bookingAudit.create({
        data: { bookingId: b.id, action: "payment_initiated", payload: { via: "seed" } },
      });
    }
  }

  // Event 2 — published, upcoming
  await prisma.event.create({
    data: {
      createdBy: admin.id,
      title: "Deep House Warehouse Session",
      venueName: "Gudang 8, Cimahi",
      eventDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      endTime: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000 + 6 * 60 * 60 * 1000),
      pricePerPerson: 125000,
      minDpAmount: 75000,
      status: "published",
      inclusions: "1 Bottle + Mixer",
      terms: "No cancel < 24 jam.",
      sofas: {
        create: [6, 6].map((capacity, i) => ({
          sofaName: `SOFA ${i + 1}`,
          capacity,
          position: i,
          slots: {
            create: Array.from({ length: capacity }, (_, j) => ({
              slotNumber: j + 1,
            })),
          },
        })),
      },
    },
  });

  console.log("✔ Seed selesai — 2 events, 5 booking demo dibuat.");
  console.log("  Event aktif:", event1.title);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
