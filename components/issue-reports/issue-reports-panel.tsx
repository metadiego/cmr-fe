"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";

import { getIssueReportAssignees, listIssueReports, type IssueReport } from "@/lib/api/issue-reports";
import { REPORT_STATUSES, REPORT_TYPES, REPORTS_PAGE_SIZE, type ReportFilters } from "@/lib/issue-reports/report-form";
import { useResource } from "@/hooks/use-resource";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DataTable, type Column } from "@/components/kit/data-table";
import { StatusBadge } from "@/components/kit/status-badge";

const ALL = "__all__"; // Radix Select takes no value=""

const reportHref = (id: string) => `/admin/reports/${id}`;

// The filters last used, so coming back from a report finds the list as it was left (until a reload).
let lastFilters: ReportFilters = { status: "open", type: "", assignedTo: "", page: 1 };

// Administración › Reportes: the problems and requests staff send with the bug button, from every
// center. Admin-only tab (the backend enforces it). Contract: cmr-be docs/specs/issue-reports.md.
export function IssueReportsPanel() {
  const t = useTranslations("issueReports");
  const format = useFormatter();
  const [filters, setFilters] = React.useState<ReportFilters>(lastFilters);
  const router = useRouter();
  const { state, reload } = useResource(() => listIssueReports(filters), [filters]);
  React.useEffect(() => {
    lastFilters = filters;
  }, [filters]);
  const people = useResource(() => getIssueReportAssignees());
  const assignees = people.state.kind === "ok" ? people.state.data : [];

  const rows = React.useMemo(
    () => (state.kind === "ok" ? { kind: "ok" as const, data: state.data.items } : state),
    [state],
  );
  const meta = state.kind === "ok" ? state.data.pagination : { total: 0, page: filters.page, limit: REPORTS_PAGE_SIZE };
  const pick = (key: "status" | "type" | "assignedTo") => (v: string) =>
    setFilters((f) => ({ ...f, [key]: v === ALL ? "" : v, page: 1 }));

  const columns: Column<IssueReport>[] = [
    {
      key: "number",
      header: "#",
      cell: (r) => (
        // A real link: opens from the keyboard and in a new tab.
        <Link href={reportHref(r.id)} className="font-medium tabular-nums hover:underline" onClick={(e) => e.stopPropagation()}>
          {r.number}
        </Link>
      ),
    },
    { key: "type", header: t("type"), cell: (r) => <Badge variant="outline">{t(`types.${r.type}`)}</Badge> },
    {
      key: "severity",
      header: t("severity"),
      cell: (r) => (r.severity ? t(`severities.${r.severity}`) : "—"),
    },
    {
      key: "description",
      header: t("description"),
      className: "min-w-64 max-w-md whitespace-normal",
      cell: (r) => (
        <div>
          <p className="line-clamp-2 break-words">{r.description}</p>
          {r.commentCount > 0 && (
            <p className="text-xs text-muted-foreground tabular-nums">{t("commentCount", { n: r.commentCount })}</p>
          )}
        </div>
      ),
    },
    { key: "reportedBy", header: t("reportedBy"), cell: (r) => r.reportedByName ?? "—" },
    { key: "center", header: t("center"), cell: (r) => r.centerName ?? "—" },
    {
      key: "createdAt",
      header: t("date"),
      cell: (r) => (
        <span className="whitespace-nowrap tabular-nums">{format.dateTime(new Date(r.createdAt), "dateAndTime")}</span>
      ),
    },
    { key: "status", header: t("status"), cell: (r) => <StatusBadge kind="issueReport" value={r.status} /> },
    { key: "assignedTo", header: t("assignedTo"), cell: (r) => r.assignedToName ?? "—" },
  ];

  return (
    <div className="space-y-4">
      <p className="max-w-3xl text-sm text-muted-foreground">{t("adminHelp")}</p>
      <div className="flex flex-wrap items-end gap-3">
        <Filter id="reports-status" label={t("status")} value={filters.status || ALL} onChange={pick("status")}>
          <SelectItem value="open">{t("statusOpen")}</SelectItem>
          <SelectItem value={ALL}>{t("allStatuses")}</SelectItem>
          {REPORT_STATUSES.map((s) => <SelectItem key={s} value={s}>{t(`statuses.${s}`)}</SelectItem>)}
        </Filter>
        <Filter id="reports-type" label={t("type")} value={filters.type || ALL} onChange={pick("type")}>
          <SelectItem value={ALL}>{t("allTypes")}</SelectItem>
          {REPORT_TYPES.map((s) => <SelectItem key={s} value={s}>{t(`types.${s}`)}</SelectItem>)}
        </Filter>
        <Filter id="reports-assigned" label={t("assignedTo")} value={filters.assignedTo || ALL} onChange={pick("assignedTo")}>
          <SelectItem value={ALL}>{t("anyone")}</SelectItem>
          <SelectItem value="none">{t("nobody")}</SelectItem>
          {assignees.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
        </Filter>
      </div>
      <DataTable
        columns={columns}
        state={rows}
        getRowKey={(r) => r.id}
        onReload={reload}
        onRowClick={(r) => router.push(reportHref(r.id))}
        labels={{ empty: t("empty") }}
        pagination={{ meta, onPageChange: (page) => setFilters((f) => ({ ...f, page })) }}
      />
    </div>
  );
}

function Filter({
  id,
  label,
  value,
  onChange,
  children,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs font-medium text-muted-foreground">{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="h-9 w-48"><SelectValue /></SelectTrigger>
        <SelectContent>{children}</SelectContent>
      </Select>
    </div>
  );
}
