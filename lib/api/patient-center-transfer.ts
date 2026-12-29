import { apiFetch, apiFetchEnvelope } from "./client"
import type { ApiWarning } from "./types"

// Move a patient to another center from their record (owner 2-dec-2026, handoff
// docs/specs/pasar-paciente-a-otro-centro.md). `simulate` writes nothing; the real call creates or reuses
// the patient's chart in the destination and moves their pending packages there.
// Field names follow the handoff until the v2 response is checked in prod (a translator sits in between).

export type CenterTransferConflictCode =
  | "PATIENT_RECORD_HELD_IN_CENTER"
  | "PATIENT_DUPLICATE_CHARTS_IN_CENTER"
  | "PATIENT_POSSIBLE_SAME_PERSON_IN_CENTER"

export type CenterTransferChartRef = {
  id: string
  name?: string | null
  medicalRecordNumber?: string | null
  record?: string | null
  /** Since cmr-be docs/specs/traslado-posible-misma-persona.md; an older BE leaves it out. */
  dateOfBirth?: string | null
}

/** The user's answer about the destination charts that may be this person. Sent only after the BE asked. */
export type SamePersonDecision = {
  samePersonId?: string
  otherPersonIds?: string[]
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
    /** cmr-be #947: the record the patient has in the source; `recordHeld` when someone else holds it
     *  in the destination (the chart is then created with the destination's next free record). */
    originalRecord?: string | null
    record?: string | null
    recordHeld?: { count: number; charts?: CenterTransferChartRef[] } | null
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

/** Confirm answers the record as `record` or `medicalRecordNumber` (handoff): read either. Since cmr-be
 *  #813 a cross-center move is born `pendiente` (moveId; chart.id null until accepted when it is created
 *  then) and only takes effect when the destination accepts it. Shape from the BE code, not captured live. */
export type CenterTransferResult = {
  status?: CenterMoveStatus
  /** meta.advertencias of the answer (TRANSFER_AUTO_ACCEPT_FAILED, PATIENT_MOVE_OWNER_NOT_SET). */
  warnings?: ApiWarning[]
  moveId?: string
  chart: {
    id: string | null
    record?: string | null
    medicalRecordNumber?: string | null
    created: boolean
  }
}

export type CenterMoveStatus =
  | "pendiente"
  | "aplicada"
  | "rechazada"
  | "cancelada"

type HopSide = {
  clinicId: string
  center: string | null
  /** null on a pending hop whose destination chart is created when it is accepted. */
  patientId: string | null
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
  /** cmr-be #813 (captured live 2-dec-2026). Older rows may lack it: read as applied. */
  status?: CenterMoveStatus
  resolvedAt?: string | null
  resolvedBy?: { staffId: string | null; name: string | null } | null
  resolutionReason?: string | null
}

/** No `items` = TOTAL move; `items` = only those packages, with those sessions (never an empty list). */
export type CenterTransferBody = {
  centerId: string
  items?: { packageId: string; sessions: number }[]
} & SamePersonDecision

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

export async function transferToCenter(
  patientId: string,
  body: CenterTransferBody & { reason?: string },
  tenant?: string
): Promise<CenterTransferResult> {
  const env = await apiFetchEnvelope<CenterTransferResult>(
    `/patients/${patientId}/transfer-to-center`,
    { method: "POST", body: JSON.stringify(body) },
    tenant
  )
  return { ...env.data, warnings: env.meta?.advertencias ?? [] }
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

/** The destination accepts a pending move (invoice.transfer.accept in the DESTINATION center). */
export async function acceptCenterTransfer(
  moveId: string,
  tenant?: string,
  decision?: SamePersonDecision
): Promise<CenterTransferResult> {
  const env = await apiFetchEnvelope<CenterTransferResult>(
    `/patients/center-transfers/${encodeURIComponent(moveId)}/accept`,
    {
      method: "POST",
      ...(decision ? { body: JSON.stringify(decision) } : {}),
    },
    tenant
  )
  return { ...env.data, warnings: env.meta?.advertencias ?? [] }
}

/** The destination rejects (`reject`) or the source cancels (`cancel`) a pending move; the reason is required. */
export function closeCenterTransfer(
  moveId: string,
  action: "reject" | "cancel",
  reason: string,
  tenant?: string
): Promise<{ status: CenterMoveStatus; moveId: string }> {
  return apiFetch(
    `/patients/center-transfers/${encodeURIComponent(moveId)}/${action}`,
    { method: "POST", body: JSON.stringify({ reason }) },
    tenant
  )
}
