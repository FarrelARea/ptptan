import Link from "next/link";
import { MapPin, Calendar, Zap, EyeOff, Clock } from "lucide-react";
import { formatIDR, formatDate, formatTime } from "@/lib/format";
import type { SiteEventCard as SiteEventCardType } from "@/lib/types";

export function EventCard({ event }: { event: SiteEventCardType }) {
  const occupancyPct =
    event.totalSeats > 0
      ? Math.round((event.bookedSeats / event.totalSeats) * 100)
      : 0;
  const lockedPct =
    event.totalSeats > 0
      ? Math.round((event.lockedSeats / event.totalSeats) * 100)
      : 0;

  return (
    <Link
      href={`/events/${event.id}`}
      className="group block overflow-hidden rounded-2xl border border-edge bg-surface transition-colors hover:border-accent/30"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 p-4 pb-3">
        <div className="min-w-0 flex-1">
          <div className="truncate text-base font-bold text-ink sm:text-lg">
            {event.title}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-2">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3 w-3" /> {event.venueName}
            </span>
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3 w-3" />
              {formatDate(event.eventDate)} · {formatTime(event.eventDate)}
            </span>
          </div>
        </div>
        <div className="text-right">
          <div className="font-display text-lg font-bold text-ink">
            {formatIDR(event.pricePerPerson)}
          </div>
          <div className="text-[11px] text-ink-3">/ person</div>
        </div>
      </div>

      {/* Tags */}
      <div className="flex flex-wrap gap-1.5 px-4 pb-3">
        {event.inclusions ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-lime/10 px-2.5 py-0.5 text-[11px] font-medium text-lime ring-1 ring-inset ring-lime/20">
            <Zap className="h-3 w-3" /> {event.inclusions}
          </span>
        ) : null}
        <span className="inline-flex items-center gap-1 rounded-full bg-accent/10 px-2.5 py-0.5 text-[11px] font-medium text-accent ring-1 ring-inset ring-accent/20">
          <Zap className="h-3 w-3" /> Live Seat Map
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-accent-2/10 px-2.5 py-0.5 text-[11px] font-medium text-accent-2 ring-1 ring-inset ring-accent-2/20">
          <EyeOff className="h-3 w-3" /> Secret Mode
        </span>
      </div>

      {/* Occupancy bar */}
      <div className="px-4 pb-3">
        <div className="flex h-2 w-full overflow-hidden rounded-full bg-elevated/50">
          <div
            className="h-full rounded-l-full bg-lime transition-all"
            style={{ width: `${occupancyPct}%` }}
          />
          <div
            className="h-full bg-warn transition-all"
            style={{ width: `${lockedPct}%` }}
          />
        </div>
        <div className="mt-1.5 flex items-center justify-between text-[11px]">
          <span className="text-ink-2">
            {event.bookedSeats}/{event.totalSeats} seats terisi
          </span>
          <span className="font-mono text-ink-3">
            {event.availableSeats > 0 ? (
              `${event.availableSeats} seat tersisa`
            ) : (
              <span className="text-danger">Full</span>
            )}
          </span>
        </div>
      </div>
    </Link>
  );
}
