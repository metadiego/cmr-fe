// Pure helpers for transfers between centers that wait for the destination to accept them (cmr-be #813,
// handoff docs/specs/transferencias-entre-centros-con-aceptacion.md). Tested.

import type { IncomingTransfer } from "../api/incoming-transfers.ts"
import type { CenterMoveStatus } from "../api/patient-center-transfer.ts"

/** The patient's record under either name (`record` in the BE code, `medicalRecordNumber` after v2). */
export function recordOf(
  row: Pick<IncomingTransfer, "patient">
): string | null {
  return row.patient?.medicalRecordNumber ?? row.patient?.record ?? null
}

/** Oldest request first (the handoff's order), stable for equal or unreadable dates. */
export function oldestFirst<T extends { requestedAt: string }>(
  rows: readonly T[]
): T[] {
  const at = (r: T) => {
    const n = Date.parse(r.requestedAt)
    return Number.isFinite(n) ? n : Number.POSITIVE_INFINITY
  }
  return rows
    .map((r, i) => ({ r, i }))
    .sort((a, b) => at(a.r) - at(b.r) || a.i - b.i)
    .map((x) => x.r)
}

/** A row can be answered only by someone holding invoice.transfer.accept in its DESTINATION center.
 *  `acceptCenters` null = not known yet (nothing is offered until it is). */
export function canAnswer(
  row: Pick<IncomingTransfer, "destination">,
  acceptCenters: readonly string[] | null
): boolean {
  return !!acceptCenters && acceptCenters.includes(row.destination.clinicId)
}

/** A hop's status; rows written before #813 carry none and were applied. */
export const hopStatus = (h: {
  status?: CenterMoveStatus | null
}): CenterMoveStatus => h.status ?? "aplicada"

/** What a reason-required close (reject / cancel) is still missing: the reason, trimmed. */
export const closeReasonMissing = (reason: string): boolean =>
  reason.trim().length === 0
