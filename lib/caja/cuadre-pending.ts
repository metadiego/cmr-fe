import type { CajaPendingItem } from "../api/caja.ts";
import { money } from "./totales.ts";

/** Stable sort grouping consecutive items by cashier (handoff cuadre-pendientes-explicitos §1), BE
 *  order kept within each cashier's own items. */
export function groupPendingByStaff(pending: readonly CajaPendingItem[]): CajaPendingItem[] {
  const order: string[] = [];
  const byStaff = new Map<string, CajaPendingItem[]>();
  for (const item of pending) {
    if (!byStaff.has(item.staffId)) {
      order.push(item.staffId);
      byStaff.set(item.staffId, []);
    }
    byStaff.get(item.staffId)!.push(item);
  }
  return order.flatMap((id) => byStaff.get(id)!);
}

/** The {@link https://formatjs.io/docs/core-concepts/icu-syntax|ICU} values for one pending item's
 *  `labelKey` message: every dollar amount formatted as money, plus `total` (fund+expected) and the
 *  `sign`/`absDifference` pair the "does not balance" message selects Faltan/Sobran on. */
export function pendingItemValues(item: CajaPendingItem, divisionLabel: string): Record<string, string> {
  const { params } = item;
  const out: Record<string, string> = { name: item.name, division: divisionLabel };
  if (typeof params.expected === "number") out.expected = money(params.expected);
  if (typeof params.counted === "number") out.counted = money(params.counted);
  if (typeof params.fund === "number") out.fund = money(params.fund);
  if (typeof params.fund === "number" && typeof params.expected === "number") out.total = money(params.fund + params.expected);
  if (typeof params.difference === "number") {
    out.sign = params.difference < 0 ? "falta" : "sobra";
    out.absDifference = money(Math.abs(params.difference));
  }
  return out;
}
