// Local cron worker: menutup event yang sudah lewat endTime (status → closed).
// Jalankan bersamaan dengan server:  npm run cron:close-expired
//
// Alternatif tanpa proses ini — via crontab (tiap 5 menit):
//   */5 * * * * curl -fsS -H "x-cron-secret: $CRON_SECRET" http://localhost:3001/api/cron/close-expired-events
//
// Atau Vercel Cron di production (cron.jam: "*/5 * * * *") menunjuk ke
// /api/cron/close-expired-events dengan header x-cron-secret.
import "dotenv/config";

const BASE_URL = process.env.CRON_BASE_URL ?? "http://localhost:3001";
const CRON_SECRET = process.env.CRON_SECRET ?? "";
const INTERVAL_MS = 5 * 60 * 1000;

async function tick() {
  try {
    const res = await fetch(`${BASE_URL}/api/cron/close-expired-events`, {
      headers: { "x-cron-secret": CRON_SECRET },
    });
    if (!res.ok) {
      console.error(`[close-expired-cron] HTTP ${res.status}`);
      return;
    }
    const body = (await res.json()) as { ok: boolean; closed: number };
    console.log(`[close-expired-cron] ${new Date().toISOString()} closed=${body.closed}`);
  } catch (err) {
    console.error("[close-expired-cron] fetch failed:", err);
  }
}

console.log(`[close-expired-cron] started — tick every ${INTERVAL_MS / 60000} min → ${BASE_URL}`);
tick();
setInterval(tick, INTERVAL_MS);
