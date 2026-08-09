import { Users } from "lucide-react";
import { requireSuperadmin } from "@/lib/auth/dal";
import { getCustomers } from "@/lib/auth-queries";
import { PageHeader, DbUnavailable, EmptyState } from "@/components/admin/ui";
import { formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function SuperadminCustomersPage() {
  await requireSuperadmin();
  const res = await getCustomers();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customers"
        subtitle="Semua pengguna guest yang tercatat di sistem."
      />

      {!res.ok ? (
        <DbUnavailable error={res.error} />
      ) : res.data.length === 0 ? (
        <EmptyState title="Belum ada customer" description="Belum ada pengguna guest yang tercatat." />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-edge bg-surface">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-edge text-xs uppercase tracking-wider text-ink-3">
                <tr>
                  <th className="px-4 py-3 font-semibold">Customer</th>
                  <th className="px-4 py-3 font-semibold">WhatsApp</th>
                  <th className="px-4 py-3 font-semibold">Akun</th>
                  <th className="px-4 py-3 font-semibold">Booking</th>
                  <th className="px-4 py-3 font-semibold">Total Bayar</th>
                  <th className="px-4 py-3 font-semibold">Terdaftar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-edge/50">
                {res.data.map((c) => (
                  <tr key={c.id} className="transition-colors hover:bg-elevated/20">
                    <td className="px-4 py-3">
                      <div className="font-medium text-ink">{c.fullName}</div>
                      {c.email && <div className="text-xs text-ink-3">{c.email}</div>}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-ink-2">{c.phoneNumber}</td>
                    <td className="px-4 py-3">
                      {c.hasAccount ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-lime/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-lime ring-1 ring-inset ring-lime/30">
                          <Users className="h-2.5 w-2.5" /> Aktif
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-ink-3/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-ink-3 ring-1 ring-inset ring-ink-3/30">
                          Guest
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-ink-2">{c.bookingCount}</td>
                    <td className="px-4 py-3 font-mono text-xs text-lime">
                      Rp {c.totalSpent.toLocaleString("id-ID")}
                    </td>
                    <td className="px-4 py-3 text-xs text-ink-3">{formatDate(c.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
