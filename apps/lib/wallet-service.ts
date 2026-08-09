// Admin wallet logic: tracks funds that entered the payment gateway (settled
// payments) minus amounts already withdrawn (wallet_payouts). Withdrawal is only
// allowed once the available balance reaches the configured threshold.
//
// Override the minimum withdraw amount with WALLET_WITHDRAW_MIN (default 100.000).

import { prisma } from "@/lib/prisma";

export const WALLET_WITHDRAW_MIN =
  Number(process.env.WALLET_WITHDRAW_MIN) || 100_000;

export type WalletSnapshot = {
  totalIn: number; // Σ settled payments masuk ke gateway
  withdrawn: number; // Σ sudah ditarik
  available: number; // sisa bisa ditarik
  threshold: number;
  canWithdraw: boolean;
};

async function computeSnapshot(
  db: Pick<typeof prisma, "payment" | "walletPayout">
): Promise<WalletSnapshot> {
  const settled = await db.payment.aggregate({
    where: { status: "settled" },
    _sum: { amount: true },
  });
  const withdrawnAgg = await db.walletPayout.aggregate({
    _sum: { amount: true },
  });
  const totalIn = settled._sum.amount ?? 0;
  const withdrawn = withdrawnAgg._sum.amount ?? 0;
  const available = Math.max(0, totalIn - withdrawn);
  const threshold = WALLET_WITHDRAW_MIN;
  return {
    totalIn,
    withdrawn,
    available,
    threshold,
    canWithdraw: available >= threshold,
  };
}

export async function getWalletSnapshot(): Promise<WalletSnapshot> {
  return computeSnapshot(prisma);
}

/**
 * Withdraw `amount` (full available by default) from the gateway balance.
 * Runs in a transaction so the available balance and payout record stay in sync.
 */
export async function withdrawBalance(
  amount: number,
  opts: { requestedBy?: string | null; note?: string } = {}
): Promise<WalletSnapshot> {
  const amt = Math.floor(amount);
  if (!Number.isFinite(amt) || amt <= 0) {
    throw new Error("Nominal penarikan tidak valid");
  }

  return prisma.$transaction(async (tx) => {
    const snapshot = await computeSnapshot(tx);
    if (!snapshot.canWithdraw) {
      throw new Error(
        `Saldo belum bisa ditarik. Minimal ${WALLET_WITHDRAW_MIN} (saat ini ${snapshot.available}).`
      );
    }
    if (amt > snapshot.available) {
      throw new Error(`Nominal melebihi saldo tersedia (${snapshot.available}).`);
    }

    await tx.walletPayout.create({
      data: {
        amount: amt,
        requestedBy: opts.requestedBy ?? null,
        note: opts.note?.trim() || null,
      },
    });

    const available = snapshot.available - amt;
    return {
      ...snapshot,
      withdrawn: snapshot.withdrawn + amt,
      available,
      canWithdraw: available >= WALLET_WITHDRAW_MIN,
    };
  });
}
