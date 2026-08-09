import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MapPin, Calendar, Clock, Tag, FileText } from "lucide-react";
import { getSiteEvent } from "@/lib/site-queries";
import { formatIDR, formatDate, formatTime } from "@/lib/format";
import { EventDetailInteractive } from "@/components/site/event-detail";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const res = await getSiteEvent(id);
  if (!res.ok) return { title: "PTPT·PARTY" };

  const { event } = res.data;
  const meta: Metadata = {
    title: `${event.title} · PTPT·PARTY`,
    description: `${event.venueName} — ${formatDate(event.eventDate)} · ${formatIDR(event.pricePerPerson)}/person`,
    openGraph: {
      title: event.title,
      description: `${event.venueName} · ${formatDate(event.eventDate)} · ${formatIDR(event.pricePerPerson)}/person`,
      type: "website",
    },
  };
  return meta;
}

export default async function EventDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const res = await getSiteEvent(id);

  if (!res.ok) {
    if (res.error === "NOT_FOUND") notFound();
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-sm text-danger">Gagal memuat data: {res.error}</p>
      </div>
    );
  }

  const { event, occupancy } = res.data;

  return (
    <div className="mx-auto max-w-2xl px-4 py-4 sm:py-6">
      {/* Event hero */}
      <section className="mb-6 space-y-3">
        <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
          {event.title}
        </h1>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-accent/10 px-2.5 py-1 text-xs font-medium text-accent ring-1 ring-inset ring-accent/20">
            <MapPin className="h-3 w-3" /> {event.venueName}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-accent/10 px-2.5 py-1 text-xs font-medium text-accent ring-1 ring-inset ring-accent/20">
            <Calendar className="h-3 w-3" />
            {formatDate(event.eventDate)}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-warn/10 px-2.5 py-1 text-xs font-medium text-warn ring-1 ring-inset ring-warn/20">
            <Clock className="h-3 w-3" />
            {formatTime(event.eventDate)}
            {event.endTime ? ` – ${formatTime(event.endTime)}` : ""}
          </span>
        </div>

        {/* Price */}
        <div className="flex flex-wrap items-baseline gap-3">
          <span className="font-display text-xl font-bold text-ink">
            {formatIDR(event.pricePerPerson)}
            <small className="ml-1 text-sm font-normal text-ink-3">
              / person
            </small>
          </span>
        </div>

        {/* Inclusions + terms */}
        {(event.inclusions || event.terms) && (
          <div className="flex flex-wrap gap-3 text-xs text-ink-2">
            {event.inclusions ? (
              <span className="inline-flex items-center gap-1">
                <Tag className="h-3 w-3 text-lime" /> {event.inclusions}
              </span>
            ) : null}
            {event.terms ? (
              <span className="inline-flex items-center gap-1">
                <FileText className="h-3 w-3 text-ink-3" /> {event.terms}
              </span>
            ) : null}
          </div>
        )}
      </section>

      {/* Client-side booking (count) + checkout sheet */}
      <EventDetailInteractive
        occupancy={occupancy}
        eventInfo={event}
      />
    </div>
  );
}
