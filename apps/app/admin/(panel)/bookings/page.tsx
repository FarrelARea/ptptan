import Link from "next/link";
import { getBookings } from "@/lib/admin-queries";
import { BookingsTable } from "@/components/admin/bookings-table";
import { DbUnavailable, PageHeader } from "@/components/admin/ui";

export const dynamic = "force-dynamic";

const FILTERS = [
  { key: "", label: "Semua" },
  { key: "hold", label: "Hold" },
  { key: "pending_payment", label: "Pending" },
  { key: "confirmed", label: "Confirmed" },
  { key: "cancelled", label: "Cancelled" },
  { key: "refunded", label: "Refunded" },
] as const;

export default async function AdminBookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status } = await searchParams;
  const res = await getBookings({ status });

  if (!res.ok) {
    return (
      <div className="space-y-6">
        <PageHeader title="Bookings" subtitle="Semua booking lintas event" />
        <DbUnavailable error={res.error} />
      </div>
    );
  }

  const bookings = res.data;
  const activeFilter = FILTERS.some((f) => f.key === status) ? status ?? "" : "";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bookings"
        subtitle={`Semua booking lintas event · ${bookings.length} hasil`}
      />

      {/* Filter tabs */}
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => {
          const active = activeFilter === f.key;
          return (
            <Link
              key={f.key || "all"}
              href={f.key ? `/admin/bookings?status=${f.key}` : "/admin/bookings"}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                active
                  ? "bg-accent text-canvas"
                  : "border border-edge bg-surface text-ink-2 hover:text-ink"
              }`}
            >
              {f.label}
            </Link>
          );
        })}
      </div>

      <BookingsTable bookings={bookings} showEvent />
    </div>
  );
}
