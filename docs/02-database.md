# SECTION B — Database Architecture (ERD & Prisma Schema)

> **Stack:** Next.js (App Router) · Prisma ORM · Standalone PostgreSQL (Neon / Railway / Docker / VPS).
> `schema.prisma` is the **single source of truth**. `prisma migrate dev` / `prisma migrate deploy` generate and apply the DDL; hand-written SQL is limited to features Prisma cannot express (partial indexes, functions/triggers) — see B.4.

---

## B.1 Entity Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ EVENTS : "created_by"
    USERS ||--o{ BOOKINGS : "pays"
    EVENTS ||--o{ SOFAS : "contains"
    EVENTS ||--o{ BOOKINGS : "has"
    SOFAS ||--o{ SLOTS : "contains"
    SLOTS ||--o{ BOOKINGS : "targets"
    BOOKINGS ||--o{ PAYMENTS : "receives"
    BOOKINGS ||--o{ BOOKING_AUDIT : "audits"
    BOOKINGS ||--o{ WA_OUTBOX : "notifies"

    USERS {
        uuid id PK
        varchar full_name
        varchar phone_number UK
        varchar email UK
        text role
        timestamptz created_at
    }
    EVENTS {
        uuid id PK
        uuid created_by FK
        varchar title
        varchar venue_name
        timestamptz event_date
        integer price_per_person
        integer min_dp_amount
        text inclusions
        text terms
        text status
    }
    SOFAS {
        uuid id PK
        uuid event_id FK
        varchar sofa_name
        integer capacity
    }
    SLOTS {
        uuid id PK
        uuid sofa_id FK
        integer slot_number
        text status
        timestamptz locked_until
        boolean is_secret
    }
    BOOKINGS {
        uuid id PK
        varchar booking_code UK
        uuid user_id FK
        uuid event_id FK
        uuid slot_id FK
        text payment_type
        boolean is_secret
        integer total_amount
        integer paid_amount
        text booking_status
        text qr_code_token
    }
    PAYMENTS {
        uuid id PK
        uuid booking_id FK
        varchar gateway_transaction_id UK
        varchar payment_method
        integer amount
        text status
        timestamptz paid_at
    }
    BOOKING_AUDIT {
        uuid id PK
        uuid booking_id FK
        text action
        jsonb payload
        timestamptz created_at
    }
    WA_OUTBOX {
        uuid id PK
        uuid booking_id FK
        varchar template
        varchar to_phone
        jsonb payload
        text status
        timestamptz next_attempt
    }
```

---

## B.2 Prisma Schema (Source of Truth)

> All money values stay **integer IDR** (`Int`, no decimals) to avoid floating-point drift. `@default(uuid())` generates a UUID v4 in the Prisma Client — no `pgcrypto` extension required. Prisma `Json` maps to PostgreSQL `jsonb`. `@updatedAt` is maintained automatically by the Prisma Client, replacing the old `set_updated_at()` trigger.

```prisma
// prisma/schema.prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

// =============================================================================
// ENUMS (native PostgreSQL ENUM types)
// =============================================================================

enum UserRole   { admin  guest }
enum EventStatus { draft published active closed cancelled }
enum SlotStatus  { available locked booked cancelled }
enum BookingStatus { hold pending_payment confirmed cancelled refunded }
enum PaymentStatus { initialized pending settled failed refunded }
enum PaymentType { dp full }
enum AuditAction {
  hold_created
  hold_released
  payment_initiated
  payment_settled
  booking_confirmed
  booking_cancelled
  slot_released
  refund_issued
  admin_override
}

// =============================================================================
// users
// =============================================================================
model User {
  id          String   @id @default(uuid())
  fullName    String   @map("full_name") @db.VarChar(120)
  phoneNumber String   @unique @map("phone_number") @db.VarChar(20)
  email       String?  @unique @db.VarChar(254)
  role        UserRole @default(guest)
  createdAt   DateTime @default(now()) @map("created_at")

  events   Event[]
  bookings Booking[]

  @@index([role])
  @@map("users")
}

// =============================================================================
// events
// =============================================================================
model Event {
  id             String      @id @default(uuid())
  createdBy      String      @map("created_by")
  title          String      @db.VarChar(200)
  venueName      String      @map("venue_name") @db.VarChar(200)
  eventDate      DateTime    @map("event_date")
  pricePerPerson Int         @map("price_per_person")
  minDpAmount    Int         @map("min_dp_amount")
  inclusions     String?     @db.Text          // "2 Bottle + Mixer"
  terms          String?     @db.Text          // "Tidak termasuk gate fee..."
  status         EventStatus @default(draft)
  createdAt      DateTime    @default(now()) @map("created_at")
  updatedAt      DateTime    @updatedAt @map("updated_at")

  createdByUser User    @relation(fields: [createdBy], references: [id])
  sofas         Sofa[]
  bookings      Booking[]

  @@index([status, eventDate])
  @@index([createdBy])
  @@map("events")
}

// =============================================================================
// sofas
// =============================================================================
model Sofa {
  id        String   @id @default(uuid())
  eventId   String   @map("event_id")
  sofaName  String   @map("sofa_name") @db.VarChar(80)  // 'SOFA 1'
  capacity  Int                                        // CHECK 1..50 → app-level validation
  position  Int      @default(0)                       // left→right render order
  createdAt DateTime @default(now()) @map("created_at")

  event Event   @relation(fields: [eventId], references: [id], onDelete: Cascade)
  slots Slot[]

  @@unique([eventId, sofaName])
  @@map("sofas")
}

// =============================================================================
// slots
// =============================================================================
model Slot {
  id          String     @id @default(uuid())
  sofaId      String     @map("sofa_id")
  slotNumber  Int        @map("slot_number")
  status      SlotStatus @default(available)
  lockedUntil DateTime?  @map("locked_until")           // NULL unless status = 'locked'
  isSecret    Boolean    @default(false) @map("is_secret")                 // denormalized from latest active booking for public render
  version     Int        @default(1)                    // optimistic-lock counter (optional safeguard)
  createdAt   DateTime   @default(now()) @map("created_at")

  sofa     Sofa      @relation(fields: [sofaId], references: [id], onDelete: Cascade)
  bookings Booking[]

  @@unique([sofaId, slotNumber])
  @@index([status, lockedUntil])                        // used by the 15-min expiry worker
  @@map("slots")
}

// =============================================================================
// bookings
// =============================================================================
model Booking {
  id            String        @id @default(uuid())
  bookingCode   String        @unique @map("booking_code") @db.VarChar(12) // 'PTPT-8F3KQ2'
  userId        String        @map("user_id")
  eventId       String        @map("event_id")
  slotId        String        @map("slot_id")
  paymentType   PaymentType   @map("payment_type")                         // 'dp' | 'full'
  isSecret      Boolean       @default(false) @map("is_secret")
  totalAmount   Int           @map("total_amount")
  paidAmount    Int           @default(0) @map("paid_amount")
  bookingStatus BookingStatus @default(hold) @map("booking_status")
  qrCodeToken   String?       @map("qr_code_token") @db.Text
  createdAt     DateTime      @default(now()) @map("created_at")
  confirmedAt   DateTime?     @map("confirmed_at")
  expiredAt     DateTime?     @map("expired_at")

  user       User          @relation(fields: [userId], references: [id])
  event      Event         @relation(fields: [eventId], references: [id])
  slot       Slot          @relation(fields: [slotId], references: [id])
  payments   Payment[]
  audits     BookingAudit[]
  waOutboxes WaOutbox[]

  @@index([userId])
  @@index([eventId])
  @@index([bookingStatus])
  @@index([createdAt])
  @@map("bookings")
}

// =============================================================================
// payments
// =============================================================================
model Payment {
  id                   String        @id @default(uuid())
  bookingId            String        @map("booking_id")
  gatewayTransactionId String?       @unique @map("gateway_transaction_id") @db.VarChar(100)
  gatewayInvoiceUrl    String?       @map("gateway_invoice_url") @db.Text
  paymentMethod        String?       @map("payment_method") @db.VarChar(40)  // 'qris', 'bank_transfer', ...
  amount               Int
  status               PaymentStatus @default(initialized)
  idempotencyKey       String        @map("idempotency_key") @db.VarChar(64)
  payload              Json?                                                  // raw gateway payload for audit
  paidAt               DateTime?     @map("paid_at")
  createdAt            DateTime      @default(now()) @map("created_at")
  updatedAt            DateTime      @updatedAt @map("updated_at")

  booking Booking @relation(fields: [bookingId], references: [id])

  @@unique([bookingId, idempotencyKey])
  @@index([bookingId])
  @@index([status])
  @@map("payments")
}

// =============================================================================
// booking_audit (append-only event log)
// =============================================================================
model BookingAudit {
  id        String      @id @default(uuid())
  bookingId String      @map("booking_id")
  action    AuditAction
  payload   Json        @default("{}")
  createdAt DateTime    @default(now()) @map("created_at")

  booking Booking @relation(fields: [bookingId], references: [id], onDelete: Cascade)

  @@index([bookingId, createdAt])
  @@map("booking_audit")
}

// =============================================================================
// wa_outbox (durable WhatsApp delivery queue — see Section E.2.5)
// =============================================================================
model WaOutbox {
  id          String    @id @default(uuid())
  bookingId   String    @map("booking_id")
  template    String    @db.VarChar(40)                 // 'e_ticket' | 'receipt' | ...
  toPhone     String    @map("to_phone") @db.VarChar(20)
  payload     Json      @default("{}")
  status      String    @default("pending") @db.VarChar(20) // pending|sent|failed|dead
  attempts    Int       @default(0)
  nextAttempt DateTime  @default(now()) @map("next_attempt")
  sentAt      DateTime? @map("sent_at")
  lastError   String?   @map("last_error") @db.Text
  createdAt   DateTime  @default(now()) @map("created_at")

  booking Booking @relation(fields: [bookingId], references: [id], onDelete: Cascade)

  @@index([status, nextAttempt])
  @@map("wa_outbox")
}
```

### B.2.1 Migrations workflow

```bash
npx prisma migrate dev --name init        # dev: generate migration + apply + regenerate client
npx prisma migrate deploy                 # prod/CI: apply pending migrations
npx prisma generate                       # (re)generate Prisma Client after schema-only edits
npx prisma studio                         # visual data browser
```

- Naming: `@map` / `@@map` keep every table & column `snake_case` in Postgres while the client uses idiomatic `camelCase`.
- Prisma enums compile to native PostgreSQL `ENUM` types — same set as the old DDL.
- NULL semantics: Prisma's `@unique` on the nullable `gatewayTransactionId` behaves like the old partial unique index, because PostgreSQL treats multiple `NULL`s as distinct — duplicate webhooks with `NULL` transaction ids can't collide.
- Money `CHECK` constraints (`price_per_person > 0`, `capacity BETWEEN 1 AND 50`, `amount > 0`, ...) are not declared in the schema; enforce them with **Zod** at the route layer (recommended) or via the B.4 migration SQL.

---

## B.3 Workflow Note — `updated_at`

`@updatedAt` on `Event.updatedAt` and `Payment.updatedAt` is maintained **automatically** by the Prisma Client on every `prisma.update` / `prisma.updateMany` call, so the old `set_updated_at()` trigger is **not needed** for Prisma-managed writes. If you ever write those tables with raw SQL, update `updated_at = now()` explicitly.

---

## B.4 Custom SQL Migration (Prisma cannot express these)

Prisma has no syntax for partial indexes, functions, or triggers. Add them to the first migration:

```bash
npx prisma migrate dev --name add_booking_code_fn --create-only
# → edit the generated SQL file in prisma/migrations/<id>_add_booking_code_fn/
# → paste the statements below
npx prisma migrate dev        # apply + regenerate client
```

```sql
-- 1) Booking-code generator (collision-safe retry loop)
CREATE OR REPLACE FUNCTION generate_booking_code() RETURNS varchar AS $$
DECLARE
    code varchar;
BEGIN
    LOOP
        code := 'PTPT-' || upper(substr(md5(random()::text), 1, 6));
        EXIT WHEN NOT EXISTS (SELECT 1 FROM bookings WHERE booking_code = code);
    END LOOP;
    RETURN code;
END; $$ LANGUAGE plpgsql;

-- 2) ONE active booking per slot, enforced by the DB.
--    Prisma cannot declare partial indexes — this is the load-bearing
--    invariant that makes the atomic lock (Section C) watertight.
CREATE UNIQUE INDEX uq_bookings_slot_active
    ON bookings (slot_id) WHERE booking_status IN ('hold', 'pending_payment', 'confirmed');

-- 3) Optional: `updated_at` trigger if any service writes via raw SQL
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END; $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_events_updated   BEFORE UPDATE ON events   FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_payments_updated BEFORE UPDATE ON payments FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 4) Optional: pg_cron (standalone Postgres) for the 15-min expiry worker —
--    or run it from the app via Vercel Cron / node-cron (see Section C.3).
-- CREATE EXTENSION IF NOT EXISTS pg_cron;
```

> **Removed vs. the old Supabase flow:** `ALTER PUBLICATION supabase_realtime ...` is gone. On standalone PostgreSQL, realtime is delivered by client polling + optimistic UI (and optionally a Redis pub/sub → WebSocket gateway), not by Supabase Realtime — see Section C.3.4 and the README ADR table.

---

## B.5 Prisma Queries Reference

### B.5.1 Seat map query (public, masked)

```ts
// app/api/events/[id]/route.ts — public seat map
import { prisma } from "@/lib/prisma";

const ACTIVE = ["hold", "pending_payment", "confirmed"] as const;

const event = await prisma.event.findUnique({
  where: { id: eventId },
  select: {
    id: true, title: true, venueName: true, eventDate: true,
    pricePerPerson: true, minDpAmount: true, inclusions: true,
    terms: true, status: true,
    sofas: {
      orderBy: { position: "asc" },
      select: {
        id: true, sofaName: true,
        slots: {
          orderBy: { slotNumber: "asc" },
          select: {
            id: true, slotNumber: true, status: true,
            lockedUntil: true, isSecret: true,
            bookings: {                        // only the live booking for this slot
              where: { bookingStatus: { in: ACTIVE } },
              take: 1,
              select: { isSecret: true, user: { select: { fullName: true } } },
            },
          },
        },
      },
    },
  },
});

if (!event) return new Response("Not found", { status: 404 });

// mask the identity — never leak it at the API boundary
const maskedSlots = event.sofas.map((sofa) => ({
  ...sofa,
  slots: sofa.slots.map((slot) => {
    const active = slot.bookings[0];
    const displayName = slot.status === "booked"
      ? (active?.isSecret ? "Secret ✅" : active?.user.fullName ?? null)
      : null;
    const { bookings, ...rest } = slot;
    return { ...rest, displayName };
  }),
}));
```

> **Note:** for `hold`/`pending_payment` bookings the name is never shown publicly — only the lock state with countdown (status ≠ `booked`, so `displayName` stays `null`).

### B.5.2 Occupancy summary

```ts
const groups = await prisma.slot.groupBy({
  by: ["status"],
  where: { sofa: { eventId } },
  _count: { _all: true },
});

const occupancy = {
  available: groups.find((g) => g.status === "available")?._count._all ?? 0,
  locked:    groups.find((g) => g.status === "locked")?._count._all ?? 0,
  booked:    groups.find((g) => g.status === "booked")?._count._all ?? 0,
  total:     groups.reduce((sum, g) => sum + g._count._all, 0),
};
```
