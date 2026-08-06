// Cron endpoint: menutup event yang sudah melewati endTime (status → closed).
// Dipanggil oleh scheduler eksternal (Vercel Cron / crontab / scripts/close-expired-cron.ts).
// Dilindungi header `x-cron-secret` yang harus sama dengan env CRON_SECRET.
import { NextRequest, NextResponse } from "next/server";
import { autoCloseExpiredEvents } from "@/lib/admin-service";

export const dynamic = "force-dynamic";

const CRON_SECRET = process.env.CRON_SECRET ?? "";

export async function GET(req: NextRequest) {
  if (!CRON_SECRET || req.headers.get("x-cron-secret") !== CRON_SECRET) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const res = await autoCloseExpiredEvents();
    return NextResponse.json({ ok: true, closed: res.count });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "DB error" },
      { status: 500 }
    );
  }
}
