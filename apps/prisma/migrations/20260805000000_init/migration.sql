-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('admin', 'guest');

-- CreateEnum
CREATE TYPE "EventStatus" AS ENUM ('draft', 'published', 'active', 'closed', 'cancelled');

-- CreateEnum
CREATE TYPE "SlotStatus" AS ENUM ('available', 'locked', 'booked', 'cancelled');

-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('hold', 'pending_payment', 'confirmed', 'cancelled', 'refunded');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('initialized', 'pending', 'settled', 'failed', 'refunded');

-- CreateEnum
CREATE TYPE "PaymentType" AS ENUM ('dp', 'full');

-- CreateEnum
CREATE TYPE "AuditAction" AS ENUM ('hold_created', 'hold_released', 'payment_initiated', 'payment_settled', 'booking_confirmed', 'booking_cancelled', 'slot_released', 'refund_issued', 'admin_override');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "full_name" VARCHAR(120) NOT NULL,
    "phone_number" VARCHAR(20) NOT NULL,
    "email" VARCHAR(254),
    "role" "UserRole" NOT NULL DEFAULT 'guest',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "events" (
    "id" TEXT NOT NULL,
    "created_by" TEXT NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "venue_name" VARCHAR(200) NOT NULL,
    "event_date" TIMESTAMP(3) NOT NULL,
    "price_per_person" INTEGER NOT NULL,
    "min_dp_amount" INTEGER NOT NULL,
    "inclusions" TEXT,
    "terms" TEXT,
    "status" "EventStatus" NOT NULL DEFAULT 'draft',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sofas" (
    "id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "sofa_name" VARCHAR(80) NOT NULL,
    "capacity" INTEGER NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sofas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "slots" (
    "id" TEXT NOT NULL,
    "sofa_id" TEXT NOT NULL,
    "slot_number" INTEGER NOT NULL,
    "status" "SlotStatus" NOT NULL DEFAULT 'available',
    "locked_until" TIMESTAMP(3),
    "is_secret" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "slots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bookings" (
    "id" TEXT NOT NULL,
    "booking_code" VARCHAR(12) NOT NULL,
    "user_id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "slot_id" TEXT NOT NULL,
    "payment_type" "PaymentType" NOT NULL,
    "is_secret" BOOLEAN NOT NULL DEFAULT false,
    "total_amount" INTEGER NOT NULL,
    "paid_amount" INTEGER NOT NULL DEFAULT 0,
    "booking_status" "BookingStatus" NOT NULL DEFAULT 'hold',
    "qr_code_token" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmed_at" TIMESTAMP(3),
    "expired_at" TIMESTAMP(3),

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" TEXT NOT NULL,
    "booking_id" TEXT NOT NULL,
    "gateway_transaction_id" VARCHAR(100),
    "gateway_invoice_url" TEXT,
    "payment_method" VARCHAR(40),
    "amount" INTEGER NOT NULL,
    "status" "PaymentStatus" NOT NULL DEFAULT 'initialized',
    "idempotency_key" VARCHAR(64) NOT NULL,
    "payload" JSONB,
    "paid_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_audit" (
    "id" TEXT NOT NULL,
    "booking_id" TEXT NOT NULL,
    "action" "AuditAction" NOT NULL,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "booking_audit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wa_outbox" (
    "id" TEXT NOT NULL,
    "booking_id" TEXT NOT NULL,
    "template" VARCHAR(40) NOT NULL,
    "to_phone" VARCHAR(20) NOT NULL,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "status" VARCHAR(20) NOT NULL DEFAULT 'pending',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "next_attempt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sent_at" TIMESTAMP(3),
    "last_error" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wa_outbox_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_number_key" ON "users"("phone_number");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_role_idx" ON "users"("role");

-- CreateIndex
CREATE INDEX "events_status_event_date_idx" ON "events"("status", "event_date");

-- CreateIndex
CREATE INDEX "events_created_by_idx" ON "events"("created_by");

-- CreateIndex
CREATE UNIQUE INDEX "sofas_event_id_sofa_name_key" ON "sofas"("event_id", "sofa_name");

-- CreateIndex
CREATE INDEX "slots_status_locked_until_idx" ON "slots"("status", "locked_until");

-- CreateIndex
CREATE UNIQUE INDEX "slots_sofa_id_slot_number_key" ON "slots"("sofa_id", "slot_number");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_booking_code_key" ON "bookings"("booking_code");

-- CreateIndex
CREATE INDEX "bookings_user_id_idx" ON "bookings"("user_id");

-- CreateIndex
CREATE INDEX "bookings_event_id_idx" ON "bookings"("event_id");

-- CreateIndex
CREATE INDEX "bookings_booking_status_idx" ON "bookings"("booking_status");

-- CreateIndex
CREATE INDEX "bookings_created_at_idx" ON "bookings"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "payments_gateway_transaction_id_key" ON "payments"("gateway_transaction_id");

-- CreateIndex
CREATE INDEX "payments_booking_id_idx" ON "payments"("booking_id");

-- CreateIndex
CREATE INDEX "payments_status_idx" ON "payments"("status");

-- CreateIndex
CREATE UNIQUE INDEX "payments_booking_id_idempotency_key_key" ON "payments"("booking_id", "idempotency_key");

-- CreateIndex
CREATE INDEX "booking_audit_booking_id_created_at_idx" ON "booking_audit"("booking_id", "created_at");

-- CreateIndex
CREATE INDEX "wa_outbox_status_next_attempt_idx" ON "wa_outbox"("status", "next_attempt");

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sofas" ADD CONSTRAINT "sofas_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "slots" ADD CONSTRAINT "slots_sofa_id_fkey" FOREIGN KEY ("sofa_id") REFERENCES "sofas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_slot_id_fkey" FOREIGN KEY ("slot_id") REFERENCES "slots"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking_audit" ADD CONSTRAINT "booking_audit_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wa_outbox" ADD CONSTRAINT "wa_outbox_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- =============================================================================
-- Custom SQL (docs/02-database.md §B.4) — Prisma cannot express these
-- =============================================================================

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
