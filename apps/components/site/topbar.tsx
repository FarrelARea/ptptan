"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, LayoutDashboard, Share2, User } from "lucide-react";
import { useToast } from "@/components/site/site-toast";

export function SiteTopbar({ user }: { user: { name: string } | null }) {
  const pathname = usePathname();
  const { show } = useToast();
  const [sharing, setSharing] = useState(false);

  const isEventPage = pathname.startsWith("/events/");

  const handleShare = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      await navigator.clipboard.writeText(window.location.href);
      show("Link disalin 🔗");
    } catch {
      show("Gagal menyalin link", "error");
    } finally {
      setTimeout(() => setSharing(false), 1000);
    }
  };

  return (
    <header className="sticky top-0 z-40 flex items-center gap-3 border-b border-edge bg-canvas/85 px-4 py-3 backdrop-blur">
      {isEventPage ? (
        <Link
          href="/"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-2 transition-colors hover:bg-surface hover:text-ink"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
      ) : null}

      <Link href="/" className="flex items-center gap-0.5">
        <span className="font-display text-sm font-bold tracking-[0.08em] text-ink">
          PTPT<span className="text-accent-2">·</span>
          <em className="text-accent not-italic">PARTY</em>
        </span>
      </Link>

      <div className="ml-auto" />

      {isEventPage ? (
        <button
          type="button"
          onClick={handleShare}
          disabled={sharing}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-2 transition-colors hover:bg-surface hover:text-ink"
          title="Salin link event"
        >
          <Share2 className="h-4 w-4" />
        </button>
      ) : null}

      {user ? (
        <Link
          href="/account"
          className="flex items-center gap-2 rounded-full border border-edge px-2.5 py-1 text-xs font-medium text-ink-2 transition-colors hover:bg-surface hover:text-ink"
          title={user.name}
        >
          <User className="h-4 w-4" />
          <span className="hidden max-w-[10rem] truncate sm:inline">{user.name}</span>
        </Link>
      ) : (
        <Link
          href="/login"
          className="flex h-8 items-center gap-1.5 rounded-lg border border-edge px-2.5 text-xs font-medium text-ink-2 transition-colors hover:bg-surface hover:text-ink"
        >
          <User className="h-3.5 w-3.5" /> Masuk
        </Link>
      )}

      <Link
        href="/admin"
        className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-3 transition-colors hover:bg-surface hover:text-ink-2"
        title="Host dashboard"
      >
        <LayoutDashboard className="h-4 w-4" />
      </Link>
    </header>
  );
}
