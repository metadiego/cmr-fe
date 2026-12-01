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
