// Server-only auth/account queries: customer bookings + superadmin lists.
import { prisma } from "@/lib/prisma";
import { safeQuery, type QueryResult } from "@/lib/admin";

export type AccountBooking = {
  id: string;
  bookingCode: string;
  eventTitle: string;
  eventDate: string;
  quantity: number;
  fullName: string;
  phoneNumber: string;
  totalAmount: number;
  paidAmount: number;
  bookingStatus: string;
  expiresAt: string | null;
  createdAt: string;
};

/** Bookings belonging to the given user (customer account page). */
export function getCustomerBookings(userId: string): Promise<QueryResult<AccountBooking[]>> {
  return safeQuery(async () => {
    const rows = await prisma.booking.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      include: { event: { select: { title: true, eventDate: true } }, user: { select: { fullName: true, phoneNumber: true } } },
    });
    return rows.map((b) => ({
      id: b.id,
      bookingCode: b.bookingCode,
      eventTitle: b.event.title,
      eventDate: b.event.eventDate.toISOString(),
      quantity: b.quantity,
      fullName: b.user.fullName,
      phoneNumber: b.user.phoneNumber,
      totalAmount: b.totalAmount,
      paidAmount: b.paidAmount,
      bookingStatus: b.bookingStatus,
      expiresAt: b.expiredAt?.toISOString() ?? null,
      createdAt: b.createdAt.toISOString(),
    }));
  });
}

export type CustomerRow = {
  id: string;
  fullName: string;
  phoneNumber: string;
  email: string | null;
  hasAccount: boolean;
  createdAt: string;
  bookingCount: number;
  totalSpent: number;
};

/** All guest (customer) users — visible to superadmin. */
export function getCustomers(): Promise<QueryResult<CustomerRow[]>> {
  return safeQuery(async () => {
    const users = await prisma.user.findMany({
      where: { role: "guest" },
      orderBy: { createdAt: "desc" },
      include: { bookings: { select: { paidAmount: true } } },
    });
    return users.map((u) => ({
      id: u.id,
      fullName: u.fullName,
      phoneNumber: u.phoneNumber,
      email: u.email,
      hasAccount: !!u.passwordHash,
      createdAt: u.createdAt.toISOString(),
      bookingCount: u.bookings.length,
      totalSpent: u.bookings.reduce((acc, b) => acc + b.paidAmount, 0),
    }));
  });
}

export type AdminRow = {
  id: string;
  fullName: string;
  phoneNumber: string;
  email: string | null;
  role: string;
  createdAt: string;
};

/** All admin + superadmin users — visible to superadmin. */
export function getAdmins(): Promise<QueryResult<AdminRow[]>> {
  return safeQuery(async () => {
    const users = await prisma.user.findMany({
      where: { role: { in: ["admin", "superadmin"] } },
      orderBy: [{ role: "asc" }, { createdAt: "asc" }],
    });
    return users.map((u) => ({
      id: u.id,
      fullName: u.fullName,
      phoneNumber: u.phoneNumber,
      email: u.email,
      role: u.role,
      createdAt: u.createdAt.toISOString(),
    }));
  });
}
