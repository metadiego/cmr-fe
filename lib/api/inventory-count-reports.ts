import { apiFetch, apiFetchPaged } from "./client";
import type { Paginated } from "./types";

// Nightly nurse vial-count reports, read from email (cuadres@, subject prefix `ic`/`ib`) or the
// center's WhatsApp, parsed by the BE's LLM and compared against the kardex (cmr-be #962,
// handoff-inventory-count-reports.md). The FE only shows the history and edits the per-center
// settings — ingestion itself is BE-only, nothing here submits a report.

export type CountReportSource = "email" | "whatsapp";
export type CountReportStatus = "rejected" | "ignored" | "failed" | "matched" | "differences";
export type CountReportLineStatus = "match" | "difference" | "unmapped" | "ignored" | "not_compared";

export interface CountReportLine {
  mention: string;
  sku: string | null;
  name: string | null;
  mappedBy: string | null;
  reported: {
    takenOut: number | null;
    placed: number | null;
    used: number | null;
    stored: number | null;
    totalInStock: number | null;
  };
  system: { applied: number | null; closing: number | null };
  usedDifference: number | null;
  stockDifference: number | null;
  status: CountReportLineStatus;
  note: string | null;
}

export interface CountReportInternalCheck {
  mention: string;
  kind: "units" | "open_vial_grams";
  start: number | null;
  used: number | null;
  end: number | null;
  expectedEnd: number | null;
  ok: boolean;
}

export interface CountReportSystemOnly {
  sku: string | null;
  name: string | null;
  applied: number;
}

export interface CountReportHint {
  kind: string;
  text: string;
  record: string | null;
}

export interface CountReportComparison {
  day: string;
  status: CountReportStatus;
  lines: CountReportLine[];
  internalChecks: CountReportInternalCheck[];
  systemOnly: CountReportSystemOnly[];
  hints: CountReportHint[];
}

export interface CountReportRow {
  id: string;
  clinicId: string;
  clinicName: string;
  source: CountReportSource;
  sender: string;
  subject: string | null;
  receivedAt: string;
  businessDay: string;
  status: CountReportStatus;
  statusLabelKey: string;
  rejectionReason: string | null;
  error: string | null;
  replyRecipients: string[];
  replySentAt: string | null;
  replyError: string | null;
  body: string;
  parsed: unknown;
  comparison: CountReportComparison | null;
}

export interface CountReportListParams {
  from?: string;
  to?: string;
  status?: CountReportStatus;
  source?: CountReportSource;
  centerIds?: string[];
  page?: number;
  limit?: number;
}

function reportsQuery(params: Record<string, unknown>, centerIds?: string[]): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && `${v}` !== "") sp.set(k, String(v));
  }
  for (const id of centerIds ?? []) sp.append("centerIds", id);
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

export function listCountReports(params: CountReportListParams = {}): Promise<Paginated<CountReportRow>> {
  const { centerIds, ...rest } = params;
  return apiFetchPaged<CountReportRow>(`/inventory/count-reports${reportsQuery(rest, centerIds)}`, {}, null);
}

export function getCountReport(id: string): Promise<CountReportRow> {
  return apiFetch<CountReportRow>(`/inventory/count-reports/${id}`, {}, null);
}

// ---- Per-center settings ("quién manda reportes, y a qué producto llaman qué") -----------------

export interface CountReportAlias {
  mention: string;
  productId: string | null;
  productName?: string | null;
}

export interface CountReportSettings {
  clinicId: string;
  clinicName: string;
  subjectPrefix: string;
  whatsappChatIds: string[];
  allowedSenders: string[];
  notifyManagers: boolean;
  managerRecipients: string[];
  aliases: CountReportAlias[];
}

// `aliases`, when sent, replaces the center's whole list (never merges) — the BE's own contract.
export type CountReportSettingsPatch = Partial<Omit<CountReportSettings, "clinicId" | "clinicName">>;

export interface CountReportSettingsResult {
  clinicId: string;
  previous: CountReportSettings;
  current: CountReportSettings;
}

export function getCountReportSettings(centerId?: string): Promise<CountReportSettings[]> {
  const qs = centerId ? `?centerIds=${encodeURIComponent(centerId)}` : "";
  return apiFetch<CountReportSettings[]>(`/inventory/count-reports/settings${qs}`, {}, centerId);
}

export function putCountReportSettings(
  centerId: string,
  patch: CountReportSettingsPatch,
): Promise<CountReportSettingsResult> {
  return apiFetch<CountReportSettingsResult>(
    `/inventory/count-reports/settings?centerIds=${encodeURIComponent(centerId)}`,
    { method: "PUT", body: JSON.stringify(patch) },
    centerId,
  );
}
