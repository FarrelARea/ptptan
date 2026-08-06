import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";
import { getEventsList } from "@/lib/admin-queries";
import { DbUnavailable, EmptyState, OccupancyBar, PageHeader } from "@/components/admin/ui";
import { StatusBadge } from "@/components/admin/status-badge";
import { EventStatusActions } from "@/components/admin/event-actions";
import { formatDate, formatIDR } from "@/lib/format";
import type { Tone } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function AdminEventsPage() {
  const res = await getEventsList();

  if (!res.ok) {
    return (
      <div className="space-y-6">
        <PageHeader title="Events" subtitle="Kelola event, sofa, dan publikasi" />
        <DbUnavailable error={res.error} />
      </div>
    );
  }

  const events = res.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Events"
        subtitle="Kelola event, sofa, dan publikasi"
        actions={
          <Link
            href="/admin/events/new"
            className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-canvas shadow-[0_0_24px_-8px_rgba(34,211,238,0.7)] transition-colors hover:bg-accent/90"
          >
            <Plus className="h-4 w-4" /> Buat Event
          </Link>
        }
      />

      {events.length === 0 ? (
        <EmptyState
          title="Belum ada event"
          description="Buat event pertama — tentukan venue, harga, DP, dan konfigurasi sofa."
        >
          <Link
            href="/admin/events/new"
            className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-canvas transition-colors hover:bg-accent/90"
          >
            <Plus className="h-4 w-4" /> Buat Event
          </Link>
        </EmptyState>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-edge bg-surface">
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-edge text-left text-[11px] uppercase tracking-[0.05em] text-ink-3">
                  <th className="px-4 py-3 font-semibold">Event</th>
                  <th className="px-4 py-3 font-semibold">Tanggal</th>
                  <th className="px-4 py-3 font-semibold">Occupancy</th>
                  <th className="px-4 py-3 font-semibold">Terkumpul</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {events.map((e) => (
                  <tr key={e.id} className="border-b border-edge/50 last:border-b-0 hover:bg-elevated/20">
                    <td className="px-4 py-3">
                      <Link href={`/admin/events/${e.id}`} className="group flex items-center gap-2 font-medium text-ink hover:text-accent">
                        <span className="truncate">{e.title}</span>
                        <ArrowRight className="h-3.5 w-3.5 text-ink-3 transition-colors group-hover:text-accent" />
                      </Link>
                      <span className="text-xs text-ink-3">{e.venueName}</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-ink-2">{formatDate(e.eventDate)}</td>
                    <td className="px-4 py-3">
                      <div className="w-44">
                        <OccupancyBar booked={e.bookedSeats} locked={e.lockedSeats} total={e.totalSeats} />
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-lime">{formatIDR(e.collected)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge label={e.statusLabel} tone={e.statusTone as Tone} />
                    </td>
                    <td className="px-4 py-3">
                      <EventStatusActions event={e} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <ul className="divide-y divide-edge/50 md:hidden">
            {events.map((e) => (
              <li key={e.id} className="space-y-3 p-4">
                <Link href={`/admin/events/${e.id}`} className="block">
                  <div className="text-sm font-medium text-ink">{e.title}</div>
                  <div className="text-xs text-ink-3">
                    {formatDate(e.eventDate)} · {e.venueName}
                  </div>
                </Link>
                <OccupancyBar booked={e.bookedSeats} locked={e.lockedSeats} total={e.totalSeats} />
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-lime">{formatIDR(e.collected)}</span>
                  <StatusBadge label={e.statusLabel} tone={e.statusTone as Tone} />
                </div>
                <div className="flex flex-wrap gap-2">
                  <EventStatusActions event={e} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
