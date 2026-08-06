// Admin helpers: API-key auth (docs/01-PRD.md §A.4) + resilient DB queries.
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const ADMIN_KEY = process.env.ADMIN_KEY ?? "";

export function isAdminRequest(req: Request): boolean {
  if (!ADMIN_KEY) return false;
  return req.headers.get("x-admin-key") === ADMIN_KEY;
}

/** Returns a 401 NextResponse if the request is not an authenticated admin call. */
export function requireAdmin(req: Request): NextResponse | null {
  if (!isAdminRequest(req)) {
    return NextResponse.json(
      { error: "Unauthorized — valid x-admin-key header required" },
      { status: 401 }
    );
  }
  return null;
}

export type QueryResult<T> = { ok: true; data: T } | { ok: false; error: string };

/**
 * Wraps a Prisma query so admin pages render gracefully (empty state) when the
 * database is unreachable instead of crashing the whole panel.
 */
export async function safeQuery<T>(fn: () => Promise<T>): Promise<QueryResult<T>> {
  try {
    const data = await fn();
    return { ok: true, data };
  } catch (err) {
    console.error("[ptpt] db query failed:", err);
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/** Events require a createdBy user; use (and lazily create) the first admin user. */
export async function getOrCreateAdminUser() {
  const admin = await prisma.user.findFirst({
    where: { role: "admin" },
    orderBy: { createdAt: "asc" },
  });
  if (admin) return admin;
  return prisma.user.create({
    data: {
      fullName: "Admin PTPT",
      phoneNumber: "+6280000000000",
      role: "admin",
    },
  });
}
