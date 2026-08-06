// Serializable row shapes passed from server components to admin client components.

import type {
  BookingStatusKey,
  EventStatusKey,
  Tone,
} from "@/lib/format";

export type BookingStatusRow = {
  id: string;
  bookingCode: string;
  guestName: string;
  phone: string;
  isSecret: boolean;
  seat: string;
  sofaName: string;
  slotNumber: number;
  status: BookingStatusKey;
  statusLabel: string;
  statusTone: Tone;
  paymentType: "dp" | "full";
  totalAmount: number;
  paidAmount: number;
  createdAt: string;
  eventId: string;
  eventTitle: string;
};

export type PayoutRow = {
  id: string;
  guestName: string;
  isSecret: boolean;
  bookingCode: string;
  paymentMethod: string | null;
  amount: number;
  paymentType: "dp" | "full";
  paidAt: string;
  eventTitle: string;
};

export type EventSummary = {
  id: string;
  title: string;
  venueName: string;
  eventDate: string;
  endTime: string | null;
  pricePerPerson: number;
  minDpAmount: number;
  status: EventStatusKey;
  statusLabel: string;
  statusTone: Tone;
  totalSeats: number;
  bookedSeats: number;
  lockedSeats: number;
  availableSeats: number;
  collected: number;
  pending: number;
  createdAt: string;
};

export type DashboardData = {
  kpis: {
    collected: number;
    pending: number;
    bookedSeats: number;
    activeHolds: number;
    totalSeats: number;
  };
  featuredEvent: EventSummary | null;
  events: EventSummary[];
  bookings: BookingStatusRow[];
  payouts: PayoutRow[];
};

export type SofaMapRow = {
  id: string;
  sofaName: string;
  position: number;
  slots: {
    id: string;
    slotNumber: number;
    status: "available" | "locked" | "booked" | "cancelled";
    isSecret: boolean;
    guestName: string | null;
  }[];
};

// ---------------------------------------------------------------------------
// Public (site) types — passed to customer-facing components
// ---------------------------------------------------------------------------

export type SiteEventCard = {
  id: string;
  title: string;
  venueName: string;
  eventDate: string;
  endTime: string | null;
  pricePerPerson: number;
  minDpAmount: number;
  inclusions: string | null;
  terms: string | null;
  totalSeats: number;
  bookedSeats: number;
  lockedSeats: number;
  availableSeats: number;
};

export type PublicSlot = {
  id: string;
  slotNumber: number;
  status: "available" | "locked" | "booked" | "cancelled";
  lockedUntil: string | null;
  isSecret: boolean;
  displayName: string | null; // real name or "Secret ✅" — only for booked slots
};

export type PublicSofa = {
  id: string;
  sofaName: string;
  position: number;
  slots: PublicSlot[];
};

export type PublicEventDetail = {
  event: {
    id: string;
    title: string;
    venueName: string;
    eventDate: string;
    endTime: string | null;
    pricePerPerson: number;
    minDpAmount: number;
    inclusions: string | null;
    terms: string | null;
    status: string;
  };
  occupancy: {
    totalSeats: number;
    bookedSeats: number;
    lockedSeats: number;
    availableSeats: number;
  };
  sofas: PublicSofa[];
};

// ---------------------------------------------------------------------------

export type EventDetailData = {
  event: {
    id: string;
    title: string;
    venueName: string;
    eventDate: string;
    endTime: string | null;
    pricePerPerson: number;
    minDpAmount: number;
    inclusions: string | null;
    terms: string | null;
    status: EventStatusKey;
    statusLabel: string;
    statusTone: Tone;
    createdAt: string;
  };
  occupancy: {
    totalSeats: number;
    bookedSeats: number;
    lockedSeats: number;
    availableSeats: number;
    collected: number;
    pending: number;
  };
  sofas: SofaMapRow[];
};
