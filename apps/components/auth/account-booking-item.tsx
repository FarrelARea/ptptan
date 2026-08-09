"use client";

import { useCallback, useState } from "react";
import { Loader2, ArrowRight, Timer, Download } from "lucide-react";
import { CheckoutSheet, useCountdown, type HoldData } from "@/components/site/checkout-sheet";
import { CustomerStatusBadge } from "@/components/auth/account-actions";
import { downloadETicketPdf } from "@/lib/e-ticket-pdf";
import { formatIDR, formatDate } from "@/lib/format";

type AccountBooking = {
  id: string;
  bookingCode: string;
  eventTitle: string;
  eventDate: string;
  quantity: number;
  fullName: string;
  phoneNumber: string;
  totalAmount: number;
  paidAmount: number;
  bookingStatus: string;
  expiresAt: string | null;
};

type EventInfo = {
  id: string;
  pricePerPerson: number;
  title: string;
  venueName: string;
  eventDate: string;
};

export function AccountBookingItem({
  booking,
  label,
  tone,
}: {
  booking: AccountBooking;
  label: string;
  tone: string;
}) {
  const [open, setOpen] = useState(false);
  const [resume, setResume] = useState<HoldData | null>(null);
  const [event, setEvent] = useState<EventInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const actionable = booking.bookingStatus === "hold" || booking.bookingStatus === "pending_payment";
  const downloadable = booking.bookingStatus === "confirmed";

  const downloadTicket = useCallback(() => {
    setDownloading(true);
    try {
      downloadETicketPdf({
        bookingCode: booking.bookingCode,
        quantity: booking.quantity,
        eventTitle: booking.eventTitle,
        fullName: booking.fullName,
        paidAmount: booking.paidAmount,
        phoneNumber: booking.phoneNumber,
      });
    } finally {
      setDownloading(false);
    }
  }, [booking]);

  const resumePayment = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/bookings/resume?booking_id=${encodeURIComponent(booking.id)}`);
      const json = await res.json();
      if (!json?.ok || (json.data.bookingStatus !== "hold" && json.data.bookingStatus !== "pending_payment")) {
        alert("Booking ini sudah tidak aktif untuk dilanjutkan.");
        return;
      }
      setEvent({
        id: json.data.event.id,
        pricePerPerson: json.data.event.pricePerPerson,
        title: json.data.event.title,
        venueName: json.data.event.venueName,
        eventDate: json.data.event.eventDate,
      });
      setResume({
        bookingId: json.data.bookingId,
        bookingCode: json.data.bookingCode,
        quantity: json.data.quantity,
        totalAmount: json.data.totalAmount,
        payableAmount: json.data.payableAmount,
        expiresAt: json.data.expiresAt ?? booking.expiresAt ?? new Date().toISOString(),
      });
      setOpen(true);
    } catch {
      alert("Gagal memuat booking.");
    } finally {
      setLoading(false);
    }
  }, [booking]);

  return (
    <>
      <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-accent">{booking.bookingCode}</span>
            {booking.bookingStatus === "hold" && booking.expiresAt ? (
              <HoldCountdown target={booking.expiresAt} />
            ) : null}
          </div>
          <div className="mt-0.5 truncate text-sm font-medium text-ink">{booking.eventTitle}</div>
          <div className="text-xs text-ink-3">
            {formatDate(booking.eventDate)} · {booking.quantity} orang · {formatIDR(booking.totalAmount)}
          </div>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <div className="text-xs font-medium text-ink-2">Bayar {formatIDR(booking.paidAmount)}</div>
          <CustomerStatusBadge label={label} tone={tone} />
          {actionable && (
            <button
              type="button"
              disabled={loading}
              onClick={resumePayment}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-bold text-canvas transition-colors hover:bg-accent/90 disabled:opacity-50"
            >
              {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <ArrowRight className="h-3 w-3" />}
              Lanjut Bayar
            </button>
          )}
          {downloadable && (
            <button
              type="button"
              disabled={downloading}
              onClick={downloadTicket}
              className="inline-flex items-center gap-1.5 rounded-lg bg-lime px-3 py-1.5 text-xs font-bold text-canvas transition-colors hover:bg-lime/90 disabled:opacity-50"
            >
              {downloading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Download className="h-3 w-3" />}
              Download Tiket
            </button>
          )}
        </div>
      </li>

      <CheckoutSheet
        key={open ? `resume-${resume?.bookingId ?? booking.id}` : "closed"}
        quantity={resume?.quantity ?? booking.quantity}
        event={event ?? { id: "", pricePerPerson: 0, title: "", venueName: "", eventDate: "" }}
        open={open}
        onClose={() => {
          setOpen(false);
          setResume(null);
        }}
        resume={resume}
      />
    </>
  );
}

function HoldCountdown({ target }: { target: string }) {
  const { display, urgent } = useCountdown(target);
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
        urgent
          ? "bg-danger/10 text-danger ring-1 ring-inset ring-danger/20 animate-pulse"
          : "bg-warn/10 text-warn ring-1 ring-inset ring-warn/20"
      }`}
    >
      <Timer className="h-3 w-3" /> {display}
    </span>
  );
}
