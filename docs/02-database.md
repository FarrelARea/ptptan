# SECTION B — Database Architecture (ERD & SQL Schemas)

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
```

---

## B.2 PostgreSQL DDL (Ready to Execute)

> All money values are stored as **integer IDR** (`rupiah`, no decimals) to avoid floating-point drift. All UUIDs are generated via `gen_random_uuid()` (requires the `pgcrypto` extension) so row IDs are time-sortable for pagination.

```sql
-- =============================================================================
-- Extension dependencies
-- =============================================================================
CREATE EXTENSION IF NOT EXISTS pgcrypto;      -- gen_random_uuid()

-- =============================================================================
-- ENUM TYPES
-- =============================================================================
DO $$ BEGIN
  CREATE TYPE user_role      AS ENUM ('admin', 'guest');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE event_status   AS ENUM ('draft', 'published', 'active', 'closed', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE slot_status    AS ENUM ('available', 'locked', 'booked', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE booking_status AS ENUM ('hold', 'pending_payment', 'confirmed', 'cancelled', 'refunded');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE payment_status AS ENUM ('initialized', 'pending', 'settled', 'failed', 'refunded');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE payment_type   AS ENUM ('dp', 'full');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE audit_action   AS ENUM ('hold_created', 'hold_released', 'payment_initiated',
                                      'payment_settled', 'booking_confirmed', 'booking_cancelled',
                                      'slot_released', 'refund_issued', 'admin_override');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- =============================================================================
-- users
-- =============================================================================
CREATE TABLE users (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name     varchar(120) NOT NULL,
    phone_number  varchar(20)  NOT NULL,
    email         varchar(254),
    role          user_role    NOT NULL DEFAULT 'guest',
    created_at    timestamptz  NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX uq_users_phone ON users (phone_number);
CREATE UNIQUE INDEX uq_users_email ON users (email) WHERE email IS NOT NULL;
CREATE INDEX        idx_users_role  ON users (role);

-- =============================================================================
-- events
-- =============================================================================
CREATE TABLE events (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_by        uuid NOT NULL REFERENCES users(id),
    title             varchar(200) NOT NULL,
    venue_name        varchar(200) NOT NULL,
    event_date        timestamptz   NOT NULL,
    price_per_person  integer       NOT NULL CHECK (price_per_person > 0),
    min_dp_amount     integer       NOT NULL CHECK (min_dp_amount > 0 AND min_dp_amount <= price_per_person),
    inclusions        text,                      -- "2 Bottle + Mixer"
    terms             text,                      -- "Tidak termasuk gate fee..."
    status            event_status  NOT NULL DEFAULT 'draft',
    created_at        timestamptz   NOT NULL DEFAULT now(),
    updated_at        timestamptz   NOT NULL DEFAULT now()
);

CREATE INDEX idx_events_status_date ON events (status, event_date);
CREATE INDEX idx_events_created_by  ON events (created_by);

-- =============================================================================
-- sofas
-- =============================================================================
CREATE TABLE sofas (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id   uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    sofa_name  varchar(80) NOT NULL,             -- 'SOFA 1'
    capacity   integer      NOT NULL CHECK (capacity BETWEEN 1 AND 50),
    position   integer      NOT NULL DEFAULT 0,  -- left→right render order
    created_at timestamptz  NOT NULL DEFAULT now(),
    UNIQUE (event_id, sofa_name)
);

-- =============================================================================
-- slots
-- =============================================================================
CREATE TABLE slots (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    sofa_id      uuid NOT NULL REFERENCES sofas(id) ON DELETE CASCADE,
    slot_number  integer NOT NULL CHECK (slot_number >= 1),
    status       slot_status NOT NULL DEFAULT 'available',
    locked_until timestamptz,                     -- NULL unless status = 'locked'
    is_secret    boolean     NOT NULL DEFAULT false, -- denormalized from latest booking for public render
    version      integer     NOT NULL DEFAULT 1,  -- optimistic lock counter (optional safeguard)
    created_at   timestamptz NOT NULL DEFAULT now(),
    UNIQUE (sofa_id, slot_number)
);

CREATE INDEX idx_slots_status_locked ON slots (status, locked_until)
    WHERE status = 'locked';                      -- used by the 15-min expiry worker
CREATE INDEX idx_slots_sofa          ON slots (sofa_id);


**Key relationships:**
- `users.role` ∈ `('admin', 'guest')`
- `events.status` ∈ `('draft', 'published', 'active', 'closed', 'cancelled')`
- `slots.status` ∈ `('available', 'locked', 'booked', 'cancelled')`
- `bookings.booking_status` ∈ `('hold', 'pending_payment', 'confirmed', 'cancelled', 'refunded')`
- `payments.status` ∈ `('initialized', 'pending', 'settled', 'failed', 'refunded')`
-- =============================================================================
-- bookings
-- =============================================================================
CREATE TABLE bookings (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_code   varchar(12) NOT NULL,          -- human-readable, e.g. 'PTPT-8F3KQ2'
    user_id        uuid NOT NULL REFERENCES users(id),
    event_id       uuid NOT NULL REFERENCES events(id),
    slot_id        uuid NOT NULL REFERENCES slots(id),
    payment_type   payment_type NOT NULL,         -- 'dp' | 'full'
    total_amount   integer      NOT NULL CHECK (total_amount > 0),
    paid_amount    integer      NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
    booking_status booking_status NOT NULL DEFAULT 'hold',
    qr_code_token  text,                          -- signed token for venue scanner
    created_at     timestamptz NOT NULL DEFAULT now(),
    confirmed_at   timestamptz,
    expired_at     timestamptz,
    UNIQUE (booking_code)
);

CREATE UNIQUE INDEX uq_bookings_slot_active
    ON bookings (slot_id) WHERE booking_status IN ('hold', 'pending_payment', 'confirmed');
CREATE INDEX idx_bookings_user        ON bookings (user_id);
CREATE INDEX idx_bookings_event       ON bookings (event_id);
CREATE INDEX idx_bookings_status      ON bookings (booking_status);
CREATE INDEX idx_bookings_created     ON bookings (created_at);

-- =============================================================================
-- payments
-- =============================================================================
CREATE TABLE payments (
    id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id               uuid NOT NULL REFERENCES bookings(id),
    gateway_transaction_id   varchar(100),        -- Midtrans order_id / Xendit external_id
    gateway_invoice_url      text,                -- redirect/checkout URL for the user
    payment_method           varchar(40),         -- 'qris', 'bank_transfer', 'va_bca', ...
    amount                   integer NOT NULL CHECK (amount > 0),
    status                   payment_status NOT NULL DEFAULT 'initialized',
    idempotency_key          varchar(64) NOT NULL,
    payload                  jsonb,               -- raw gateway payload for audit
    paid_at                  timestamptz,
    created_at               timestamptz NOT NULL DEFAULT now(),
    updated_at               timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX uq_payments_gateway_txn   ON payments (gateway_transaction_id) WHERE gateway_transaction_id IS NOT NULL;
CREATE UNIQUE INDEX uq_payments_idempotency   ON payments (booking_id, idempotency_key);
CREATE INDEX        idx_payments_booking      ON payments (booking_id);
CREATE INDEX        idx_payments_status       ON payments (status);

-- =============================================================================
-- booking_audit (append-only event log)
-- =============================================================================
CREATE TABLE booking_audit (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id  uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    action      audit_action NOT NULL,
    payload     jsonb        NOT NULL DEFAULT '{}'::jsonb,
    created_at  timestamptz  NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_booking ON booking_audit (booking_id, created_at);
```


---

## B.3 Triggers & Helper Functions

### B.3.1 `updated_at` auto-maintenance

```sql
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END; $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_events_updated   BEFORE UPDATE ON events   FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_payments_updated BEFORE UPDATE ON payments FOR EACH ROW EXECUTE FUNCTION set_updated_at();
```

### B.3.2 Booking code generator (collision-safe, retry loop)

```sql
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
```

### B.3.3 Realtime broadcast (Supabase Realtime)

Enable streaming for the slot map so connected clients get live pushes:

```sql
ALTER PUBLICATION supabase_realtime ADD TABLE slots;
ALTER PUBLICATION supabase_realtime ADD TABLE bookings;
```

---

## B.4 SQL Queries Reference

### B.4.1 Seat map query (public, masked)

```sql
SELECT
    s.id,
    s.slot_number,
    s.status,
    s.locked_until,
    s.is_secret,
    CASE
        WHEN s.status = 'booked' AND s.is_secret THEN 'Secret ✅'
        WHEN s.status = 'booked' THEN b_user.full_name
        ELSE NULL
    END AS display_name
FROM slots s
JOIN sofas  f  ON f.id = s.sofa_id
LEFT JOIN bookings b ON b.slot_id = s.id
    AND b.booking_status IN ('hold', 'pending_payment', 'confirmed')
LEFT JOIN users b_user ON b_user.id = b.user_id
WHERE f.event_id = $1
ORDER BY f.position, s.slot_number;
```

> **Note:** for `hold`/`pending_payment` bookings the name is never shown publicly — only the lock state with countdown.

### B.4.2 Occupancy summary

```sql
SELECT
    count(*) FILTER (WHERE status = 'available') AS available,
    count(*) FILTER (WHERE status = 'locked')    AS locked,
    count(*) FILTER (WHERE status = 'booked')    AS booked,
    count(*) AS total
FROM slots s JOIN sofas f ON f.id = s.sofa_id
WHERE f.event_id = $1;
```

