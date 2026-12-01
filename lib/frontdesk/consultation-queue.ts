// Pure helpers for the CONSULTAS bubble of the patient-desk queue strip (cmr-be #782, handoff
// docs/specs/burbuja-de-consultas.md).

import type {
  QueueConsultation,
  QueueConsultationEntry,
} from "@/lib/api/frontdesk-queue"

/** Patients in the consultation flow right now (the BE's distinct counts); 0 hides the bubble. */
export function consultationTotal(
  c: QueueConsultation | null | undefined
): number {
  if (!c) return 0
  return c.totals.waiting + c.totals.triage + c.totals.inConsultation
}

/** «Apellidos, Nombre» from the nested ref; the flat name when the ref came back null (seen live). */
export function consultationEntryName(e: QueueConsultationEntry): string {
  return e.patient?.name ?? e.patientName ?? "—"
}

export function consultationEntryRecord(
  e: QueueConsultationEntry
): string | null {
  return e.patient?.medicalRecordNumber ?? e.medicalRecordNumber ?? null
}

/** The three buckets of the BE's `consultation` block, in screen order (in the room, triage, with the
 *  doctor). Typed as a record so a missing bucket is a compile error; key order is the display order. */
export type ConsultationStage = Exclude<keyof QueueConsultation, "totals">
const STAGE_ORDER: Record<ConsultationStage, true> = {
  waiting: true,
  triage: true,
  inConsultation: true,
}
export const CONSULTATION_STAGES = Object.keys(
  STAGE_ORDER
) as ConsultationStage[]

/** Minutes to show: time waiting for those in the room, time in the current stage for the rest. */
export function consultationEntryMinutes(
  e: QueueConsultationEntry,
  stage: ConsultationStage
): number | null {
  return stage === "waiting" ? e.waitMinutes : e.minutes
}

/** «En consulta ahora» of the doctors dropdown (owner 1-dec-2026): one row per patient with a doctor,
 *  grouped by doctor name (no doctor last), the longest in the room first within each doctor. */
export function inConsultationByDoctor(
  entries: readonly QueueConsultationEntry[]
): QueueConsultationEntry[] {
  return [...entries].sort((a, b) => {
    if (a.doctorName !== b.doctorName) {
      if (a.doctorName == null) return 1
      if (b.doctorName == null) return -1
      return a.doctorName.localeCompare(b.doctorName)
    }
    return (b.minutes ?? 0) - (a.minutes ?? 0)
  })
}
