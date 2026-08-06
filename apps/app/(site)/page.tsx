import { Inbox } from "lucide-react";
import { getSiteEvents } from "@/lib/site-queries";
import { EventCard } from "@/components/site/event-card";

export const dynamic = "force-dynamic";

export default async function SiteHomePage() {
  const res = await getSiteEvents();

  if (!res.ok) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-edge bg-surface text-ink-3">
          <Inbox className="h-5 w-5" />
        </div>
        <h1 className="font-display text-xl font-bold text-ink">
          Cari party, kunci sofa-mu.
        </h1>
        <p className="mt-2 text-sm text-ink-2">
          Ganti list WhatsApp yang berantakan. Pilih seat langsung di peta, bayar
          DP/full, e-ticket langsung ke WhatsApp.
        </p>
        <p className="mt-4 rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          Database tidak tersedia. Pastikan PostgreSQL berjalan lalu jalankan{" "}
          <code className="rounded bg-elevated px-1.5 py-0.5 font-mono text-xs text-ink-2">
            npm run db:deploy
          </code>{" "}
          dan{" "}
          <code className="rounded bg-elevated px-1.5 py-0.5 font-mono text-xs text-ink-2">
            npm run db:seed
          </code>
          .
        </p>
      </div>
    );
  }

  const events = res.data;

  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      {/* Hero */}
      <section className="py-6 text-center sm:py-10">
        <h1 className="font-display text-3xl font-bold leading-tight text-ink sm:text-4xl">
          Cari party, <span className="text-accent">kunci sofa</span>-mu.
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm text-ink-2">
          Ganti list WhatsApp yang berantakan. Pilih seat langsung di peta, bayar
          DP/full, e-ticket langsung ke WhatsApp.
        </p>
      </section>

      {/* Event feed */}
      {events.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-edge bg-surface/50 px-6 py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-edge bg-surface text-ink-3">
            <Inbox className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-display text-base font-semibold text-ink">
              Belum ada event dipublikasikan
            </h3>
            <p className="mt-1 max-w-md text-sm text-ink-2">
              Event akan muncul di sini setelah host mempublikasikannya.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {events.map((e) => (
            <EventCard key={e.id} event={e} />
          ))}
        </div>
      )}
    </div>
  );
}
