import { apiFetch } from "./client"

// Move a patient to another center from their record (owner 2-dec-2026, handoff
// docs/specs/pasar-paciente-a-otro-centro.md). `simulate` writes nothing; the real call creates or reuses
// the patient's chart in the destination and moves their pending packages there.
// Field names follow the handoff until the v2 response is checked in prod (a translator sits in between).

export type CenterTransferConflictCode =
  | "PATIENT_RECORD_HELD_IN_CENTER"
  | "PATIENT_DUPLICATE_CHARTS_IN_CENTER"

export type CenterTransferChartRef = {
  id: string
  name?: string | null
  medicalRecordNumber?: string | null
}

// Copied from the real v2 response (cmr-be #806, prod 2-dec-2026): the record is `medicalRecordNumber`.
export type CenterTransferSimulation = {
  patient: {
    id: string
    name: string | null
    medicalRecordNumber: string | null
    clinicId: string
  }
  destination: { clinicId: string; name: string }
  chart: {
    action: "create" | "use"
    id: string | null
    medicalRecordNumber: string | null
  }
  /** `pending` is what the package holds, `sessions` what moves (cmr-be #809); `product` may be null. */
  packages: {
    id: string
    product: string | null
    pending: number
    sessions?: number
  }[]
  sessions: number
  futureBookings: number
  /** `count` arrives with a follow-up BE PR; `charts` may then be empty (destination not readable). */
  conflict: {
    code: CenterTransferConflictCode
    count?: number
    charts?: CenterTransferChartRef[]
  } | null
}

/** Confirm answers the record as `record` or `medicalRecordNumber` (handoff): read either. */
export type CenterTransferResult = {
  chart: {
    id: string
    record?: string | null
    medicalRecordNumber?: string | null
    created: boolean
  }
}

type HopSide = {
  clinicId: string
  center: string | null
  patientId: string
  medicalRecordNumber?: string | null
}
export type CenterTransferHop = {
  id: string
  at: string
  from: HopSide
  to: HopSide
  chartCreated: boolean
  sessions: number
  reason: string | null
  actor: { staffId: string | null; name: string | null } | null
}

/** No `items` = TOTAL move; `items` = only those packages, with those sessions (never an empty list). */
export type CenterTransferBody = {
  centerId: string
  items?: { packageId: string; sessions: number }[]
}

export function simulateCenterTransfer(
  patientId: string,
  body: CenterTransferBody,
  tenant?: string
): Promise<CenterTransferSimulation> {
  return apiFetch<CenterTransferSimulation>(
    `/patients/${patientId}/transfer-to-center/simulate`,
    { method: "POST", body: JSON.stringify(body) },
    tenant
  )
}

export function transferToCenter(
  patientId: string,
  body: CenterTransferBody & { reason?: string },
  tenant?: string
): Promise<CenterTransferResult> {
  return apiFetch<CenterTransferResult>(
    `/patients/${patientId}/transfer-to-center`,
    { method: "POST", body: JSON.stringify(body) },
    tenant
  )
}

export async function listCenterTransfers(
  patientId: string,
  tenant?: string
): Promise<CenterTransferHop[]> {
  const res: unknown = await apiFetch(
    `/patients/${patientId}/center-transfers`,
    undefined,
    tenant
  )
  return Array.isArray(res) ? (res as CenterTransferHop[]) : []
}
