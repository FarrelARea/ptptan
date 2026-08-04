# PTPT Party — Technical Architecture & PRD

> **Party Crowdfunding · Sofa Slot Management · Split-Pay Mechanics**
> Production-grade technical documentation for a high-concurrency seat-booking web app that replaces manual WhatsApp text-list booking with interactive sofa maps, automated 15-minute slot locking, payment-gateway checkout, and WhatsApp e-ticket delivery.

---

## Document Index

| # | Document | Section | Contents |
|---|----------|---------|----------|
| 1 | [01-PRD.md](./01-PRD.md) | **A** | Personas, user journeys, flowcharts, features matrix |
| 2 | [02-database.md](./02-database.md) | **B** | ERD + ready-to-execute PostgreSQL DDL (7 tables) |
| 3 | [03-concurrency-api.md](./03-concurrency-api.md) | **C** | Race-condition strategy, atomic locking SQL, expiry cron, OpenAPI 3.0 specs, webhook security |
| 4 | [04-uiux.md](./04-uiux.md) | **D** | Cyberpunk/nightlife design system, seat-map wireframes, mobile-first checkout |
| 5 | [05-integrations.md](./05-integrations.md) | **E** | Midtrans/Xendit integration, idempotency/retry, WhatsApp notification engine (Fonnte/Wablas) |

---

## System Context

```mermaid
flowchart LR
    subgraph Clients
        U[Browser - Participant]
        A[Browser - Admin/Host]
    end

    subgraph "Next.js App (Node/Edge)"
        API[API Routes /api/v1/*]
        UI[Interactive Seat Map<br/>WebSocket Client]
        CRON[15-Minute Expiry Cron]
    end

    subgraph "Supabase / PostgreSQL (PgBouncer)"
        DB[(postgres)<br/>users · events · sofas<br/>slots · bookings · payments]
        RL[Realtime Listener<br/>postgres_changes]
    end

    subgraph "Third Parties"
        PGW[Midtrans / Xendit]
        WA[WhatsApp Provider<br/>Fonnte / Wablas]
    end

    U --> API
    A --> API
    U --> UI
    A --> UI
    API --> DB
    DB --> RL
    RL --> UI
    UI --> PGW
    PGW -->|Webhook| API
    API --> WA

    classDef vendor fill:#27272a,stroke:#a1a1aa,color:#e4e4e7;
    classDef svc fill:#0c4a6e,stroke:#38bdf8,color:#e0f2fe;
    class PGW,WA vendor;
    class API,UI,CRON svc;
```

---

## High-Level Architecture Decisions (ADR Summary)

| Decision | Choice | Rationale |
|----------|--------|-----------|
| **Datastore** | PostgreSQL (Supabase) | Transactional integrity, `SELECT ... FOR UPDATE`, strict row-level locking semantics required for slot races |
| **Booking lock model** | Optimistic availability + row `UPDATE` with status guard | One atomic statement guarantees exactly one winner per slot — no application-level semaphores |
| **Realtime** | Supabase Realtime (`postgres_changes`) | Server-push seat status to all connected clients; WS fallback for self-hosted Postgres |
| **Checkout DTO** | Hold → Pay → Webhook → Confirm | Never trust client state; server holds the source of truth on paid amounts |
| **Payment gateway** | Midtrans (primary) / Xendit (secondary) | Both support QRIS + Virtual Account + webhook signatures + idempotency keys |
| **Idempotency** | `Idempotency-Key` header on holds; `gateway_transaction_id` UNIQUE on payments | Duplicate webhooks and client retries are harmless by design |
| **Notifications** | Provider-agnostic adapter (Fonnte/Wablas) | Webhook → queue → deliver → retry backoff → audit trail |

---

## Core Domain Glossary

| Term | Definition |
|------|------------|
| **Event** | A party occurrence (venue, date, price/person, min DP, inclusions, terms). |
| **Sofa** | A seating group belonging to an event with fixed capacity. |
| **Slot** | A bookable seat inside a sofa (e.g., Sofa 1, Seat 3). |
| **Hold / Lock** | Transient reservation that expires after 15 minutes if unpaid. |
| **Booking** | The durable split-pay record once a hold is paid (partial or full). |
| **Secret Mode** | Privacy flag that renders the public name as `Secret ✅`. |
| **E-ticket / E-pass** | QR-tokenized receipt delivered over WhatsApp after confirmation. |

---

## Status Lifecycle Summary

```
slots.status:  available ──► locked ──► booked ──► cancelled
                    ▲            │
                    └────────────┘ (expired after 15 min, cron)

bookings.status:       hold ──► pending_payment ──► confirmed ──► cancelled / refunded
payments.status:       initialized ──► pending ──► settled ──► failed / refunded
```

- A slot is `booked` **only** after a confirmed payment whose `paid_amount >= min_dp_amount` (or full amount for full-pay mode).
- A failed payment releases the hold; a cancelled booking frees the slot back to `available`.