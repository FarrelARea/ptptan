"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Send,
  Ban,
  Lock,
  Trash2,
  Loader2,
  type LucideIcon,
} from "lucide-react";
import { updateEventAction, deleteEventAction } from "@/lib/admin-actions";
import type { EventSummary } from "@/lib/types";

type StatusAction = { key: string; label: string; icon: LucideIcon; className: string };

function availableStatusActions(status: EventSummary["status"]): StatusAction[] {
  switch (status) {
    case "draft":
      return [
        {
          key: "published",
          label: "Publish",
          icon: Send,
          className: "bg-accent text-canvas hover:bg-accent/90",
        },
        {
          key: "cancelled",
          label: "Cancel",
          icon: Ban,
          className: "text-danger hover:bg-danger/10 border border-danger/30",
        },
      ];
    case "published":
    case "active":
      return [
        {
          key: "closed",
          label: "Tutup",
          icon: Lock,
          className: "text-warn hover:bg-warn/10 border border-warn/30",
        },
        {
          key: "cancelled",
          label: "Cancel",
          icon: Ban,
          className: "text-danger hover:bg-danger/10 border border-danger/30",
        },
      ];
    case "closed":
      return [
        {
          key: "active",
          label: "Reopen",
          icon: Send,
          className: "bg-accent text-canvas hover:bg-accent/90",
        },
        {
          key: "cancelled",
          label: "Cancel",
          icon: Ban,
          className: "text-danger hover:bg-danger/10 border border-danger/30",
        },
      ];
    default:
      return [];
  }
}

export function EventStatusActions({ event }: { event: EventSummary }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const setStatus = (status: EventSummary["status"]) => {
    if (status === "cancelled" && !window.confirm(`Yakin cancel event "${event.title}"?`)) return;
    startTransition(async () => {
      const res = await updateEventAction(event.id, { status });
      if (res.ok) router.refresh();
      else window.alert(`Gagal: ${res.error}`);
    });
  };

  const remove = () => {
    if (!window.confirm(`Hapus event "${event.title}" beserta semua sofas & slotnya?`)) return;
    startTransition(async () => {
      const res = await deleteEventAction(event.id);
      if (res.ok) router.push("/admin/events");
      else window.alert(`Gagal: ${res.error}`);
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {availableStatusActions(event.status).map((a) => (
        <button
          key={a.key}
          type="button"
          disabled={pending}
          onClick={() => setStatus(a.key as EventSummary["status"])}
          className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition-colors disabled:opacity-40 ${a.className}`}
        >
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <a.icon className="h-4 w-4" />}
          {a.label}
        </button>
      ))}
      <button
        type="button"
        disabled={pending}
        onClick={remove}
        className="inline-flex items-center gap-2 rounded-xl border border-danger/30 px-3 py-2 text-sm font-medium text-danger transition-colors hover:bg-danger/10 disabled:opacity-40"
      >
        <Trash2 className="h-4 w-4" />
        Hapus
      </button>
    </div>
  );
}
