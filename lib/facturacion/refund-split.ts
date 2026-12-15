// Splitting a NEW refund's money between payment methods (Sheila, Bayamón, 1-dec-2026; cmr-be #789;
// spec docs/specs/devolucion-repartida-entre-formas-de-pago.md). Pure, tested.
//
// One line follows the refund's net automatically and goes as the old single `refundMethodId`, exactly
// what the screen sent before. Two or more go as `reimbursements[]`. The BE never refuses a split that
// does not add up: it puts everything on the first method and answers `reimbursementMismatch`, so the
// screen warns before sending and opens the refund editor after.

export type SplitLine = { paymentMethodId: string; amount: string }

const cents = (v: unknown) => Math.round(Number(v || 0) * 100)

/** What the editor shows: a lone line always carries the whole net; split lines carry what was typed. */
export function displayedLines(
  lines: readonly SplitLine[],
  net: number
): SplitLine[] {
  if (lines.length !== 1) return [...lines]
  return [{ ...lines[0], amount: (Math.max(0, net) || 0).toFixed(2) }]
}

/** Typed minus net, in dollars (0 when it adds up to the cent). Only meaningful with 2+ lines. */
export function splitGap(lines: readonly SplitLine[], net: number): number {
  if (lines.length < 2) return 0
  const typed = lines.reduce((s, l) => s + cents(l.amount), 0)
  return (typed - cents(net)) / 100
}

/** The refund payload's money fields. Lines without a method are dropped; none → nothing (as before). */
export function reimbursementPayload(
  lines: readonly SplitLine[]
):
  | { refundMethodId: string }
  | { reimbursements: { paymentMethodId: string; amount: number }[] }
  | Record<string, never> {
  const picked = lines.filter((l) => l.paymentMethodId)
  if (picked.length === 0) return {}
  if (lines.length === 1) return { refundMethodId: picked[0].paymentMethodId }
  return {
    reimbursements: picked.map((l) => ({
      paymentMethodId: l.paymentMethodId,
      amount: cents(l.amount) / 100,
    })),
  }
}

/** Payment methods ordered with the ones that PAID this invoice first (active payments, first use order). */
export function paidMethodsFirst<M extends { id: string }>(
  methods: readonly M[],
  payments: readonly { paymentMethodId?: string | null; type?: string | null }[]
): M[] {
  const order: string[] = []
  for (const p of payments) {
    if (p.type && p.type !== "pago") continue
    if (p.paymentMethodId && !order.includes(p.paymentMethodId))
      order.push(p.paymentMethodId)
  }
  const rank = (m: M) => {
    const i = order.indexOf(m.id)
    return i === -1 ? order.length : i
  }
  return [...methods]
    .map((m, i) => ({ m, i }))
    .sort((a, b) => rank(a.m) - rank(b.m) || a.i - b.i)
    .map((x) => x.m)
}

/** The refund the BE created, when its answer says the split did not add up (open its editor). */
export function mismatchOf(
  out: unknown
): { refundId: string | null; expected: number; received: number } | null {
  const o = (out ?? {}) as {
    id?: unknown
    reimbursementMismatch?: { expected?: unknown; received?: unknown } | null
  }
  const m = o.reimbursementMismatch
  if (!m) return null
  return {
    refundId: typeof o.id === "string" ? o.id : null,
    expected: Number(m.expected ?? 0),
    received: Number(m.received ?? 0),
  }
}

/** «Como se pagó» (owner, 1-dec-2026): the net split in proportion to the invoice's payments per method
 *  (only `pago`; the detail lists active ones only), to the cent, the last line absorbing the remainder so
 *  the sum is exact. One method → one line (the whole net); no payments → one empty line. */
export function splitAsPaid(
  payments: readonly {
    paymentMethodId?: string | null
    type?: string | null
    amount?: unknown
  }[],
  net: number
): SplitLine[] {
  const byMethod = new Map<string, number>()
  for (const p of payments) {
    if ((p.type && p.type !== "pago") || !p.paymentMethodId) continue
    const c = cents(p.amount)
    if (c > 0)
      byMethod.set(
        p.paymentMethodId,
        (byMethod.get(p.paymentMethodId) ?? 0) + c
      )
  }
  const paid = [...byMethod.entries()]
  if (paid.length === 0) return [{ paymentMethodId: "", amount: "" }]
  if (paid.length === 1) return [{ paymentMethodId: paid[0][0], amount: "" }]
  const total = paid.reduce((s, [, c]) => s + c, 0)
  const target = Math.max(0, cents(net))
  let used = 0
  return paid.map(([id, c], i) => {
    const share =
      i === paid.length - 1 ? target - used : Math.round((target * c) / total)
    used += share
    return { paymentMethodId: id, amount: (share / 100).toFixed(2) }
  })
}

/** «Todo a una forma»: back to one line (the whole net) on the method already chosen first, if any. */
export const allToOne = (lines: readonly SplitLine[]): SplitLine[] => [
  {
    paymentMethodId:
      lines.find((l) => l.paymentMethodId)?.paymentMethodId ?? "",
    amount: "",
  },
]
