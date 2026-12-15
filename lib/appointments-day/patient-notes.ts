// Patient notes in the Citas patient dialog (owner, 01-dic-2026), without React: a note belongs to the
// PATIENT, with its author and time, optionally about one appointment or one therapy session of theirs
// (cmr-be #792, GET/POST /patients/:id/notes). Handoff: docs/specs/patient-notes-handoff-fe.md.

/** The backend's limit for one patient note (trimmed, 1–1000 characters). */
export const PATIENT_NOTE_MAX = 1000

/** One note as GET /patients/:id/notes answers it (newest first). */
export interface PatientNote {
  id: string
  patientId: string
  text: string
  appointmentId: string | null
  sessionId: string | null
  clinicId: string | null
  clinicName: string | null
  authorStaffId: string | null
  /** «name last name»; null = written by an integration (SMS, an API key) or a job. */
  authorName: string | null
  channel: "app" | "api" | "mcp" | "system" | "import"
  /** ISO instant: shown in clinic time. */
  createdAt: string
}

/** Body of POST /patients/:id/notes. */
export interface PatientNoteInput {
  text: string
  appointmentId?: string
  sessionId?: string
}

/** Why a typed note cannot be added yet: nothing typed (empty) or over the limit (tooLong). */
export function patientNoteCheck(text: string): {
  empty: boolean
  tooLong: boolean
} {
  const t = text.trim()
  return { empty: t.length === 0, tooLong: t.length > PATIENT_NOTE_MAX }
}

/**
 * The body for the row's patient: «about this visit» links the row's appointment (medical) or session
 * (therapy); off = a general note about the patient.
 */
export function notePayload(
  row: { kind: "medical" | "service"; id: string },
  aboutThisVisit: boolean,
  text: string
): PatientNoteInput {
  const body: PatientNoteInput = { text: text.trim() }
  if (!aboutThisVisit) return body
  if (row.kind === "medical") body.appointmentId = row.id
  else body.sessionId = row.id
  return body
}

/** What a note is about, for its muted line: this row's visit, another visit (its day if known), none. */
export type NoteContext =
  | { kind: "this" }
  | { kind: "visit"; date: string | null }
  | null

export function noteContext(
  note: Pick<PatientNote, "appointmentId" | "sessionId">,
  row: { kind: "medical" | "service"; id: string },
  visitDays: ReadonlyMap<string, string>
): NoteContext {
  const linked = note.appointmentId ?? note.sessionId
  if (!linked) return null
  if (linked === row.id) return { kind: "this" }
  return { kind: "visit", date: visitDays.get(linked) ?? null }
}
