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

export const ACCEPT_PERMISSION = "invoice.transfer.accept"
export const RECEIVE_PERMISSION = "inventory.receive"

/** The permission that answers a row: stock is received with inventory.receive (cmr-be #815), patient
 *  moves and treatments with invoice.transfer.accept. */
export const permissionFor = (kind: string): string =>
  kind === "inventory" ? RECEIVE_PERMISSION : ACCEPT_PERMISSION

/** A row can be answered only by someone holding its kind's permission in its DESTINATION center.
 *  `centersByPermission[p]` null/absent = not known yet (nothing is offered until it is). */
export function canAnswer(
  row: Pick<IncomingTransfer, "destination" | "kind">,
  centersByPermission: Readonly<
    Record<string, readonly string[] | null | undefined>
  >
): boolean {
  const centers = centersByPermission[permissionFor(row.kind)]
  return !!centers && centers.includes(row.destination.clinicId)
}

/** A row's line: sessions for patients and treatments, a quantity for stock. */
export const itemAmount = (it: {
  sessions?: number
  quantity?: number
}): { unit: "sessions" | "quantity"; n: number } =>
  it.quantity != null && it.sessions == null
    ? { unit: "quantity", n: Number(it.quantity) || 0 }
    : { unit: "sessions", n: Number(it.sessions) || 0 }

/** A hop's status; rows written before #813 carry none and were applied. */
export const hopStatus = (h: {
  status?: CenterMoveStatus | null
}): CenterMoveStatus => h.status ?? "aplicada"

/** What a reason-required close (reject / cancel) is still missing: the reason, trimmed. */
export const closeReasonMissing = (reason: string): boolean =>
  reason.trim().length === 0
