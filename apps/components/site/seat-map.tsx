"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SLOT_FILL } from "@/lib/format";
import type { PublicSlot, PublicSofa } from "@/lib/types";
import { useToast } from "@/components/site/site-toast";

type SeatMapProps = {
  eventId: string;
  initialSofas: PublicSofa[];
  initialOccupancy: {
    totalSeats: number;
    bookedSeats: number;
    lockedSeats: number;
    availableSeats: number;
  };
  onSelectSlot: (slotId: string, info: {
    sofaName: string;
    slotNumber: number;
    status: PublicSlot["status"];
  }) => void;
  selectedSlotId: string | null;
};

type SlotState = PublicSlot;

export function SeatMap({
  eventId,
  initialSofas,
  initialOccupancy,
  onSelectSlot,
  selectedSlotId,
}: SeatMapProps) {
  const [sofas, setSofas] = useState<PublicSofa[]>(initialSofas);
  const [occupancy, setOccupancy] = useState(initialOccupancy);
  const [now, setNow] = useState(Date.now());
  const { show } = useToast();
  const prevSlots = useRef<Map<string, string>>(new Map());

  // 1s countdown tick
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // 5s polling reconciliation
  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetch(`/api/v1/events/${eventId}`);
        const json = await res.json();
        if (!cancelled && json.ok) {
          setSofas(json.data.sofas);
          setOccupancy(json.data.occupancy);
        }
      } catch {
        // silently ignore — next tick retries
      }
    };
    const id = setInterval(poll, 5000);
    return () => { cancelled = true; clearInterval(id); };
  }, [eventId]);

  // Detect slot state changes and show toasts
  useEffect(() => {
    for (const sofa of sofas) {
      for (const slot of sofa.slots) {
        const prev = prevSlots.current.get(slot.id);
        if (prev && prev !== slot.status) {
          if (slot.status === "booked" || slot.status === "locked") {
            // Someone took/locked this seat (not us selecting)
            if (selectedSlotId !== slot.id) {
              show(
                slot.status === "booked"
                  ? `${sofa.sofaName} Seat ${String(slot.slotNumber).padStart(2, "0")} baru saja diambil`
                  : `${sofa.sofaName} Seat ${String(slot.slotNumber).padStart(2, "0")} sedang diperiksa`,
                "error"
              );
            }
          }
        }
        prevSlots.current.set(slot.id, slot.status);
      }
    }
  }, [sofas, show, selectedSlotId]);

  const totalPct = occupancy.totalSeats > 0 ? Math.round((occupancy.bookedSeats / occupancy.totalSeats) * 100) : 0;
  const lockedPct = occupancy.totalSeats > 0 ? Math.round((occupancy.lockedSeats / occupancy.totalSeats) * 100) : 0;

  return (
    <div className="space-y-4">
      {/* Sofa cabinets */}
      {sofas.map((sofa) => {
        const bookedCount = sofa.slots.filter((s) => s.status === "booked").length;
        return (
          <div
            key={sofa.id}
            className="rounded-2xl border border-edge bg-canvas/40 p-4"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="font-display text-sm font-semibold text-ink">
                {sofa.sofaName}
              </span>
              <span className="font-mono text-[11px] text-ink-3">
                {bookedCount}/{sofa.slots.length} booked
              </span>
            </div>

            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
              {sofa.slots.map((slot) => (
                <SeatCell
                  key={slot.id}
                  slot={slot}
                  sofaName={sofa.sofaName}
                  now={now}
                  isSelected={selectedSlotId === slot.id}
                  onSelect={() => {
                    if (slot.status === "available" || (slot.status === "locked" && slot.lockedUntil && new Date(slot.lockedUntil).getTime() < now)) {
                      onSelectSlot(slot.id, {
                        sofaName: sofa.sofaName,
                        slotNumber: slot.slotNumber,
                        status: slot.status,
                      });
                    }
                  }}
                />
              ))}
            </div>
          </div>
        );
      })}

      {/* Occupancy bar */}
      <div>
        <div className="mb-1 flex items-center justify-between text-xs">
          <span className="text-ink-2">Occupancy</span>
          <span className="font-mono text-ink-3">
            {occupancy.bookedSeats}/{occupancy.totalSeats} seats
            {occupancy.lockedSeats > 0 ? ` · ${occupancy.lockedSeats} locked` : ""}
          </span>
        </div>
        <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-elevated/50">
          <div
            className="h-full rounded-l-full bg-lime transition-all"
            style={{ width: `${totalPct}%` }}
          />
          <div
            className="h-full bg-warn transition-all"
            style={{ width: `${lockedPct}%` }}
          />
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-[11px] text-ink-2">
        <span className="inline-flex items-center gap-1.5">
          <span className={`h-3 w-3 rounded ${SLOT_FILL.available}`} /> Tersedia
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className={`h-3 w-3 rounded ${SLOT_FILL.locked}`} /> Locked
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className={`h-3 w-3 rounded ${SLOT_FILL.booked}`} /> Booked
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className={`h-3 w-3 rounded ${SLOT_FILL.secret}`} /> Secret
        </span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// SeatCell — individual seat in the map
// ---------------------------------------------------------------------------

const SeatCell = function SeatCell({
  slot,
  sofaName,
  now,
  isSelected,
  onSelect,
}: {
  slot: SlotState;
  sofaName: string;
  now: number;
  isSelected: boolean;
  onSelect: () => void;
}) {
  const isExpiredLock =
    slot.status === "locked" &&
    slot.lockedUntil &&
    new Date(slot.lockedUntil).getTime() < now;

  const canTap =
    slot.status === "available" || isExpiredLock;

  // Compute countdown for locked seats
  let countdown = "";
  let urgent = false;
  if (slot.status === "locked" && slot.lockedUntil) {
    const remaining = Math.max(0, new Date(slot.lockedUntil).getTime() - now);
    if (remaining > 0) {
      const totalSec = Math.floor(remaining / 1000);
      const min = Math.floor(totalSec / 60);
      const sec = totalSec % 60;
      countdown = `${min}:${String(sec).padStart(2, "0")}`;
      urgent = totalSec < 60;
    }
  }

  const isSecret = slot.status === "booked" && slot.isSecret;
  const isBooked = slot.status === "booked";

  let fill: string;
  if (isSecret) fill = SLOT_FILL.secret;
  else if (isBooked) fill = SLOT_FILL.booked;
  else if (isExpiredLock) fill = SLOT_FILL.available;
  else if (slot.status === "cancelled") fill = "bg-elevated/60";
  else fill = SLOT_FILL[slot.status as keyof typeof SLOT_FILL] ?? SLOT_FILL.available;

  const title = `${sofaName} · Seat ${String(slot.slotNumber).padStart(2, "0")} — ${
    isExpiredLock ? "Tersedia" : slot.status === "booked" ? (isSecret ? "Secret" : "Booked") : slot.status
  }${slot.displayName ? ` (${slot.displayName})` : ""}`;

  return (
    <button
      type="button"
      title={title}
      disabled={!canTap}
      onClick={onSelect}
      className={`flex aspect-square flex-col items-center justify-center rounded-lg text-center transition-all ${
        canTap ? "hover:scale-105 cursor-pointer" : "cursor-default"
      } ${isSelected ? "ring-2 ring-accent shadow-[0_0_16px_-4px_rgba(34,211,238,0.6)]" : ""} ${fill}`}
    >
      <span className="font-mono text-[11px] font-bold text-ink/90">
        {String(slot.slotNumber).padStart(2, "0")}
      </span>

      {countdown ? (
        <span
          className={`font-mono text-[9px] leading-tight ${
            urgent ? "text-warn animate-pulse" : "text-warn/80"
          }`}
        >
          {countdown}
        </span>
      ) : isBooked ? (
        <span className="max-w-full truncate px-1 text-[9px] leading-tight text-ink/70">
          {isSecret ? "🕵️" : (slot.displayName ?? "—")}
        </span>
      ) : (
        <span className="text-[9px] leading-tight text-ink/50">
          {isExpiredLock ? "Tersedia" : "Tersedia"}
        </span>
      )}
    </button>
  );
};
