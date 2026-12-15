// «Saldo de servicios»: which count columns a result shows, and the CSV in the same columns and words as
// the screen. Pure: the screen passes its translator; tested in service-balance.test.ts.
import type { ServiceBalanceCounts, ServiceBalancePatient, ServiceBalanceSummary } from "../api/service-balance.ts";

type T = (key: string) => string;
type Row = (string | number)[];

export type CountKey = keyof ServiceBalanceCounts;

/** Summary columns, in screen order. Recibido and Reemplazado hide when 0 across the whole result. */
export const SUMMARY_COUNTS: readonly CountKey[] = ["purchased", "received", "applied", "pending", "refunded", "transferred", "replaced"];
/** Detail columns, in screen order (the handoff's: no Recibido / Reemplazado here unless they carry something). */
export const DETAIL_COUNTS: readonly CountKey[] = ["purchased", "received", "applied", "pending", "refunded", "transferred", "replaced"];
const OPTIONAL: readonly CountKey[] = ["received", "replaced"];

export function visibleCounts(cols: readonly CountKey[], totals: ServiceBalanceCounts | null | undefined): CountKey[] {
  return cols.filter((k) => !OPTIONAL.includes(k) || Number(totals?.[k] ?? 0) !== 0);
}

/** The per-row identity the BE guarantees; a row that breaks it is worth flagging, never "fixing". */
export function balances(r: ServiceBalanceCounts): boolean {
  return r.purchased + r.received === r.applied + r.refunded + r.transferred + r.pending + r.replaced;
}

export function serviceBalanceCsv(
  summary: ServiceBalanceSummary | null,
  patients: readonly ServiceBalancePatient[],
  t: T,
): Row[] {
  if (!summary) return [];
  const counts = visibleCounts(SUMMARY_COUNTS, summary.totals);
  const rows: Row[] = [
    [t("col.service"), t("col.sku"), t("col.clinic"), t("col.patients"), t("col.purchases"), ...counts.map((k) => t(`col.${k}`))],
  ];
  for (const r of summary.rows) {
    rows.push([r.productName ?? "", r.sku ?? "", r.clinicName ?? "", r.patientCount, r.purchaseCount, ...counts.map((k) => r[k])]);
  }
  const tot = summary.totals;
  rows.push([t("totals"), "", "", tot.patientCount, tot.purchaseCount, ...counts.map((k) => tot[k])]);
  if (patients.length === 0) return rows;
  rows.push([]);
  const dcounts = visibleCounts(DETAIL_COUNTS, summary.totals);
  rows.push([
    t("col.clinic"), t("col.record"), t("col.patient"), t("col.service"), t("col.invoice"), t("col.purchaseDate"),
    ...dcounts.map((k) => t(`col.${k}`)), t("col.lastApplied"),
  ]);
  for (const p of patients) {
    rows.push([
      p.clinicName ?? "", p.recordNumber ?? "", p.patientName ?? "", p.productName ?? "", p.invoiceNumber ?? "", p.purchaseDate ?? "",
      ...dcounts.map((k) => p[k]), p.lastAppliedDate ?? "",
    ]);
  }
  return rows;
}
