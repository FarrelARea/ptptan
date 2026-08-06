# PTPT Party — Web App (Next.js)

> Party crowdfunding · sofa slot management · split-pay bookings.
> Docs: `../docs/01-PRD.md`, `../docs/02-database.md`, `../docs/04-uiux.md`.

## Getting started

```bash
npm install

# 1. Local PostgreSQL (port 5433)
docker compose up -d
cp .env.example .env   # then set DATABASE_URL to the compose port:
# DATABASE_URL="postgresql://ptpt:ptpt@localhost:5433/ptpt?schema=public"
# (or create your own DB and point DATABASE_URL there)

# 2. Apply migrations + seed demo data
npm run db:deploy
npm run db:seed        # 2 events, 5 bookings demo

# 3. Run
npm run dev            # http://localhost:3000
```

## Admin Panel (`/admin`)

The admin panel lives under `/admin` and is the current sprint focus:

| Route | Purpose |
|-------|---------|
| `/admin` | Host dashboard — KPIs (terkumpul/pending/booked/holds), occupancy bar, bookings table with actions, recent payouts, CSV export |
| `/admin/events` | Event list with occupancy + revenue, publish / close / cancel / delete |
| `/admin/events/new` | Event builder — detail + sofa configuration (slots auto-created) |
| `/admin/events/[id]` | Event detail — seat map (admin view w/ real names), KPIs, bookings |
| `/admin/bookings` | All bookings with status filters |

### Admin API (REST, `x-admin-key` header)

- `GET|POST /api/admin/events`
- `GET|PATCH|DELETE /api/admin/events/[id]`
- `GET /api/admin/bookings`
- `PATCH /api/admin/bookings/[id]` — `{ action: "settle"|"release"|"cancel"|"refund" }`

Set `ADMIN_KEY` in `.env`; every request must send it as `x-admin-key`. The in-panel
mutations run through **Server Actions** (`lib/admin-actions.ts`) so the key never
reaches the browser. All overrides write a `booking_audit` trail (docs §C.5).

### Notes

- Pages degrade gracefully when the DB is unreachable (empty-state hint).
- Authentication for the panel itself is not built yet (sprint backlog) — pages are
  server-rendered and mutations are origin-checked, but wire in a real auth layer
  before production.
- Design system: "Nightshift" tokens in `app/globals.css` (docs/04-uiux.md §D.1).

