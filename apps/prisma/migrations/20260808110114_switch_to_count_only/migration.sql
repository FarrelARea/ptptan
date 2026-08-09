/*
  Warnings:

  - You are about to drop the column `slot_id` on the `bookings` table. All the data in the column will be lost.
  - You are about to drop the `slots` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `sofas` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "bookings" DROP CONSTRAINT "bookings_slot_id_fkey";

-- DropForeignKey
ALTER TABLE "slots" DROP CONSTRAINT "slots_sofa_id_fkey";

-- DropForeignKey
ALTER TABLE "sofas" DROP CONSTRAINT "sofas_event_id_fkey";

-- AlterTable
ALTER TABLE "bookings" DROP COLUMN "slot_id",
ADD COLUMN     "quantity" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "events" ADD COLUMN     "capacity" INTEGER NOT NULL DEFAULT 1;

-- DropTable
DROP TABLE "slots";

-- DropTable
DROP TABLE "sofas";

-- DropEnum
DROP TYPE "SlotStatus";
