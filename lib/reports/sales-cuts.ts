import type { SalesBreakdownDimension, SalesBreakdownRow } from "../api/statistics-analytics.ts";

// Cuts the BE refuses together (400): hour and payment method read the payments, which have no product
// and no billing group; a kit line belongs to several groups.
const CONFLICTS: ReadonlyArray<readonly [SalesBreakdownDimension, SalesBreakdownDimension]> = [
  ["product", "hour"],
  ["product", "paymentMethod"],
  ["billingGroup", "product"],
  ["billingGroup", "hour"],
  ["billingGroup", "paymentMethod"],
];

/** Can `next` not be added to the cuts already chosen? */
export function cutConflicts(chosen: readonly SalesBreakdownDimension[], next: SalesBreakdownDimension): boolean {
  return CONFLICTS.some(([a, b]) => (next === a && chosen.includes(b)) || (next === b && chosen.includes(a)));
}

export type SellerRow = { userId: string | null; name: string | null; total: number };

/** Sales by user = the shared sales breakdown cut by seller: net of refunds, in the order the BE sends. */
export function sellerRows(breakdown: { rows: SalesBreakdownRow[] }): SellerRow[] {
  return breakdown.rows.map((r) => ({
    userId: r.group.seller ?? null,
    name: r.labels.seller ?? null,
    total: r.net,
  }));
}
