import Link from "next/link";
import { Plus } from "lucide-react";
import { getDashboardData } from "@/lib/admin-queries";
import {
  DbUnavailable,
  EmptyState,
  KpiCard,
  OccupancyBar,
  PageHeader,
} from "@/components/admin/ui";
import { StatusBadge } from "@/components/admin/status-badge";
import { BookingsTable } from "@/components/admin/bookings-table";
import { RecentPayouts } from "@/components/admin/recent-payouts";
import { formatIDR, formatDate } from "@/lib/format";
import type { Tone } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const res = await getDashboardData();

  if (!res.ok) {
    return (
      <div className="space-y-6">
        <PageHeader title="Dashboard Host" subtitle="Live occupancy · revenue · bookings" />
        <DbUnavailable error={res.error} />
      </div>
    );
  }

  const { kpis, featuredEvent, events, bookings, payouts } = res.data;
  const totalBookedPct =
    kpis.totalCapacity > 0 ? Math.round((kpis.bookedGuests / kpis.totalCapacity) * 100) : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard Host"
        subtitle="Live occupancy · revenue · payout. Data real dari database."
        actions={
          <Link
            href="/admin/events/new"
            className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-canvas shadow-[0_0_24px_-8px_rgba(34,211,238,0.7)] transition-colors hover:bg-accent/90"
          >
            <Plus className="h-4 w-4" /> Buat Event
          </Link>
        }
      />

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard
          label="Terkumpul"
          value={formatIDR(kpis.collected)}
          valueClass="text-lime"
          delta={`${kpis.bookedGuests}/${kpis.totalCapacity} peserta terisi`}
        />
        <KpiCard
          label="Pending DP"
          value={formatIDR(kpis.pending)}
          valueClass="text-warn"
          delta="menunggu konfirmasi gateway"
        />
        <KpiCard
          label="Peserta Booked"
          value={String(kpis.bookedGuests)}
          valueClass="text-accent"
          delta={`${totalBookedPct}% dari total ${kpis.totalCapacity}`}
        />
        <KpiCard
          label="Hold / Pending"
          value={String(kpis.activeHolds)}
          valueClass="text-accent-2"
          delta="release < 15 mnt"
        />
      </div>

      {/* Featured event occupancy */}
      {featuredEvent ? (
        <section className="rounded-2xl border border-edge bg-surface p-4">
          <OccupancyBar
            label={featuredEvent.title}
            booked={featuredEvent.totalBooked}
            locked={featuredEvent.activeHolds}
            total={featuredEvent.capacity}
          />
        </section>
      ) : null}

      {/* Bookings + payouts */}
      <div className="grid items-start gap-4 lg:grid-cols-[1.5fr_1fr]">
        <BookingsTable bookings={bookings} showEvent emptyTitle="Belum ada booking — buat event lalu bagikan link-nya." />
        <div className="space-y-4">
          <RecentPayouts payouts={payouts} />
        </div>
      </div>

      {/* Events snapshot */}
      <section className="overflow-hidden rounded-2xl border border-edge bg-surface">
        <div className="flex items-center justify-between border-b border-edge px-4 py-3">
          <h3 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-ink-2">
            Events
          </h3>
          <Link href="/admin/events" className="text-xs font-medium text-accent hover:underline">
            Lihat semua →
          </Link>
        </div>
        {events.length === 0 ? (
          <EmptyState
            title="Belum ada event"
            description="Buat event pertama untuk mulai menjual kursi sofa."
          />
        ) : (
          <ul className="divide-y divide-edge/50">
            {events.slice(0, 5).map((e) => (
              <li key={e.id}>
                <Link
                  href={`/admin/events/${e.id}`}
                  className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 transition-colors hover:bg-elevated/20"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-ink">{e.title}</div>
                    <div className="truncate text-xs text-ink-3">
                      {formatDate(e.eventDate)} · {e.venueName}
                    </div>
                  </div>
                  <div className="w-40">
                    <OccupancyBar booked={e.totalBooked} locked={e.activeHolds} total={e.capacity} />
                  </div>
                  <span className="font-mono text-xs text-lime">{formatIDR(e.collected)}</span>
                  <StatusBadge label={e.statusLabel} tone={e.statusTone as Tone} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
