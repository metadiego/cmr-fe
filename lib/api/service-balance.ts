// «Saldo de servicios» (cmr-be #860, docs/specs/service-balance-report-handoff.md): sessions bought,
// applied, pending, refunded and transferred per service, clinic and patient. Field names copied from the
// live /api/v2 response, not from the DTO.
import { apiFetch, apiFetchPaged, oneCenterPath, tenantOf } from "./client";
import type { CenterChoice } from "../clinic-read-scope";
import type { Paginated } from "./types";

/** The numbers every row carries. Always: purchased + received = applied + refunded + transferred + pending + replaced. */
export type ServiceBalanceCounts = {
  purchased: number;
  received: number;
  applied: number;
  refunded: number;
  transferred: number;
  replaced: number;
  pending: number;
};

export type ServiceBalanceRow = ServiceBalanceCounts & {
  productId: string;
  sku: string | null;
  productName: string | null;
  clinicId: string;
  clinicName: string | null;
  patientCount: number;
  purchaseCount: number;
};

export type ServiceBalanceSummary = {
  rows: ServiceBalanceRow[];
  totals: ServiceBalanceCounts & { patientCount: number; purchaseCount: number };
};

export type ServiceBalancePatient = ServiceBalanceCounts & {
  clinicId: string;
  clinicName: string | null;
  patientId: string;
  patientName: string | null;
  recordNumber: string | null;
  productId: string;
  sku: string | null;
  productName: string | null;
  invoiceNumber: string | null;
  purchaseDate: string | null;
  lastAppliedDate: string | null;
  legacy: boolean;
  packageIds: string[];
};

export type ServiceBalanceFilters = {
  productIds?: readonly string[];
  from?: string;
  to?: string;
  onlyPending?: boolean;
};

function query(f: ServiceBalanceFilters, extra: Record<string, string> = {}): string {
  const sp = new URLSearchParams(extra);
  if (f.productIds?.length) sp.set("productIds", f.productIds.join(","));
  if (f.from) sp.set("from", f.from);
  if (f.to) sp.set("to", f.to);
  if (f.onlyPending) sp.set("onlyPending", "true");
  return sp.toString();
}

export async function getServiceBalance(f: ServiceBalanceFilters, choice?: CenterChoice): Promise<ServiceBalanceSummary> {
  const path = await oneCenterPath(`/billing/reports/service-balance?${query(f)}`, choice);
  return apiFetch<ServiceBalanceSummary>(path, {}, tenantOf(choice));
}

export async function getServiceBalancePatients(
  f: ServiceBalanceFilters & { clinicIds?: readonly string[] },
  page: number,
  limit: number,
  choice?: CenterChoice,
): Promise<Paginated<ServiceBalancePatient>> {
  // A summary row narrows the detail to its own clinic: that clinic replaces the top bar's choice.
  const scope = f.clinicIds?.length ? f.clinicIds : choice;
  const path = await oneCenterPath(`/billing/reports/service-balance/patients?${query(f, { page: String(page), limit: String(limit) })}`, scope);
  return apiFetchPaged<ServiceBalancePatient>(path, {}, tenantOf(scope));
}

/** Every page of the detail (limit 500, the BE's maximum), for the CSV. */
export async function getAllServiceBalancePatients(
  f: ServiceBalanceFilters & { clinicIds?: readonly string[] },
  choice?: CenterChoice,
): Promise<ServiceBalancePatient[]> {
  const out: ServiceBalancePatient[] = [];
  for (let page = 1; ; page++) {
    const r = await getServiceBalancePatients(f, page, 500, choice);
    out.push(...r.items);
    if (r.items.length === 0 || out.length >= r.pagination.total) return out;
  }
}
