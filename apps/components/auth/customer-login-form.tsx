"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { loginCustomer, type ActionResult } from "@/lib/auth/actions";

export function CustomerLoginForm() {
  const [state, action, pending] = useActionState<ActionResult, FormData>(
    loginCustomer,
    { ok: false, error: "" }
  );

  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="email" className="mb-1 block text-xs font-semibold uppercase tracking-wider text-ink-2">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="kamu@email.com"
          className="w-full rounded-xl border border-edge bg-canvas px-3.5 py-2.5 text-sm text-ink outline-none transition-colors focus:border-accent"
        />
      </div>

      <div>
        <label htmlFor="password" className="mb-1 block text-xs font-semibold uppercase tracking-wider text-ink-2">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          autoComplete="current-password"
          placeholder="••••••••"
          className="w-full rounded-xl border border-edge bg-canvas px-3.5 py-2.5 text-sm text-ink outline-none transition-colors focus:border-accent"
        />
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
        Masuk
      </button>

      <p className="pt-1 text-center text-sm text-ink-3">
        Belum punya akun?{" "}
        <Link href="/register" className="font-medium text-accent hover:underline">
          Daftar
        </Link>
      </p>
    </form>
  );
}
