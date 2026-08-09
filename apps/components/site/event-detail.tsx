"use client";

import { useState, useCallback } from "react";
import { Minus, Plus } from "lucide-react";
import { CheckoutSheet, type HoldData } from "@/components/site/checkout-sheet";
import { HoldResumeBanner } from "@/components/site/hold-resume-banner";
import { formatIDR } from "@/lib/format";
import type { PublicEventDetail } from "@/lib/types";

type Props = {
  occupancy: PublicEventDetail["occupancy"];
  eventInfo: PublicEventDetail["event"];
};

export function EventDetailInteractive({ occupancy, eventInfo }: Props) {
  const [quantity, setQuantity] = useState(1);
  const [open, setOpen] = useState(false);
  const [resume, setResume] = useState<HoldData | null>(null);
  const [nonce, setNonce] = useState(0);

  const max = Math.max(1, occupancy.availableSeats);

  const inc = useCallback(() => setQuantity((q) => Math.min(max, q + 1)), [max]);
  const dec = useCallback(() => setQuantity((q) => Math.max(1, q - 1)), []);

  const bookable = occupancy.availableSeats > 0;

  const qty = resume ? resume.quantity : quantity;

  return (
    <div className="space-y-4">
      {/* Ticket capacity */}
      <section className="rounded-2xl border border-edge bg-surface p-4">
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="text-ink-2">Occupancy</span>
          <span className="font-mono text-ink-3">
            {occupancy.totalBooked}/{occupancy.capacity} peserta
            {occupancy.activeHolds > 0 ? ` · ${occupancy.activeHolds} hold` : ""}
          </span>
        </div>
        <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-elevated/50">
          <div
            className="h-full rounded-l-full bg-lime transition-all"
            style={{
              width: `${occupancy.capacity > 0 ? Math.round((occupancy.totalBooked / occupancy.capacity) * 100) : 0}%`,
            }}
          />
          <div
            className="h-full bg-warn transition-all"
            style={{
              width: `${occupancy.capacity > 0 ? Math.round((occupancy.activeHolds / occupancy.capacity) * 100) : 0}%`,
            }}
          />
        </div>
        <div className="mt-1 text-[11px] text-ink-3">
          {occupancy.availableSeats > 0 ? (
            `${occupancy.availableSeats} slot tersisa`
          ) : (
            <span className="text-danger">Penuh — tidak ada slot tersisa</span>
          )}
        </div>
      </section>

      {/* Ticket quantity stepper */}
      <section className="rounded-2xl border border-edge bg-surface p-4">
        <div className="mb-1 flex items-center justify-between text-xs">
          <span className="text-ink-2">Jumlah peserta</span>
          <span className="font-mono text-ink-3">max {max}</span>
        </div>
        <div className="mt-2 flex items-center gap-3">
          <button
            type="button"
            disabled={quantity <= 1}
            onClick={dec}
            aria-label="Kurangi"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-edge bg-canvas/40 text-ink transition-colors hover:bg-elevated/30 disabled:opacity-40"
          >
            <Minus className="h-4 w-4" />
          </button>
          <span className="min-w-16 text-center font-display text-2xl font-bold text-ink">
            {quantity}
          </span>
          <button
            type="button"
            disabled={quantity >= max}
            onClick={inc}
            aria-label="Tambah"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-accent/30 bg-accent/10 text-accent transition-colors hover:bg-accent/20 disabled:opacity-40"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-2 text-[11px] text-ink-3">
          Total: {formatIDR(eventInfo.pricePerPerson * quantity)} ({quantity} ×{" "}
          {formatIDR(eventInfo.pricePerPerson)})
        </p>
      </section>

      {/* Hold resume banner (guest, not logged in) */}
      <HoldResumeBanner
        eventId={eventInfo.id}
        onResume={(h) => {
          setResume({
            bookingId: h.bookingId,
            bookingCode: h.bookingCode,
            quantity: h.quantity,
            totalAmount: h.totalAmount,
            payableAmount: h.payableAmount,
            expiresAt: h.expiresAt,
          });
          setOpen(true);
        }}
      />

      {/* Book CTA */}
      <button
        type="button"
        disabled={!bookable}
        onClick={() => {
          setNonce((n) => n + 1);
          setResume(null);
          setOpen(true);
        }}
        className="w-full rounded-xl bg-accent px-4 py-3 text-sm font-bold text-canvas shadow-[0_0_24px_-8px_rgba(34,211,238,0.7)] transition-colors hover:bg-accent/90 disabled:opacity-50"
      >
        {bookable ? `Booking ${quantity} peserta` : "Event Penuh"}
      </button>

      {/* Checkout sheet — keyed so each open mounts fresh with the right initial state */}
      <CheckoutSheet
        key={open ? (resume ? `resume-${resume.bookingId}` : `new-${nonce}`) : "closed"}
        quantity={qty}
        event={eventInfo}
        open={open}
        onClose={() => {
          setOpen(false);
          setResume(null);
        }}
        resume={resume}
      />
    </div>
  );
}