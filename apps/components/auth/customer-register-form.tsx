"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { registerCustomer, type ActionResult } from "@/lib/auth/actions";

export function CustomerRegisterForm() {
  const [state, action, pending] = useActionState<ActionResult, FormData>(
    registerCustomer,
    { ok: false, error: "" }
  );

  const inputCls =
    "w-full rounded-xl border border-edge bg-canvas px-3.5 py-2.5 text-sm text-ink outline-none transition-colors focus:border-accent";
  const labelCls =
    "mb-1 block text-xs font-semibold uppercase tracking-wider text-ink-2";

  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="fullName" className={labelCls}>
          Nama lengkap
        </label>
        <input id="fullName" name="fullName" type="text" required autoComplete="name" placeholder="Nama kamu" className={inputCls} />
      </div>

      <div>
        <label htmlFor="phoneNumber" className={labelCls}>
          Nomor WhatsApp
        </label>
        <input id="phoneNumber" name="phoneNumber" type="tel" required autoComplete="tel" placeholder="+6281234567890" className={inputCls} />
        <p className="mt-1 text-xs text-ink-3">Dipakai untuk e-ticket &amp; komunikasi booking.</p>
      </div>

      <div>
        <label htmlFor="email" className={labelCls}>
          Email
        </label>
        <input id="email" name="email" type="email" required autoComplete="email" placeholder="kamu@email.com" className={inputCls} />
      </div>

      <div>
        <label htmlFor="password" className={labelCls}>
          Password
        </label>
        <input id="password" name="password" type="password" required autoComplete="new-password" placeholder="Minimal 6 karakter" className={inputCls} />
      </div>

      {state?.ok === false && state.error ? (
        <p className="rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
          {state.error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-canvas shadow-[0_0_24px_-8px_rgba(34,211,238,0.7)] transition-colors hover:bg-accent/90 disabled:opacity-60"
      >
        {pending && <Loader2 className="h-4 w-4 animate-spin" />}
        Daftar
      </button>

      <p className="pt-1 text-center text-sm text-ink-3">
        Sudah punya akun?{" "}
        <Link href="/login" className="font-medium text-accent hover:underline">
          Masuk
        </Link>
      </p>
    </form>
  );
}
