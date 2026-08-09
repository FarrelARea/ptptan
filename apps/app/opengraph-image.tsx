import { ImageResponse } from "next/og";

export const alt = "PTPT·PARTY — party crowdfunding";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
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

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div
            style={{
              fontSize: 76,
              fontWeight: 800,
              lineHeight: 1.05,
              letterSpacing: "-0.01em",
            }}
          >
            PTPT·PARTY
          </div>
          <div style={{ fontSize: 34, color: "#94a3b8" }}>
            Party crowdfunding · sofa slot management · split-pay bookings
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            fontSize: 28,
            color: "#a3e635",
          }}
        >
          🍸 split-pay bookings
        </div>
      </div>
    ),
    { ...size }
  );
}
