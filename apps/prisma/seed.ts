// PTPT Party — demo seed data for the admin panel (count-only).
// Run: npm run db:seed  (after npm run db:deploy)
import "dotenv/config";
import { PrismaClient } from "../generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { generateBookingCode } from "../lib/codes";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL ?? "" }),
});

const SUPERADMIN_EMAIL = process.env.SUPERADMIN_EMAIL ?? "superadmin@ptpt.example";
const SUPERADMIN_PASSWORD = process.env.SUPERADMIN_PASSWORD ?? "superadmin123";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? "admin@ptpt.example";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? "admin123";

async function main() {
  // Wipe in dependency order
  await prisma.waOutbox.deleteMany();
  await prisma.bookingAudit.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.booking.deleteMany();
  await prisma.event.deleteMany();
  await prisma.user.deleteMany();

  // Users
  await prisma.user.create({
    data: {
      fullName: "Superadmin PTPT",
      phoneNumber: "+6280000000001",
      email: SUPERADMIN_EMAIL,
      passwordHash: await bcrypt.hash(SUPERADMIN_PASSWORD, 10),
      role: "superadmin",
    },
  });
  const admin = await prisma.user.create({
    data: {
      fullName: "Admin PTPT",
      phoneNumber: "+6280000000000",
      email: ADMIN_EMAIL,
      passwordHash: await bcrypt.hash(ADMIN_PASSWORD, 10),
      role: "admin",
    },
  });
  const fajar = await prisma.user.create({ data: { fullName: "Fajar", phoneNumber: "+6281234560001" } });
  const rina = await prisma.user.create({ data: { fullName: "Rina", phoneNumber: "+6281234560002" } });
  const mega = await prisma.user.create({ data: { fullName: "Mega", phoneNumber: "+6281234560003" } });
  const citra = await prisma.user.create({ data: { fullName: "Citra", phoneNumber: "+6281234560004" } });
  const tono = await prisma.user.create({ data: { fullName: "Tono", phoneNumber: "+6281234560005" } });

  // Event 1 — active, capacity 22 (8+8+6 seats collapsed into a guest count)
  const eventDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);

  const event1 = await prisma.event.create({
    data: {
      createdBy: admin.id,
      title: "PARTY BANDUNG — Tech House Night",
      venueName: "Gedung Sate Hall, Bandung",
      eventDate,
      endTime: new Date(eventDate.getTime() + 6 * 60 * 60 * 1000),
      pricePerPerson: 175000,
      capacity: 22,
      inclusions: "1 Bottle + Mixer + Welcome Drink",
      terms: "Tidak termasuk gate fee. No cancel < 24 jam.",
      status: "active",
    },
  });

  type BookingInput = {
    user: { id: string };
    quantity: number;
    bookingStatus: "hold" | "pending_payment" | "confirmed" | "cancelled";
    paidAmount?: number;
    paymentStatus?: "initialized" | "pending" | "settled";
    paymentAmount?: number;
    paymentMethod?: string | null;
  };

  const createBooking = async (input: BookingInput) => {
    const totalAmount = event1.pricePerPerson * input.quantity;
    const booking = await prisma.booking.create({
      data: {
        bookingCode: generateBookingCode(),
        userId: input.user.id,
        eventId: event1.id,
        quantity: input.quantity,
        totalAmount,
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

  // Fajar — 2 pax, full paid
  await createBooking({
    user: fajar, quantity: 2, bookingStatus: "confirmed",
    paidAmount: 350000, paymentStatus: "settled", paymentAmount: 350000, paymentMethod: "qris",
  });
  // Rina — 1 pax, full paid
  await createBooking({
    user: rina, quantity: 1, bookingStatus: "confirmed",
    paidAmount: 175000, paymentStatus: "settled", paymentAmount: 175000, paymentMethod: "bca_va",
  });
  // Mega — 2 pax, confirmed
  await createBooking({
    user: mega, quantity: 2, bookingStatus: "confirmed",
    paidAmount: 350000, paymentStatus: "settled", paymentAmount: 350000, paymentMethod: "bca_va",
  });
  // Citra — 1 pax, active hold
  await createBooking({
    user: citra, quantity: 1, bookingStatus: "hold",
    paymentStatus: "initialized", paymentAmount: 175000, paymentMethod: null,
  });
  // Tono — 3 pax, pending payment (invoice unpaid)
  await createBooking({
    user: tono, quantity: 3, bookingStatus: "pending_payment",
    paymentStatus: "pending", paymentAmount: 525000, paymentMethod: "qris",
  });

  // Audit trail for the seed bookings
  const seedBookings = await prisma.booking.findMany({ where: { eventId: event1.id } });
  for (const b of seedBookings) {
    if (b.bookingStatus === "confirmed") {
      await prisma.bookingAudit.create({
        data: { bookingId: b.id, action: "booking_confirmed", payload: { via: "seed" } },
      });
    } else if (b.bookingStatus === "hold") {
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
      capacity: 12,
      status: "published",
      inclusions: "1 Bottle + Mixer",
      terms: "No cancel < 24 jam.",
    },
  });

  console.log("✔ Seed selesai — 2 events, 5 booking demo dibuat (count-only).");
  console.log("  Event aktif:", event1.title, "| kapasitas:", event1.capacity);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());