import { LogIn } from "lucide-react";
import { CustomerLoginForm } from "@/components/auth/customer-login-form";

export const metadata = { title: "Masuk · PTPT·PARTY" };

export default function CustomerLoginPage() {
  return (
    <div className="mx-auto w-full max-w-sm px-4 py-14">
      <div className="mb-6 flex flex-col items-center text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-2/10 text-accent-2 ring-1 ring-inset ring-accent-2/30">
          <LogIn className="h-6 w-6" />
        </div>
        <h1 className="font-display text-2xl font-bold text-ink">Masuk</h1>
        <p className="mt-1 text-sm text-ink-2">Lihat tiket &amp; riwayat booking-mu.</p>
      </div>

      <div className="rounded-2xl border border-edge bg-surface p-5">
        <CustomerLoginForm />
      </div>
    </div>
  );
}
