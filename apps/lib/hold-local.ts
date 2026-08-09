// Client-only persistence for a guest's active hold (seat they locked but haven't
// paid yet). Lets a not-logged-in customer come back and resume payment.
export const HOLD_KEY = "ptpt:hold";

export type StoredHold = {
  bookingId: string;
  bookingCode: string;
  quantity: number;
  payableAmount: number;
  expiresAt: string; // ISO
  eventId: string;
  phoneNumber: string;
};

export function saveHold(h: StoredHold) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(HOLD_KEY, JSON.stringify(h));
  } catch {
    // ignore quota / privacy-mode errors
  }
}

export function getHold(): StoredHold | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(HOLD_KEY);
    return raw ? (JSON.parse(raw) as StoredHold) : null;
  } catch {
    return null;
  }
}

export function clearHold() {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(HOLD_KEY);
  } catch {
    // ignore
  }
}
