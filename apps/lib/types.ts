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
  quantity: number;
  status: BookingStatusKey;
  statusLabel: string;
  statusTone: Tone;
  totalAmount: number;
  paidAmount: number;
  createdAt: string;
  eventId: string;
  eventTitle: string;
};

export type PayoutRow = {
  id: string;
  guestName: string;
  bookingCode: string;
  paymentMethod: string | null;
  amount: number;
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
  capacity: number;
  status: EventStatusKey;
  statusLabel: string;
  statusTone: Tone;
  totalBooked: number;
  activeHolds: number;
  availableSeats: number;
  collected: number;
  pending: number;
  createdAt: string;
};

export type WalletPayoutRow = {
  id: string;
  amount: number;
  requestedBy: string | null;
  note: string | null;
  createdAt: string;
};

export type WalletData = {
  snapshot: {
    totalIn: number;
    withdrawn: number;
    available: number;
    threshold: number;
    canWithdraw: boolean;
  };
  payouts: WalletPayoutRow[];
};

export type DashboardData = {
  kpis: {
    collected: number;
    pending: number;
    bookedGuests: number;
    activeHolds: number;
    totalCapacity: number;
  };
  featuredEvent: EventSummary | null;
  events: EventSummary[];
  bookings: BookingStatusRow[];
  payouts: PayoutRow[];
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
  inclusions: string | null;
  terms: string | null;
  capacity: number;
  totalBooked: number;
  activeHolds: number;
  availableSeats: number;
};

export type PublicEventDetail = {
  event: {
    id: string;
    title: string;
    venueName: string;
    eventDate: string;
    endTime: string | null;
    pricePerPerson: number;
    capacity: number;
    inclusions: string | null;
    terms: string | null;
    status: string;
  };
  occupancy: {
    capacity: number;
    totalBooked: number;
    activeHolds: number;
    availableSeats: number;
  };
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
    capacity: number;
    inclusions: string | null;
    terms: string | null;
    status: EventStatusKey;
    statusLabel: string;
    statusTone: Tone;
    createdAt: string;
  };
  occupancy: {
    capacity: number;
    totalBooked: number;
    activeHolds: number;
    availableSeats: number;
    collected: number;
    pending: number;
  };
  bookings: BookingStatusRow[];
};
