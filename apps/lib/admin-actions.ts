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
