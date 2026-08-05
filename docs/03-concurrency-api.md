# SECTION C — Race Condition & Concurrency Locking Strategy

---

## C.1 Problem Statement

Two (or fifty) users tap the same `Sofa 1 · Seat 3` at the same millisecond. A naïve flow ("SELECT available → INSERT booking") lets every request pass its read check before any of them commits, producing **double-bookings**.

The solution is a **single atomic SQL statement** that both *guards the current state* and *writes the lock*, so PostgreSQL row-level locking serializes competitors and exactly one `ROW_COUNT = 1` winner emerges per slot.

---

## C.2 Atomic Database Update (The Lock)

> **Stack note:** everything below runs on Prisma against standalone PostgreSQL. Use the **native `updateMany` form** (C.2.1a) whenever possible — it compiles to the same atomic `UPDATE ... WHERE ... RETURNING` semantics via `count`. Use the **`$queryRaw` form** (C.2.1b) only when you also need the row back (`RETURNING *`).

### C.2.1a The atomic claim — Prisma native

```ts
// POST /api/v1/bookings/hold — inside a $transaction
const claim = await prisma.slot.updateMany({
  where: {
    id: slotId,
    OR: [
      { status: "available" },
      // steal expired locks — makes the cron a safety net, not the critical path
      { status: "locked", lockedUntil: { lt: new Date() } },
    ],
  },
  data: {
    status: "locked",
    lockedUntil: new Date(Date.now() + 15 * 60 * 1000),
    version: { increment: 1 },
  },
});
// claim.count === 1 → winner; claim.count === 0 → 409 CONFLICT
```

`updateMany` executes a **single atomic `UPDATE`**. PostgreSQL row-locks the matched row for the statement's duration, so a second concurrent claim blocks on the row lock, then re-evaluates `WHERE` against the *new* row state → predicate is now false → **0 rows affected**.

### C.2.1b The atomic claim — raw SQL (`$queryRaw`, when you need `RETURNING`)

```sql
-- POST /api/v1/bookings/hold — inside a $transaction
WITH claim AS (
    UPDATE slots
       SET status       = 'locked',
           locked_until = now() + INTERVAL '15 minutes',
           version      = version + 1
     WHERE id = :slot_id
       AND (   status = 'available'
            OR (status = 'locked' AND locked_until < now()) )   -- steal expired locks
     RETURNING id, status, locked_until
)
SELECT * FROM claim;
```

```ts
const [row] = await prisma.$queryRaw<Slot[]>`
  WITH claim AS (
    UPDATE slots
       SET status = 'locked',
           locked_until = now() + interval '15 minutes',
           version = version + 1
     WHERE id = ${slotId}
       AND (status = 'available' OR (status = 'locked' AND locked_until < now()))
     RETURNING id, status, locked_until
  )
  SELECT * FROM claim
`;
if (!row) return 409 /* slot_taken */;
```

**Semantics (identical for both forms):** the `OR (status = 'locked' AND locked_until < now())` arm means an expired lock can be *stolen* directly by a new claim — no dependency on the cron worker to race ahead.

### C.2.2 Application layer logic (Prisma `$transaction`)

```ts
export async function holdSlot(slotId: string, input: HoldInput) {
  return prisma.$transaction(async (tx) => {
    // Step 1: attempt the atomic claim (C.2.1a)
    const claim = await tx.slot.updateMany({
      where: {
        id: slotId,
        OR: [
          { status: "available" },
          { status: "locked", lockedUntil: { lt: new Date() } },
        ],
      },
      data: {
        status: "locked",
        lockedUntil: new Date(Date.now() + 15 * 60 * 1000),
        version: { increment: 1 },
      },
    });

    if (claim.count === 0) {
      throw new ConflictError({ error: "slot_taken", slot_id: slotId });
    }

    // Step 2: create the booking (status 'hold') + payment row ('initialized')
    const booking = await tx.booking.create({
      data: {
        bookingCode: "PTPT-" + randomCode(),   // see generate_booking_code() migration (B.4)
        userId: input.userId,
        eventId: input.eventId,
        slotId,
        paymentType: input.paymentType,
        isSecret: input.isSecret ?? false,
        totalAmount: input.totalAmount,
        paidAmount: 0,
        bookingStatus: "hold",
        qrCodeToken: signToken({ bookingId: "pending", eventId: input.eventId, slotId }),
      },
    });

    const payment = await tx.payment.create({
      data: {
        bookingId: booking.id,
        idempotencyKey: crypto.randomUUID(),
        amount: input.totalAmount,
        status: "initialized",
      },
    });

    // Step 3: generate gateway checkout URL (Midtrans/Xendit) with the payment id
    const invoice = await gateway.createTransaction({
      external_id: booking.bookingCode,       // → normalized to booking_code on webhook
      amount: input.totalAmount,
      items: [{ id: slotId, name: `Sofa ${input.sofaName} #${input.slotNumber}`, quantity: 1 }],
      customer: { name: input.fullName, phone: input.phoneNumber },
    });

    await tx.payment.update({
      where: { id: payment.id },
      data: {
        gatewayInvoiceUrl: invoice.url,
        gatewayTransactionId: invoice.id,
        status: "pending",
      },
    });

    // COMMIT happens here — slot is now LOCKED for everyone else
    return { booking, payment, checkoutUrl: invoice.url };
  });
}
```

> **Why `READ COMMITTED` (Prisma default):** the atomic `UPDATE` handles the race at row level; we don't need serializable snapshots, which would add lock waits/retry churn for zero correctness gain here. If the callback passed to `$transaction` throws, Prisma rolls back the whole transaction — the `409` above means the slot claim is undone too.

### C.2.3 `SELECT ... FOR UPDATE` variant (when you must pre-read)

Only needed if you must inspect the slot **before** updating (e.g., pricing). Prisma has no typed `FOR UPDATE`, so drop to `$queryRaw` inside the transaction — and keep the guard in the `UPDATE` anyway:

```ts
await prisma.$transaction(async (tx) => {
  const [slot] = await tx.$queryRaw<Slot[]>`SELECT * FROM slots WHERE id = ${slotId} FOR UPDATE`;
  // application re-checks slot.status here
  const claim = await tx.slot.updateMany({
    where: { id: slotId, status: { in: ["available", "locked"] } },  // keep the guard
    data: { status: "locked", lockedUntil: new Date(Date.now() + 15 * 60 * 1000) },
  });
  if (claim.count === 0) throw new ConflictError({ error: "slot_taken" });
  // ...
});
```

**Always keep the status guard in the UPDATE even when using `FOR UPDATE`** — defensive against path bugs and long transactions.


---

## C.3 The 15-Minute Expiry Worker (Cron)

### C.3.1 Queries the worker runs (Prisma)

```ts
// 1) Release every expired lock back to available
const released = await prisma.slot.updateMany({
  where: { status: "locked", lockedUntil: { lt: new Date() } },
  data: { status: "available", lockedUntil: null, version: { increment: 1 } },
});

// 2) Mark the orphaned holds as expired (defensive; normal flow already does this)
const orphaned = await prisma.$transaction(async (tx) => {
  const orphans = await tx.booking.findMany({
    where: {
      bookingStatus: { in: ["hold", "pending_payment"] },
      createdAt: { lt: new Date(Date.now() - 15 * 60 * 1000) },
      slot: { status: "available" },
    },
    select: { id: true },
  });
  return tx.booking.updateMany({
    where: { id: { in: orphans.map((o) => o.id) } },
    data: { bookingStatus: "cancelled", expiredAt: new Date() },
  });
});
```

### C.3.2 Worker design

| Concern | Decision |
|---------|----------|
| **Schedule** | Every **60 s**; run as a Next.js route handler on **Vercel Cron** (`cron: */1 * * * *` in `next.config`) or `node-cron` inside the app. The 15-min TTL means up to 60 s of slack is invisible to users. |
| **Runtime** | Idempotent batch job — safe to run multiple replicas concurrently because each `updateMany` / `UPDATE ... WHERE` is atomic. |
| **Instrumentation** | Log `released.count`, `orphaned.count`, duration; alert if either stays > 0 unexpectedly at steady state. |
| **Consistency ordering** | Run **Step 1 before Step 2** in the same worker so orphaned holds only expire after their slot is truly freed. |
| **DB-based alternative** | `pg_cron` extension on standalone Postgres (`cron.schedule('expire-locks', '* * * * *', $$UPDATE ...$$)`) if you prefer not to run an app-level timer. |

### C.3.3 Edge case — stolen-vs-expired race

Because C.2.1 already lets a new claim steal expired locks, the cron and a claimer can *both* act on the same slot. This is **safe**:

- Cron `UPDATE` re-checks `locked_until < now()` at execution time; if a claimer already stole + re-locked it, the cron's predicate fails → 0 rows → no-op.
- The stale hold cleanup only cancels bookings whose slot is now `available`, so a stolen-and-reconfirmed booking is never cancelled.

### C.3.4 Realtime to clients (no Supabase)

Standalone PostgreSQL has no push channel, so seat-map freshness is delivered by **client short-polling** — the public `GET /events/:id` (B.5.1) is cheap (indexed reads) and the client reconciles into the store every ~5 s (Section D.3.1). This satisfies the F2 P0 metric (< 5 s observed propagation).

If push latency ever matters more, add an optional layer **without schema changes**:

1. Publish after each commit (hold/confirm/release) to **Redis pub/sub** → a **WebSocket gateway** (e.g. `socket.io`) → clients patch the store.
2. Keep the poll as a fallback + reconciliation path; the gateway is an accelerator, never the source of truth.

---

## C.4 API Endpoint Specs (OpenAPI 3.0)

> Base URL: `https://api.ptptan.app` · Version `1.0.0` · All amounts in integer IDR.

```yaml
openapi: 3.0.3
info:
  title: PTPT Party API
  description: Party crowdfunding, sofa slot holding, split-pay and webhook APIs.
  version: 1.0.0

servers:
  - url: https://api.ptptan.app/api/v1

security:
  - { }

tags:
  - name: Events
  - name: Bookings
  - name: Payments
  - name: Webhooks

paths:
  /events/{event_id}:
    get:
      operationId: getEvent
      summary: Fetch an event with its live sofa/seat map
      tags: [Events]
      parameters:
        - in: path
          name: event_id
          required: true
          schema: { type: string, format: uuid }
      responses:
        '200':
          description: Event detail + seat map (masked per secret mode)
          content:
            application/json:
              schema: { $ref: '#/components/schemas/EventDetail' }
        '404':
          description: Event not found
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Error' }

  /bookings/hold:
    post:
      operationId: holdSlot
      summary: Atomically lock a slot for 15 minutes and create a pending booking
      tags: [Bookings]
      requestBody:
        required: true
        content:
          application/json:
            schema: { $ref: '#/components/schemas/HoldRequest' }
      responses:
        '201':
          description: Slot locked and booking created
          content:
            application/json:
              schema: { $ref: '#/components/schemas/HoldResponse' }
        '409':
          description: Slot already taken or locked by someone else
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Error' }
        '422':
          description: Validation failed (bad amount, unknown event/sofa)
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Error' }
        '429':
          description: Too many hold attempts from this phone (rate limit)
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Error' }

  /payments/webhook:
    post:
      operationId: handleGatewayWebhook
      summary: Idempotent payment gateway callback (Midtrans/Xendit)
      tags: [Webhooks]
      x-gateway: midtrans|xendit
      requestBody:
        required: true
        content:
          application/json:
            schema: { $ref: '#/components/schemas/WebhookPayload' }
      responses:
        '200':
          description: Acknowledged. Return 200 immediately after idempotent apply.
          content:
            application/json:
              schema:
                type: object
                properties:
                  ok: { type: boolean, example: true }
        '400':
          description: Invalid signature or malformed payload
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Error' }
        '409':
          description: Amount mismatch between invoice and paid value
          content:
            application/json:
              schema: { $ref: '#/components/schemas/Error' }


components:
  schemas:
    Error:
      type: object
      required: [error]
      properties:
        error: { type: string }
        code: { type: string, example: "slot_taken" }
        details: { type: object, nullable: true }

    Slot:
      type: object
      properties:
        id: { type: string, format: uuid }
        slot_number: { type: integer }
        status:
          type: string
          enum: [available, locked, booked, cancelled]
        locked_until: { type: string, format: date-time, nullable: true }
        is_secret: { type: boolean }
        display_name: { type: string, nullable: true, description: "Real name or 'Secret ✅'" }

    Sofa:
      type: object
      properties:
        id: { type: string, format: uuid }
        sofa_name: { type: string }
        slots:
          type: array
          items: { $ref: '#/components/schemas/Slot' }

    EventDetail:
      type: object
      properties:
        id: { type: string, format: uuid }
        title: { type: string }
        venue_name: { type: string }
        event_date: { type: string, format: date-time }
        price_per_person: { type: integer }
        min_dp_amount: { type: integer }
        inclusions: { type: string, nullable: true }
        terms: { type: string, nullable: true }
        status: { type: string }
        occupancy:
          type: object
          properties:
            available: { type: integer }
            locked: { type: integer }
            booked: { type: integer }
            total: { type: integer }
        sofas:
          type: array
          items: { $ref: '#/components/schemas/Sofa' }

    HoldRequest:
      type: object
      required: [event_id, slot_id, full_name, phone_number, payment_type]
      properties:
        event_id: { type: string, format: uuid }
        slot_id: { type: string, format: uuid }
        full_name: { type: string, minLength: 2, maxLength: 120 }
        phone_number:
          type: string
          pattern: '^\+?[1-9][0-9]{8,14}$'
          description: E.164-ish; used for WhatsApp ticket delivery
        payment_type: { type: string, enum: [dp, full] }
        is_secret: { type: boolean, default: false }

    HoldResponse:
      type: object
      required: [booking, checkout_url, expires_at]
      properties:
        booking:
          type: object
          properties:
            id: { type: string, format: uuid }
            booking_code: { type: string, example: "PTPT-8F3KQ2" }
            payment_type: { type: string, enum: [dp, full] }
            total_amount: { type: integer }
            booking_status: { type: string, example: "hold" }
            qr_code_token: { type: string, nullable: true }
        checkout_url: { type: string, example: "https://app.midtrans.com/snap/v2/vtweb/..." }
        expires_at: { type: string, format: date-time }

    WebhookPayload:
      type: object
      description: Raw gateway callback. Midtrans and Xendit differ; unify at the adapter layer.
      properties:
        raw: { type: object }
        gateway: { type: string, enum: [midtrans, xendit] }
```

---

## C.5 Idempotency & Webhook Delivery Handling

### C.5.1 Dual idempotency keys

1. **Client retry:** `POST /bookings/hold` accepts an optional `Idempotency-Key` header. On retry with the same key, return the **existing** booking (200) instead of creating a second "hold" or a second slot lock. Implement via `uq_payments_idempotency`.
2. **Gateway duplicate:** `gatewayTransactionId` is `@unique` (nullable → duplicate `NULL`s are distinct in Postgres). A duplicated webhook for the same transaction performs an idempotent upsert that never double-increments `paid_amount` and never double-confirms.

### C.5.2 Webhook processor flow (Prisma `$transaction`)

```ts
async function onGatewayWebhook(payload: unknown, gateway: "midtrans" | "xendit") {
  if (!verifySignature(payload, gateway)) return 400;

  const n = adapters[gateway].normalize(payload);
  // n = { external_id, transaction_id, status, gross_amount, payment_method, paid_at }

  return prisma.$transaction(async (tx) => {
    // 1) Look up by our own booking_code (external_id) — never trust raw amount blindly.
    //    FOR UPDATE serializes concurrent webhooks/cron against the same booking row.
    //    NB: $queryRaw returns raw snake_case columns, so type the row explicitly.
    type RawBooking = {
      id: string; user_id: string; event_id: string; slot_id: string;
      total_amount: number; paid_amount: number; is_secret: boolean;
      booking_status: string;
    };
    const [booking] = await tx.$queryRaw<RawBooking[]>`
      SELECT * FROM bookings WHERE booking_code = ${n.external_id} FOR UPDATE`;
    if (!booking) return 404; // Unknown transaction → reject loudly; could be a probe

    // 2) Idempotent payment upsert on the unique gateway_transaction_id.
    //    The @@unique([bookingId, idempotencyKey]) + @unique gateway_transaction_id
    //    make a duplicate delivery a no-op (skip re-processing).
    const existing = await tx.payment.findFirst({
      where: { gatewayTransactionId: n.transaction_id },
    });
    const payment = existing ?? (await tx.payment.create({
      data: {
        bookingId: booking.id,
        gatewayTransactionId: n.transaction_id,
        paymentMethod: n.payment_method,
        amount: n.gross_amount,
        status: mapStatus(n.status),
        paidAt: n.paid_at,
        payload: { raw: payload },
      },
    }));

    // 3) State transition — inside the same transaction
    if (payment.status === "settled" && booking.booking_status !== "confirmed") {
      const newPaid = Math.min(booking.total_amount, booking.paid_amount + payment.amount);
      const { minDpAmount } = await tx.event.findUniqueOrThrow({ where: { id: booking.event_id } });
      const { phoneNumber } = await tx.user.findUniqueOrThrow({ where: { id: booking.user_id } });
      const confirmed = newPaid >= minDpAmount;

      await tx.booking.update({
        where: { id: booking.id },
        data: {
          bookingStatus: confirmed ? "confirmed" : "pending_payment",
          paidAmount: newPaid,
          confirmedAt: confirmed ? new Date() : null,
        },
      });

      // 4) only now do we own the slot
      await tx.slot.update({
        where: { id: booking.slot_id },
        data: { status: "booked", isSecret: booking.is_secret },
      });

      await tx.waOutbox.create({
        data: { bookingId: booking.id, template: "e_ticket", toPhone: phoneNumber },
      });
      await tx.bookingAudit.create({ data: { bookingId: booking.id, action: "payment_settled", payload: {} } });
    }

    return 200;
  });
}
```

### C.5.3 Edge cases & explicit handling

| Edge case | Handling |
|-----------|----------|
| **Duplicate webhook delivery** | Unique `gateway_transaction_id` → second delivery is a no-op (still returns 200). |
| **Gateway webhook out-of-order** (settled arrives before `hold`) | Booking always exists (created at hold time), so lookup succeeds; slot confirm path is idempotent. |
| **Expired hold + late payment** | If slot released & re-booked by another: mark old payment `refunded` (if settled) and notify user; never steal the new occupant's slot. |
| **Wrong/failed payment** (`deny`, `expire`, `cancel`) | `payments.status = 'failed'`, booking stays `hold`/`pending`; slot lock untouched; optional re-vendor. |
| **Amount mismatch** (paid ≠ invoice) | Compare normalized gross vs `payment.amount`; mismatch → return 409, flag for manual review, do not confirm. |
| **Expired slot refund** | Only refund settled payments tied to a booking whose slot was already released; log `refund_issued`. |
| **Cron + webhook race** | Both guarded by `FOR UPDATE` on the booking row; slot transitions are idempotent. |

### C.5.4 Audit events

Every branch above calls `appendAudit(booking_id, action, payload)` writing to `booking_audit`. This gives you:
- An immutable, replayable timeline for dispute resolution.
- A dead-letter safety net: a `hold_released` without a subsequent `payment_settled` is expected for expired holds; anything else triggers an alert.

### C.5.5 Security notes

- The webhook endpoint must **not** require user auth, but **must** verify signature using a provider secret before any DB write.
- Always confirm the webhook `status` field comes from the **signed** payload, never from a query parameter.
- Use HTTPS-only endpoint + IP allow-listing of gateway ranges at the edge (defense in depth).

