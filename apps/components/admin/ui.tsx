import type { ReactNode } from "react";
import { ServerOff, Inbox } from "lucide-react";

/** Card / panel container matching the mockup `.panel` look. */
export function Panel({
  title,
  badge,
  actions,
  children,
  className = "",
}: {
  title?: ReactNode;
  badge?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`overflow-hidden rounded-2xl border border-edge bg-surface ${className}`}>
      {(title || badge || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-edge px-4 py-3">
          <div className="flex items-center gap-2">
            {title && (
              <h3 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-ink-2">
                {title}
              </h3>
            )}
            {badge}
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-2xl font-bold text-ink sm:text-[28px]">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-ink-2">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export function KpiCard({
  label,
  value,
  valueClass = "text-ink",
  delta,
}: {
  label: string;
  value: string;
  valueClass?: string;
  delta?: string;
}) {
  return (
    <div className="rounded-2xl border border-edge bg-surface p-4">
      <div className="text-[11px] uppercase tracking-[0.05em] text-ink-3">{label}</div>
      <div className={`mt-1 font-display text-xl font-bold ${valueClass}`}>{value}</div>
      {delta && <div className="mt-0.5 font-mono text-[11px] text-ink-3">{delta}</div>}
    </div>
  );
}

export function OccupancyBar({
  label,
  booked,
  total,
  locked = 0,
}: {
  label?: string;
  booked: number;
  total: number;
  locked?: number;
}) {
  const pct = total > 0 ? Math.round((booked / total) * 100) : 0;
  const lockedPct = total > 0 ? Math.round((locked / total) * 100) : 0;
  return (
    <div>
      {(label || total > 0) && (
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="font-medium text-ink-2">{label ?? "Occupancy"}</span>
          <span className="font-mono text-ink-3">
            {booked}/{total} seats{locked > 0 ? ` · ${locked} locked` : ""}
          </span>
        </div>
      )}
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-elevated/50">
        <div
          className="h-full rounded-l-full bg-lime transition-all"
          style={{ width: `${pct}%` }}
          title={`${booked} booked`}
        />
        <div
          className="h-full bg-warn transition-all"
          style={{ width: `${lockedPct}%` }}
          title={`${locked} locked`}
        />
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  children,
  icon,
}: {
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-edge bg-surface/50 px-6 py-16 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-edge bg-surface text-ink-3">
        {icon ?? <Inbox className="h-5 w-5" />}
      </div>
      <div>
        <h3 className="font-display text-base font-semibold text-ink">{title}</h3>
        {description && <p className="mx-auto mt-1 max-w-md text-sm text-ink-2">{description}</p>}
      </div>
      {children}
    </div>
  );
}

/** Shown when the Postgres database can't be reached (see lib/admin.ts safeQuery). */
export function DbUnavailable({ error }: { error?: string }) {
  return (
    <EmptyState
      icon={<ServerOff className="h-5 w-5" />}
      title="Database tidak terhubung"
      description={
        <>
          Admin panel butuh PostgreSQL (DATABASE_URL). Pastikan database berjalan lalu jalankan{" "}
          <code className="rounded bg-elevated px-1.5 py-0.5 font-mono text-xs text-ink-2">
            npm run db:deploy
          </code>{" "}
          dan{" "}
          <code className="rounded bg-elevated px-1.5 py-0.5 font-mono text-xs text-ink-2">
            npm run db:seed
          </code>{" "}
          di folder <code className="rounded bg-elevated px-1.5 py-0.5 font-mono text-xs text-ink-2">apps</code>.
          {error ? (
            <span className="mt-2 block break-all font-mono text-xs text-danger/80">{error}</span>
          ) : null}
        </>
      }
    />
  );
}
