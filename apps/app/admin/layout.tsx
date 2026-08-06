import type { ReactNode } from "react";
import type { Metadata } from "next";
import { AdminSidebar } from "@/components/admin/sidebar";

export const metadata: Metadata = {
  title: "Admin · PTPT·PARTY",
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <AdminSidebar />
      <main className="min-h-screen pb-28 lg:pb-12 lg:pl-60">
        <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:py-8">{children}</div>
      </main>
    </>
  );
}
