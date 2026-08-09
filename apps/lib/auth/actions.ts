// Auth Server Actions: login / logout / register (customer) / createAdmin (superadmin).
"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { encryptSession, SESSION_COOKIE } from "@/lib/auth/session";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { getCurrentUser } from "@/lib/auth/dal";

export type ActionResult = { ok: true } | { ok: false; error: string };

function msg(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[1-9]\d{8,14}$/;

async function createSession(userId: string, role: string, email: string | null) {
  const token = await encryptSession({ userId, role, email });
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 7 * 24 * 60 * 60,
  });
}

export async function destroySession() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

// ---------------------------------------------------------------------------
// Admin login (email + password, role must be admin/superadmin)
// ---------------------------------------------------------------------------

export async function loginAdmin(
  _prev: ActionResult | undefined,
  formData: FormData
): Promise<ActionResult> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (!EMAIL_RE.test(email) || password.length < 6) {
    return { ok: false, error: "Email atau password tidak valid" };
  }

  let userId = "";
  let role = "";
  let userEmail: string | null = null;
  try {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || (user.role !== "admin" && user.role !== "superadmin")) {
      return { ok: false, error: "Email atau password salah" };
    }
    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) return { ok: false, error: "Email atau password salah" };

    userId = user.id;
    role = user.role;
    userEmail = user.email;
    await createSession(userId, role, userEmail);
  } catch (err) {
    return { ok: false, error: msg(err) };
  }

  // redirect() throws NEXT_REDIRECT internally — must live OUTSIDE try/catch
  // so the navigation error is not swallowed by the error handler above.
  redirect("/admin");
}

// ---------------------------------------------------------------------------
// Customer login (email + password)
// ---------------------------------------------------------------------------

export async function loginCustomer(
  _prev: ActionResult | undefined,
  formData: FormData
): Promise<ActionResult> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (!EMAIL_RE.test(email) || !password) {
    return { ok: false, error: "Email atau password tidak valid" };
  }

  let userId = "";
  let role = "";
  let userEmail: string | null = null;
  try {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || user.role !== "guest" || !user.passwordHash) {
      return { ok: false, error: "Email atau password salah" };
    }
    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) return { ok: false, error: "Email atau password salah" };

    userId = user.id;
    role = user.role;
    userEmail = user.email;
    await createSession(userId, role, userEmail);
  } catch (err) {
    return { ok: false, error: msg(err) };
  }

  redirect("/account");
}

// ---------------------------------------------------------------------------
// Customer register (optional login; phone is required — used for bookings)
// ---------------------------------------------------------------------------

export async function registerCustomer(
  _prev: ActionResult | undefined,
  formData: FormData
): Promise<ActionResult> {
  const fullName = String(formData.get("fullName") ?? "").trim();
  const phoneNumber = String(formData.get("phoneNumber") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (fullName.length < 2 || fullName.length > 120) {
    return { ok: false, error: "Nama lengkap harus 2–120 karakter" };
  }
  if (!PHONE_RE.test(phoneNumber)) {
    return { ok: false, error: "Nomor WhatsApp tidak valid (contoh: +6281234567890)" };
  }
  if (!EMAIL_RE.test(email)) return { ok: false, error: "Email tidak valid" };
  if (password.length < 6) return { ok: false, error: "Password minimal 6 karakter" };

  try {
    const existingEmail = await prisma.user.findUnique({ where: { email } });
    if (existingEmail) return { ok: false, error: "Email sudah terdaftar" };

    const passwordHash = await hashPassword(password);
    const user = await prisma.user.upsert({
      where: { phoneNumber },
      update: { fullName, email, passwordHash },
      create: { fullName, phoneNumber, email, passwordHash, role: "guest" },
    });

    await createSession(user.id, user.role, user.email);
  } catch (err) {
    return { ok: false, error: msg(err) };
  }

  redirect("/account");
}

// ---------------------------------------------------------------------------
// Superadmin: create a new admin account
// ---------------------------------------------------------------------------

export async function createAdminAction(
  _prev: ActionResult | undefined,
  formData: FormData
): Promise<ActionResult> {
  const fullName = String(formData.get("fullName") ?? "").trim();
  const phoneNumber = String(formData.get("phoneNumber") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (fullName.length < 2) return { ok: false, error: "Nama lengkap harus diisi" };
  if (!PHONE_RE.test(phoneNumber)) {
    return { ok: false, error: "Nomor WhatsApp tidak valid" };
  }
  if (!EMAIL_RE.test(email)) return { ok: false, error: "Email tidak valid" };
  if (password.length < 6) return { ok: false, error: "Password minimal 6 karakter" };

  try {
    const caller = await getCurrentUser();
    if (!caller || caller.role !== "superadmin") {
      return { ok: false, error: "Unauthorized" };
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return { ok: false, error: "Email sudah terdaftar" };

    const passwordHash = await hashPassword(password);
    await prisma.user.create({
      data: { fullName, phoneNumber, email, passwordHash, role: "admin" },
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: msg(err) };
  }
}

// ---------------------------------------------------------------------------
// Logout
// ---------------------------------------------------------------------------

export async function logoutAction(): Promise<void> {
  await destroySession();
  redirect("/");
}
