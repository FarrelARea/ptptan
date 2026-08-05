# SECTION D — UI/UX & Wireframe Design Guidelines

---

## D.1 Design System & Aesthetics — "Nightshift" (Cyberpunk / Nightlife Dark)

### D.1.1 Color palette

| Token | Hex | Usage |
|-------|-----|-------|
| `bg-canvas` | `#0F172A` | Page background (slate-900) |
| `bg-surface` | `#1E293B` | Cards, bottom sheets, panels (slate-800) |
| `bg-elevated` | `#334155` | Hover / raised elements (slate-700) |
| `border` | `#334155` | Hairline borders (`1px`) |
| `text-primary` | `#F8FAFC` | Headings, primary copy (slate-50) |
| `text-secondary` | `#94A3B8` | Body copy (slate-400) |
| `text-muted` | `#64748B` | Captions, timestamps (slate-500) |
| `accent-cyan` | `#22D3EE` | Primary CTA, active states, glow |
| `accent-fuchsia` | `#E879F9` | Secondary accent, Secret-mode tint |
| `accent-lime` | `#A3E635` | Success / confirmed |
| `danger` | `#FB7185` | Errors, destructive actions |
| `warn` | `#FBBF24` | Locked/expiring warnings |

### D.1.2 Slot state colors (semantic, shared with the map legend)

| State | Fill | Ring / Icon | Meaning |
|-------|------|-------------|---------|
| **Available** | `#052E16`→`#166534` | `accent-lime` dot | Tap to book |
| **Locked** | `#422006`→`#78350f` | `warn` + ⏳ countdown | Someone is checking out |
| **Booked** | `#4c0519`→`#9f1239` | `danger` + 🔒 | Taken |
| **Secret** | `#3b0764`→`#a21caf` | `accent-fuchsia` + 🕵️ | Taken, name hidden |

### D.1.3 Typography

| Role | Font | Sizing / Weight |
|------|------|-----------------|
| Display | `Space Grotesk` | `clamp(32px, 6vw, 56px)`, 700 |
| Headings | `Space Grotesk` | 20–28px, 600 |
| Body | `Inter` | 14–16px, 400/500 |
| Numeric / codes | `JetBrains Mono` | 13px for booking codes, prices, countdowns |

Load via `next/font/google` (self-hosted, no layout shift):

```ts
// app/layout.tsx
import { Space_Grotesk, Inter, JetBrains_Mono } from 'next/font/google';
const grotesk = Space_Grotesk({ subsets: ['latin'], variable: '--font-grotesk' });
const inter   = Inter({ subsets: ['latin'], variable: '--font-inter' });
const mono    = JetBrains_Mono({ subsets: ['latin'], variable: '--font-mono' });
```

### D.1.4 Effects & motion

- **Neon glow:** `box-shadow: 0 0 0 1px var(--accent-cyan), 0 0 24px -6px color-mix(in srgb, var(--accent-cyan) 55%, transparent)` on primary CTAs and selected seats.
- **Micro-interactions (Framer Motion):** 120 ms spring on seat tap; shared-layout spring when a slot transitions color; countdown numbers tick with a subtle scale pulse.
- **Reduced motion:** respect `prefers-reduced-motion`; disable glow pulse + seat spring.

### D.1.5 Tailwind theme (v4 syntax)

```css
/* app/globals.css */
@import "tailwindcss";

@theme {
  --color-canvas: #0F172A;
  --color-surface: #1E293B;
  --color-elevated: #334155;
  --color-accent: #22D3EE;
  --color-accent2: #E879F9;
  --color-lime: #A3E635;
  --color-danger: #FB7185;
  --color-warn: #FBBF24;
  --font-display: var(--font-grotesk);
  --font-sans: var(--font-inter);
  --font-mono: var(--font-mono);
}
```


---

## D.2 Interactive Seat Map Wireframe

### D.2.1 Layout breakdown (mobile-first)

```
┌──────────────────────────────────────────────┐
│  ◀  PTPT·PARTY          BANDUNG · AUG 04   🔗 │  sticky header
├──────────────────────────────────────────────┤
│  🎤  DJ BOOTH  /  STAGE            (center)   │  stage block w/ glow
├──────────────────────────────────────────────┤
│   SOFA 1                 SOFA 2               │
│   ▣▣▣▣▣▣▣▣▣▣            ▣▣▣▣▣▣▣▣             │  cabinet-style sofa
│   ├┼┼┼┼┼┼┼┼┼┤            ├┼┼┼┼┼┼┼┤            │
├──────────────────────────────────────────────┤
│               SOFA 3 (VIP, center)            │
│               ▣▣▣▣▣▣▣▣▣▣▣▣                   │
├──────────────────────────────────────────────┤
│  LEGEND:  🟢 Open  🟡 Locked  🔴 Booked      │
│           🕵️ Secret   [14/30 filled]          │
├──────────────────────────────────────────────┤
│  [  Pick a seat to continue  ]   ← sticky    │
│           bottom sheet trigger                │
└──────────────────────────────────────────────┘
```

**Anatomy:**
- **Stage:** a distinct elevated block at top-center (DJ booth), visually separated by glow; never bookable.
- **Sofa group:** each sofa is a rounded-rect "cabinet" enclosing its `capacity` cells in a grid. Cells are square on mobile (`aspect-square`), tightened on desktop with `gap`.
- **Cell interaction:** tap → immediate optimistic highlight + call `holdSlot`; on `201` paint `locked` with countdown; on `409` snap back to actual state with a shake + toast "Someone just took this seat".
- **Countdown UX:** locked slots render a live `MM:SS` from `locked_until`; under 60 s turn amber-to-red and pulse.
- **Occupancy bar:** thin gradient progress bar under the header showing `booked / total`, colored lime→rose as fill rises.
- **Legend:** always visible footer chip row on desktop; collapsible `<details>` on mobile to save space.

### D.2.2 Seat cell states (visual spec)

```
AVAILABLE   ┌─────────┐      LOCKED     ┌─────────┐
            │  03     │                 │  03  3:42│
            │  ██▒▒   │                 │  ██████  │
            └─────────┘                 └─────────┘
            ring-lime  hover:scale-105   ring-warn + pulse

BOOKED      ┌─────────┐      SECRET     ┌─────────┐
            │  03     │                 │  03     │
            │  "Rina" │                 │  🕵️     │
            └─────────┘                 └─────────┘
            grayscale name              fuchsia glow
```

- Selected seat gets an explicit `accent-cyan` outline independent of its state.
- Names on booked seats are truncated with `truncate` + `max-w` and shown at `text-xs` mono.

### D.2.3 Checkout bottom sheet (mobile-first)

```
┌──────────────────────────────────────────────┐  ← springs up (Framer Motion)
│  ──  drag handle                             │
│  SOFA 1 · Seat 03          Rp 175.000        │  header w/ seat pin
│  ──────────────────────────────────────────── │
│  Nama lengkap   [  ________________  ]       │
│  No. WA         [  +62 8__________  ]        │
│  ──────────────────────────────────────────── │
│  PEMBAYARAN                                    │
│  (•) Min DP   Rp {min_dp}     lock  seat      │
│  ( ) Full     Rp {price}      lock  seat      │
│  ──────────────────────────────────────────── │
│  ☐  Mode Secret — tampil sebagai "Secret ✅"  │
│  ──────────────────────────────────────────── │
│  [     🔒  Kunci Kursi (15 menit)      ]      │  primary CTA
│  Terms: gelombang, no cancel < 24h…   (link)  │
└──────────────────────────────────────────────┘
```

**Checkout rules:**
- Payment radio shows computed totals (`min_dp` vs `price_per_person`) and the implied lock duration note.
- Secret toggle flips a live preview chip on the seat map behind the sheet.
- CTA label changes per state: `Kunci Kursi (15 menit)` → (loading) `Memproses…` → `Buka Pembayaran`.
- On `201`, replace sheet with the **gateway redirect** (Midtrans Snap modal or Xendit invoice URL) plus a countdown; on `409` return to map with the apple-shake + toast.

---

## D.3 Frontend Stack Recommendation

| Layer | Choice | Rationale |
|-------|--------|-----------|
| Framework | **Next.js 15 (App Router)** | RSC for public event pages (SSR + ISR), route handlers for API, `next/font` zero-CLS typography |
| Styling | **Tailwind CSS v4** | Design tokens above, dark-first, zero runtime CSS-in-JS |
| Icons | **Lucide React** | Consistent 2px-stroke icons (`Armchair`, `Lock`, `EyeOff`, `Volume2`, `MapPin`) |
| Animation | **Framer Motion** | Spring micro-interactions + shared-layout slot transitions + bottom sheet |
| Realtime | **Short-polling (5 s) + optimistic paint** | Standalone Postgres + Prisma have no built-in push; poll `GET /events/:id` on an interval and reconcile into the store. Optional Redis pub/sub → WebSocket gateway later |
| State | **Zustand** (seat map ephemeral UI state) | Lightweight, avoids context re-render storms on 1k+ seats |
| HTTP | **fetch wrapper + TanStack Query** | Server-state caching, retries, optimistic mutation rollback |

### D.3.1 Realtime seat sync (client)

> With standalone PostgreSQL there is no `postgres_changes` push channel. The client short-polls the public seat-map endpoint and reconciles; TanStack Query's background refetch + `staleTime: 5_000` gives you this for free, so no bespoke subscription code is required:

```ts
// app/events/[id]/page.tsx (Client Component) — via TanStack Query
const { data } = useQuery({
  queryKey: ["seatmap", eventId],
  queryFn: () => fetch(`/api/v1/events/${eventId}`).then((r) => r.json()),
  refetchInterval: 5_000,      // short-poll every 5 s
  placeholderData: keepPreviousData,  // cache-first render, patch on refetch
});

// patchSlot(data) → merge only changed slots into the Zustand store by slot_id
```

On each reconciliation, `patchSlot(payload.new)` updates the Zustand store by `slot_id`; the map re-renders only the changed cell (memoized `SeatCell`). Countdowns are driven by a single `setInterval` ticking every second and reading `locked_until` from the store — no per-seat timers. Optimistic paint on tap keeps the UI feeling instant; the next poll is the source of truth (409 → shake + toast).

### D.3.2 Optimization guardrails (1,000+ seats)

- Memoize every `SeatCell` with `React.memo`; pass `slot` by shallow-immutable reference.
- Virtualize only if > 400 seats per sofa with `react-virtuoso` inside the sofa cabinets.
- Server-render the seat map skeleton; hydrate color states from the initial RSC payload to avoid first-paint flicker.
- Throttle poll→store writes to one render per second per changed row.

