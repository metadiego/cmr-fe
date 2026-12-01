// The Citas screen's patient dialog without React (owner, 01-dic-2026): the notes of the row's
// appointment or session (one free-text field per row, appended line by line by
// POST appointments|frontdesk/sessions/:id/notes), the notes on the patient's other appointments, and
// their upcoming / recent visits. The backend has no patient-level notes: notes live on each visit.

/** The backend's limit for one appended note (cmr-be AddNoteDto: trimmed, 1-500 characters). */
export const NOTE_MAX = 500

/** One of the patient's visits, either kind, as the dialog shows it. */
export interface PanelVisit {
  id: string
  kind: "medical" | "service"
  /** YYYY-MM-DD */
  date: string
  /** HH:mm, or null (therapy history has no time). */
  time: string | null
  /** The appointment type or the therapy's service; null when unknown. */
  label: string | null
  /** The stage shown (care stage once arrived, else booking stage); null = not reconciled. */
  stage: string | null
  notes: string | null
  clinicName?: string | null
}

/** A notes field as its lines (one per appended note), blank lines dropped. */
export function noteLines(text: string | null | undefined): string[] {
  return (text ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
}

/** Why a typed note cannot be added yet: nothing typed (missing) or over the limit (reason). */
export function noteCheck(text: string): { empty: boolean; tooLong: boolean } {
  const t = text.trim()
  return { empty: t.length === 0, tooLong: t.length > NOTE_MAX }
}

const at = (v: PanelVisit) => `${v.date} ${v.time ?? "99:99"}`

/**
 * Upcoming (today onwards, soonest first) and recent (before today, newest first) visits, `limit` each.
 * `today` is the center's day (YYYY-MM-DD).
 */
export function splitVisits(
  visits: readonly PanelVisit[],
  today: string,
  limit = 5
): { upcoming: PanelVisit[]; recent: PanelVisit[] } {
  const upcoming = visits
    .filter((v) => v.date >= today)
    .sort((a, b) => at(a).localeCompare(at(b)))
    .slice(0, limit)
  const recent = visits
    .filter((v) => v.date < today)
    .sort((a, b) => at(b).localeCompare(at(a)))
    .slice(0, limit)
  return { upcoming, recent }
}

/** The patient's other visits that carry notes, newest first, each with its lines. */
export function otherVisitNotes(
  visits: readonly PanelVisit[],
  currentId: string
): { visit: PanelVisit; lines: string[] }[] {
  return visits
    .filter((v) => v.id !== currentId)
    .map((visit) => ({ visit, lines: noteLines(visit.notes) }))
    .filter((x) => x.lines.length > 0)
    .sort((a, b) => at(b.visit).localeCompare(at(a.visit)))
}

/** The stage a visit shows: its care stage once arrived, else its booking stage. */
export function visitStage(row: {
  bookingStatus?: string | null
  careStatus?: string | null
}): string | null {
  return row.careStatus ?? row.bookingStatus ?? null
}

/** The window of visits the dialog reads: one year back and six months ahead of the center's day. */
export function visitWindow(today: string): { from: string; to: string } {
  const shift = (years: number, months: number) => {
    const [y, m, d] = today.split("-").map(Number)
    const at = new Date(Date.UTC(y + years, m - 1 + months, d))
    return at.toISOString().slice(0, 10)
  }
  return { from: shift(-1, 0), to: shift(0, 6) }
}

/** A medical appointment as the dialog reads it (GET appointments, v2 keys). */
export interface VisitAppointment {
  id: string
  date: string
  time: string | null
  appointmentTypeId: string | null
  bookingStatus?: string | null
  careStatus?: string | null
  notes?: string | null
  clinicName?: string | null
}

/** A therapy session as the dialog reads it (GET frontdesk/sessions?patientId=, v2 keys). */
export interface VisitSession {
  id: string
  date: string
  time: string | null
  serviceId: string
  bookingStatus?: string | null
  careStatus?: string | null
  notes?: string | null
  clinicName?: string | null
}

/**
 * Both kinds of visit, each with its own notes (review of cmr-fe #179: a session's notes were dropped).
 * `typeNames`: appointment type id → name. `sessionLabels`: session id → its service's name (from the
 * patient's therapy history, which names the service; the session list does not).
 */
export function mergeVisits(p: {
  appointments: readonly VisitAppointment[]
  sessions: readonly VisitSession[]
  typeNames: ReadonlyMap<string, string>
  sessionLabels: ReadonlyMap<string, string | null>
}): PanelVisit[] {
  return [
    ...p.appointments.map(
      (a): PanelVisit => ({
        id: a.id,
        kind: "medical",
        date: a.date,
        time: a.time,
        label:
          (a.appointmentTypeId && p.typeNames.get(a.appointmentTypeId)) || null,
        stage: visitStage(a),
        notes: a.notes ?? null,
        clinicName: a.clinicName ?? null,
      })
    ),
    ...p.sessions.map(
      (s): PanelVisit => ({
        id: s.id,
        kind: "service",
        date: s.date,
        time: s.time,
        label: p.sessionLabels.get(s.id) ?? null,
        stage: visitStage(s),
        notes: s.notes ?? null,
        clinicName: s.clinicName ?? null,
      })
    ),
  ]
}
