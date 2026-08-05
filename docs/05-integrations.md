# SECTION E — System Integration Guidelines

---

## E.1 Payment Gateway Integration (Midtrans primary / Xendit fallback)

### E.1.1 Provider selection & parity

| Capability | Midtrans | Xendit |
|------------|----------|--------|
| QRIS | Snap `qris` | `QR_CODE` |
| Virtual Account | `bank_transfer` (BCA/BNI/BRI/...) | `BCA`/`BNI`/`BRI` VA |
| E-Wallet | GoPay, OVO, ShopeePay, Dana | OVO, Dana, ShopeePay |
| Webhook | HTTP notification w/ `signature_key` | Callback w/ `x-callback-token` |
| Idempotency | Server-side by `order_id` | `Idempotency-Key` header on requests |

> Implement a **provider adapter** (`PaymentProvider` interface) so the rest of the system is gateway-agnostic. The `POST /payments/webhook` caller just passes its normalized payload (see C.5.2).

```ts
// lib/payments/provider.ts
export interface PaymentProvider {
  createTransaction(input: CreateTxInput): Promise<CreateTxResult>;
  verifySignature(headers: Headers, rawBody: string): boolean;
  normalizeWebhook(raw: unknown): NormalizedWebhook;
}
export const providers: Record<'midtrans' | 'xendit', PaymentProvider> = { ... };
```

### E.1.2 Midtrans setup checklist

1. Create merchant account → Server Key + Client Key.
2. Enable **notification URL** = `https://api.ptptan.app/api/v1/payments/webhook?gateway=midtrans` under *Settings → Configuration*.
3. Whitelist production domain; enable `payment_type` QRIS + VA.
4. Use **Snap v2** (`app.midtrans.com/snap/v2/vtweb/...`) for hosted checkout on mobile.

**Creating a transaction (Snap):**

```jsonc
// POST https://app.sandbox.midtrans.com/snap/v1/transactions
{
  "transaction_details": {
    "order_id": "PTPT-8F3KQ2",            // = our booking_code (external id)
    "gross_amount": 175000
  },
  "item_details": [
    { "id": "slot_uuid", "price": 175000, "quantity": 1, "name": "SOFA 1 · Seat 03" }
  ],
  "customer_details": {
    "first_name": "Rina", "phone": "+6281234567890"
  },
  "enabled_payments": ["qris", "bank_transfer", "gopay", "shopeepay", "dana"],
  "expiry": { "unit": "minutes", "duration": 15 }
}
```

**Signature verification (Midtrans):**

```ts
const crypto = require('crypto');
export function verifyMidtrans(headers, rawBody): boolean {
  const serverKey = process.env.MIDTRANS_SERVER_KEY;
  const sha512 = crypto.createHash('sha512');
  sha512.update(`${headers['order_id']}${headers['status_code']}${headers['gross_amount']}${serverKey}`);
  const expected = sha512.digest('hex');
  return expected === headers['signature_key'];
}
```

**Normalized webhook mapping (Midtrans):**

| Raw field | Normalized |
|-----------|------------|
| `order_id` | `external_id` |
| `transaction_id` | `transaction_id` |
| `transaction_status` (`capture`/`settlement`/`deny`/`expire`/`cancel`) | `status` |
| `gross_amount` | `gross_amount` |
| `payment_type` | `payment_method` |
| `transaction_time` | `paid_at` |

### E.1.3 Xendit setup checklist

1. Create account → API key (the long `xnd_...` key) for server-side.
2. Create a **Callback Token** and set the invoice callback webhook.
3. Set webhook URL to the same endpoint with `?gateway=xendit`.

**Creating an invoice (Xendit):**

```jsonc
// POST https://api.xendit.co/v2/invoices
{ "Content-Type": "application/json" }
{
  "external_id": "PTPT-8F3KQ2",          // = our booking_code
  "amount": 175000,
  "payer_email": "rina@example.com",
  "description": "SOFA 1 · Seat 03",
  "invoice_duration": 900,               // seconds (15 min)
  "currency": "IDR",
  "success_redirect_url": "https://ptptan.app/events/{id}/success?code=PTPT-8F3KQ2",
  "failure_redirect_url": "https://ptptan.app/events/{id}/failed?code=PTPT-8F3KQ2"
}
```

**Signature verification (Xendit):** incoming callbacks carry `x-callback-token`. Compare with a constant-time equality against your stored callback token:

```ts
import { timingSafeEqual } from 'crypto';
export function verifyXendit(callbackToken: string): boolean {
  const expected = process.env.XENDIT_CALLBACK_TOKEN;
  const a = Buffer.from(callbackToken); const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
```

**Normalized webhook mapping (Xendit):**

| Raw field | Normalized |
|-----------|------------|
| `external_id` | `external_id` |
| `id` (invoice id) | `transaction_id` |
| `status` (`PAID`/`EXPIRED`/`FAILED`) | `status` |
| `paid_amount` | `gross_amount` |
| `payment_method` / `payment_channel` | `payment_method` |
| `paid_at` | `paid_at` |

### E.1.4 Idempotency & retry handling (both providers)

- **Our side:** unique `gateway_transaction_id` + `uq_payments_idempotency` make duplicate callbacks no-ops (C.5.2).
- **Gateway side:** Midtrans may re-send the same notification; Xendit may retry failed callbacks. We always return `200` to ack once we've applied the state, so the gateway stops retrying.
- **Outbound retry:** creating an invoice can transiently fail. Implement an exponential backoff (e.g., 3 retries: 1 s / 5 s / 30 s) around `createTransaction` keyed by the same `idempotency_key` so a retry never stalls between payment rows.

### E.1.5 Failure matrix

| Provider event | payments.status | booking_status | slot |
|----------------|-----------------|----------------|------|
| `capture`/`settlement`/`PAID` | `settled` | `confirmed` (if ≥ min DP) | `booked` |
| `deny`/`cancel` | `failed` | `hold` (unchanged) | `locked` (kept until 15-min expiry) |
| `expire`/`EXPIRED` | `failed` | `hold` | released by cron |

> **Policy:** if the *held* hold expires before payment, the slot is released regardless of payment row state; a late-but-settled payment routes to the refund path (C.5.3), never to seat theft.
---

## E.2 WhatsApp Notification Engine

### E.2.1 Provider-agnostic adapter (Fonnte / Wablas)

Both providers are simple HTTP APIs that send a message to a phone number. Model a thin adapter so swapping providers is a config change.

```ts
// lib/wa/provider.ts
export interface WhatsAppProvider {
  name: 'fonnte' | 'wablas';
  sendText(to: string, text: string): Promise<SendResult>;
  sendMedia(to: string, mediaUrl: string, caption?: string): Promise<SendResult>;
}
```

### E.2.2 Fonnte setup

```bash
# Docs: https://docs.fonnte.com
curl -X POST https://api.fonnte.com/send \
  -H "Authorization: <FONNTE_TOKEN>" \
  -d "target=+6281234567890" \
  -d "message=Your PTPT e-ticket is ready 🎫"
```

- Use `sendMedia` with the QR e-ticket image URL + caption for the ticket card.
- Store the `Authorization` token in the server env (`FONNTE_TOKEN`); never send via client.

### E.2.3 Wablas setup

```bash
# Docs: https://docs.wablas.com
curl -X POST https://patp.wablas.com/api/send-message \
  -H "Authorization: <WABLAS_TOKEN>" \
  -d "phone=081234567890" \
  -d "message=Your PTPT e-ticket is ready 🎫"
```

> **Phone normalization policy:** stores store `phone_number` in E.164-ish (`+6281234567890`); the adapter strips the leading `+` and any `62`→`0`/digits to the provider's expected format.

### E.2.4 Trigger & queueing

Notifications must **never** be sent synchronously inside the webhook handler (it would slow the ack and couple availability to the WA provider). Use a durable queue:

```
       ┌─────────────────┐   enqueue   ┌──────────────────┐
       │ /payments/webhook│ ──────────► │ WA notification  │
       └─────────────────┘             │  queue (worker)  │
                                       └──────────────────┘
                                                │ pick
                                                ▼
                                        WhatsAppProvider.sendMedia(...)
                                                │
                                    success ──► update delivery status
                                    failure ──► retry w/ backoff (≤5×)
                                                │
                                    5 fails ──► dead-letter + alert
```

**Queue choices:** a Postgres outbox table (`wa_outbox`, defined in `schema.prisma` — see B.2 and E.2.5 below) + a worker, or Redis/BullMQ if already in the stack. Postgres keeps delivery audit in the same transaction boundary as the booking — recommended for correctness-first.

**Trigger points:**
| Event | Template |
|-------|----------|
| `payment_settled` (≥ min DP) | **E-ticket**: booking code + QR image + event info + slot + "Secret ✅" if opted |
| `payment_settled` (< min DP, split-pay) | **Receipt**: paid vs remaining balance + "pay the rest before {deadline}" |
| `hold_expired` | **Reminder**: your 15-min hold on SOFA 1 Seat 03 expired; re-book link |
| `booking_cancelled` / `refunded` | **Notice** with refund ETA |
| Admin broadcast | Marketing/reminder blast (opt-in per event) |

### E.2.5 Outbox table (durable, idempotent delivery)

The queue table is declared in Prisma (`prisma/schema.prisma`, model `WaOutbox` → `wa_outbox`); it is created and versioned by `prisma migrate` like every other table:

```prisma
model WaOutbox {
  id          String   @id @default(uuid())
  bookingId   String   @map("booking_id")
  template    String   @db.VarChar(40)              // 'e_ticket' | 'receipt' | ...
  toPhone     String   @map("to_phone") @db.VarChar(20)
  payload     Json     @default("{}")
  status      String   @default("pending") @db.VarChar(20) // pending|sent|failed|dead
  attempts    Int      @default(0)
  nextAttempt DateTime @default(now()) @map("next_attempt")
  sentAt      DateTime? @map("sent_at")
  lastError   String?  @map("last_error") @db.Text
  createdAt   DateTime @default(now()) @map("created_at")

  booking Booking @relation(fields: [bookingId], references: [id], onDelete: Cascade)

  @@index([status, nextAttempt])
  @@map("wa_outbox")
}
```

**Worker loop (singular, idempotent):**
1. `SELECT ... FOR UPDATE SKIP LOCKED` the next due `pending`/`failed` row — via `prisma.$queryRaw` inside a transaction (Prisma has no typed `SKIP LOCKED`).
2. Call `sendMedia` → on `sent`, set `status='sent'`, `sentAt=now()`.
3. On failure, `attempts += 1`; `nextAttempt = now() + backoffAttempt(attempts)` (e.g., 10 s, 1 m, 5 m, 15 m, 1 h). At 5 attempts → `status='dead'` + alert.
4. On success, optionally `DELETE` or keep for audit (keep for compliance; mark `sent`).

> **Idempotency:** the `SELECT ... FOR UPDATE SKIP LOCKED` + status guard guarantees a row is only picked by one worker at a time, so a duplicate webhook can't double-send a ticket.

### E.2.6 E-ticket QR content

`qr_code_token` is a signed, self-contained token scanned by venue staff. Compose it from the booking identity and HMAC-sign with a server secret:

```ts
import { createHmac } from 'crypto';
export function signToken(p: { bookingId: string; eventId: string; slotId: string }) {
  const data = `${p.bookingId}.${p.eventId}.${p.slotId}`;
  const sig  = createHmac('sha256', process.env.QR_SECRET).update(data).digest('hex').slice(0, 24);
  return `${data}.${sig}`;   // verifiable offline by the scanner app
}
```

The ticket QR payload (rendered into the WhatsApp image + shown in-app):

```jsonc
{
  "booking_code": "PTPT-8F3KQ2",
  "event_id": "…uuid…",
  "slot_label": "SOFA 1 · Seat 03",
  "event_title": "PARTY BANDUNG",
  "event_date": "2026-08-04",
  "venue": "Brotherhood Bunker",
  "qr_token": "…signed token…",
  "secret": false
}
```

### E.2.7 Delivery error & edge handling

| Case | Handling |
|------|----------|
| Invalid/withheld number | 5 failed attempts → `dead` + admin alert; ticket remains available in-app for the user to resend/download. |
| QR re-scan | Validate `qr_token` signature + `bookings.booking_status='confirmed'`; idempotent — returning a "valid" badge every time. |
| Webhook duplicate | Queue row is idempotent (guard above) → no double-ticket. |
| Provider outage | Backoff retries; the booking is already confirmed, so the user can pull the ticket from the app while WA is down. |

