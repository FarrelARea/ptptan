import { formatIDR, formatDateTime } from "@/lib/format";
import type { PayoutRow } from "@/lib/types";

export function RecentPayouts({ payouts }: { payouts: PayoutRow[] }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-edge bg-surface">
      <div className="flex items-center justify-between gap-3 border-b border-edge px-4 py-3">
        <h3 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-ink-2">
          Recent Payouts
        </h3>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-lime/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-lime ring-1 ring-inset ring-lime/30">
          <span className="h-1.5 w-1.5 rounded-full bg-lime" /> settled
        </span>
      </div>
      {payouts.length === 0 ? (
        <p className="px-4 py-10 text-center text-sm text-ink-3">Belum ada payout.</p>
      ) : (
        <ul className="divide-y divide-edge/50">
          {payouts.map((p) => (
            <li key={p.id} className="flex items-center gap-3 px-4 py-3">
              <span className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-elevated font-display text-sm font-bold text-accent">
                {p.isSecret ? "🕵️" : p.guestName.charAt(0).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <b className="block truncate text-sm text-ink">
                  {p.isSecret ? "Secret ✅" : p.guestName}
                </b>
                <span className="block truncate font-mono text-[11px] text-ink-3">
                  {p.bookingCode} · {p.paymentMethod ?? "—"}
                </span>
              </span>
              <span className="text-right">
                <b className="block font-mono text-xs text-lime">{formatIDR(p.amount)}</b>
                <span className="block text-[10px] uppercase tracking-wide text-ink-3">
                  {p.paymentType} · {formatDateTime(p.paidAt)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
