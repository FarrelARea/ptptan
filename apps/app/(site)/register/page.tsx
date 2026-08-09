import { UserPlus } from "lucide-react";
import { CustomerRegisterForm } from "@/components/auth/customer-register-form";

export const metadata = { title: "Daftar · PTPT·PARTY" };

export default function CustomerRegisterPage() {
  return (
    <div className="mx-auto w-full max-w-sm px-4 py-14">
      <div className="mb-6 flex flex-col items-center text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-2/10 text-accent-2 ring-1 ring-inset ring-accent-2/30">
          <UserPlus className="h-6 w-6" />
        </div>
        <h1 className="font-display text-2xl font-bold text-ink">Buat Akun</h1>
        <p className="mt-1 text-sm text-ink-2">Opsional — tetap bisa booking tanpa login.</p>
      </div>

      <div className="rounded-2xl border border-edge bg-surface p-5">
        <CustomerRegisterForm />
      </div>
    </div>
  );
}
