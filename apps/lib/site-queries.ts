// Public (customer-facing) queries: event feed + occupancy (count-only).
import { prisma } from "@/lib/prisma";
import { safeQuery, type QueryResult } from "@/lib/admin";
import { autoCloseExpiredEvents } from "@/lib/admin-service";
import type { PublicEventDetail, SiteEventCard } from "@/lib/types";

const ACTIVE_STATUSES = ["hold", "pending_payment", "confirmed"] as const;

// ---------------------------------------------------------------------------
// Event feed
// ---------------------------------------------------------------------------

export function getSiteEvents(): Promise<QueryResult<SiteEventCard[]>> {
  return safeQuery(async () => {
    await autoCloseExpiredEvents();

    const events = await prisma.event.findMany({
      where: { status: { in: ["published", "active"] } },
      orderBy: [{ eventDate: "asc" }],
    });
    const occ = await buildSiteOccupancy(events.map((e) => e.id));

    return events.map((e) => {
      const o = occ.get(e.id);
      const totalBooked = o?.confirmed ?? 0;
      const activeHolds = (o?.hold ?? 0) + (o?.pending ?? 0);
      return {
        id: e.id,
        title: e.title,
        venueName: e.venueName,
        eventDate: e.eventDate.toISOString(),
        endTime: e.endTime?.toISOString() ?? null,
        pricePerPerson: e.pricePerPerson,
        inclusions: e.inclusions,
        terms: e.terms,
        capacity: e.capacity,
        totalBooked,
        activeHolds,
        availableSeats: Math.max(0, e.capacity - totalBooked - activeHolds),
      };
    });
  });
}

async function buildSiteOccupancy(
  eventIds: string[]
): Promise<Map<string, { confirmed: number; hold: number; pending: number }>> {
  const map = new Map<string, { confirmed: number; hold: number; pending: number }>();
  if (eventIds.length === 0) return map;
  const rows = await prisma.booking.groupBy({
    by: ["eventId", "bookingStatus"],
    where: { eventId: { in: eventIds }, bookingStatus: { in: [...ACTIVE_STATUSES] } },
    _sum: { quantity: true },
  });
  for (const r of rows) {
    const entry = map.get(r.eventId) ?? { confirmed: 0, hold: 0, pending: 0 };
    if (r.bookingStatus === "confirmed") entry.confirmed += r._sum.quantity ?? 0;
    else if (r.bookingStatus === "hold") entry.hold += r._sum.quantity ?? 0;
    else if (r.bookingStatus === "pending_payment") entry.pending += r._sum.quantity ?? 0;
    map.set(r.eventId, entry);
  }
  return map;
}

// ---------------------------------------------------------------------------
// Event detail with masked occupancy (count-only)
// ---------------------------------------------------------------------------

export function getSiteEvent(id: string): Promise<QueryResult<PublicEventDetail>> {
  return safeQuery(async () => {
    await autoCloseExpiredEvents();

    const event = await prisma.event.findUnique({ where: { id } });
    if (!event) throw new Error("NOT_FOUND");

    const occ = await buildSiteOccupancy([id]);
    const o = occ.get(id) ?? { confirmed: 0, hold: 0, pending: 0 };
    const totalBooked = o.confirmed;
    const activeHolds = o.hold + o.pending;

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
        status: event.status,
      },
      occupancy: {
        capacity: event.capacity,
        totalBooked,
        activeHolds,
        availableSeats: Math.max(0, event.capacity - totalBooked - activeHolds),
      },
    };
  });
}
