// Server-only admin queries for the Wallet page: balance snapshot + payout history.
import { prisma } from "@/lib/prisma";
import { safeQuery, type QueryResult } from "@/lib/admin";
import { getWalletSnapshot } from "@/lib/wallet-service";
import type { WalletData } from "@/lib/types";

export function getWalletData(): Promise<QueryResult<WalletData>> {
  return safeQuery(async () => {
    const [snapshot, payouts] = await Promise.all([
      getWalletSnapshot(),
      prisma.walletPayout.findMany({
        orderBy: { createdAt: "desc" },
      }),
    ]);
    return {
      snapshot,
      payouts: payouts.map((p) => ({
        id: p.id,
        amount: p.amount,
        requestedBy: p.requestedBy,
        note: p.note,
        createdAt: p.createdAt.toISOString(),
      })),
    };
  });
}
