import { Banknote, Wallet as WalletIcon, Landmark, TrendingUp } from "lucide-react";
import { getWalletData } from "@/lib/wallet-queries";
import { DbUnavailable, KpiCard, PageHeader, Panel } from "@/components/admin/ui";
import { WalletWithdraw } from "@/components/admin/wallet-withdraw";
import { formatIDR, formatDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function AdminWalletPage() {
  const res = await getWalletData();

  if (!res.ok) {
    return (
      <div className="space-y-6">
        <PageHeader title="Wallet" subtitle="Saldo masuk gateway pembayaran" />
        <DbUnavailable error={res.error} />
      </div>
    );
  }

  const { snapshot, payouts } = res.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Wallet"
        subtitle="Pantau dana yang masuk ke provider payment gateway dan tarik saat melebihi batas"
      />

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard
          label="Total Masuk"
          value={formatIDR(snapshot.totalIn)}
          valueClass="text-lime"
          delta="payment settled ke gateway"
        />
        <KpiCard
          label="Saldo Tersedia"
          value={formatIDR(snapshot.available)}
          valueClass="text-accent"
          delta={`min tarik ${formatIDR(snapshot.threshold)}`}
        />
        <KpiCard
          label="Total Ditarik"
          value={formatIDR(snapshot.withdrawn)}
          valueClass="text-warn"
          delta="sudah ditarik admin"
        />
        <KpiCard
          label="Batas Tarik"
          value={formatIDR(snapshot.threshold)}
          valueClass="text-accent-2"
          delta={snapshot.canWithdraw ? "siap ditarik" : "belum memenuhi"}
        />
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[1fr_1fr]">
        <WalletWithdraw
          available={snapshot.available}
          threshold={snapshot.threshold}
          canWithdraw={snapshot.canWithdraw}
        />

        {/* Riwayat penarikan */}
        <Panel
          title="Riwayat Penarikan"
          badge={
            <span className="rounded-full bg-elevated px-2 py-0.5 font-mono text-[11px] text-ink-2">
              {payouts.length}
            </span>
          }
        >
          {payouts.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-ink-3">
              Belum ada penarikan. Dana akan tercatat di sini setelah admin menarik saldo.
            </p>
          ) : (
            <ul className="divide-y divide-edge/50">
              {payouts.map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-elevated text-accent-2">
                    <Landmark className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <b className="block truncate text-sm text-ink">
                      {p.requestedBy ?? "Admin"}
                    </b>
                    <span className="block truncate text-[11px] text-ink-3">
                      {p.note ?? "Penarikan saldo"} · {formatDateTime(p.createdAt)}
                    </span>
                  </span>
                  <span className="font-mono text-sm font-bold text-warn">
                    −{formatIDR(p.amount)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {/* Penjelasan saldo */}
      <div className="grid gap-3 sm:grid-cols-3">
        <LedgerNote
          icon={<TrendingUp className="h-4 w-4 text-lime" />}
          label="Dana Masuk"
          text="Total seluruh payment berstatus settled di semua event. Ini uang yang benar-benar masuk ke akun gateway."
        />
        <LedgerNote
          icon={<WalletIcon className="h-4 w-4 text-accent" />}
          label="Saldo Tersedia"
          text={`Total masuk dikurangi total yang sudah ditarik. Bisa ditarik saat mencapai ${formatIDR(snapshot.threshold)}.`}
        />
        <LedgerNote
          icon={<Banknote className="h-4 w-4 text-accent-2" />}
          label="Catatan"
          text="Penarikan dicatat sebagai referensi. Transfer dana nyata dari gateway dikelola di dashboard provider."
        />
      </div>
    </div>
  );
}

function LedgerNote({
  icon,
  label,
  text,
}: {
  icon: React.ReactNode;
  label: string;
  text: string;
}) {
  return (
    <div className="rounded-2xl border border-edge bg-surface p-4">
      <div className="mb-1.5 flex items-center gap-2 text-[11px] uppercase tracking-[0.05em] text-ink-3">
        {icon} {label}
      </div>
      <p className="text-xs leading-relaxed text-ink-2">{text}</p>
    </div>
  );
}
