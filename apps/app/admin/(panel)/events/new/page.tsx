import { EventForm } from "@/components/admin/event-form";
import { PageHeader } from "@/components/admin/ui";

export const dynamic = "force-dynamic";

export default function AdminEventNewPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader
        title="Buat Event"
        subtitle="Wizard singkat: detail event + konfigurasi sofa. Slot kursi dibuat otomatis."
      />
      <EventForm />
    </div>
  );
}
