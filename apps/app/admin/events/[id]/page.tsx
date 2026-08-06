import { notFound } from "next/navigation";
import { CalendarDays, Ticket, Banknote, UserRound } from "lucide-react";
import { getBookings, getEventDetail } from "@/lib/admin-queries";
import { DbUnavailable, EmptyState, KpiCard, PageHeader } from "@/components/admin/ui";
import { StatusBadge } from "@/components/admin/status-badge";
import { EventStatusActions } from "@/components/admin/event-actions";
import { BookingsTable } from "@/components/admin/bookings-table";
import { SlotGrid, SlotLegend } from "@/components/admin/slot-grid";
import { formatDate, formatIDR, formatTime } from "@/lib/format";
import type { EventSummary } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function AdminEventDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const res = await getEventDetail(id);

  if (!res.ok) {
    if (res.error === "NOT_FOUND") notFound();
    return (
      <div className="space-y-6">
        <PageHeader title="Detail Event" />
        <DbUnavailable error={res.error} />
      </div>
    );
  }

  const { event, occupancy, sofas } = res.data;
  const bookingRes = await getBookings({ eventId: id });
  const bookings = bookingRes.ok ? bookingRes.data : [];

  const summary: EventSummary = {
    id: event.id,
    title: event.title,
    venueName: event.venueName,
    eventDate: event.eventDate,
    endTime: event.endTime,
    pricePerPerson: event.pricePerPerson,
    minDpAmount: event.minDpAmount,
    status: event.status,
    statusLabel: event.statusLabel,
    statusTone: event.statusTone,
    totalSeats: occupancy.totalSeats,
    bookedSeats: occupancy.bookedSeats,
    lockedSeats: occupancy.lockedSeats,
    availableSeats: occupancy.availableSeats,
    collected: occupancy.collected,
    pending: occupancy.pending,
    createdAt: event.createdAt,
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {event.title}
            <StatusBadge label={event.statusLabel} tone={event.statusTone} />
          </span>
        }
        subtitle={
          `${formatDate(event.eventDate)} · ${formatTime(event.eventDate)}` +
          (event.endTime ? ` – ${formatTime(event.endTime)}` : "") +
          ` · ${event.venueName}`
        }
        actions={<EventStatusActions event={summary} />}
      />

      {/* Meta info */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <InfoCell icon={<Banknote className="h-4 w-4 text-lime" />} label="Harga / Orang" value={formatIDR(event.pricePerPerson)} />
        <InfoCell icon={<Ticket className="h-4 w-4 text-warn" />} label="Min DP" value={formatIDR(event.minDpAmount)} />
        <InfoCell icon={<UserRound className="h-4 w-4 text-accent" />} label="Inclusions" value={event.inclusions ?? "—"} />
        <InfoCell icon={<CalendarDays className="h-4 w-4 text-accent-2" />} label="Terms" value={event.terms ?? "—"} />
      </section>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Terkumpul" value={formatIDR(occupancy.collected)} valueClass="text-lime" delta="payment settled" />
        <KpiCard label="Pending" value={formatIDR(occupancy.pending)} valueClass="text-warn" delta="menunggu gateway" />
        <KpiCard label="Seat Booked" value={`${occupancy.bookedSeats}/${occupancy.totalSeats}`} valueClass="text-accent" delta="terisi" />
        <KpiCard label="Hold Aktif" value={String(occupancy.lockedSeats)} valueClass="text-accent-2" delta="locked < 15 mnt" />
      </div>

      {/* Seat map */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-ink-2">
            Seat Map — Admin View
          </h2>
          <SlotLegend />
        </div>
        {sofas.length === 0 ? (
          <EmptyState title="Belum ada sofa" description="Event ini belum punya sofa & slot kursi." />
        ) : (
          <SlotGrid sofas={sofas} />
        )}
      </section>

      {/* Bookings for this event */}
      <BookingsTable bookings={bookings} emptyTitle="Belum ada booking untuk event ini." />
    </div>
  );
}

function InfoCell({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-2xl border border-edge bg-surface p-4">
      <div className="mb-1 flex items-center gap-2 text-[11px] uppercase tracking-[0.05em] text-ink-3">
        {icon} {label}
      </div>
      <div className="text-sm font-medium text-ink">{value}</div>
    </div>
  );
}

