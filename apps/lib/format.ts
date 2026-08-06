// Shared formatting + status-label helpers for the admin panel.
// Server-safe (no client-only imports). Client components receive plain props.

export type Tone = "lime" | "cyan" | "warn" | "rose" | "fuchsia" | "muted";

export const TONE_TEXT: Record<Tone, string> = {
  lime: "text-lime",
  cyan: "text-accent",
  warn: "text-warn",
  rose: "text-danger",
  fuchsia: "text-accent-2",
  muted: "text-ink-3",
};

export const TONE_DOT: Record<Tone, string> = {
  lime: "bg-lime",
  cyan: "bg-accent",
  warn: "bg-warn",
  rose: "bg-danger",
  fuchsia: "bg-accent-2",
  muted: "bg-ink-3",
};

export const TONE_BADGE: Record<Tone, string> = {
  lime: "bg-lime/10 text-lime ring-lime/30",
  cyan: "bg-accent/10 text-accent ring-accent/30",
  warn: "bg-warn/10 text-warn ring-warn/30",
  rose: "bg-danger/10 text-danger ring-danger/30",
  fuchsia: "bg-accent-2/10 text-accent-2 ring-accent-2/30",
  muted: "bg-ink-3/10 text-ink-3 ring-ink-3/30",
};

export function formatIDR(n: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n);
}

export function formatDateTime(d: Date | string | null | undefined): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatDate(d: Date | string | null | undefined): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatTime(d: Date | string | null | undefined): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/** 'SOFA 3' → 3 ; falls back to position+1 */
export function sofaNumber(sofaName: string, position: number): number {
  const m = /(\d+)\s*$/.exec(sofaName.trim());
  return m ? Number(m[1]) : position + 1;
}

/** Mockup seat label: S1·01 */
export function seatLabel(sofaName: string, position: number, slotNumber: number): string {
  return `S${sofaNumber(sofaName, position)}·${String(slotNumber).padStart(2, "0")}`;
}

export type BookingStatusKey =
  | "hold"
  | "pending_payment"
  | "confirmed"
  | "cancelled"
  | "refunded";

export type PaymentStatusKey =
  | "initialized"
  | "pending"
  | "settled"
  | "failed"
  | "refunded";

export type EventStatusKey =
  | "draft"
  | "published"
  | "active"
  | "closed"
  | "cancelled";

export function bookingStatusMeta(
  status: BookingStatusKey,
  paidAmount: number,
  totalAmount: number
): { label: string; tone: Tone } {
  switch (status) {
    case "hold":
      return { label: "HOLD", tone: "cyan" };
    case "pending_payment":
      return { label: "PENDING", tone: "warn" };
    case "confirmed":
      return paidAmount >= totalAmount
        ? { label: "PAID", tone: "lime" }
        : { label: "DP PAID", tone: "warn" };
    case "cancelled":
      return { label: "CANCELLED", tone: "muted" };
    case "refunded":
      return { label: "REFUNDED", tone: "rose" };
  }
}

export const EVENT_STATUS_META: Record<EventStatusKey, { label: string; tone: Tone }> = {
  draft: { label: "DRAFT", tone: "muted" },
  published: { label: "PUBLISHED", tone: "cyan" },
  active: { label: "ACTIVE", tone: "lime" },
  closed: { label: "CLOSED", tone: "warn" },
  cancelled: { label: "CANCELLED", tone: "rose" },
};

export const PAYMENT_STATUS_META: Record<PaymentStatusKey, { label: string; tone: Tone }> = {
  initialized: { label: "INITIALIZED", tone: "muted" },
  pending: { label: "PENDING", tone: "warn" },
  settled: { label: "SETTLED", tone: "lime" },
  failed: { label: "FAILED", tone: "rose" },
  refunded: { label: "REFUNDED", tone: "fuchsia" },
};

/** Slot fill (gradient) classes per state, matching docs D.1.2 */
export const SLOT_FILL: Record<"available" | "locked" | "booked" | "secret", string> = {
  available: "bg-[linear-gradient(180deg,#052e16,#166534)]",
  locked: "bg-[linear-gradient(180deg,#422006,#78350f)]",
  booked: "bg-[linear-gradient(180deg,#4c0519,#9f1239)]",
  secret: "bg-[linear-gradient(180deg,#3b0764,#a21caf)]",
};
