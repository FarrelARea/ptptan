"use client";

import { useState, useEffect, useCallback } from "react";
import { Loader2, Lock, EyeOff, CreditCard, QrCode, Landmark, CheckCircle2, MessageCircle } from "lucide-react";
import { formatIDR } from "@/lib/format";
import type { PublicSlot } from "@/lib/types";
import { useToast } from "@/components/site/site-toast";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type SlotInfo = {
  slotId: string;
  sofaName: string;
  slotNumber: number;
  status: PublicSlot["status"];
};

type EventInfo = {
  id: string;
  pricePerPerson: number;
  minDpAmount: number;
  title: string;
  venueName: string;
  eventDate: string;
};

type HoldData = {
  bookingId: string;
  bookingCode: string;
  paymentType: "dp" | "full";
  totalAmount: number;
  payableAmount: number;
  expiresAt: string; // ISO
};

type TicketData = {
  bookingCode: string;
  seatLabel: string;
  eventTitle: string;
  fullName: string;
  isSecret: boolean;
  paymentType: "dp" | "full";
  paidAmount: number;
  phoneNumber: string;
};

type View = "form" | "hold" | "payment" | "ticket";

type Props = {
  slot: SlotInfo | null;
  event: EventInfo;
  onClose: () => void;
};

// ---------------------------------------------------------------------------
// Countdown hook
// ---------------------------------------------------------------------------

function useCountdown(targetIso: string) {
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
// Seat label helper
// ---------------------------------------------------------------------------

function seatLabel(sofaName: string, slotNumber: number): string {
  return `${sofaName} · Seat ${String(slotNumber).padStart(2, "0")}`;
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function CheckoutSheet({ slot, event, onClose }: Props) {
  const { show } = useToast();
  const [view, setView] = useState<View>("form");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form state
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("+62");
  const [paymentType, setPaymentType] = useState<"dp" | "full">("dp");
  const [isSecret, setIsSecret] = useState(false);

  // Hold result
  const [holdData, setHoldData] = useState<HoldData | null>(null);

  // Payment method
  const [payMethod, setPayMethod] = useState<"qris" | "va">("qris");

  // Ticket result
  const [ticketData, setTicketData] = useState<TicketData | null>(null);

  const isOpen = slot !== null;

  // Reset state when sheet opens with new slot
  useEffect(() => {
    if (isOpen) {
      setView("form");
      setError(null);
      setPending(false);
      setHoldData(null);
      setTicketData(null);
      setPayMethod("qris");
    }
  }, [isOpen, slot?.slotId]);

  // Compute payable
  const payable = paymentType === "dp" ? event.minDpAmount : event.pricePerPerson;

  // Submit hold
  const handleHold = useCallback(async () => {
    if (!slot || pending) return;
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
          slot_id: slot.slotId,
          full_name: name.trim(),
          phone_number: phone,
          payment_type: paymentType,
          is_secret: isSecret,
        }),
      });
      const json = await res.json();

      if (!res.ok) {
        setError(json.error || "Gagal mengunci kursi");
        return;
      }

      setHoldData({
        bookingId: json.data.bookingId,
        bookingCode: json.data.bookingCode,
        paymentType: json.data.paymentType,
        totalAmount: json.data.totalAmount,
        payableAmount: json.data.payableAmount,
        expiresAt: json.data.expiresAt,
      });
      setView("hold");
    } catch {
      setError("Gagal menghubungi server");
    } finally {
      setPending(false);
    }
  }, [slot, pending, name, phone, paymentType, isSecret, event, payMethod]);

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
        seatLabel: json.data.seatLabel,
        eventTitle: json.data.eventTitle,
        fullName: json.data.fullName,
        isSecret: json.data.isSecret,
        paymentType: json.data.paymentType,
        paidAmount: json.data.paidAmount,
        phoneNumber: json.data.phoneNumber,
      });
      setView("ticket");
      show("Pembayaran berhasil! 🎉");
    } catch {
      setError("Gagal menghubungi server");
    } finally {
      setPending(false);
    }
  }, [holdData, pending, payMethod, show]);

  if (!isOpen || !slot) return null;

  const label = seatLabel(slot.sofaName, slot.slotNumber);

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
            <h3 className="text-sm font-bold text-ink">Pilih Kursi</h3>
            <span className="font-mono text-xs text-ink-3">{label}</span>
          </div>
          <span className="font-display text-base font-bold text-ink">
            {formatIDR(event.pricePerPerson)}
            <small className="text-xs text-ink-3 font-normal"> / person</small>
          </span>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4">
          {/* ===== FORM VIEW ===== */}
          {view === "form" && (
            <div className="space-y-4">
              {/* Price badges */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-lime/10 px-2.5 py-1 text-xs font-semibold text-lime ring-1 ring-inset ring-lime/20">
                  Full {formatIDR(event.pricePerPerson)}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-accent/10 px-2.5 py-1 text-xs font-semibold text-accent ring-1 ring-inset ring-accent/20">
                  Min DP {formatIDR(event.minDpAmount)}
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

              {/* Payment type */}
              <div>
                <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.03em] text-ink-3">
                  Pembayaran
                </div>
                <div className="grid gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentType("dp")}
                    className={`flex items-center gap-3 rounded-xl border px-3 py-3 text-left transition-colors ${
                      paymentType === "dp"
                        ? "border-accent/40 bg-accent/10 text-ink"
                        : "border-edge bg-canvas/40 text-ink-2 hover:bg-elevated/30"
                    }`}
                  >
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${
                        paymentType === "dp" ? "border-accent" : "border-ink-3"
                      }`}
                    >
                      {paymentType === "dp" && (
                        <span className="h-2 w-2 rounded-full bg-accent" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">Minimum DP</span>
                      <span className="block text-[11px] text-ink-3">
                        Lock seat dulu, sisa bayar belakangan
                      </span>
                    </span>
                    <span className="shrink-0 font-mono text-sm font-bold text-ink">
                      {formatIDR(event.minDpAmount)}
                      <small className="text-[10px] text-ink-3 font-normal">DP</small>
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentType("full")}
                    className={`flex items-center gap-3 rounded-xl border px-3 py-3 text-left transition-colors ${
                      paymentType === "full"
                        ? "border-lime/40 bg-lime/10 text-ink"
                        : "border-edge bg-canvas/40 text-ink-2 hover:bg-elevated/30"
                    }`}
                  >
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${
                        paymentType === "full" ? "border-lime" : "border-ink-3"
                      }`}
                    >
                      {paymentType === "full" && (
                        <span className="h-2 w-2 rounded-full bg-lime" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">Full Payment</span>
                      <span className="block text-[11px] text-ink-3">
                        Langsung lunas, no follow-up
                      </span>
                    </span>
                    <span className="shrink-0 font-mono text-sm font-bold text-ink">
                      {formatIDR(event.pricePerPerson)}
                      <small className="text-[10px] text-ink-3 font-normal">Full</small>
                    </span>
                  </button>
                </div>
              </div>

              {/* Secret mode toggle */}
              <div className="flex items-center gap-3 rounded-xl border border-edge bg-canvas/40 px-3 py-3">
                <button
                  type="button"
                  role="switch"
                  aria-checked={isSecret}
                  onClick={() => setIsSecret(!isSecret)}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                    isSecret ? "bg-accent-2" : "bg-elevated"
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                      isSecret ? "translate-x-6" : "translate-x-1"
                    }`}
                  />
                </button>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-ink">
                    Secret Mode 🕵️
                  </span>
                  <span className="block text-[11px] text-ink-3">
                    Tampil sebagai <b className="text-accent-2">Secret ✅</b> di daftar publik
                  </span>
                </span>
              </div>

              {isSecret && (
                <span className="inline-flex items-center gap-1 rounded-full bg-accent-2/10 px-2.5 py-1 text-[11px] text-accent-2 ring-1 ring-inset ring-accent-2/20">
                  <EyeOff className="h-3 w-3" /> Tampil: Secret ✅
                </span>
              )}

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
                Kunci Kursi (15 menit)
              </button>

              <p className="text-center text-[11px] text-ink-3">
                Dengan melanjutkan, kamu menyetujui syarat & ketentuan · Hold otomatis release setelah 15 menit.
              </p>
            </div>
          )}

          {/* ===== HOLD VIEW ===== */}
          {view === "hold" && holdData && (
            <HoldView
              holdData={holdData}
              label={label}
              slot={slot}
              onPay={() => setView("payment")}
            />
          )}

          {/* ===== PAYMENT VIEW ===== */}
          {view === "payment" && holdData && (
            <PaymentView
              holdData={holdData}
              label={label}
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
  label,
  slot,
  onPay,
}: {
  holdData: HoldData;
  label: string;
  slot: SlotInfo;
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
          <span>{label}</span>
          <b className="font-mono text-ink">
            {formatIDR(holdData.payableAmount)}
          </b>
        </div>

        <div className="mt-3 h-1 w-full rounded-full bg-elevated/50">
          <div
            className="h-full rounded-full bg-gradient-to-r from-warn to-accent transition-all"
            style={{ width: "100%" }}
          />
        </div>
        <p className="mt-2 text-[11px] text-ink-3">
          Kursi{" "}
          <b className="text-warn">ditahan 15 menit</b>. Selesaikan pembayaran sebelum countdown habis, atau slot otomatis release.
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
  label,
  payMethod,
  onSelectMethod,
  pending,
  error,
  onSimulate,
  onCancel,
}: {
  holdData: HoldData;
  label: string;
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
  return (
    <div className="space-y-4 text-center">
      <div className="rounded-2xl border border-edge bg-canvas p-5">
        <h4 className="text-base font-bold text-ink">🎉 Tiket Kamu Siap!</h4>
        <p className="mt-1 text-xs text-ink-3">
          E-ticket & QR e-pass dikirim ke WhatsApp.
        </p>

        <div className="mx-auto mt-4 flex h-28 w-28 items-center justify-center rounded-xl bg-white">
          <QrCode className="h-20 w-20 text-canvas" />
        </div>

        <div className="mt-2 font-mono text-lg font-bold text-accent">
          {ticketData.bookingCode}
        </div>
        <div className="font-mono text-xs text-ink-2">{ticketData.seatLabel}</div>

        <div className="mt-4 space-y-2 text-left text-xs">
          <Row label="Event" value={ticketData.eventTitle} />
          <Row
            label="Nama"
            value={
              ticketData.isSecret ? (
                <span className="text-accent-2">Secret ✅</span>
              ) : (
                ticketData.fullName
              )
            }
          />
          <Row
            label="Pembayaran"
            value={ticketData.paymentType === "dp" ? "MIN DP" : "FULL"}
          />
          <Row label="Dibayar" value={formatIDR(ticketData.paidAmount)} />
          <Row label="WhatsApp" value={ticketData.phoneNumber} />
        </div>
      </div>

      <div className="inline-flex items-center gap-1.5 rounded-full bg-lime/10 px-3 py-1.5 text-[11px] font-medium text-lime ring-1 ring-inset ring-lime/20">
        <MessageCircle className="h-3 w-3" /> Terkirim ke WhatsApp · simpan screenshot QR e-pass
      </div>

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
