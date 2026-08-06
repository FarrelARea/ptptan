// Public (customer-facing) queries: event feed + masked seat map.
import { prisma } from "@/lib/prisma";
import { safeQuery, type QueryResult } from "@/lib/admin";
import { autoCloseExpiredEvents } from "@/lib/admin-service";
import type { PublicEventDetail, PublicSofa, PublicSlot, SiteEventCard } from "@/lib/types";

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
      include: {
        sofas: {
          include: {
            slots: { select: { status: true } },
          },
        },
      },
    });

    return events.map((e) => {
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

      return {
        id: e.id,
        title: e.title,
        venueName: e.venueName,
        eventDate: e.eventDate.toISOString(),
        endTime: e.endTime?.toISOString() ?? null,
        pricePerPerson: e.pricePerPerson,
        minDpAmount: e.minDpAmount,
        inclusions: e.inclusions,
        terms: e.terms,
        totalSeats,
        bookedSeats,
        lockedSeats,
        availableSeats: totalSeats - bookedSeats - lockedSeats,
      };
    });
  });
}

// ---------------------------------------------------------------------------
// Event detail with masked seat map (docs B.5.1)
// ---------------------------------------------------------------------------

export function getSiteEvent(id: string): Promise<QueryResult<PublicEventDetail>> {
  return safeQuery(async () => {
    await autoCloseExpiredEvents();

    const event = await prisma.event.findUnique({
      where: { id },
      select: {
        id: true,
        title: true,
        venueName: true,
        eventDate: true,
        endTime: true,
        pricePerPerson: true,
        minDpAmount: true,
        inclusions: true,
        terms: true,
        status: true,
        sofas: {
          orderBy: { position: "asc" },
          select: {
            id: true,
            sofaName: true,
            position: true,
            slots: {
              orderBy: { slotNumber: "asc" },
              select: {
                id: true,
                slotNumber: true,
                status: true,
                lockedUntil: true,
                isSecret: true,
                bookings: {
                  where: { bookingStatus: { in: [...ACTIVE_STATUSES] } },
                  take: 1,
                  select: { isSecret: true, user: { select: { fullName: true } } },
                },
              },
            },
          },
        },
      },
    });

    if (!event) throw new Error("NOT_FOUND");

    let totalSeats = 0;
    let bookedSeats = 0;
    let lockedSeats = 0;

    const sofas: PublicSofa[] = event.sofas.map((sofa) => {
      const slots: PublicSlot[] = sofa.slots.map((slot) => {
        totalSeats += 1;
        if (slot.status === "booked") bookedSeats += 1;
        else if (slot.status === "locked") lockedSeats += 1;

        const active = slot.bookings[0];
        const displayName =
          slot.status === "booked"
            ? active?.isSecret
              ? "Secret ✅"
              : (active?.user.fullName ?? null)
            : null;

        return {
          id: slot.id,
          slotNumber: slot.slotNumber,
          status: slot.status as PublicSlot["status"],
          lockedUntil: slot.lockedUntil?.toISOString() ?? null,
          isSecret: slot.isSecret,
          displayName,
        };
      });

      return {
        id: sofa.id,
        sofaName: sofa.sofaName,
        position: sofa.position,
        slots,
      };
    });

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
        status: event.status,
      },
      occupancy: {
        totalSeats,
        bookedSeats,
        lockedSeats,
        availableSeats: totalSeats - bookedSeats - lockedSeats,
      },
      sofas,
    };
  });
}
