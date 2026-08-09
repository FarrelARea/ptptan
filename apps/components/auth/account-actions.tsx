"use client";

import { LogOut } from "lucide-react";
import { logoutAction } from "@/lib/auth/actions";

export function SignOutButton() {
  return (
    <form action={logoutAction}>
      <button
        type="submit"
        className="inline-flex items-center gap-2 rounded-xl bg-danger px-3 py-2 text-sm font-bold text-canvas transition-colors hover:bg-danger/90"
      >
        <LogOut className="h-4 w-4" /> Keluar
      </button>
    </form>
  );
}

const TONES: Record<string, string> = {
  lime: "bg-lime/10 text-lime ring-lime/30",
  warn: "bg-warn/10 text-warn ring-warn/30",
  rose: "bg-danger/10 text-danger ring-danger/30",
  muted: "bg-ink-3/10 text-ink-3 ring-ink-3/30",
};

export function CustomerStatusBadge({ label, tone }: { label: string; tone: string }) {
  const cls = TONES[tone] ?? TONES.muted;
  return (
    <span
      className={`mt-1 inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ring-1 ring-inset ${cls}`}
    >
      {label}
    </span>
  );
}
