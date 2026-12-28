import { missingFields } from "../forms/missing.ts";

// The «report a problem» form (components/issue-reports/report-issue-dialog.tsx) and the filters of its
// admin list. Contract: cmr-be docs/specs/issue-reports.md.
export const REPORT_TYPES = ["issue", "feature", "other"] as const;
export const REPORT_SEVERITIES = ["blocking", "slows", "minor"] as const;
export const REPORT_STATUSES = ["new", "in_progress", "done", "wont_do"] as const;
export type ReportType = (typeof REPORT_TYPES)[number];
export type ReportSeverity = (typeof REPORT_SEVERITIES)[number];
export type ReportStatus = (typeof REPORT_STATUSES)[number];

/** Same limits as the backend. */
export const REPORT_TEXT_MAX = 5000;
export const REPORT_URL_MAX = 2000;

export interface ReportForm {
  type: ReportType;
  severity: ReportSeverity | "";
  urgent: boolean;
  description: string;
  pageUrl: string;
}

export interface NewReport {
  type: ReportType;
  severity?: ReportSeverity;
  urgent: boolean;
  description: string;
  pageUrl?: string;
}

export const emptyReport = (pageUrl: string): ReportForm => ({
  type: "issue",
  severity: "",
  urgent: false,
  description: "",
  pageUrl,
});

export function reportMissing(
  f: ReportForm,
  labels: { severity: string; description: string; pageUrl: string },
): string[] {
  const issue = f.type === "issue";
  return missingFields([
    [labels.severity, !issue || f.severity !== ""],
    [labels.description, f.description.trim() !== ""],
    [labels.pageUrl, !issue || f.pageUrl.trim() !== ""],
  ]);
}

/** An http(s) address, the only kind the backend takes and the only kind shown as a link. */
export function isWebAddress(value: string): boolean {
  try {
    const { protocol } = new URL(value.trim());
    return (protocol === "http:" || protocol === "https:") && value.trim().length <= REPORT_URL_MAX;
  } catch {
    return false;
  }
}

/** Filled in but wrong (empty is «missing», not this). */
export const pageUrlInvalid = (f: ReportForm): boolean => f.pageUrl.trim() !== "" && !isWebAddress(f.pageUrl);

/** What is sent: how bad it is only travels with an issue, the page only when there is one. */
export function toPayload(f: ReportForm): NewReport {
  const pageUrl = f.pageUrl.trim();
  return {
    type: f.type,
    ...(f.type === "issue" && f.severity ? { severity: f.severity } : {}),
    urgent: f.urgent,
    description: f.description.trim(),
    ...(pageUrl ? { pageUrl } : {}),
  };
}

export interface ReportFilters {
  status: ReportStatus | "open" | "";
  type: ReportType | "";
  /** A staff id, «none» (nobody) or "" (anyone). */
  assignedTo: string;
  page: number;
}

export const REPORTS_PAGE_SIZE = 25;

export function reportsQuery(f: ReportFilters): string {
  const q = new URLSearchParams({ page: String(f.page), limit: String(REPORTS_PAGE_SIZE) });
  if (f.status) q.set("status", f.status);
  if (f.type) q.set("type", f.type);
  if (f.assignedTo) q.set("assignedTo", f.assignedTo);
  return q.toString();
}
