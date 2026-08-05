# SECTION A — Product Requirement Document (PRD)

---

## A.1 User Personas & Roles

### 1. Admin / Host (Party Organizer)
- **Goal:** Publish events, define sofas/slots, set pricing, monitor occupancy, collect payments, manage seating lists.
- **Manual-pain today:** WhatsApp text lists, manual bank-transfer checking, manual mutation on the list, typo-prone `Secret ✅` masking.
- **Needs:**
  - WYSIWYG event creation (venue, date, price, DP, inclusions, terms).
  - Sofa configuration (name + capacity) and optional slot-level pricing.
  - Live dashboard: total collected vs. target, per-slot status, payer phone, payment history.
  - One-click mark as settled / override, and re-list expired holds.
  - Bulk exports (CSV) and WhatsApp broadcast of ticket links.

### 2. Participant / Guest
- **Goal:** Discover an event, pick a sofa seat on a visual map, pay DP or full, receive a WhatsApp e-ticket instantly.
- **Manual-pain today:** Typing `"SOFA 1 seat 5 join"` in a crowded WhatsApp group, praying someone updates the list before you, transferring via m-banking and screenshotting the proof.
- **Needs:**
  - Mobile-first visual seat map (no scrolling a text list).
  - Clear slot states: 🟢 Available · 🟡 Locked (countdown) · 🔒 Booked · 🕵️ Secret.
  - Choice: Minimum DP vs. Full Payment.
  - Optional `Secret ✅` masking before confirm.
  - QR e-ticket delivered to WhatsApp with booking code.
  - Live updates when seats get taken (WebSocket push).

### 3. Guest Role (Non-authenticated)
- Browsing an event does **not** require login. Identity is captured at checkout (phone number is the key for WhatsApp delivery). This removes friction and mirrors how invitations are shared on WhatsApp groups.

---

## A.2 User Journey & Flowcharts

### A.2.1 Participant Journey (End-to-End)

```
[Share link / event card in WhatsApp group]
                    │
                    ▼
       1. Browse active events (public feed)
                    │
                    ▼
       2. Open event detail page
          - venue, date, price/person, DP, inclusions
          - live occupancy badge "14/30 seats filled"
                    │
                    ▼
       3. Interactive sofa/seat map
          - tap a 🟢 Available seat
          - see price for DP vs Full
                    │
                    ▼
       4. Checkout bottom sheet (mobile-first)
          - contact: full name + WhatsApp number
          - payment type: [Minimum DP] | [Full Payment]
          - Secret Mode: [✓] show me as "Secret ✅"
                    │
                    ▼
       5. POST /bookings/hold  → 201 Created
          - slot now 🔴 LOCKED 15:00 (all clients see it live)
                    │
                    ▼
       6. Redirect to gateway (Midtrans/Xendit)
          - QRIS / VA per user selection
                    │
                    ▼
       7. User pays (scan QRIS / transfer VA)
                    │
                    ▼
       8. Gateway webhook → POST /payments/webhook (signed)
          - idempotent upsert → mark payment settled
          - paid_amount >= min_dp → booking confirmed → slot BOOKED
                    │
                    ▼
       9. WhatsApp engine delivers:
          - 📲 Payment receipt
          - 🎫 QR E-ticket + booking code
                    │
                    ▼
      10. Seat map updates live for everyone
          - name or "Secret ✅" pinned to slot
```

### A.2.2 Admin Journey

```
Create event (form: venue, date, price, DP, inclusions, terms)
   │
   ▼
Configure sofas (Sofa 1 = 10 slots, Sofa 2 = 8 slots, ...)
   │
   ▼
Publish → shareable public link generated
   │
   ▼
Live dashboard: monitor holds, payments, occupancy, revenue
   │
   ▼
Manual actions: settle pending, cancel & release slot, refund
   │
   ▼
Export CSV / broadcast WhatsApp reminders
```

### A.2.3 State Machine (Booking)

```
            ┌──────────────────────────────────────────────────────────┐
            │                                                          │
            ▼                                                          │
     ┌────────────┐   POST /hold (winner)      ┌──────────────────┐   │
     │  AVAILABLE │──────────────────────────► │  LOCKED (15 min) │   │
     └────────────┘                            └──────────────────┘   │
            ▲                                       │                 │
            │   cron releases expired lock           │ webhook:       │
            │                                        │ payment        │
            │                                        ▼ settled       │
     ┌────────────┐                            ┌──────────────────┐   │
     │ CANCELLED  │◄──────────────────────────►│ BOOKED           │   │
     └────────────┘   admin cancel/refund      └──────────────────┘   │
            ▲                                       │                 │
            └───────────────────────────────────────┘ (cancelled →    │
                     releases slot back to available                  │
                                                           hold timeout ┘
```

> **Edge case:** A hold that expires is atomically re-`available` by the expiry worker — another user can then claim it. A user whose hold expired before paying gets `410 Gone` if they try to reuse the old booking token and must re-hold.

---

## A.3 Core Features Matrix

| # | Feature | Priority | Owner | Description | Success Metric |
|---|---------|----------|-------|-------------|----------------|
| F1 | **Interactive Floor/Sofa Map** | P0 | Frontend | SVG/CSS grid of sofas; color-coded slots: `available` (green), `locked` (amber), `booked` (rose), `secret` (purple w/ 🕵️). Mobile-first. | ≤ 1.5 s TTI on mid-tier Android |
| F2 | **Real-time slot sync** | P0 | Backend + Realtime | Client short-poll (5 s) of `GET /events/:id` + optimistic local paint + server-truth reconciliation (Section D.3.1); optional Redis pub/sub → WebSocket gateway later. | < 5 s observed propagation p95 |
| F3 | **15-minute auto-lock** | P0 | Backend | `POST /bookings/hold` sets `locked_until = now() + 15min`. Cron worker releases expired locks. | 0 double-bookings (invariant) |
| F4 | **Minimum DP vs Full Payment** | P0 | Backend + Gateway | Dynamic totals: `dp_total = min_dp_amount`, `full_total = price_per_person`. Charge exact amount to gateway. | 100% of holds generate a gateway invoice |
| F5 | **Secret Mode** | P0 | Backend | `is_secret` flag on booking → public list renders `Secret ✅`; admin still sees real identity. | Zero real-name leaks in public payloads |
| F6 | **Payment Gateway (QRIS/VA)** | P0 | Integration | Midtrans primary / Xendit fallback. Signed webhooks, idempotent handling. | Webhook loss rate 0%; dupes harmless |
| F7 | **Auto-confirmation** | P0 | Backend | On settled payment ≥ min DP → booking `confirmed`, slot `booked`. | Confirmation latency < 5 s post-webhook |
| F8 | **WhatsApp e-ticket** | P0 | Integration | Webhook → notification queue → QR E-pass + receipt to user's WA number. | Deliverability ≥ 98% (provider SLA) |
| F9 | **Event builder (admin)** | P1 | Admin | Create/edit event, sofas, pricing, inclusions, terms; publish + link. | Event creation < 3 min |
| F10 | **Host dashboard** | P1 | Admin | Live occupancy, revenue totals, payer phone list, refunds, CSV export. | "Where's my money?" answered in < 5 s |
| F11 | **Booking code / QR E-pass** | P1 | Backend | Unique `booking_code`, signed `qr_code_token` for venue scanner. | 0 token collisions |
| F12 | **Broadcast & reminders** | P2 | Integration | Admin → WhatsApp blast "seats left: 3" to booked guests. | Opt-in per event |


### Non-Functional Requirements

| Category | Requirement |
|----------|-------------|
| **Concurrency** | Must support ≥ 1,000 concurrent viewers and ≥ 50 booking attempts/min on a single event without double-booking. |
| **Consistency** | A slot can transition `available → booked` through exactly **one** successful path per attempt; verify with the atomic `UPDATE` guard (Section C). |
| **Availability** | Web app 99.5%; payment webhook ingestion must survive gateway retries for ≥ 24 h. |
| **Security** | Webhook signature verification mandatory; PII (phone, name) encrypted at rest; public APIs return masked payloads when `is_secret`. |
| **Compliance (Indonesia)** | Store payment/transaction logs per OJK/BI guidelines; honor DPA/data-retention expectations for PII. |
| **Observability** | Every state transition (hold, confirm, release, refund) emits an audit event (Section C.5). |

---

## A.4 Public vs. Admin Data Masking Rules

| Endpoint | `is_secret = true` | `is_secret = false` |
|----------|--------------------|---------------------|
| `GET /events/:id` (public seat map) | `"Secret ✅"` | `full_name` |
| `GET /events/:id` (admin, `x-admin-key`) | `full_name` + phone | `full_name` + phone |
| WhatsApp ticket | Real name (user opted in) | Real name |

> **Rule:** `phone_number` is **never** exposed on any public endpoint, regardless of secret flag.

