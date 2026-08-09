import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Allow phone/device access via Cloudflare quick tunnel in dev. Without this,
  // Next blocks the tunnel origin's requests to dev JS chunks, so React never
  // hydrates and client-side <button onClick> handlers don't fire on the phone.
  allowedDevOrigins: ["*.trycloudflare.com"],
};

export default nextConfig;
