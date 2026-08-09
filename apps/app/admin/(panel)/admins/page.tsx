import { Shield, ShieldPlus } from "lucide-react";
import { requireSuperadmin } from "@/lib/auth/dal";
import { getAdmins } from "@/lib/auth-queries";
import { PageHeader, DbUnavailable, EmptyState, Panel } from "@/components/admin/ui";
import { CreateAdminForm } from "@/components/auth/create-admin-form";
import { formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";

const ROLE_LABEL: Record<string, string> = {
  superadmin: "Superadmin",
  admin: "Admin",
};

export default async function SuperadminAdminsPage() {
  await requireSuperadmin();
  const res = await getAdmins();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admins"
        subtitle="Kelola akun admin. Hanya superadmin yang bisa menambah admin baru."
      />

      <Panel title="Tambah Admin Baru">
        <div className="p-4">
          <CreateAdminForm />
        </div>
      </Panel>

      {!res.ok ? (
        <DbUnavailable error={res.error} />
      ) : res.data.length === 0 ? (
        <EmptyState title="Belum ada admin" description="Tambahkan admin pertama di atas." />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-edge bg-surface">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="border-b border-edge text-xs uppercase tracking-wider text-ink-3">
                <tr>
                  <th className="px-4 py-3 font-semibold">Admin</th>
                  <th className="px-4 py-3 font-semibold">Role</th>
                  <th className="px-4 py-3 font-semibold">WhatsApp</th>
                  <th className="px-4 py-3 font-semibold">Dibuat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-edge/50">
                {res.data.map((a) => (
                  <tr key={a.id} className="transition-colors hover:bg-elevated/20">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 font-medium text-ink">
                        <Shield className="h-4 w-4 text-accent" />
                        {a.fullName}
                      </div>
                      {a.email && <div className="text-xs text-ink-3">{a.email}</div>}
                    </td>
                    <td className="px-4 py-3">
                      {a.role === "superadmin" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-accent-2/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-accent-2 ring-1 ring-inset ring-accent-2/30">
                          <ShieldPlus className="h-2.5 w-2.5" /> {ROLE_LABEL[a.role]}
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-accent/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-accent ring-1 ring-inset ring-accent/30">
                          {ROLE_LABEL[a.role]}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-ink-2">{a.phoneNumber}</td>
                    <td className="px-4 py-3 text-xs text-ink-3">{formatDate(a.createdAt)}</td>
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
