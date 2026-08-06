"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Loader2, PartyPopper } from "lucide-react";
import { createEventAction } from "@/lib/admin-actions";

const MIN_CAPACITY = 1;
const MAX_CAPACITY = 500;

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.05em] text-ink-3">
        {label}
      </span>
      {children}
    </label>
  );
}

const inputClass =
  "w-full rounded-xl border border-edge bg-canvas/60 px-3 py-2.5 text-sm text-ink placeholder:text-ink-3 outline-none transition-colors focus:border-accent/60 focus:ring-2 focus:ring-accent/20";

export function EventForm() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [capacity, setCapacity] = useState<number>(50);
  const [form, setForm] = useState({
    title: "",
    venueName: "",
    eventDate: "",
    endTime: "",
    pricePerPerson: "175000",
    minDpAmount: "100000",
    inclusions: "",
    terms: "",
    status: "draft" as "draft" | "published",
  });

  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!form.title.trim() || !form.venueName.trim() || !form.eventDate) {
      setError("Judul, venue, dan waktu mulai wajib diisi.");
      return;
    }
    if (!form.endTime) {
      setError("Waktu berakhir wajib diisi — event otomatis ditutup setelahnya.");
      return;
    }
    if (new Date(form.endTime) <= new Date(form.eventDate)) {
      setError("Waktu berakhir harus setelah waktu mulai.");
      return;
    }
    const price = Number(form.pricePerPerson);
    const dp = Number(form.minDpAmount);
    if (!Number.isFinite(price) || price <= 0) return setError("Harga per orang harus > 0.");
    if (!Number.isFinite(dp) || dp < 0 || dp > price)
      return setError("Min DP harus antara 0 dan harga per orang.");
    if (!Number.isFinite(capacity) || capacity < MIN_CAPACITY || capacity > MAX_CAPACITY)
      return setError(`Kapasitas harus antara ${MIN_CAPACITY} dan ${MAX_CAPACITY}.`);

    startTransition(async () => {
      const res = await createEventAction({
        title: form.title.trim(),
        venueName: form.venueName.trim(),
        eventDate: form.eventDate,
        endTime: form.endTime,
        pricePerPerson: price,
        minDpAmount: dp,
        inclusions: form.inclusions.trim() || null,
        terms: form.terms.trim() || null,
        status: form.status,
        sofas: [{ capacity }],
      });
      if (!res.ok) {
        setError(res.error ?? "Gagal menyimpan event.");
        return;
      }
      if (res.data) router.push(`/admin/events/${res.data.id}`);
    });
  };

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <section className="rounded-2xl border border-edge bg-surface p-4 sm:p-5">
        <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.08em] text-ink-2">
          <PartyPopper className="h-4 w-4 text-accent" /> Detail Event
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field label="Nama Event">
              <input
                className={inputClass}
                value={form.title}
                onChange={(e) => set("title", e.target.value)}
                placeholder="PARTY BANDUNG — Tech House Night"
              />
            </Field>
          </div>
          <Field label="Venue">
            <input
              className={inputClass}
              value={form.venueName}
              onChange={(e) => set("venueName", e.target.value)}
              placeholder="Gedung Sate Hall, Bandung"
            />
          </Field>
          <Field label="Mulai (Tanggal & Jam)">
            <input
              type="datetime-local"
              className={inputClass}
              value={form.eventDate}
              onChange={(e) => set("eventDate", e.target.value)}
            />
          </Field>
          <Field label="Berakhir (Jam & Tanggal)">
            <input
              type="datetime-local"
              className={inputClass}
              value={form.endTime}
              onChange={(e) => set("endTime", e.target.value)}
            />
            <span className="mt-1 block text-[11px] text-ink-3">
              Event otomatis berubah menjadi CLOSED saat melewati waktu ini.
            </span>
          </Field>
          <Field label="Harga / Orang (Rp)">
            <input
              type="number"
              min={0}
              step={1000}
              className={inputClass}
              value={form.pricePerPerson}
              onChange={(e) => set("pricePerPerson", e.target.value)}
            />
          </Field>
          <Field label="Min DP (Rp)">
            <input
              type="number"
              min={0}
              step={1000}
              className={inputClass}
              value={form.minDpAmount}
              onChange={(e) => set("minDpAmount", e.target.value)}
            />
          </Field>
          <Field label="Inclusions">
            <input
              className={inputClass}
              value={form.inclusions}
              onChange={(e) => set("inclusions", e.target.value)}
              placeholder="2 Bottle + Mixer"
            />
          </Field>
          <Field label="Terms">
            <input
              className={inputClass}
              value={form.terms}
              onChange={(e) => set("terms", e.target.value)}
              placeholder="Tidak termasuk gate fee..."
            />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Status">
              <select className={inputClass} value={form.status} onChange={(e) => set("status", e.target.value)}>
                <option value="draft">Draft</option>
                <option value="published">Published (langsung tampil)</option>
              </select>
            </Field>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-edge bg-surface p-4 sm:p-5">
        <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.08em] text-ink-2">
          <ArmchairIcon /> Kapasitas
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Total Kapasitas">
            <input
              type="number"
              min={MIN_CAPACITY}
              max={MAX_CAPACITY}
              value={capacity}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (Number.isFinite(n)) {
                  setCapacity(Math.min(MAX_CAPACITY, Math.max(MIN_CAPACITY, n)));
                }
              }}
              className={inputClass}
              placeholder="50"
            />
          </Field>
        </div>
        <p className="mt-3 text-[11px] text-ink-3">
          Jumlah total kapasitas yang tersedia untuk event ini. Maksimal {MAX_CAPACITY} orang.
        </p>
      </section>

      {error && (
        <p className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      <div className="flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={() => router.back()}
          className="rounded-xl border border-edge px-4 py-2.5 text-sm font-medium text-ink-2 transition-colors hover:text-ink"
        >
          Batal
        </button>
        <button
          type="submit"
          disabled={pending}
          className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-canvas shadow-[0_0_24px_-8px_rgba(34,211,238,0.7)] transition-colors hover:bg-accent/90 disabled:opacity-50"
        >
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <PartyPopper className="h-4 w-4" />}
          Simpan Event
        </button>
      </div>
    </form>
  );
}

function ArmchairIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 text-accent"
    >
      <path d="M19 9V6a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v3" />
      <path d="M3 16a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v2H7v-2a2 2 0 0 0-4 0Z" />
      <path d="M5 18v2" />
      <path d="M19 18v2" />
    </svg>
  );
}
