// POST /api/auth/login — shared login (admin & customer). Sets session cookie.
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { encryptSession, SESSION_COOKIE } from "@/lib/auth/session";
import { verifyPassword } from "@/lib/auth/password";

export const dynamic = "force-dynamic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: NextRequest) {
  let body: { email?: string; password?: string; role?: "admin" | "customer" } | null = null;
  try {
    body = await req.json();
  } catch {
    /* ignore */
  }
  const email = String(body?.email ?? "").trim().toLowerCase();
  const password = String(body?.password ?? "");
  const role = body?.role === "admin" ? "admin" : "customer";

  if (!EMAIL_RE.test(email) || !password) {
    return NextResponse.json({ ok: false, error: "Email atau password tidak valid" }, { status: 422 });
  }

  const user = await prisma.user.findUnique({ where: { email } }).catch(() => null);
  if (!user) {
    return NextResponse.json({ ok: false, error: "Email atau password salah" }, { status: 401 });
  }

  if (role === "admin" && user.role !== "admin" && user.role !== "superadmin") {
    return NextResponse.json({ ok: false, error: "Email atau password salah" }, { status: 401 });
  }
  if (role === "customer" && (user.role !== "guest" || !user.passwordHash)) {
    return NextResponse.json({ ok: false, error: "Email atau password salah" }, { status: 401 });
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    return NextResponse.json({ ok: false, error: "Email atau password salah" }, { status: 401 });
  }

  const token = await encryptSession({ userId: user.id, role: user.role, email: user.email });
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 7 * 24 * 60 * 60,
  });

  return NextResponse.json({
    ok: true,
    data: { id: user.id, fullName: user.fullName, email: user.email, role: user.role },
  });
}
