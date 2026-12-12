// What a center move or package transfer turned into (cmr-be #882, handoff
// docs/specs/transferencias-sin-aceptacion-por-centro-handoff-fe.md). The destination center decides
// whether a transfer waits for acceptance: «aplicada» = done now, «pendiente» = waiting in the other
// center's inbox. When the destination does not ask for acceptance but applying it failed, the answer
// is «pendiente» plus a TRANSFER_AUTO_ACCEPT_FAILED warning — a notice, not an error.

export const AUTO_ACCEPT_FAILED = "TRANSFER_AUTO_ACCEPT_FAILED"

export type TransferOutcome = "applied" | "pending" | "autoAcceptFailed"

type Warning = { code?: string | null; reason?: unknown }

/** One transfer (or a batch: any pending one makes the batch pending). */
export function transferOutcome(
  statuses: (string | null | undefined)[],
  warnings: Warning[] | null | undefined,
): TransferOutcome {
  if (warnings?.some((w) => w?.code === AUTO_ACCEPT_FAILED)) return "autoAcceptFailed"
  return statuses.some((s) => s === "pendiente") ? "pending" : "applied"
}

/** The cause the BE gives with TRANSFER_AUTO_ACCEPT_FAILED (`reason`), shown under the notice; null if none. */
export function autoAcceptFailedReason(warnings: Warning[] | null | undefined): string | null {
  const w = warnings?.find((x) => x?.code === AUTO_ACCEPT_FAILED)
  return typeof w?.reason === "string" && w.reason.trim() ? w.reason.trim() : null
}
