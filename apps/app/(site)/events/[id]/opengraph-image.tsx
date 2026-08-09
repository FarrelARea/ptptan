import { ImageResponse } from "next/og";
import { getSiteEvent } from "@/lib/site-queries";
import { formatIDR, formatDate, formatTime } from "@/lib/format";

export const alt = "PTPT·PARTY — undangan event";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export default async function Image({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const res = await getSiteEvent(id);

  const title = res.ok ? res.data.event.title : "PTPT·PARTY";
  const venue = res.ok ? res.data.event.venueName : "";
  const date = res.ok ? res.data.event.eventDate : null;
  const endTime = res.ok ? res.data.event.endTime : null;
  const price = res.ok ? res.data.event.pricePerPerson : null;

  const dateLabel = date
    ? `${formatDate(date)}${endTime ? ` · ${formatTime(date)}–${formatTime(endTime)}` : ""}`
    : "";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          background:
            "radial-gradient(ellipse 80% 50% at 50% -10%, rgba(34,211,238,0.18), transparent), radial-gradient(ellipse 60% 40% at 90% 110%, rgba(232,121,249,0.12), transparent), #0f172a",
          color: "#f8fafc",
          fontFamily: "sans-serif",
          padding: 64,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div
            style={{
              width: 22,
              height: 22,
              borderRadius: 6,
              background: "linear-gradient(135deg,#22d3ee,#e879f9)",
            }}
          />
          <span
            style={{
              fontSize: 26,
              fontWeight: 700,
              letterSpacing: "0.08em",
              color: "#22d3ee",
            }}
          >
            PTPT·PARTY
          </span>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            flex: 1,
            gap: 24,
          }}
        >
          <div
            style={{
              fontSize: 64,
              fontWeight: 800,
              lineHeight: 1.05,
              letterSpacing: "-0.01em",
              maxWidth: 1000,
            }}
          >
            {truncate(title, 48)}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {venue ? (
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span style={{ fontSize: 26, color: "#22d3ee" }}>📍</span>
                <span style={{ fontSize: 32, color: "#94a3b8" }}>
                  {truncate(venue, 40)}
                </span>
              </div>
            ) : null}
            {dateLabel ? (
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <span style={{ fontSize: 26, color: "#a3e635" }}>🗓</span>
                <span style={{ fontSize: 32, color: "#94a3b8" }}>{dateLabel}</span>
              </div>
            ) : null}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "space-between",
          }}
        >
          <span style={{ fontSize: 30, color: "#64748b" }}>
            {res.ok ? "tap untuk ikut serta · seat terbatas" : "party crowdfunding · split-pay bookings"}
          </span>
          {price != null ? (
            <span style={{ fontSize: 40, fontWeight: 800, color: "#a3e635" }}>
              {formatIDR(price)}
              <span style={{ fontSize: 24, fontWeight: 400, color: "#64748b", marginLeft: 6 }}>
                / person
              </span>
            </span>
          ) : null}
        </div>
      </div>
    ),
    { ...size }
  );
}
