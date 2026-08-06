import { SLOT_FILL } from "@/lib/format";
import type { SofaMapRow } from "@/lib/types";

const STATUS_LABEL: Record<string, string> = {
  available: "Tersedia",
  locked: "Locked",
  booked: "Booked",
  cancelled: "Dilepas",
};

export function SlotGrid({ sofas }: { sofas: SofaMapRow[] }) {
  return (
    <div className="space-y-4">
      {sofas.map((sofa) => {
        const booked = sofa.slots.filter((s) => s.status === "booked").length;
        return (
          <div key={sofa.id} className="rounded-2xl border border-edge bg-canvas/40 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="font-display text-sm font-semibold text-ink">{sofa.sofaName}</span>
              <span className="font-mono text-[11px] text-ink-3">
                {booked}/{sofa.slots.length} booked
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
              {sofa.slots.map((slot) => {
                const isSecret = slot.status === "booked" && slot.isSecret;
                const fill =
                  slot.status === "cancelled"
                    ? "bg-elevated/60"
                    : isSecret
                      ? SLOT_FILL.secret
                      : SLOT_FILL[slot.status as keyof typeof SLOT_FILL] ?? SLOT_FILL.available;
                return (
                  <div
                    key={slot.id}
                    title={`${sofa.sofaName} · Seat ${slot.slotNumber} — ${STATUS_LABEL[slot.status]}${isSecret ? " (Secret)" : ""}`}
                    className={`flex aspect-square flex-col items-center justify-center rounded-lg text-center ${fill}`}
                  >
                    <span className="font-mono text-[11px] font-bold text-ink/90">
                      {String(slot.slotNumber).padStart(2, "0")}
                    </span>
                    <span className="max-w-full truncate px-1 text-[9px] leading-tight text-ink/70">
                      {slot.status === "booked"
                        ? isSecret
                          ? "Secret ✅"
                          : (slot.guestName ?? "—")
                        : STATUS_LABEL[slot.status]}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function SlotLegend() {
  const items = [
    { swatch: SLOT_FILL.available, label: "Available" },
    { swatch: SLOT_FILL.locked, label: "Locked" },
    { swatch: SLOT_FILL.booked, label: "Booked" },
    { swatch: SLOT_FILL.secret, label: "Secret" },
  ];
  return (
    <div className="flex flex-wrap items-center gap-4">
      {items.map((it) => (
        <span key={it.label} className="inline-flex items-center gap-1.5 text-[11px] text-ink-2">
          <span className={`h-3 w-3 rounded ${it.swatch}`} /> {it.label}
        </span>
      ))}
    </div>
  );
}
