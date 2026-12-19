// «Fijar total» of a refund (cmr-be #938, devolucion-desde-el-total-handoff-fe.md). Pure, tested.

/** The typed total as a number: > 0 and at most two decimals; a comma is read as the decimal point.
 *  Anything else is null (not a total yet). */
export function parseRefundTotal(raw: string): number | null {
  const s = raw.trim().replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const n = Number(s);
  return n > 0 ? n : null;
}

/** The BE refuses a reason longer than this. */
export const REFUND_TOTAL_REASON_MAX = 500;

/** Simulation (and the PUT) need both a valid total and a reason; null until then. */
export function refundTotalBody(total: string, reason: string): { total: number; changeReason: string } | null {
  const n = parseRefundTotal(total);
  const r = reason.trim();
  if (n == null || !r || r.length > REFUND_TOTAL_REASON_MAX) return null;
  return { total: n, changeReason: r };
}

type Balance = { invoiceItemId: string; invoiceItemComponentId: string | null; description: string };

/** A line's description from the detail's balances (a kit component matched by its own id). */
export function refundLineDescription(
  balances: readonly Balance[],
  line: { invoiceItemId: string; invoiceItemComponentId: string | null },
): string | null {
  const hit = balances.find(
    (b) => b.invoiceItemId === line.invoiceItemId && (b.invoiceItemComponentId ?? null) === (line.invoiceItemComponentId ?? null),
  );
  return hit?.description ?? null;
}
