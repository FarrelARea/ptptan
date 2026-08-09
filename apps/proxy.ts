import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { decryptSession, SESSION_COOKIE } from "@/lib/auth/session";

// Admin panel: everything under /admin except /admin/login requires an admin session.
const ADMIN_LOGIN_PATH = "/admin/login";

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const session = await decryptSession(token);
  const role = session?.role ?? "guest";
  const isAdmin = role === "admin" || role === "superadmin";
  const isSuperadmin = role === "superadmin";

  // Protect admin panel (login page stays public).
  if (pathname.startsWith("/admin") && pathname !== ADMIN_LOGIN_PATH) {
    if (!session || !isAdmin) {
      return NextResponse.redirect(new URL(ADMIN_LOGIN_PATH, req.url));
    }
    // Superadmin-only sections.
    if (pathname.startsWith("/admin/admins") || pathname.startsWith("/admin/customers")) {
      if (!isSuperadmin) {
        return NextResponse.redirect(new URL("/admin", req.url));
      }
    }
  }

  // Redirect logged-in admins away from the login page.
  if (pathname === ADMIN_LOGIN_PATH && isAdmin) {
    return NextResponse.redirect(new URL("/admin", req.url));
  }

  // Customer account page requires login.
  if (pathname.startsWith("/account") && !session) {
    const login = new URL("/login", req.url);
    login.searchParams.set("next", pathname);
    return NextResponse.redirect(login);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/account/:path*"],
};
