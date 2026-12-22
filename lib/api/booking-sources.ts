// Booking sources (call analytics step 1, cmr-be #945). The request body comes from the generated
// schema; the responses are typed by hand because the BE publishes them as an untyped object
// (`Record<string, never>` in lib/api/schema.d.ts), shapes from docs/specs/call-analytics-handoff-fe.md.

import { apiFetch } from "./client";
import type { components } from "./schema";
import type { BookingSourceBody, MyCallsToday } from "@/lib/comunicaciones/booking-source";

// Compile-time check that the hand type matches the published request body.
type _BodyMatches = BookingSourceBody extends components["schemas"]["BookingSourceDto"] ? true : never;
const _bodyMatches: _BodyMatches = true;
void _bodyMatches;

/** Whether to ask (`ask`) and the caller's own answered calls of today; the patient's numbers first. */
export function getMyCallsToday(patientId: string): Promise<MyCallsToday> {
  return apiFetch<MyCallsToday>(`/callcenter/my-calls/today?patientId=${encodeURIComponent(patientId)}`);
}

/**
 * Saves which call an appointment came from. `centerId` = the appointment's center: the write key is
 * checked there, not in the screen's active center.
 */
export function putBookingSource(appointmentId: string, body: BookingSourceBody, centerId?: string): Promise<unknown> {
  return apiFetch<unknown>(
    `/callcenter/booking-sources/${encodeURIComponent(appointmentId)}`,
    { method: "PUT", body: JSON.stringify(body) },
    centerId,
  );
}
