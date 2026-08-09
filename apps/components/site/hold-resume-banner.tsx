"use client";

import { useEffect, useCallback, useState } from "react";
import { Ticket, Timer, ArrowRight } from "lucide-react";
import { getHold, clearHold } from "@/lib/hold-local";
import { useCountdown } from "@/components/site/checkout-sheet";
import { formatIDR } from "@/lib/format";

export type ResumeHold = {
  bookingId: string;
  bookingCode: string;
  quantity: number;
  totalAmount: number;
  payableAmount: number;
  expiresAt: string;
  eventId: string;
  eventTitle: string;
  eventDate: string;
};

// A guest's held seat, persisted in localStorage so they can resume payment later.
export function HoldResumeBanner({
  eventId,
  onResume,
}: {
  eventId: string;
  onResume: (hold: ResumeHold) => void;
}) {
  const [hold, setHold] = useState<ResumeHold | null>(null);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const stored = getHold();
      if (!stored || stored.eventId !== eventId) return;

      try {
        const res = await fetch(
          `/api/v1/bookings/resume?booking_id=${encodeURIComponent(stored.bookingId)}`
        );
        const json = await res.json();
        if (cancelled) return;
        if (json?.ok && (json.data.bookingStatus === "hold" || json.data.bookingStatus === "pending_payment")) {
          setHold({
            bookingId: json.data.bookingId,
            bookingCode: json.data.bookingCode,
            quantity: json.data.quantity,
            totalAmount: json.data.totalAmount,
            payableAmount: json.data.payableAmount,
            expiresAt: json.data.expiresAt ?? stored.expiresAt,
            eventId,
            eventTitle: json.data.event.title,
            eventDate: json.data.event.eventDate,
          });
        } else {
          // Booking confirmed/cancelled/expired server-side → drop stale hold
          clearHold();
        }
      } catch {
        if (!cancelled) {
          // Network hiccup: keep local copy so user isn't left hanging
          setHold({
            ...stored,
            totalAmount: stored.payableAmount,
            eventTitle: "",
            eventDate: "",
          });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [eventId]);

  const dismiss = useCallback(async () => {
    const stored = getHold();
    if (stored) {
      try {
        await fetch("/api/v1/bookings/cancel", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ booking_id: stored.bookingId, phone_number: stored.phoneNumber }),
        });
      } catch {
        // best-effort release; local copy is cleared regardless
      }
    }
    clearHold();
    setHold(null);
  }, []);

  if (!hold) return null;

  return <HoldCard hold={hold} onResume={onResume} onDismiss={dismiss} />;
}

function HoldCard({
  hold,
  onResume,
  onDismiss,
}: {
  hold: ResumeHold;
  onResume: (h: ResumeHold) => void;
  onDismiss: () => void;
}) {
  const { display, urgent } = useCountdown(hold.expiresAt);

  return (
    <div className="overflow-hidden rounded-2xl border border-warn/40 bg-warn/5">
      <div className="flex items-start gap-3 p-4">
        <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-warn/15 text-warn">
          <Ticket className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-ink">
              Seat kamu masih di-hold
            </p>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                urgent
                  ? "bg-danger/10 text-danger ring-1 ring-inset ring-danger/20 animate-pulse"
                  : "bg-warn/10 text-warn ring-1 ring-inset ring-warn/20"
              }`}
            >
              <Timer className="h-3 w-3" /> {display}
            </span>
          </div>
          <p className="mt-0.5 font-mono text-xs text-accent">{hold.bookingCode}</p>
          <p className="mt-1 text-xs text-ink-2">
            {hold.quantity} peserta · {formatIDR(hold.payableAmount)}
          </p>
        </div>
      </div>

      <div className="flex gap-2 border-t border-warn/20 bg-canvas/30 px-4 py-2.5">
        <button
          type="button"
          onClick={() => onResume(hold)}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-sm font-bold text-canvas transition-colors hover:bg-accent/90"
        >
          Lanjut Bayar <ArrowRight className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-xl border border-edge px-3 py-2 text-xs font-medium text-ink-2 transition-colors hover:text-ink"
        >
          Abaikan
        </button>
      </div>
    </div>
  );
}
