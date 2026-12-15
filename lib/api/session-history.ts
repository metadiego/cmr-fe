import { apiFetch } from "@/lib/api/client";
import type { BookingHistoryEvent } from "@/lib/agenda/booking/booking-history";

// A session's own history (who created, confirmed, moved it): GET /frontdesk/sessions/:id/history.
// Actor ids only, no names (the appointment history resolves `actorNombre`; this one does not).
// Its own file: lib/api/frontdesk.ts sits at the 600-line ceiling.
export function getSesionHistorial(sesionId: string, centroId?: string): Promise<BookingHistoryEvent[]> {
  return apiFetch<BookingHistoryEvent[]>(`/frontdesk/sessions/${sesionId}/history`, {}, centroId);
}
