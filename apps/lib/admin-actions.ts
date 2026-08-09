"use server";

import {
  createEvent,
  deleteEvent,
  overrideBooking,
  updateEvent,
  type CreateEventInput,
  type OverrideAction,
  type PatchEventInput,
} from "@/lib/admin-service";
import { withdrawBalance } from "@/lib/wallet-service";
import { getCurrentUser } from "@/lib/auth/dal";

type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

function msg(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export async function createEventAction(
  input: CreateEventInput
): Promise<ActionResult<{ id: string }>> {
  try {
    const event = await createEvent(input);
    return { ok: true, data: { id: event.id } };
  } catch (err) {
    return { ok: false, error: msg(err) };
  }
}

export async function updateEventAction(
  id: string,
  patch: PatchEventInput
): Promise<ActionResult> {
  try {
    await updateEvent(id, patch);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: msg(err) };
  }
}

export async function deleteEventAction(id: string): Promise<ActionResult> {
  try {
    await deleteEvent(id);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: msg(err) };
  }
}

export async function overrideBookingAction(
  id: string,
  action: OverrideAction
): Promise<ActionResult> {
  try {
    await overrideBooking(id, action);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: msg(err) };
  }
}

export async function withdrawAction(
  amount: number,
  note?: string
): Promise<ActionResult<{ available: number }>> {
  try {
    const user = await getCurrentUser();
    const snapshot = await withdrawBalance(amount, {
      requestedBy: user?.fullName ?? null,
      note,
    });
    return { ok: true, data: { available: snapshot.available } };
  } catch (err) {
    return { ok: false, error: msg(err) };
  }
}
