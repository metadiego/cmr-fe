import { apiFetch, apiFetchEnvelope } from "./client";
import type { ApiWarning } from "./types";

// Correct a booked visit that has not been attended yet — areas, quantity, dose, whatever the service's
// board offers — without deleting it and booking it again (cmr-be #838, handoff
// corregir-cita-agendada). Each value is written through the SAME board cell the frontdesk board itself
// uses (editarCelda), so it keeps its validation, history and change log — this is a different door onto
// the same write, not a parallel one.

export type EditBookingFieldType = "numero" | "select";

export interface EditBookingOption {
  value: string;
  label: string;
}

export interface EditBookingField {
  column: string;
  target?: string | null;
  type: EditBookingFieldType;
  labelKey?: string | null;
  label: string;
  value: number | string | null;
  options?: EditBookingOption[];
}

export type EditBookingBlockedReason = "attended" | "closed";

export interface EditBookingInfo {
  sessionId: string;
  serviceId: string;
  editable: boolean;
  reason?: EditBookingBlockedReason | null;
  fields: EditBookingField[];
}

export function getEditBookingFields(sessionId: string, centerId?: string | null): Promise<EditBookingInfo> {
  return apiFetch<EditBookingInfo>(
    `/frontdesk/sessions/${encodeURIComponent(sessionId)}/booking`,
    undefined,
    centerId,
  );
}

// Only the columns that changed go in `values` (lib/frontdesk/edit-booking-changes.ts picks them).
// `warnings`: slot warnings of the session's day (room full, ends past closing…) — never blocking, the
// correction is already saved by the time they arrive.
export async function saveEditBooking(
  sessionId: string,
  values: Record<string, number | string | null>,
  centerId?: string | null,
): Promise<ApiWarning[]> {
  const envelope = await apiFetchEnvelope<unknown>(
    `/frontdesk/sessions/${encodeURIComponent(sessionId)}/booking`,
    { method: "PATCH", body: JSON.stringify({ values }) },
    centerId,
  );
  return envelope.meta.warnings ?? [];
}
