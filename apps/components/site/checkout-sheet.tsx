"use client";

import { useState, useEffect, useCallback } from "react";
import { Loader2, Lock, CreditCard, QrCode, Landmark, CheckCircle2, MessageCircle, Download } from "lucide-react";
import { formatIDR } from "@/lib/format";
import { useToast } from "@/components/site/site-toast";
import { saveHold, clearHold } from "@/lib/hold-local";
import { downloadETicketPdf } from "@/lib/e-ticket-pdf";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type EventInfo = {
  id: string;
  pricePerPerson: number;
  title: string;
  venueName: string;
  eventDate: string;
};

export type HoldData = {
  bookingId: string;
  bookingCode: string;
  quantity: number;
  totalAmount: number;
  payableAmount: number;
  expiresAt: string; // ISO
};

type TicketData = {
  bookingCode: string;
  quantity: number;
  eventTitle: string;
  fullName: string;
  paymentType: "full";
  paidAmount: number;
  phoneNumber: string;
};

type View = "form" | "hold" | "payment" | "ticket";

type Props = {
  quantity: number;
  event: EventInfo;
  open: boolean;
  onClose: () => void;
  resume?: HoldData | null;
};

// ---------------------------------------------------------------------------
// Countdown hook
// ---------------------------------------------------------------------------

export function useCountdown(targetIso: string) {
  const [remaining, setRemaining] = useState(() =>
    Math.max(0, Math.floor((new Date(targetIso).getTime() - Date.now()) / 1000))
  );

  useEffect(() => {
    const id = setInterval(() => {
      setRemaining(Math.max(0, Math.floor((new Date(targetIso).getTime() - Date.now()) / 1000)));
    }, 1000);
    return () => clearInterval(id);
  }, [targetIso]);

  const min = Math.floor(remaining / 60);
  const sec = remaining % 60;
  const display = `${min}:${String(sec).padStart(2, "0")}`;
  const urgent = remaining < 60 && remaining > 0;

  return { display, remaining, urgent };
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function CheckoutSheet({ quantity, event, open, onClose, resume }: Props) {
  const { show } = useToast();
  const [view, setView] = useState<View>(resume ? "payment" : "form");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form state
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("+62");

  // Hold result (seeded from a resumed hold; fresh bookings start null)
  const [holdData, setHoldData] = useState<HoldData | null>(resume ?? null);

  // Payment method
  const [payMethod, setPayMethod] = useState<"qris" | "va">("qris");

  // Ticket result
  const [ticketData, setTicketData] = useState<TicketData | null>(null);

  // Compute payable
  const total = event.pricePerPerson * quantity;

  // Submit hold
  const handleHold = useCallback(async () => {
    if (pending) return;
    setError(null);

    if (!name.trim() || name.trim().length < 2) {
      setError("Nama harus minimal 2 karakter");
      return;
    }
    if (!/^\+?[1-9]\d{8,14}$/.test(phone)) {
      setError("Nomor WhatsApp tidak valid (contoh: +6281234567890)");
      return;
    }

    setPending(true);
    try {
      const res = await fetch("/api/v1/bookings/hold", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          event_id: event.id,
          quantity,
          full_name: name.trim(),
          phone_number: phone,
        }),
      });
      const json = await res.json();

      if (!res.ok) {
        setError(json.error || "Gagal mengunci slot");
        return;
      }

      setHoldData({
        bookingId: json.data.bookingId,
        bookingCode: json.data.bookingCode,
        quantity: json.data.quantity,
        totalAmount: json.data.totalAmount,
        payableAmount: json.data.payableAmount,
        expiresAt: json.data.expiresAt,
      });
      saveHold({
        bookingId: json.data.bookingId,
        bookingCode: json.data.bookingCode,
        quantity: json.data.quantity,
        payableAmount: json.data.payableAmount,
        expiresAt: json.data.expiresAt,
        eventId: event.id,
        phoneNumber: phone,
      });
      setView("hold");
    } catch {
      setError("Gagal menghubungi server");
    } finally {
      setPending(false);
    }
  }, [pending, name, phone, quantity, event]);

  // Submit simulated payment
  const handleSimulate = useCallback(async () => {
    if (!holdData || pending) return;
    setError(null);
    setPending(true);
    try {
      const res = await fetch("/api/v1/payments/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          booking_id: holdData.bookingId,
          payment_method: payMethod,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Gagal memproses pembayaran");
        return;
      }

      setTicketData({
        bookingCode: json.data.bookingCode,
        quantity: json.data.quantity,
        eventTitle: json.data.eventTitle,
        fullName: json.data.fullName,
        paymentType: json.data.paymentType,
        paidAmount: json.data.paidAmount,
        phoneNumber: json.data.phoneNumber,
      });
      clearHold();
      setView("ticket");
      show("Pembayaran berhasil! 🎉");
    } catch {
      setError("Gagal menghubungi server");
    } finally {
      setPending(false);
    }
  }, [holdData, pending, payMethod, show]);

  if (!open) return null;

  return (
    <>
      {/* Scrim */}
      <div
        className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Sheet */}
      <div className="fixed inset-x-0 bottom-0 z-50 flex max-h-[85vh] flex-col overflow-y-auto rounded-t-2xl border-t border-edge bg-surface shadow-2xl">
        {/* Drag handle */}
        <div className="flex justify-center py-2">
          <div className="h-1 w-10 rounded-full bg-elevated" />
        </div>

        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-edge px-4 pb-3">
          <div>
            <h3 className="text-sm font-bold text-ink">Booking Peserta</h3>
            <span className="font-mono text-xs text-ink-3">{quantity} peserta</span>
          </div>
          <span className="font-display text-base font-bold text-ink">
            {formatIDR(total)}
            <small className="text-xs text-ink-3 font-normal"> total</small>
          </span>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4">
          {/* ===== FORM VIEW ===== */}
          {view === "form" && (
            <div className="space-y-4">
              {/* Price badge */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-lime/10 px-2.5 py-1 text-xs font-semibold text-lime ring-1 ring-inset ring-lime/20">
                  Full Payment {formatIDR(total)}
                </span>
              </div>

              {/* Name */}
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.05em] text-ink-3">
                  Nama lengkap
                </span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="cth: Rina Maharani"
                  autoComplete="name"
                  className="w-full rounded-xl border border-edge bg-canvas/60 px-3 py-2.5 text-sm text-ink placeholder:text-ink-3 outline-none transition-colors focus:border-accent/60 focus:ring-2 focus:ring-accent/20"
                />
              </label>

              {/* Phone */}
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.05em] text-ink-3">
                  No. WhatsApp
                </span>
                <input
                  type="tel"
                  inputMode="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+62 812 3456 7890"
                  autoComplete="tel"
                  className="w-full rounded-xl border border-edge bg-canvas/60 px-3 py-2.5 text-sm text-ink placeholder:text-ink-3 outline-none transition-colors focus:border-accent/60 focus:ring-2 focus:ring-accent/20"
                />
                <span className="mt-1 block text-[11px] text-ink-3">
                  E-ticket & QR e-pass dikirim ke nomor ini.
                </span>
              </label>

              {/* Payment notice */}
              <div className="rounded-xl border border-lime/30 bg-lime/5 px-3 py-2.5 text-[11px] text-ink-2">
                Pembayaran <b className="text-lime">full payment</b> langsung lunas saat checkout.
                E-ticket & QR e-pass dikirim ke WhatsApp dan bisa di-download sebagai PDF.
              </div>

              {error && (
                <p className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
                  {error}
                </p>
              )}

              <button
                type="button"
                disabled={pending}
                onClick={handleHold}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-bold text-canvas shadow-[0_0_24px_-8px_rgba(34,211,238,0.7)] transition-colors hover:bg-accent/90 disabled:opacity-50"
              >
                {pending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Lock className="h-4 w-4" />
                )}
                Kunci {quantity} Slot (15 menit)
              </button>

              <p className="text-center text-[11px] text-ink-3">
                Dengan melanjutkan, kamu menyetujui syarat & ketentuan · Hold otomatis release setelah 15 menit.
              </p>
            </div>
          )}

          {/* ===== HOLD VIEW ===== */}
          {view === "hold" && holdData && (
            <HoldView holdData={holdData} quantity={quantity} onPay={() => setView("payment")} />
          )}

          {/* ===== PAYMENT VIEW ===== */}
          {view === "payment" && holdData && (
            <PaymentView
              holdData={holdData}
              payMethod={payMethod}
              onSelectMethod={setPayMethod}
              pending={pending}
              error={error}
              onSimulate={handleSimulate}
              onCancel={() => setView("hold")}
            />
          )}

          {/* ===== TICKET VIEW ===== */}
          {view === "ticket" && ticketData && (
            <TicketView ticketData={ticketData} onClose={onClose} />
          )}
        </div>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Hold view — booking code + countdown
// ---------------------------------------------------------------------------

function HoldView({
  holdData,
  quantity,
  onPay,
}: {
  holdData: HoldData;
  quantity: number;
  onPay: () => void;
}) {
  const { display, urgent } = useCountdown(holdData.expiresAt);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-edge bg-canvas p-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[11px] uppercase tracking-[0.05em] text-ink-3">
              Kode Booking
            </div>
            <div className="mt-0.5 font-mono text-lg font-bold text-accent">
              {holdData.bookingCode}
            </div>
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${
              urgent
                ? "bg-danger/10 text-danger ring-1 ring-inset ring-danger/20 animate-pulse"
                : "bg-warn/10 text-warn ring-1 ring-inset ring-warn/20"
            }`}
          >
            ⏳ {display}
          </span>
        </div>

        <div className="mt-3 flex items-center justify-between text-xs text-ink-2">
          <span>{quantity} peserta</span>
          <b className="font-mono text-ink">{formatIDR(holdData.payableAmount)}</b>
        </div>

        <div className="mt-3 h-1 w-full rounded-full bg-elevated/50">
          <div
            className="h-full rounded-full bg-gradient-to-r from-warn to-accent transition-all"
            style={{ width: "100%" }}
          />
        </div>
        <p className="mt-2 text-[11px] text-ink-3">
          Slot <b className="text-warn">ditahan 15 menit</b>. Selesaikan pembayaran sebelum countdown
          habis, atau slot otomatis release.
        </p>
      </div>

      <button
        type="button"
        onClick={onPay}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-bold text-canvas shadow-[0_0_24px_-8px_rgba(34,211,238,0.7)] transition-colors hover:bg-accent/90"
      >
        <CreditCard className="h-4 w-4" /> Buka Pembayaran
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Payment view — mock QRIS/VA selection + "sudah bayar"
// ---------------------------------------------------------------------------

function PaymentView({
  holdData,
  payMethod,
  onSelectMethod,
  pending,
  error,
  onSimulate,
  onCancel,
}: {
  holdData: HoldData;
  payMethod: "qris" | "va";
  onSelectMethod: (m: "qris" | "va") => void;
  pending: boolean;
  error: string | null;
  onSimulate: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-edge bg-canvas p-4 text-center">
        <h4 className="text-sm font-bold text-ink">Pembayaran</h4>
        <p className="mt-1 text-[11px] text-ink-3">
          Pilih metode & transfer sesuai nominal.
        </p>

        {/* Method pills */}
        <div className="mt-3 flex justify-center gap-2">
          <button
            type="button"
            onClick={() => onSelectMethod("qris")}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-semibold transition-colors ${
              payMethod === "qris"
                ? "border-accent/40 bg-accent/10 text-accent"
                : "border-edge bg-canvas/40 text-ink-3 hover:bg-elevated/30"
            }`}
          >
            <QrCode className="h-3.5 w-3.5" /> QRIS
          </button>
          <button
            type="button"
            onClick={() => onSelectMethod("va")}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-semibold transition-colors ${
              payMethod === "va"
                ? "border-accent/40 bg-accent/10 text-accent"
                : "border-edge bg-canvas/40 text-ink-3 hover:bg-elevated/30"
            }`}
          >
            <Landmark className="h-3.5 w-3.5" /> Virtual Account
          </button>
        </div>

        {/* Mock payment target */}
        <div className="mt-4 rounded-xl bg-elevated/40 p-4">
          {payMethod === "qris" ? (
            <>
              <div className="mx-auto flex h-28 w-28 items-center justify-center rounded-xl bg-white text-center">
                <QrCode className="h-20 w-20 text-canvas" />
              </div>
              <p className="mt-2 font-mono text-[11px] text-ink-3">
                Scan QRIS ini · Nominal: {formatIDR(holdData.payableAmount)}
              </p>
            </>
          ) : (
            <>
              <div className="text-[11px] uppercase tracking-[0.05em] text-ink-3">
                Virtual Account
              </div>
              <div className="mt-1 font-mono text-lg font-bold text-ink">
                8888 0088 0088 0001
              </div>
              <p className="mt-1 text-[11px] text-ink-3">
                Transfer ke VA ini · {formatIDR(holdData.payableAmount)}
              </p>
            </>
          )}
        </div>

        <div className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-ink-3">
          <Loader2 className="h-3 w-3 animate-spin" /> Menunggu konfirmasi webhook…
        </div>
      </div>

      {error && (
        <p className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      <button
        type="button"
        disabled={pending}
        onClick={onSimulate}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-lime px-4 py-3 text-sm font-bold text-canvas shadow-[0_0_24px_-8px_rgba(163,230,53,0.6)] transition-colors hover:bg-lime/90 disabled:opacity-50"
      >
        {pending ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <CheckCircle2 className="h-4 w-4" />
        )}
        Saya sudah bayar ✓
      </button>

      <button
        type="button"
        onClick={onCancel}
        className="block w-full text-center text-[11px] text-ink-3 underline hover:text-ink-2"
      >
        Batalkan pembayaran
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Ticket view — e-ticket result
// ---------------------------------------------------------------------------

function TicketView({
  ticketData,
  onClose,
}: {
  ticketData: TicketData;
  onClose: () => void;
}) {
  const [downloading, setDownloading] = useState(false);

  const handleDownload = useCallback(() => {
    setDownloading(true);
    try {
      downloadETicketPdf({
        bookingCode: ticketData.bookingCode,
        quantity: ticketData.quantity,
        eventTitle: ticketData.eventTitle,
        fullName: ticketData.fullName,
        paidAmount: ticketData.paidAmount,
        phoneNumber: ticketData.phoneNumber,
      });
    } finally {
      setDownloading(false);
    }
  }, [ticketData]);

  return (
    <div className="space-y-4 text-center">
      <div className="rounded-2xl border border-edge bg-canvas p-5">
        <h4 className="text-base font-bold text-ink">🎉 Tiket Kamu Siap!</h4>
        <p className="mt-1 text-xs text-ink-3">
          E-ticket & QR e-pass dikirim ke WhatsApp. Simpan PDF sebagai bukti masuk.
        </p>

        <div className="mx-auto mt-4 flex h-28 w-28 items-center justify-center rounded-xl bg-white">
          <QrCode className="h-20 w-20 text-canvas" />
        </div>

        <div className="mt-2 font-mono text-lg font-bold text-accent">
          {ticketData.bookingCode}
        </div>
        <div className="font-mono text-xs text-ink-2">{ticketData.quantity} peserta</div>

        <div className="mt-4 space-y-2 text-left text-xs">
          <Row label="Event" value={ticketData.eventTitle} />
          <Row label="Nama" value={ticketData.fullName} />
          <Row label="Peserta" value={`${ticketData.quantity} orang`} />
          <Row label="Pembayaran" value="FULL PAYMENT" />
          <Row label="Dibayar" value={formatIDR(ticketData.paidAmount)} />
          <Row label="WhatsApp" value={ticketData.phoneNumber} />
        </div>
      </div>

      <div className="inline-flex items-center gap-1.5 rounded-full bg-lime/10 px-3 py-1.5 text-[11px] font-medium text-lime ring-1 ring-inset ring-lime/20">
        <MessageCircle className="h-3 w-3" /> Terkirim ke WhatsApp
      </div>

      <button
        type="button"
        disabled={downloading}
        onClick={handleDownload}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-lime px-4 py-3 text-sm font-bold text-canvas shadow-[0_0_24px_-8px_rgba(163,230,53,0.6)] transition-colors hover:bg-lime/90 disabled:opacity-50"
      >
        {downloading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Download className="h-4 w-4" />
        )}
        Download E-Ticket (PDF)
      </button>

      <button
        type="button"
        onClick={onClose}
        className="flex w-full items-center justify-center gap-2 rounded-xl border border-edge px-4 py-3 text-sm font-medium text-ink-2 transition-colors hover:bg-elevated/30 hover:text-ink"
      >
        Tutup
      </button>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between rounded-lg bg-elevated/30 px-3 py-2">
      <span className="text-ink-3">{label}</span>
      <b className="text-ink">{value}</b>
    </div>
  );
}