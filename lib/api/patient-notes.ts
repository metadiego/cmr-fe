import { apiFetch } from "./client";
import type { PatientNote, PatientNoteInput } from "@/lib/appointments-day/patient-notes";

// Patient notes (cmr-be #792, docs/specs/patient-notes.md in cmr-be). Read with patients.read in the
// centers the person reads patients in; written with patients.notes.write in the center the note lands in
// (the linked visit's; for a general note, the X-Tenant-ID sent here).

/** The patient's notes, newest first (at most 200); optionally only those about one visit. */
export function listPatientNotes(
  patientId: string,
  filter: { appointmentId?: string; sessionId?: string } = {},
): Promise<PatientNote[]> {
  const qs = new URLSearchParams();
  if (filter.appointmentId) qs.set("appointmentId", filter.appointmentId);
  if (filter.sessionId) qs.set("sessionId", filter.sessionId);
  const q = qs.toString();
  return apiFetch<PatientNote[]>(`/patients/${encodeURIComponent(patientId)}/notes${q ? `?${q}` : ""}`);
}

/** Adds a note; `centerId` = the Citas row's center (where a general note lands). Answers the note. */
export function addPatientNote(
  patientId: string,
  body: PatientNoteInput,
  centerId: string,
): Promise<PatientNote> {
  return apiFetch<PatientNote>(
    `/patients/${encodeURIComponent(patientId)}/notes`,
    { method: "POST", body: JSON.stringify(body) },
    centerId,
  );
}
