import { apiFetch } from "./client";

// Notes on one visit (cmr-be: POST appointments/:id/notes, POST frontdesk/sessions/:id/notes). The
// backend appends the text (trimmed, 1-500 characters) on its own line after the existing notes and
// answers { id, notes }. Checked in the visit's own center: appointments.update for a medical
// appointment, frontdesk.update for a therapy session. There are no patient-level notes.

export interface VisitNotes {
  id: string;
  notes: string | null;
}

/** Appends a note to a medical appointment; `centerId` is the appointment's center. */
export function addAppointmentNote(id: string, text: string, centerId: string): Promise<VisitNotes> {
  return apiFetch<VisitNotes>(
    `/appointments/${encodeURIComponent(id)}/notes`,
    { method: "POST", body: JSON.stringify({ text }) },
    centerId,
  );
}

/** Appends a note to a therapy session; `centerId` is the session's center. */
export function addSessionNote(id: string, text: string, centerId: string): Promise<VisitNotes> {
  return apiFetch<VisitNotes>(
    `/frontdesk/sessions/${encodeURIComponent(id)}/notes`,
    { method: "POST", body: JSON.stringify({ text }) },
    centerId,
  );
}

/** A visit's current notes, read in its own center (GET appointments/:id or frontdesk/sessions/:id). */
export async function getVisitNotes(
  kind: "medical" | "service",
  id: string,
  centerId: string,
): Promise<string | null> {
  const path =
    kind === "medical"
      ? `/appointments/${encodeURIComponent(id)}`
      : `/frontdesk/sessions/${encodeURIComponent(id)}`;
  const row = await apiFetch<{ notes?: string | null }>(path, {}, centerId);
  return row?.notes ?? null;
}
