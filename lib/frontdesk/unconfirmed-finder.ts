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
>

/** One patient with everything of theirs still unconfirmed: one arrival per patient, not per row. */
export type UnconfirmedPatient<R extends UnconfirmedRow = UnconfirmedRow> = {
  patientId: string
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

/** Patients whose unconfirmed rows the typed text matches (name or record), earliest first. Nothing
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
    byPatient.set(r.patient.id, [...(byPatient.get(r.patient.id) ?? []), r])
  }
  const t = (r: { time: string | null }) => r.time ?? "99:99"
  return [...byPatient.values()]
    .map((list) => {
      const sorted = [...list].sort((a, b) => t(a).localeCompare(t(b)))
      const first = sorted[0]
      return {
        patientId: first.patient.id,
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
    .sort((a, b) => t(a).localeCompare(t(b)))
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
