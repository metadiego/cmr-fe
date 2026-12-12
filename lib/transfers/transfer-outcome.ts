// What a center move or package transfer turned into (cmr-be #882, handoff
// docs/specs/transferencias-sin-aceptacion-por-centro-handoff-fe.md). The destination center decides
// whether a transfer waits for acceptance: «aplicada» = done now, «pendiente» = waiting in the other
// center's inbox. When the destination does not ask for acceptance but applying it failed, the answer
// is «pendiente» plus a TRANSFER_AUTO_ACCEPT_FAILED warning — a notice, not an error.

export const AUTO_ACCEPT_FAILED = "TRANSFER_AUTO_ACCEPT_FAILED"

export type TransferOutcome = "applied" | "pending" | "autoAcceptFailed"

type Warning = { code?: string | null }

/** One transfer (or a batch: any pending one makes the batch pending). */
export function transferOutcome(
  statuses: (string | null | undefined)[],
  warnings: Warning[] | null | undefined,
): TransferOutcome {
  if (warnings?.some((w) => w?.code === AUTO_ACCEPT_FAILED)) return "autoAcceptFailed"
  return statuses.some((s) => s === "pendiente") ? "pending" : "applied"
}
