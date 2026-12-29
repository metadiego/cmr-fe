import { apiFetch } from "./client"
import {
  acceptCenterTransfer,
  closeCenterTransfer,
  type SamePersonDecision,
} from "./patient-center-transfer"
import { rechazarTransferencia } from "./transferencias"
import type { ApiWarning } from "./types"

// «Transferencias por aceptar» (cmr-be #813, handoff docs/specs/transferencias-entre-centros-con-aceptacion.md):
// every cross-center patient move or package transfer waits here until someone holding
// invoice.transfer.accept in the DESTINATION center answers it. The row shape comes from the BE code (the
// inbox was empty when the handoff was written): `record` may arrive as `medicalRecordNumber` in v2, so
// both are read (lib/transfers/incoming.ts).

export type IncomingTransferKind = "patient_move" | "treatment" | "inventory"

export type IncomingTransfer = {
  kind: IncomingTransferKind | string
  /** The moveId for a patient_move; the transfer id for a treatment. */
  id: string
  requestedAt: string
  /** cmr-be #818: stock rows may be `en_observacion` (resolve, not accept/reject); the rest `pendiente`. */
  status?: string
  source: { clinicId: string; center: string | null }
  destination: { clinicId: string; center: string | null }
  patient: {
    id: string
    name: string | null
    record?: string | null
    medicalRecordNumber?: string | null
  } | null
  /** `sessions` for patient moves and treatments; `quantity` for stock (cmr-be #815, captured live 2-dec). */
  items: { product: string | null; sessions?: number; quantity?: number }[]
  sessions: number
  reason: string | null
  requestedBy: { staffId: string | null; name: string | null } | null
}

/** The inbox for the given centers (those where the person may accept); none = the BE's own scope. */
export async function listIncomingTransfers(
  centerIds: readonly string[],
  tenant?: string
): Promise<IncomingTransfer[]> {
  const qs = centerIds.length
    ? `?centerIds=${centerIds.map(encodeURIComponent).join(",")}`
    : ""
  const res: unknown = await apiFetch(
    `/transfers/incoming${qs}`,
    undefined,
    tenant
  )
  return Array.isArray(res) ? (res as IncomingTransfer[]) : []
}

/** The outbox for the given centers: what they sent and still waits on the other center's answer
 *  (cmr-be #820). Read-only — same row shape as `incoming`, filtered by the ORIGIN instead. */
export async function listOutgoingTransfers(
  centerIds: readonly string[],
  tenant?: string
): Promise<IncomingTransfer[]> {
  const qs = centerIds.length
    ? `?centerIds=${centerIds.map(encodeURIComponent).join(",")}`
    : ""
  const res: unknown = await apiFetch(
    `/transfers/outgoing${qs}`,
    undefined,
    tenant
  )
  return Array.isArray(res) ? (res as IncomingTransfer[]) : []
}

/** POST /transfers/:id/accept|reject|cancel — a loose package transfer (not part of a patient move). */
export function respondTreatmentTransfer(
  id: string,
  action: "accept" | "reject" | "cancel",
  reason?: string,
  tenant?: string
): Promise<unknown> {
  return apiFetch(
    `/transfers/${encodeURIComponent(id)}/${action}`,
    {
      method: "POST",
      ...(action === "accept" ? {} : { body: JSON.stringify({ reason }) }),
    },
    tenant
  )
}

/** Answer an inbox row through the endpoint its kind belongs to, in the DESTINATION center. A stock
 *  transfer is RECEIVED on its own screen (per-line quantities); here it can only be rejected.
 *  Resolves to the notices of an accepted patient move (the owner was not copied); [] for the rest. */
export async function respondIncoming(
  row: Pick<IncomingTransfer, "kind" | "id" | "destination">,
  action: "accept" | "reject",
  reason?: string,
  decision?: SamePersonDecision
): Promise<ApiWarning[]> {
  const tenant = row.destination.clinicId
  if (row.kind === "inventory") {
    if (action === "accept")
      throw new Error("A stock transfer is received on its own screen")
    await rechazarTransferencia(row.id, { reason: reason ?? "" }, tenant)
  } else if (row.kind === "patient_move") {
    if (action === "accept")
      return (await acceptCenterTransfer(row.id, tenant, decision)).warnings ?? []
    await closeCenterTransfer(row.id, "reject", reason ?? "", tenant)
  } else await respondTreatmentTransfer(row.id, action, reason, tenant)
  return []
}
