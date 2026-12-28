import { apiFetch, apiFetchPaged } from "./client";
import {
  reportsQuery,
  type NewReport,
  type ReportFilters,
  type ReportSeverity,
  type ReportStatus,
  type ReportType,
} from "@/lib/issue-reports/report-form";

// Reports about CMR itself. Contract: cmr-be docs/specs/issue-reports.md. Anyone signed in sends one;
// everything else needs full access and covers every center, so it omits X-Tenant-ID (tenant = null).
const ALL_CENTERS_TENANT = null;

export interface IssueReport {
  id: string;
  number: number;
  type: ReportType;
  severity: ReportSeverity | null;
  urgent: boolean;
  description: string;
  pageUrl: string | null;
  status: ReportStatus;
  centerId: string | null;
  centerName: string | null;
  reportedById: string | null;
  reportedByName: string | null;
  assignedToId: string | null;
  assignedToName: string | null;
  commentCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface IssueReportComment {
  id: string;
  body: string;
  authorId: string | null;
  authorName: string | null;
  createdAt: string;
}

export type IssueReportDetail = IssueReport & { comments: IssueReportComment[] };

export interface IssueReportChanges {
  status?: ReportStatus;
  assignedToId?: string | null;
  type?: ReportType;
  severity?: ReportSeverity;
  urgent?: boolean;
}

/** Sent with the active center: it is recorded on the report. */
export function sendIssueReport(report: NewReport): Promise<{ id: string; number: number }> {
  return apiFetch(`/issue-reports`, { method: "POST", body: JSON.stringify(report) });
}

export function listIssueReports(filters: ReportFilters) {
  return apiFetchPaged<IssueReport>(`/issue-reports?${reportsQuery(filters)}`, {}, ALL_CENTERS_TENANT);
}

export function getIssueReport(id: string): Promise<IssueReportDetail> {
  return apiFetch(`/issue-reports/${id}`, {}, ALL_CENTERS_TENANT);
}

export function getIssueReportAssignees(): Promise<{ id: string; name: string }[]> {
  return apiFetch(`/issue-reports/assignees`, {}, ALL_CENTERS_TENANT);
}

export function updateIssueReport(id: string, changes: IssueReportChanges): Promise<IssueReport> {
  return apiFetch(`/issue-reports/${id}`, { method: "PATCH", body: JSON.stringify(changes) }, ALL_CENTERS_TENANT);
}

export function commentIssueReport(id: string, body: string): Promise<IssueReportComment> {
  return apiFetch(`/issue-reports/${id}/comments`, { method: "POST", body: JSON.stringify({ body }) }, ALL_CENTERS_TENANT);
}
