"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, X, RotateCcw, Undo2, Loader2 } from "lucide-react";
import { StatusBadge } from "@/components/admin/status-badge";
import { CsvButton } from "@/components/admin/csv-button";
import { formatIDR, type Tone } from "@/lib/format";
import type { BookingStatusRow } from "@/lib/types";
import { overrideBookingAction } from "@/lib/admin-actions";

type Action = "settle" | "release" | "cancel" | "refund";

const ACTION_BTN: Record<Action, { label: string; className: string; icon: typeof Check }> = {
  settle: { label: "Settle", className: "text-lime hover:bg-lime/10 border-lime/30", icon: Check },
  release: { label: "Release", className: "text-accent hover:bg-accent/10 border-accent/30", icon: Undo2 },
  cancel: { label: "Cancel", className: "text-danger hover:bg-danger/10 border-danger/30", icon: X },
  refund: { label: "Refund", className: "text-accent-2 hover:bg-accent-2/10 border-accent-2/30", icon: RotateCcw },
};

function availableActions(row: BookingStatusRow): Action[] {
  switch (row.status) {
    case "hold":
      return ["settle", "release"];
    case "pending_payment":
      return ["settle", "cancel"];
    case "confirmed":
      return ["refund"];
    default:
      return [];
  }
}

function amountLabel(row: BookingStatusRow) {
  if (row.status === "confirmed" && row.paidAmount < row.totalAmount) {
    return (
      <>
        {formatIDR(row.paidAmount)}{" "}
        <small className="text-ink-3">(sisa {formatIDR(row.totalAmount - row.paidAmount)})</small>
      </>
    );
  }
  return formatIDR(row.totalAmount);
}

export function BookingsTable({
  bookings,
  showEvent = false,
  emptyTitle = "Belum ada booking",
}: {
  bookings: BookingStatusRow[];
  showEvent?: boolean;
  emptyTitle?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const runAction = (row: BookingStatusRow, action: Action) => {
    if (action === "cancel" || action === "refund") {
      const label = action === "refund" ? "refund" : "cancel booking";
      if (!window.confirm(`Yakin ingin ${label} ${row.bookingCode} (${row.guestName})?`)) return;
    }
    startTransition(async () => {
      const res = await overrideBookingAction(row.id, action);
      if (res.ok) {
        router.refresh();
      } else {
        window.alert(`Gagal: ${res.error}`);
      }
    });
  };

  const csvColumns = [
    { key: "bookingCode", header: "Code" },
    { key: "guestName", header: "Guest" },
    { key: "phone", header: "WhatsApp" },
    { key: "seat", header: "Seat" },
    { key: "sofaName", header: "Sofa" },
    { key: "statusLabel", header: "Status" },
    { key: "paymentType", header: "Payment" },
    { key: "totalAmount", header: "Total" },
    { key: "paidAmount", header: "Paid" },
    { key: "eventTitle", header: "Event" },
    { key: "createdAt", header: "Created" },
  ];

  return (
    <div className="overflow-hidden rounded-2xl border border-edge bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-edge px-4 py-3">
        <div className="flex items-center gap-2">
          <h3 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-ink-2">
            Bookings
          </h3>
          <span className="rounded-full bg-elevated px-2 py-0.5 font-mono text-[11px] text-ink-2">
            {bookings.length}
          </span>
        </div>
        <CsvButton filename="ptpt-bookings" columns={csvColumns} rows={bookings} />
      </div>

      {bookings.length === 0 ? (
        <p className="px-4 py-10 text-center text-sm text-ink-3">{emptyTitle}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-edge text-left text-[11px] uppercase tracking-[0.05em] text-ink-3">
                <th className="px-4 py-2.5 font-semibold">Code</th>
                <th className="px-4 py-2.5 font-semibold">Guest</th>
                <th className="px-4 py-2.5 font-semibold">Seat</th>
                {showEvent && <th className="px-4 py-2.5 font-semibold">Event</th>}
                <th className="px-4 py-2.5 font-semibold">Status</th>
                <th className="px-4 py-2.5 font-semibold">Amount</th>
                <th className="px-4 py-2.5 text-right font-semibold">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {bookings.map((row) => {
                const actions = availableActions(row);
                return (
                  <tr
                    key={row.id}
                    className="border-b border-edge/50 last:border-b-0 hover:bg-elevated/20"
                  >
                    <td className="px-4 py-3 font-mono text-xs text-accent">{row.bookingCode}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-ink">
                        {row.isSecret ? <SecretName /> : row.guestName}
                      </div>
                      <div className="font-mono text-[11px] text-ink-3">{row.phone}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-ink-2">{row.seat}</td>
                    {showEvent && (
                      <td className="max-w-[180px] truncate px-4 py-3 text-ink-2">
                        {row.eventTitle}
                      </td>
                    )}
                    <td className="px-4 py-3">
                      <StatusBadge label={row.statusLabel} tone={row.statusTone as Tone} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-ink">
                      {amountLabel(row)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        {actions.map((a) => {
                          const cfg = ACTION_BTN[a];
                          const Icon = cfg.icon;
                          return (
                            <button
                              key={a}
                              type="button"
                              disabled={pending}
                              title={cfg.label}
                              onClick={() => runAction(row, a)}
                              className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border bg-canvas/40 transition-colors disabled:opacity-40 ${cfg.className}`}
                            >
                              {pending ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Icon className="h-3.5 w-3.5" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function SecretName() {
  return (
    <span className="inline-flex items-center gap-1 text-accent-2">
      Secret <span aria-label="terverifikasi">✅</span>
    </span>
  );
}

