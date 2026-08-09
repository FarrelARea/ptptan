-- CreateTable
CREATE TABLE "wallet_payouts" (
    "id" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "requested_by" VARCHAR(120),
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wallet_payouts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "wallet_payouts_created_at_idx" ON "wallet_payouts"("created_at");
