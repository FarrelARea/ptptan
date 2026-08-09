"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  CalendarDays,
  Ticket,
  Plus,
  Home,
  Shield,
  Users,
  UserCog,
  LogOut,
  Wallet,
} from "lucide-react";
import { logoutAction } from "@/lib/auth/actions";

const baseLinks = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/admin/events", label: "Events", icon: CalendarDays },
  { href: "/admin/bookings", label: "Bookings", icon: Ticket },
  { href: "/admin/wallet", label: "Wallet", icon: Wallet },
];

function isActive(pathname: string, href: string, exact?: boolean) {
  return exact ? pathname === href : pathname.startsWith(href);
}

export function AdminSidebar({
  isSuperadmin,
  userName,
}: {
  isSuperadmin: boolean;
  userName: string | null;
}) {
  const pathname = usePathname();

  const superadminLinks: typeof baseLinks = [
    { href: "/admin/customers", label: "Customers", icon: Users },
    { href: "/admin/admins", label: "Admins", icon: UserCog },
  ];
  const links = isSuperadmin ? [...baseLinks, ...superadminLinks] : baseLinks;

  const linkClass = (href: string, exact?: boolean) =>
    `flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
      isActive(pathname, href, exact)
        ? "bg-accent/10 text-accent"
        : "text-ink-2 hover:bg-surface hover:text-ink"
    }`;

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-edge bg-canvas/95 p-4 backdrop-blur lg:flex">
        <Link href="/admin" className="flex items-center gap-2 px-2 py-2">
          <span className="font-display text-base font-bold tracking-[0.08em] text-ink">
            PTPT<span className="text-accent-2">·</span>
            <em className="text-accent not-italic">PARTY</em>
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-accent-2/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-accent-2 ring-1 ring-inset ring-accent-2/30">
            <Shield className="h-2.5 w-2.5" /> {isSuperadmin ? "Superadmin" : "Admin"}
          </span>
        </Link>

        {userName && (
          <div className="mt-1 px-2 text-xs text-ink-3">
            Masuk sebagai <span className="font-medium text-ink-2">{userName}</span>
          </div>
        )}

        <nav className="mt-4 flex flex-col gap-1">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className={linkClass(l.href, l.exact)}>
              <l.icon className="h-4 w-4" />
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="mt-auto flex flex-col gap-1">
          <Link
            href="/admin/events/new"
            className="flex items-center justify-center gap-2 rounded-xl bg-accent px-3 py-2.5 text-sm font-semibold text-canvas shadow-[0_0_24px_-8px_rgba(34,211,238,0.7)] transition-colors hover:bg-accent/90"
          >
            <Plus className="h-4 w-4" /> Buat Event
          </Link>
          <Link
            href="/"
            className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-ink-3 transition-colors hover:bg-surface hover:text-ink-2"
          >
            <Home className="h-4 w-4" /> Kembali ke situs
          </Link>
          <form action={logoutAction}>
            <button
              type="submit"
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-ink-3 transition-colors hover:bg-surface hover:text-danger"
            >
              <LogOut className="h-4 w-4" /> Keluar
            </button>
          </form>
        </div>
      </aside>

      {/* Mobile top bar + bottom nav */}
      <header className="sticky top-0 z-40 flex items-center gap-3 border-b border-edge bg-canvas/85 px-4 py-3 backdrop-blur lg:hidden">
        <Link href="/admin" className="font-display text-sm font-bold tracking-[0.08em]">
          PTPT<span className="text-accent-2">·</span>
          <em className="text-accent not-italic">PARTY</em>
        </Link>
        <span className="inline-flex items-center gap-1 rounded-full bg-accent-2/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-accent-2">
          <Shield className="h-2.5 w-2.5" /> {isSuperadmin ? "Superadmin" : "Admin"}
        </span>
        <span className="ml-auto" />
        <Link href="/admin/events/new" aria-label="Buat event" className="icon-btn">
          <Plus className="h-5 w-5" />
        </Link>
      </header>

      <nav className="fixed inset-x-0 bottom-0 z-40 flex items-stretch justify-around border-t border-edge bg-canvas/95 backdrop-blur lg:hidden">
        {links.map((l) => {
          const active = isActive(pathname, l.href, l.exact);
          return (
            <Link
              key={l.href}
              href={l.href}
              className={`flex flex-1 flex-col items-center gap-1 py-2.5 text-[10px] font-medium ${
                active ? "text-accent" : "text-ink-3"
              }`}
            >
              <l.icon className="h-4 w-4" />
              {l.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
