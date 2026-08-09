// Client-only e-ticket PDF generator (jsPDF). Shared by the checkout success
// screen and the logged-in customer booking history.
import { jsPDF } from "jspdf";
import { formatIDR } from "@/lib/format";

export type ETicketData = {
  bookingCode: string;
  quantity: number;
  eventTitle: string;
  fullName: string;
  paidAmount: number;
  phoneNumber: string;
};

export function downloadETicketPdf(ticket: ETicketData) {
  const doc = new jsPDF({ unit: "mm", format: "a5" });
  const w = doc.internal.pageSize.getWidth();

  // Header band
  doc.setFillColor(10, 14, 22);
  doc.rect(0, 0, w, 40, "F");
  doc.setTextColor(163, 230, 53);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("PTPT PARTY", 14, 18);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(11);
  doc.text("E-TICKET", 14, 27);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(148, 163, 184);
  doc.text("Full Payment · Lunas", 14, 33);

  // Booking code + QR block
  doc.setTextColor(10, 14, 22);
  doc.setFontSize(9);
  doc.text("KODE BOOKING", 14, 56);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(34, 211, 238);
  doc.text(ticket.bookingCode, 14, 63);

  // QR placeholder
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.6);
  doc.rect(w - 40, 44, 26, 26);

  let y = 82;
  const row = (label: string, value: string) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text(label, 14, y);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(value, 60, y);
    y += 9;
  };

  row("Event", ticket.eventTitle);
  row("Nama", ticket.fullName);
  row("Peserta", `${ticket.quantity} orang`);
  row("Pembayaran", "FULL PAYMENT");
  row("Dibayar", formatIDR(ticket.paidAmount));
  row("WhatsApp", ticket.phoneNumber);

  // Footer
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.line(14, y + 2, w - 14, y + 2);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text("Tunjukkan QR e-pass di pintu masuk. E-ticket ini valid & terverifikasi.", 14, y + 10);

  doc.save(`ptpt-eticket-${ticket.bookingCode}.pdf`);
}
