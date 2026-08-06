// Server-only admin queries: fetch + shape data for admin pages.
import { prisma } from "@/lib/prisma";
import { safeQuery, type QueryResult } from "@/lib/admin";
import { autoCloseExpiredEvents } from "@/lib/admin-service";
import { bookingStatusMeta, EVENT_STATUS_META, seatLabel } from "@/lib/format";
import type {
  BookingStatusRow,
  DashboardData,
  EventDetailData,
  EventSummary,
  PayoutRow,
  SofaMapRow,
} from "@/lib/types";

// ---------------------------------------------------------------------------
// Row mappers
// ---------------------------------------------------------------------------

type BookingWith = {
  id: string;
  bookingCode: string;
  bookingStatus: string;
  paymentType: string;
  isSecret: boolean;
  totalAmount: number;
  paidAmount: number;
  createdAt: Date;
  eventId: string;
  user: { fullName: string; phoneNumber: string };
  event: { title: string };
  slot: { slotNumber: number; sofa: { sofaName: string; position: number } };
};

function toBookingRow(b: BookingWith): BookingStatusRow {
  const meta = bookingStatusMeta(
    b.bookingStatus as BookingStatusRow["status"],
    b.paidAmount,
    b.totalAmount
  );
  return {
    id: b.id,
    bookingCode: b.bookingCode,
    guestName: b.user.fullName,
    phone: b.user.phoneNumber,
    isSecret: b.isSecret,
    seat: seatLabel(b.slot.sofa.sofaName, b.slot.sofa.position, b.slot.slotNumber),
    sofaName: b.slot.sofa.sofaName,
    slotNumber: b.slot.slotNumber,
    status: b.bookingStatus as BookingStatusRow["status"],
    statusLabel: meta.label,
    statusTone: meta.tone,
    paymentType: b.paymentType as "dp" | "full",
    totalAmount: b.totalAmount,
    paidAmount: b.paidAmount,
    createdAt: b.createdAt.toISOString(),
    eventId: b.eventId,
    eventTitle: b.event.title,
  };
}

type EventWith = {
  id: string;
  title: string;
  venueName: string;
  eventDate: Date;
  endTime: Date | null;
  pricePerPerson: number;
  minDpAmount: number;
  status: string;
  createdAt: Date;
  sofas: {
    slots: { status: string }[];
  }[];
};

type RevenueMap = Map<string, { collected: number; pending: number }>;

async function buildRevenueMap(eventIds: string[]): Promise<RevenueMap> {
  const map: RevenueMap = new Map();
  if (eventIds.length === 0) return map;
  const rows = await prisma.booking.findMany({
    where: { eventId: { in: eventIds } },
    select: { eventId: true, payments: { select: { status: true, amount: true } } },
  });
  for (const r of rows) {
    const entry = map.get(r.eventId) ?? { collected: 0, pending: 0 };
    for (const p of r.payments) {
      if (p.status === "settled") entry.collected += p.amount;
      else if (p.status === "pending") entry.pending += p.amount;
    }
    map.set(r.eventId, entry);
  }
  return map;
}

function toEventSummary(e: EventWith, revenue: RevenueMap): EventSummary {
  let totalSeats = 0;
  let bookedSeats = 0;
  let lockedSeats = 0;

  for (const sofa of e.sofas) {
    totalSeats += sofa.slots.length;
    for (const s of sofa.slots) {
      if (s.status === "booked") bookedSeats++;
      else if (s.status === "locked") lockedSeats++;
    }
  }

  const rev = revenue.get(e.id) ?? { collected: 0, pending: 0 };
  const meta = EVENT_STATUS_META[e.status as keyof typeof EVENT_STATUS_META] ?? EVENT_STATUS_META.draft;

  return {
    id: e.id,
    title: e.title,
    venueName: e.venueName,
    eventDate: e.eventDate.toISOString(),
    endTime: e.endTime?.toISOString() ?? null,
    pricePerPerson: e.pricePerPerson,
    minDpAmount: e.minDpAmount,
    status: e.status as EventSummary["status"],
    statusLabel: meta.label,
    statusTone: meta.tone,
    totalSeats,
    bookedSeats,
    lockedSeats,
    availableSeats: totalSeats - bookedSeats - lockedSeats,
    collected: rev.collected,
    pending: rev.pending,
    createdAt: e.createdAt.toISOString(),
  };
}


// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export function getDashboardData(): Promise<QueryResult<DashboardData>> {
  return safeQuery(async () => {
    // Lazy auto-close: event yang sudah lewat endTime langsung ditutup saat dibaca.
    await autoCloseExpiredEvents();

    const [payments, slots, events, recentBookings, recentPayouts] =
      await Promise.all([
        prisma.payment.groupBy({ by: ["status"], _sum: { amount: true } }),
        prisma.slot.groupBy({ by: ["status"], _count: { _all: true } }),
        prisma.event.findMany({
          orderBy: [{ eventDate: "desc" }],
          include: {
            sofas: {
              include: {
                slots: { select: { status: true } },
              },
            },
          },
        }),
        prisma.booking.findMany({
          take: 12,
          orderBy: { createdAt: "desc" },
          include: {
            user: { select: { fullName: true, phoneNumber: true } },
            event: { select: { title: true } },
            slot: { include: { sofa: { select: { sofaName: true, position: true } } } },
          },
        }),
        prisma.payment.findMany({
          where: { status: "settled" },
          take: 6,
          orderBy: { paidAt: "desc" },
          include: {
            booking: {
              select: {
                bookingCode: true,
                paymentType: true,
                isSecret: true,
                event: { select: { title: true } },
                user: { select: { fullName: true } },
              },
            },
          },
        }),
      ]);

    const revenue = await buildRevenueMap(events.map((e) => e.id));

    const sumBy = (
      list: { status: string; _sum: { amount: number | null } | null }[],
      key: string
    ) => list.find((r) => r.status === key)?._sum?.amount ?? 0;

    const collected = sumBy(payments, "settled");
    const pending = sumBy(payments, "pending");

    const countBy = (
      list: { status: string; _count: { _all: number } }[],
      key: string
    ) => list.find((r) => r.status === key)?._count._all ?? 0;

    const bookedSeats = countBy(slots, "booked");
    const activeHolds = countBy(slots, "locked");
    const totalSeats = slots.reduce((acc, r) => acc + r._count._all, 0);

    const eventSummaries = events
      .filter((e) => e.status !== "cancelled")
      .map((e) => toEventSummary(e, revenue));

    const featured =
      eventSummaries.find((e) => e.status === "active") ?? eventSummaries[0] ?? null;

    return {
      kpis: { collected, pending, bookedSeats, activeHolds, totalSeats },
      featuredEvent: featured,
      events: eventSummaries,
      bookings: recentBookings.map(toBookingRow),
      payouts: recentPayouts.map((p): PayoutRow => ({
        id: p.id,
        guestName: p.booking.user.fullName,
        isSecret: p.booking.isSecret,
        bookingCode: p.booking.bookingCode,
        paymentMethod: p.paymentMethod,
        amount: p.amount,
        paymentType: p.booking.paymentType as "dp" | "full",
        paidAt: p.paidAt?.toISOString() ?? p.createdAt.toISOString(),
        eventTitle: p.booking.event.title,
      })),
    };
  });
}

export function getEventsList(): Promise<QueryResult<EventSummary[]>> {
  return safeQuery(async () => {
    // Lazy auto-close: event yang sudah lewat endTime langsung ditutup saat dibaca.
    await autoCloseExpiredEvents();

    const events = await prisma.event.findMany({
      orderBy: [{ eventDate: "desc" }],
      include: {
        sofas: {
          include: {
            slots: { select: { status: true } },
          },
        },
      },
    });
    const revenue = await buildRevenueMap(events.map((e) => e.id));
    return events.map((e) => toEventSummary(e, revenue));
  });
}

export function getEventDetail(id: string): Promise<QueryResult<EventDetailData>> {
  return safeQuery(async () => {
    // Lazy auto-close: pastikan status event terkini sebelum render detail.
    await autoCloseExpiredEvents();

    const event = await prisma.event.findUnique({
      where: { id },
      include: {
        sofas: {
          orderBy: { position: "asc" },
          include: {
            slots: {
              orderBy: { slotNumber: "asc" },
              select: { id: true, slotNumber: true, status: true, isSecret: true },
            },
          },
        },
      },
    });
    if (!event) throw new Error("NOT_FOUND");

    const bookings = await prisma.booking.findMany({
      where: { eventId: id },
      include: {
        user: { select: { fullName: true } },
        payments: { select: { status: true, amount: true } },
      },
    });

    let totalSeats = 0;
    let bookedSeats = 0;
    let lockedSeats = 0;
    let collected = 0;
    let pending = 0;

    for (const b of bookings) {
      for (const p of b.payments) {
        if (p.status === "settled") collected += p.amount;
        else if (p.status === "pending") pending += p.amount;
      }
    }

    const guestBySlot = new Map<string, string | null>();
    for (const b of bookings) {
      if (b.bookingStatus === "confirmed" || b.bookingStatus === "hold") {
        guestBySlot.set(b.slotId, b.user.fullName);
      }
    }

    const sofas: SofaMapRow[] = event.sofas.map((sofa) => {
      const slotRows = sofa.slots.map((s) => {
        totalSeats += 1;
        if (s.status === "booked") bookedSeats += 1;
        else if (s.status === "locked") lockedSeats += 1;
        return {
          id: s.id,
          slotNumber: s.slotNumber,
          status: s.status as SofaMapRow["slots"][number]["status"],
          isSecret: s.isSecret,
          guestName: guestBySlot.get(s.id) ?? null,
        };
      });
      return { id: sofa.id, sofaName: sofa.sofaName, position: sofa.position, slots: slotRows };
    });

    const meta =
      EVENT_STATUS_META[event.status as keyof typeof EVENT_STATUS_META] ?? EVENT_STATUS_META.draft;

    return {
      event: {
        id: event.id,
        title: event.title,
        venueName: event.venueName,
        eventDate: event.eventDate.toISOString(),
        endTime: event.endTime?.toISOString() ?? null,
        pricePerPerson: event.pricePerPerson,
        minDpAmount: event.minDpAmount,
        inclusions: event.inclusions,
        terms: event.terms,
        status: event.status as EventDetailData["event"]["status"],
        statusLabel: meta.label,
        statusTone: meta.tone,
        createdAt: event.createdAt.toISOString(),
      },
      occupancy: {
        totalSeats,
        bookedSeats,
        lockedSeats,
        availableSeats: totalSeats - bookedSeats - lockedSeats,
        collected,
        pending,
      },
      sofas,
    };
  });
}

export function getBookings(opts?: {
  eventId?: string;
  status?: string;
}): Promise<QueryResult<BookingStatusRow[]>> {
  return safeQuery(async () => {
    const rows = await prisma.booking.findMany({
      where: {
        ...(opts?.eventId ? { eventId: opts.eventId } : {}),
        ...(opts?.status ? { bookingStatus: opts.status as never } : {}),
      },
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { fullName: true, phoneNumber: true } },
        event: { select: { title: true } },
        slot: { include: { sofa: { select: { sofaName: true, position: true } } } },
      },
    });
    return rows.map(toBookingRow);
  });
}

