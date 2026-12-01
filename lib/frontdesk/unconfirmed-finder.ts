// The patient-desk finder also finds BOOKED-but-unconfirmed appointments and offers «Confirmar y
// presente» (owner 1-dec-2026, handoff docs/specs/buscador-del-mostrador-confirma-y-presenta.md). Pure,
// tested. Shapes copied from the real v2 GET /appointments?bookingStatus=booked (Bayamón, 1-dec-2026).

import { coincide } from "./search.ts"
import type { CheckInResult } from "../api/visits.ts"
import type { EhrReadinessField } from "../api/ehr-integration.ts"

export type UnconfirmedAppointment = {
  id: string
  clinicId: string
  patientId: string
  date: string
  time: string | null
  doctorName: string | null
  isFirstVisit: boolean | null
  patient: {
    id: string
    name: string
    medicalRecordNumber: string | null
  } | null
}

/** The unconfirmed appointments the typed text matches (name or record), earliest first. Nothing
 *  while the box is empty: the group only shows up when someone is looking for a patient. */
export function matchUnconfirmed<R extends UnconfirmedAppointment>(
  rows: readonly R[],
  query: string
): R[] {
  if (!query.trim()) return []
  return rows
    .filter((r) =>
      coincide([r.patient?.name, r.patient?.medicalRecordNumber], query)
    )
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        (a.time ?? "").localeCompare(b.time ?? "")
    )
}

/** Present is only offered for today; a future appointment (lookahead window) can only be confirmed. */
export const canPresentNow = (
  r: Pick<UnconfirmedAppointment, "date">,
  today: string
): boolean => r.date === today

export type PresentOutcome =
  | { kind: "arrived" }
  | { kind: "needsData"; fields: EhrReadinessField[] }
  | {
      kind: "failed"
      reasons: { labelKey?: string; message?: string; code: string }[]
    }

/** What the check-in of ONE appointment came back with: `failed[]` arrives with HTTP 200, never thrown. */
export function presentOutcome(
  res: Pick<CheckInResult, "failed">,
  appointmentId: string
): PresentOutcome {
  const mine = res.failed.filter((f) => f.id === appointmentId)
  const data = mine.find((f) => f.code === "PACIENTE_DATOS_REQUERIDOS")
  if (data) return { kind: "needsData", fields: data.missingFields ?? [] }
  if (mine.length) return { kind: "failed", reasons: mine }
  return { kind: "arrived" }
}
