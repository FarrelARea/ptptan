# SECTION C — Race Condition & Concurrency Locking Strategy

---

## C.1 Problem Statement

Two (or fifty) users tap the same `Sofa 1 · Seat 3` at the same millisecond. A naïve flow ("SELECT available → INSERT booking") lets every request pass its read check before any of them commits, producing **double-bookings**.

The solution is a **single atomic SQL statement** that both *guards the current state* and *writes the lock*, so PostgreSQL row-level locking serializes competitors and exactly one `ROW_COUNT = 1` winner emerges per slot.

---

## C.2 Atomic Database Update (The Lock)

### C.2.1 The atomic claim query

```sql
-- POST /api/v1/bookings/hold — inside a transaction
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

**Semantics:**
- PostgreSQL locks the matched row for the duration of the `UPDATE`, so a second concurrent `UPDATE` blocks on the row lock, then re-evaluates the `WHERE` against the *new* row state → predicate is now false → **0 rows affected**.
- The `OR (status = 'locked' AND locked_until < now())` arm means an expired lock can be *stolen* directly by a new claim — no dependency on the cron worker to race ahead. This makes the cron a **safety net**, not the critical path.

### C.2.2 Application layer logic (Pseudocode)

```
function holdSlot(slotId, user, opts):
    BEGIN TRANSACTION;  -- isolation READ COMMITTED is sufficient

    -- Step 1: attempt the atomic claim
    rows = UPDATE slots SET status='locked', locked_until=now()+15min
           WHERE id = slotId AND (status='available' OR (status='locked' AND locked_until < now()))
           RETURNING *;

    if rows.count == 0:
        ROLLBACK;
        return 409 CONFLICT  { error: "slot_taken", slot_id: slotId }

    -- Step 2: create the booking (status 'hold') + payment row ('initialized')
    booking = INSERT INTO bookings(booking_code, user_id, event_id, slot_id,
                                   payment_type, total_amount, paid_amount,
                                   booking_status, qr_code_token)
              VALUES (generate_booking_code(), userId, eventId, slotId,
                      paymentType, totalAmount, 0, 'hold',
                      signToken({bookingId, slotId, eventId}))
              RETURNING *;

    payment = INSERT INTO payments(booking_id, idempotency_key, amount, status)
              VALUES (booking.id, uuid(), totalAmount, 'initialized')
              RETURNING *;

    -- Step 3: generate gateway checkout URL (Midtrans/Xendit) with the payment id
    invoice = gateway.createTransaction({
                external_id:  booking.booking_code,
                amount:       totalAmount,
                items:        [{ id: slot.id, name: `Sofa ${n} #${slotNumber}`, quantity: 1 }],
                customer:     { name: user.full_name, phone: user.phone_number }
              });

    UPDATE payments SET gateway_invoice_url = invoice.url,
                        gateway_transaction_id = invoice.id,
                        status = 'pending'
            WHERE id = payment.id;

    COMMIT;  -- slot is now LOCKED for everyone else

    return 201 { booking, payment, checkout_url: invoice.url }
```

> **Why `READ COMMITTED`:** the atomic `UPDATE` handles the race at row level; we don't need serializable snapshots, which would add lock waits/retry churn for zero correctness gain here.

### C.2.3 `SELECT ... FOR UPDATE` variant (when you must pre-read)

Only needed if you must inspect the slot **before** updating (e.g., pricing). Prefer skipping the read entirely — but when required:

```sql
SELECT * FROM slots WHERE id = :slot_id FOR UPDATE;   -- block competitors on this row
-- application re-checks status here
UPDATE slots SET status='locked', locked_until = now() + INTERVAL '15 minutes'
 WHERE id = :slot_id AND status IN ('available', 'locked');  -- keep the guard anyway
```

**Always keep the status guard in the UPDATE even when using `FOR UPDATE`** — defensive against path bugs and long transactions.


---

## C.3 The 15-Minute Expiry Worker (Cron)

### C.3.1 SQL the worker runs

```sql
-- 1) Release every expired lock back to available
UPDATE slots
   SET status = 'available',
       locked_until = NULL,
       version = version + 1
 WHERE status = 'locked'
   AND locked_until < now()
RETURNING id, locked_until;

-- 2) Mark the orphaned holds as expired (defensive; normal flow already does this)
UPDATE bookings
   SET booking_status = 'cancelled',
       expired_at = now()
 WHERE booking_status IN ('hold', 'pending_payment')
   AND id IN (
         SELECT b.id FROM bookings b
         JOIN slots s ON s.id = b.slot_id
        WHERE s.status = 'available'
          AND b.booking_status IN ('hold', 'pending_payment')
          AND b.created_at < now() - INTERVAL '15 minutes'
       );
```

### C.3.2 Worker design

| Concern | Decision |
|---------|----------|
| **Schedule** | Every **60 s** (`cron */1 * * * *`); the 15-min TTL means up to 60 s of slack is invisible to users. |
| **Runtime** | Idempotent batch job — safe to run multiple replicas concurrently because each `UPDATE ... WHERE` is atomic. |
| **Instrumentation** | Log `released_slots` count, `orphaned_holds` count, duration; alert if either stays > 0 unexpectedly at steady state. |
| **Consistency ordering** | Run **Step 1 before Step 2** in the same worker so orphaned holds only expire after their slot is truly freed. |
| **Postgres-based alternative** | Use `pg_cron` (`cron.schedule('expire-locks', '* * * * *', $$UPDATE ...$$)`) so no separate service is needed on managed installs. |

### C.3.3 Edge case — stolen-vs-expired race

Because C.2.1 already lets a new claim steal expired locks, the cron and a claimer can *both* act on the same slot. This is **safe**:

- Cron `UPDATE` re-checks `locked_until < now()` at execution time; if a claimer already stole + re-locked it, the cron's predicate fails → 0 rows → no-op.
- The stale hold cleanup only cancels bookings whose slot is now `available`, so a stolen-and-reconfirmed booking is never cancelled.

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
2. **Gateway duplicate:** `gateway_transaction_id` is globally `UNIQUE` (partial index). A duplicated webhook for the same transaction performs an idempotent upsert that never double-increments `paid_amount` and never double-confirms.

### C.5.2 Webhook processor flow (pseudocode)

```
function onGatewayWebhook(payload, gateway):
    if not verifySignature(payload, gateway):
        return 400 "invalid_signature"

    normalized = adapter[gateway].normalize(payload)
    # normalized = { external_id, transaction_id, status, gross_amount, payment_method, paid_at }

    # 1) Look up by our own booking_code (external_id) — never trust raw amount blindly
    booking = SELECT * FROM bookings WHERE booking_code = normalized.external_id FOR UPDATE
    if booking is null:
        # Unknown transaction → reject loudly; could be a probe
        return 404 "unknown_booking"

    # 2) Idempotent payment upsert on the unique gateway_transaction_id
    existing = SELECT * FROM payments
               WHERE gateway_transaction_id = normalized.transaction_id FOR UPDATE
    if existing is null:
        INSERT INTO payments(booking_id, gateway_transaction_id, payment_method,
                             amount, status, paid_at, payload)
        VALUES (booking.id, normalized.transaction_id, normalized.payment_method,
                normalized.gross_amount, mapStatus(normalized.status), normalized.paid_at, payload)
        RETURNING * INTO payment
    else:
        payment = existing   # duplicate delivery → skip re-processing

    # 3) State transition (transaction)
    if payment.status == 'settled' and booking.booking_status != 'confirmed':
        newPaid = least(booking.total_amount, booking.paid_amount + payment.amount)

        if newPaid >= min_dp_amount:          # F7 auto-confirm rule
            UPDATE bookings SET booking_status='confirmed', paid_amount=newPaid,
                                confirmed_at=now()
                  WHERE id = booking.id
        else:
            UPDATE bookings SET booking_status='pending_payment', paid_amount=newPaid
                  WHERE id = booking.id

        # 4) only now do we own the slot
        UPDATE slots SET status='booked', is_secret=booking.is_secret
         WHERE id = booking.slot_id

        enqueue('wa_ticket', { booking_id, phone: booking.phone_number })
        appendAudit(booking.id, 'payment_settled' | 'booking_confirmed', payload)

    return 200 { ok: true }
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

