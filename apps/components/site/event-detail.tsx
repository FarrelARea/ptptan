"use client";

import { useState, useCallback } from "react";
import { SeatMap } from "@/components/site/seat-map";
import { CheckoutSheet } from "@/components/site/checkout-sheet";
import type { PublicEventDetail, PublicSofa, PublicSlot } from "@/lib/types";

type Props = {
  eventId: string;
  sofas: PublicSofa[];
  occupancy: PublicEventDetail["occupancy"];
  eventInfo: PublicEventDetail["event"];
};

export function EventDetailInteractive({
  eventId,
  sofas,
  occupancy,
  eventInfo,
}: Props) {
  const [selectedSlot, setSelectedSlot] = useState<{
    slotId: string;
    sofaName: string;
    slotNumber: number;
    status: PublicSlot["status"];
  } | null>(null);

  const handleSelect = useCallback(
    (
      slotId: string,
      info: { sofaName: string; slotNumber: number; status: PublicSlot["status"] }
    ) => {
      setSelectedSlot((prev) =>
        prev?.slotId === slotId ? null : { ...info, slotId }
      );
    },
    []
  );

  const handleClose = useCallback(() => setSelectedSlot(null), []);

  return (
    <>
      <SeatMap
        eventId={eventId}
        initialSofas={sofas}
        initialOccupancy={occupancy}
        onSelectSlot={handleSelect}
        selectedSlotId={selectedSlot?.slotId ?? null}
      />

      {/* Sticky bottom bar (mobile) */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-edge bg-canvas/95 backdrop-blur sm:hidden">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <span className="min-w-0 flex-1 truncate text-sm text-ink-2">
            {selectedSlot
              ? `${selectedSlot.sofaName} · Seat ${String(selectedSlot.slotNumber).padStart(2, "0")}`
              : "Pilih kursi untuk melanjutkan"}
          </span>
          <button
            type="button"
            onClick={() => {
              if (!selectedSlot) {
                document
                  .querySelector<HTMLElement>("[data-seatmap]")
                  ?.scrollIntoView({ behavior: "smooth" });
              }
            }}
            className="shrink-0 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-canvas shadow-[0_0_16px_-6px_rgba(34,211,238,0.6)] transition-colors hover:bg-accent/90"
          >
            {selectedSlot ? "Checkout" : "Pilih Kursi"}
          </button>
        </div>
      </div>

      {/* Checkout sheet */}
      <CheckoutSheet
        slot={selectedSlot}
        event={eventInfo}
        onClose={handleClose}
      />
    </>
  );
}
