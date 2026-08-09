// Auth Data Access Layer: read session cookie, fetch current user, role guards.
import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { decryptSession, SESSION_COOKIE, type SessionPayload } from "@/lib/auth/session";

export type AuthUser = {
  id: string;
  fullName: string;
  phoneNumber: string;
  email: string | null;
  role: string;
};

/** Returns the decrypted session payload without touching the DB (cheap). */
export const getSession = cache(async (): Promise<SessionPayload | null> => {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  return decryptSession(token);
});

/** Returns the current logged-in user row, or null. */
export const getCurrentUser = cache(async (): Promise<AuthUser | null> => {
  const session = await getSession();
  if (!session?.userId) return null;
  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { id: true, fullName: true, phoneNumber: true, email: true, role: true },
  });
  return user;
});

/** Redirects to /admin/login if the user is not an admin/superadmin. Returns the user. */
export const requireAdmin = cache(async (): Promise<AuthUser> => {
  const user = await getCurrentUser();
  if (!user || (user.role !== "admin" && user.role !== "superadmin")) {
    redirect("/admin/login");
  }
  return user;
});

/** Redirects to /admin/login if the user is not a superadmin. Returns the user. */
export const requireSuperadmin = cache(async (): Promise<AuthUser> => {
  const user = await requireAdmin();
  if (user.role !== "superadmin") {
    redirect("/admin");
  }
  return user;
});

/** Redirects to /login if the user is not authenticated (customer). Returns the user. */
export const requireAuth = cache(async (): Promise<AuthUser> => {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
});
