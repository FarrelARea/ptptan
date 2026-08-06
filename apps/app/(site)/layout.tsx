import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SiteTopbar } from "@/components/site/topbar";
import { ToastProvider } from "@/components/site/site-toast";

export const metadata: Metadata = {
  title: "PTPT·PARTY",
  description:
    "Party crowdfunding · sofa slot management · split-pay bookings",
};

export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <SiteTopbar />
      <main className="flex-1 pb-24 sm:pb-8">{children}</main>
    </ToastProvider>
  );
}
