// Server-only admin queries: fetch + shape data for admin pages.
import { prisma } from "@/lib/prisma";
import { safeQuery, type QueryResult } from "@/lib/admin";
import { autoCloseExpiredEvents } from "@/lib/admin-service";
import { bookingStatusMeta, EVENT_STATUS_META } from "@/lib/format";
import type {
  BookingStatusRow,
  DashboardData,
  EventDetailData,
  EventSummary,
  PayoutRow,
} from "@/lib/types";

// ---------------------------------------------------------------------------
// Row mappers
// ---------------------------------------------------------------------------

type BookingWith = {
  id: string;
  bookingCode: string;
  bookingStatus: string;
  quantity: number;
  totalAmount: number;
  paidAmount: number;
  createdAt: Date;
  eventId: string;
  user: { fullName: string; phoneNumber: string };
  event: { title: string };
};

function toBookingRow(b: BookingWith): BookingStatusRow {
  const meta = bookingStatusMeta(
    b.bookingStatus as BookingStatusRow["status"],
  );
  return {
    id: b.id,
    bookingCode: b.bookingCode,
    guestName: b.user.fullName,
    phone: b.user.phoneNumber,
    quantity: b.quantity,
    status: b.bookingStatus as BookingStatusRow["status"],
    statusLabel: meta.label,
    statusTone: meta.tone,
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
  capacity: number;
  status: string;
  createdAt: Date;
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

async function buildOccupancyByEvent(eventIds: string[]): Promise<
  Map<string, { totalBooked: number; activeHolds: number }>
> {
  const map = new Map<string, { totalBooked: number; activeHolds: number }>();
  if (eventIds.length === 0) return map;
  const rows = await prisma.booking.groupBy({
    by: ["eventId", "bookingStatus"],
    where: {
      eventId: { in: eventIds },
      bookingStatus: { in: ["hold", "pending_payment", "confirmed"] },
    },
    _sum: { quantity: true },
  });
  for (const r of rows) {
    const entry = map.get(r.eventId) ?? { totalBooked: 0, activeHolds: 0 };
    if (r.bookingStatus === "confirmed") entry.totalBooked += r._sum.quantity ?? 0;
    else if (r.bookingStatus === "hold" || r.bookingStatus === "pending_payment") {
      entry.activeHolds += r._sum.quantity ?? 0;
    }
    map.set(r.eventId, entry);
  }
  return map;
}

type Occupancy = { totalBooked: number; activeHolds: number };
type EventWithSummary = EventWith & { _occ: Occupancy };

function toEventSummary(e: EventWithSummary, revenue: RevenueMap): EventSummary {
  const rev = revenue.get(e.id) ?? { collected: 0, pending: 0 };
  const occ = e._occ;
  const meta = EVENT_STATUS_META[e.status as keyof typeof EVENT_STATUS_META] ?? EVENT_STATUS_META.draft;

  return {
    id: e.id,
    title: e.title,
    venueName: e.venueName,
    eventDate: e.eventDate.toISOString(),
    endTime: e.endTime?.toISOString() ?? null,
    pricePerPerson: e.pricePerPerson,
    capacity: e.capacity,
    status: e.status as EventSummary["status"],
    statusLabel: meta.label,
    statusTone: meta.tone,
    totalBooked: occ.totalBooked,
    activeHolds: occ.activeHolds,
    availableSeats: Math.max(0, e.capacity - occ.totalBooked - occ.activeHolds),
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

    const [payments, events, recentBookings, recentPayouts, activeAgg, capacityAgg] =
      await Promise.all([
        prisma.payment.groupBy({ by: ["status"], _sum: { amount: true } }),
        prisma.event.findMany({
          orderBy: [{ eventDate: "desc" }],
        }),
        prisma.booking.findMany({
          take: 12,
          orderBy: { createdAt: "desc" },
          include: {
            user: { select: { fullName: true, phoneNumber: true } },
            event: { select: { title: true } },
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
                event: { select: { title: true } },
                user: { select: { fullName: true } },
              },
            },
          },
        }),
        prisma.booking.aggregate({
          where: { bookingStatus: "confirmed" },
          _sum: { quantity: true },
        }),
        prisma.event.aggregate({
          where: { status: { not: "cancelled" } },
          _sum: { capacity: true },
        }),
      ]);

    const revenue = await buildRevenueMap(events.map((e) => e.id));
    const occupancy = await buildOccupancyByEvent(events.map((e) => e.id));

    const sumBy = (
      list: { status: string; _sum: { amount: number | null } | null }[],
      key: string
    ) => list.find((r) => r.status === key)?._sum?.amount ?? 0;

    const collected = sumBy(payments, "settled");
    const pending = sumBy(payments, "pending");

    const bookedGuests = activeAgg._sum.quantity ?? 0;
    const totalCapacity = capacityAgg._sum.capacity ?? 0;

    const eventSummaries = events
      .filter((e) => e.status !== "cancelled")
      .map((e) => {
        const occ = occupancy.get(e.id) ?? { totalBooked: 0, activeHolds: 0 };
        return toEventSummary({ ...e, _occ: occ }, revenue);
      });
    const activeHolds = eventSummaries.reduce((acc, e) => acc + e.activeHolds, 0);

    const featured =
      eventSummaries.find((e) => e.status === "active") ?? eventSummaries[0] ?? null;

    return {
      kpis: { collected, pending, bookedGuests, activeHolds, totalCapacity },
      featuredEvent: featured,
      events: eventSummaries,
      bookings: recentBookings.map(toBookingRow),
      payouts: recentPayouts.map((p): PayoutRow => ({
        id: p.id,
        guestName: p.booking.user.fullName,
        bookingCode: p.booking.bookingCode,
        paymentMethod: p.paymentMethod,
        amount: p.amount,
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
    });
    const revenue = await buildRevenueMap(events.map((e) => e.id));
    const occupancy = await buildOccupancyByEvent(events.map((e) => e.id));
    return events
      .map((e) => {
        const occ = occupancy.get(e.id) ?? { totalBooked: 0, activeHolds: 0 };
        return toEventSummary({ ...e, _occ: occ }, revenue);
      });
  });
}

export function getEventDetail(id: string): Promise<QueryResult<EventDetailData>> {
  return safeQuery(async () => {
    // Lazy auto-close: pastikan status event terkini sebelum render detail.
    await autoCloseExpiredEvents();

    const event = await prisma.event.findUnique({ where: { id } });
    if (!event) throw new Error("NOT_FOUND");

    const bookings = await prisma.booking.findMany({
      where: { eventId: id },
      include: {
        user: { select: { fullName: true, phoneNumber: true } },
        event: { select: { title: true } },
        payments: { select: { status: true, amount: true } },
      },
    });

    let totalBooked = 0;
    let activeHolds = 0;
    let collected = 0;
    let pending = 0;

    for (const b of bookings) {
      if (b.bookingStatus === "confirmed") totalBooked += b.quantity;
      else if (b.bookingStatus === "hold" || b.bookingStatus === "pending_payment") {
        activeHolds += b.quantity;
      }
      for (const p of b.payments) {
        if (p.status === "settled") collected += p.amount;
        else if (p.status === "pending") pending += p.amount;
      }
    }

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
        capacity: event.capacity,
        inclusions: event.inclusions,
        terms: event.terms,
        status: event.status as EventDetailData["event"]["status"],
        statusLabel: meta.label,
        statusTone: meta.tone,
        createdAt: event.createdAt.toISOString(),
      },
      occupancy: {
        capacity: event.capacity,
        totalBooked,
        activeHolds,
        availableSeats: Math.max(0, event.capacity - totalBooked - activeHolds),
        collected,
        pending,
      },
      bookings: bookings.map((b) => toBookingRow(b)),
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
      },
    });
    return rows.map(toBookingRow);
  });
}

