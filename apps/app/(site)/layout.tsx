import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SiteTopbar } from "@/components/site/topbar";
import { ToastProvider } from "@/components/site/site-toast";
import { getCurrentUser } from "@/lib/auth/dal";

export const metadata: Metadata = {
  title: "PTPT·PARTY",
  description:
    "Party crowdfunding · sofa slot management · split-pay bookings",
};

export default async function SiteLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  return (
    <ToastProvider>
      <SiteTopbar user={user ? { name: user.fullName } : null} />
      <main className="flex-1 pb-24 sm:pb-8">{children}</main>
    </ToastProvider>
  );
}
