import { Ticket, Home } from "lucide-react";
import Link from "next/link";
import { requireAuth } from "@/lib/auth/dal";
import { getCustomerBookings } from "@/lib/auth-queries";
import { SignOutButton } from "@/components/auth/account-actions";
import { AccountBookingItem } from "@/components/auth/account-booking-item";

export const dynamic = "force-dynamic";

const STATUS_META: Record<string, { label: string; tone: string }> = {
  hold: { label: "Hold", tone: "warn" },
  pending_payment: { label: "Pending", tone: "warn" },
  confirmed: { label: "Confirmed", tone: "lime" },
  cancelled: { label: "Cancelled", tone: "rose" },
  refunded: { label: "Refunded", tone: "muted" },
};

export default async function AccountPage() {
  const user = await requireAuth();
  const res = await getCustomerBookings(user.id);

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10">
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink">Akun Saya</h1>
          <p className="mt-1 text-sm text-ink-2">{user.fullName}</p>
          <p className="text-xs text-ink-3">{user.email}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-xl border border-edge px-3 py-2 text-sm font-medium text-ink-2 transition-colors hover:bg-elevated/30 hover:text-ink"
          >
            <Home className="h-4 w-4" /> Beranda
          </Link>
          <SignOutButton />
        </div>
      </div>

      <h2 className="mb-3 text-[13px] font-semibold uppercase tracking-[0.08em] text-ink-2">
        Riwayat Booking
      </h2>

      {!res.ok ? (
        <p className="rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          Gagal memuat data. {res.error}
        </p>
      ) : res.data.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-edge bg-surface px-6 py-10 text-center">
          <Ticket className="mb-3 h-8 w-8 text-ink-3" />
          <p className="text-sm font-medium text-ink">Belum ada booking</p>
          <p className="mt-1 text-sm text-ink-3">Cari party dan booking slot sofa-mu.</p>
        </div>
      ) : (
        <ul className="divide-y divide-edge/60 rounded-2xl border border-edge bg-surface">
          {res.data.map((b) => {
            const meta = STATUS_META[b.bookingStatus] ?? { label: b.bookingStatus, tone: "muted" };
            return (
              <AccountBookingItem
                key={b.id}
                booking={b}
                label={meta.label}
                tone={meta.tone}
              />
            );
          })}
        </ul>
      )}
    </div>
  );
}
