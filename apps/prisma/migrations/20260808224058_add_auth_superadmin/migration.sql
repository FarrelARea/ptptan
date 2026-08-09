-- AlterEnum
ALTER TYPE "UserRole" ADD VALUE 'superadmin';

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "password_hash" VARCHAR(255);
