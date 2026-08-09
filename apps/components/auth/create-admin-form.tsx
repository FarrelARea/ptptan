"use client";

import { useActionState } from "react";
import { Loader2, UserPlus } from "lucide-react";
import { createAdminAction, type ActionResult } from "@/lib/auth/actions";

export function CreateAdminForm() {
  const [state, action, pending] = useActionState<ActionResult, FormData>(
    createAdminAction,
    { ok: false, error: "" }
  );

  const inputCls =
    "w-full rounded-xl border border-edge bg-canvas px-3.5 py-2.5 text-sm text-ink outline-none transition-colors focus:border-accent";
  const labelCls = "mb-1 block text-xs font-semibold uppercase tracking-wider text-ink-2";

  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <div>
        <label htmlFor="fullName" className={labelCls}>Nama lengkap</label>
        <input id="fullName" name="fullName" type="text" required placeholder="Nama admin" className={inputCls} />
      </div>
      <div>
        <label htmlFor="phoneNumber" className={labelCls}>Nomor WhatsApp</label>
        <input id="phoneNumber" name="phoneNumber" type="tel" required placeholder="+6281234567890" className={inputCls} />
      </div>
      <div>
        <label htmlFor="email" className={labelCls}>Email</label>
        <input id="email" name="email" type="email" required placeholder="admin@ptpt.example" className={inputCls} />
      </div>
      <div>
        <label htmlFor="password" className={labelCls}>Password</label>
        <input id="password" name="password" type="password" required placeholder="Minimal 6 karakter" className={inputCls} />
      </div>

      {state?.ok === false && state.error ? (
        <p className="rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger sm:col-span-2">
          {state.error}
        </p>
      ) : null}
      {state?.ok === true ? (
        <p className="rounded-xl border border-lime/30 bg-lime/10 px-3 py-2 text-sm text-lime sm:col-span-2">
          Admin berhasil ditambahkan.
        </p>
      ) : null}

      <div className="sm:col-span-2">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-canvas shadow-[0_0_24px_-8px_rgba(34,211,238,0.7)] transition-colors hover:bg-accent/90 disabled:opacity-60"
        >
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
          Tambah Admin
        </button>
      </div>
    </form>
  );
}
