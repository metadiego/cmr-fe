import { apiFetch } from "./client";

// The old per-visit notes: one free text per appointment or session, no author (the SMS replies land
// there through POST appointments|frontdesk/sessions/:id/notes). Read only here: new notes are patient
// notes with an author (lib/api/patient-notes.ts, cmr-be #792).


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
