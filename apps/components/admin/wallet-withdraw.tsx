"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Wallet, Loader2 } from "lucide-react";
import { withdrawAction } from "@/lib/admin-actions";
import { formatIDR } from "@/lib/format";

export function WalletWithdraw({
  available,
  threshold,
  canWithdraw,
}: {
  available: number;
  threshold: number;
  canWithdraw: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [amount, setAmount] = useState(String(available));
  const [note, setNote] = useState("");

  const amountValue = Number(amount) || 0;
  const pct = threshold > 0 ? Math.min(100, Math.round((available / threshold) * 100)) : 0;

  const submit = () => {
    if (amountValue <= 0) {
      window.alert("Masukkan nominal yang valid.");
      return;
    }
    startTransition(async () => {
      const res = await withdrawAction(amountValue, note.trim() || undefined);
      if (res.ok) {
        window.alert(`Penarikan ${formatIDR(amountValue)} berhasil dicatat.`);
        router.refresh();
      } else {
        window.alert(`Gagal: ${res.error}`);
      }
    });
  };

  return (
    <div className="rounded-2xl border border-edge bg-surface p-5">
      <div className="mb-1 flex items-center gap-2 text-[11px] uppercase tracking-[0.05em] text-ink-3">
        <Wallet className="h-4 w-4 text-accent" /> Tarik Saldo
      </div>

      {/* Progress menuju threshold */}
      <div className="mb-4">
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="font-medium text-ink-2">Saldo tersedia</span>
          <span className="font-mono font-bold text-lime">{formatIDR(available)}</span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-elevated/50">
          <div
            className={`h-full rounded-full transition-all ${canWithdraw ? "bg-lime" : "bg-warn"}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <p className="mt-1.5 text-[11px] text-ink-3">
          Bisa ditarik setelah saldo melebihi{" "}
          <span className="font-mono text-ink-2">{formatIDR(threshold)}</span>
          {!canWithdraw && (
            <>
              {" "}— kurang <span className="font-mono text-warn">{formatIDR(threshold - available)}</span>
            </>
          )}
        </p>
      </div>

      {canWithdraw ? (
        <div className="space-y-2">
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-ink-3">
              Nominal (IDR)
            </span>
            <input
              type="number"
              min={1}
              max={available}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full rounded-xl border border-edge bg-canvas px-3 py-2 font-mono text-sm text-ink outline-none focus:border-accent"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-ink-3">
              Catatan (opsional)
            </span>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="cth: tarik ke rekening BCA 1234"
              className="w-full rounded-xl border border-edge bg-canvas px-3 py-2 text-sm text-ink outline-none focus:border-accent"
            />
          </label>
          <button
            type="button"
            disabled={pending}
            onClick={submit}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-canvas shadow-[0_0_24px_-8px_rgba(34,211,238,0.7)] transition-colors hover:bg-accent/90 disabled:opacity-40"
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wallet className="h-4 w-4" />}
            Tarik {formatIDR(amountValue)}
          </button>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-edge bg-canvas/40 px-3 py-4 text-center text-sm text-ink-3">
          Saldo belum mencapai batas minimal penarikan.
        </div>
      )}
    </div>
  );
}
