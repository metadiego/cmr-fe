// The patient-desk finder also finds BOOKED-but-unconfirmed appointments AND therapy sessions and
// offers «Confirmar y presente» (owner 1-dec-2026, handoff
// docs/specs/buscador-del-mostrador-confirma-y-presenta.md; services added the same day). Source:
// GET /appointments/day (both kinds, each row with its `allowedActions`). Pure, tested.

import { coincide } from "./search.ts"
import type { CheckInResult } from "../api/visits.ts"
import type { EhrReadinessField } from "../api/ehr-integration.ts"
import type { DayListRow } from "../appointments-day/day-list.ts"

export type UnconfirmedRow = Pick<
  DayListRow,
  | "id"
  | "kind"
  | "patient"
  | "time"
  | "typeLabel"
  | "serviceName"
  | "isNewPatientType"
  | "bookingStatus"
  | "centerId"
  | "allowedActions"
> & {
  /** The day the row belongs to (YYYY-MM-DD): /appointments/day takes one date, so the caller stamps it. */
  day: string
}

/** One patient with everything of theirs still unconfirmed THAT day: one arrival per patient, not per row. */
export type UnconfirmedPatient<R extends UnconfirmedRow = UnconfirmedRow> = {
  patientId: string
  day: string
  name: string | null
  record: string | null
  centerId: string
  time: string | null
  rows: R[]
  hasMedical: boolean
  /** Every row can be confirmed / checked in, by the BE's own `allowedActions`. */
  canConfirm: boolean
  canCheckIn: boolean
}

/** Patients whose unconfirmed rows the typed text matches (name or record), per day, earliest first. Nothing
 *  while the box is empty: the group only shows up when someone is looking for a patient. */
export function matchUnconfirmed<R extends UnconfirmedRow>(
  rows: readonly R[],
  query: string
): UnconfirmedPatient<R>[] {
  if (!query.trim()) return []
  const byPatient = new Map<string, R[]>()
  for (const r of rows) {
    if (r.bookingStatus !== "booked") continue
    if (!coincide([r.patient.name, r.patient.recordNumber], query)) continue
    const key = `${r.day}|${r.patient.id}`
    byPatient.set(key, [...(byPatient.get(key) ?? []), r])
  }
  const t = (r: { time: string | null }) => r.time ?? "99:99"
  return [...byPatient.values()]
    .map((list) => {
      const sorted = [...list].sort((a, b) => t(a).localeCompare(t(b)))
      const first = sorted[0]
      return {
        patientId: first.patient.id,
        day: first.day,
        name: first.patient.name,
        record: first.patient.recordNumber ?? null,
        centerId: first.centerId,
        time: first.time,
        rows: sorted,
        hasMedical: sorted.some((r) => r.kind === "medical"),
        canConfirm: sorted.every((r) => r.allowedActions.includes("confirm")),
        canCheckIn: sorted.every((r) => r.allowedActions.includes("check_in")),
      }
    })
    .sort((a, b) => a.day.localeCompare(b.day) || t(a).localeCompare(t(b)))
}

/** The look-ahead the center configured, clamped to what the BE allows (0..30, whole days). */
export const clampLookahead = (n: number | null | undefined): number =>
  Number.isFinite(n) ? Math.min(30, Math.max(0, Math.trunc(n as number))) : 0

/** The days AFTER today the finder also searches: today+1 … today+N (YYYY-MM-DD, calendar days in UTC). */
export function lookaheadDays(
  today: string,
  n: number | null | undefined
): string[] {
  const base = Date.parse(`${today}T12:00:00Z`)
  if (Number.isNaN(base)) return []
  return Array.from({ length: clampLookahead(n) }, (_, i) =>
    new Date(base + (i + 1) * 86_400_000).toISOString().slice(0, 10)
  )
}

/** Present is only offered for today; a future day (the look-ahead window) can only be confirmed. */
export const canPresentNow = (day: string, today: string): boolean =>
  day === today

export type PresentOutcome =
  | { kind: "arrived" }
  | { kind: "needsData"; fields: EhrReadinessField[] }
  | {
      kind: "failed"
      reasons: { labelKey?: string; message?: string; code: string }[]
    }

/** What the check-in of these rows came back with: `failed[]` arrives with HTTP 200, never thrown. */
export function presentOutcome(
  res: Pick<CheckInResult, "failed">,
  ids: readonly string[]
): PresentOutcome {
  const mine = res.failed.filter((f) => ids.includes(f.id))
  const data = mine.find((f) => f.code === "PACIENTE_DATOS_REQUERIDOS")
  if (data) return { kind: "needsData", fields: data.missingFields ?? [] }
  if (mine.length) return { kind: "failed", reasons: mine }
  return { kind: "arrived" }
}
