-- Remove DP/secret from bookings and DP min from events.
-- Checkout is now always full payment; secret mode is removed.

-- Drop dependent columns
ALTER TABLE "bookings" DROP COLUMN "payment_type";
ALTER TABLE "bookings" DROP COLUMN "is_secret";

-- Drop event min DP
ALTER TABLE "events" DROP COLUMN "min_dp_amount";

-- Drop the native enum type
DROP TYPE IF EXISTS "PaymentType";
