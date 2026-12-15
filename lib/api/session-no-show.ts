import { apiFetch } from "./client";
import type { Sesion } from "./frontdesk";

// Mark a therapy session as no-show (cmr-be PR #793, `SessionBookingController`): open only on a
// booked/confirmed session of today or a past day, permission `frontdesk.update`; the row's
// `allowedActions` carries `no_show` when it applies. Answers the bare session. Its own file because
// lib/api/frontdesk.ts sits at the 600-line limit.
export function noShowSession(sessionId: string, centerId?: string): Promise<Sesion> {
  return apiFetch<Sesion>(`/frontdesk/sessions/${sessionId}/no-show`, { method: "POST", body: JSON.stringify({}) }, centerId);
}
