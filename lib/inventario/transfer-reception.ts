// Receiving a stock transfer between centers, line by line (owner 2-dec-2026: «pueden aceptarse total, parcial y
// bajo observación… incluso puedo rechazar algún producto y dejar rastro de todo»; cmr-be #818, handoff
// docs/specs/transferencias-entre-centros-con-aceptacion.md «Pantalla de recepción»). Pure, tested.
//
// Per line: received + rejected ≤ sent; what is left is MISSING. A rejection needs its reason; any missing
// quantity needs the observation note, and the transfer then stays `en_observacion` until it is resolved:
// what arrived late moves then, what was lost is written off in the origin (reason), the rest is released.

const n = (v: unknown) => {
  const x = Number(v ?? 0)
  return Number.isFinite(x) ? x : 0
}
/** A typed amount: blank is 0, anything unreadable is NaN (an error, never silently 0). */
const typed = (s: string) => (s.trim() === "" ? 0 : Number(s.replace(",", ".")))

export type ReceiveLine = { received: string; rejected: string; reason: string }
export type LineProblem = "required" | "negative" | "exceeds" | "notNumber"

/** The form a line starts with: everything received, nothing rejected. */
export const fullyReceived = (sent: unknown): ReceiveLine => ({
  received: String(n(sent)),
  rejected: "",
  reason: "",
})

/** Sent − received − rejected, never below 0 (an over-count is an error, shown on its own). */
export function lineMissing(sent: unknown, line: ReceiveLine): number {
  const r = typed(line.received)
  const j = typed(line.rejected)
  if (!Number.isFinite(r) || !Number.isFinite(j)) return 0
  return Math.max(0, Math.round((n(sent) - r - j) * 1000) / 1000)
}

export function lineProblem(
  sent: unknown,
  line: ReceiveLine
): LineProblem | null {
  if (line.received.trim() === "") return "required"
  const r = typed(line.received)
  const j = typed(line.rejected)
  if (!Number.isFinite(r) || !Number.isFinite(j)) return "notNumber"
  if (r < 0 || j < 0) return "negative"
  if (r + j > n(sent) + 1e-9) return "exceeds"
  return null
}

export type ReceptionItem = { id: string; quantity: unknown }

export type ReceptionCheck = {
  problems: Record<string, LineProblem>
  /** Lines with something rejected and no reason, in on-screen order. */
  reasonMissing: string[]
  /** Total missing across lines: > 0 asks for the observation note. */
  shortfall: number
  noteMissing: boolean
  outcome: "recibida" | "recibida_parcial" | "rechazada" | "en_observacion"
}

export function checkReception(
  items: readonly ReceptionItem[],
  lines: Readonly<Record<string, ReceiveLine>>,
  note: string
): ReceptionCheck {
  const problems: Record<string, LineProblem> = {}
  const reasonMissing: string[] = []
  let shortfall = 0
  let received = 0
  let rejected = 0
  for (const it of items) {
    const line = lines[it.id] ?? fullyReceived(it.quantity)
    const p = lineProblem(it.quantity, line)
    if (p) {
      problems[it.id] = p
      continue
    }
    const j = typed(line.rejected)
    if (j > 0 && !line.reason.trim()) reasonMissing.push(it.id)
    shortfall += lineMissing(it.quantity, line)
    received += typed(line.received)
    rejected += j
  }
  const outcome =
    shortfall > 0
      ? "en_observacion"
      : received === 0
        ? "rechazada"
        : rejected > 0
          ? "recibida_parcial"
          : "recibida"
  return {
    problems,
    reasonMissing,
    shortfall,
    noteMissing: shortfall > 0 && !note.trim(),
    outcome,
  }
}

/** POST /inventory/transfers/:id/receive. Every line is sent (an unsent line would count as all missing);
 *  `politicaRemanente` is never sent (the old contract). */
export function receivePayload(
  items: readonly ReceptionItem[],
  lines: Readonly<Record<string, ReceiveLine>>,
  note: string
): {
  items: {
    itemId: string
    receivedQuantity: number
    rejectedQuantity?: number
    reason?: string
  }[]
  observationNote?: string
} {
  let short = false
  const out = items.map((it) => {
    const line = lines[it.id] ?? fullyReceived(it.quantity)
    const rejected = typed(line.rejected)
    if (lineMissing(it.quantity, line) > 0) short = true
    return {
      itemId: it.id,
      receivedQuantity: typed(line.received),
      ...(rejected > 0
        ? { rejectedQuantity: rejected, reason: line.reason.trim() }
        : {}),
    }
  })
  return {
    items: out,
    ...(short && note.trim() ? { observationNote: note.trim() } : {}),
  }
}

// ── Resolving the observation ────────────────────────────────────────────────────────────────

export type ResolveLine = { late: string; lost: string; reason: string }
export const emptyResolve = (): ResolveLine => ({
  late: "",
  lost: "",
  reason: "",
})

/** What is released (back to free stock in the origin): missing − late − lost, never below 0. */
export function released(missing: unknown, line: ResolveLine): number {
  const l = typed(line.late)
  const x = typed(line.lost)
  if (!Number.isFinite(l) || !Number.isFinite(x)) return 0
  return Math.max(0, Math.round((n(missing) - l - x) * 1000) / 1000)
}

export function resolveProblem(
  missing: unknown,
  line: ResolveLine
): LineProblem | null {
  const l = typed(line.late)
  const x = typed(line.lost)
  if (!Number.isFinite(l) || !Number.isFinite(x)) return "notNumber"
  if (l < 0 || x < 0) return "negative"
  if (l + x > n(missing) + 1e-9) return "exceeds"
  return null
}

export type ResolveItem = { id: string; missingQuantity?: unknown }

export function checkResolve(
  items: readonly ResolveItem[],
  lines: Readonly<Record<string, ResolveLine>>,
  note: string
): {
  problems: Record<string, LineProblem>
  reasonMissing: string[]
  noteMissing: boolean
} {
  const problems: Record<string, LineProblem> = {}
  const reasonMissing: string[] = []
  for (const it of items) {
    const line = lines[it.id] ?? emptyResolve()
    const p = resolveProblem(it.missingQuantity, line)
    if (p) problems[it.id] = p
    else if (typed(line.lost) > 0 && !line.reason.trim())
      reasonMissing.push(it.id)
  }
  return { problems, reasonMissing, noteMissing: !note.trim() }
}

/** Only lines with a missing quantity can be resolved; lines with nothing typed are left out (released whole). */
export const resolvableItems = <T extends ResolveItem>(
  items: readonly T[]
): T[] => items.filter((it) => n(it.missingQuantity) > 0)

/** POST /inventory/transfers/:id/resolve. */
export function resolvePayload(
  items: readonly ResolveItem[],
  lines: Readonly<Record<string, ResolveLine>>,
  note: string
): {
  items: {
    itemId: string
    lateReceivedQuantity: number
    lostQuantity: number
    reason?: string
  }[]
  resolutionNote: string
} {
  const out = resolvableItems(items)
    .map((it) => ({ it, line: lines[it.id] ?? emptyResolve() }))
    .filter(({ line }) => typed(line.late) > 0 || typed(line.lost) > 0)
    .map(({ it, line }) => ({
      itemId: it.id,
      lateReceivedQuantity: typed(line.late),
      lostQuantity: typed(line.lost),
      ...(typed(line.lost) > 0 ? { reason: line.reason.trim() } : {}),
    }))
  return { items: out, resolutionNote: note.trim() }
}
