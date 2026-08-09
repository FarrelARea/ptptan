import Link from "next/link";
import { ArrowLeft, Shield } from "lucide-react";
import { AdminLoginForm } from "@/components/auth/admin-login-form";

export const metadata = { title: "Admin Login · PTPT·PARTY" };

export default function AdminLoginPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <Link
        href="/"
        className="mb-8 inline-flex items-center gap-2 text-sm font-medium text-ink-3 transition-colors hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" /> Kembali ke situs
      </Link>

      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/10 text-accent ring-1 ring-inset ring-accent/30">
            <Shield className="h-6 w-6" />
          </div>
          <h1 className="font-display text-2xl font-bold text-ink">
            Admin<span className="text-accent-2">·</span>PTPT
          </h1>
          <p className="mt-1 text-sm text-ink-2">Masuk untuk mengelola panel host.</p>
        </div>

        <div className="rounded-2xl border border-edge bg-surface p-5">
          <AdminLoginForm />
        </div>
      </div>
    </div>
  );
}
