"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";

import {
  commentIssueReport,
  getIssueReport,
  getIssueReportAssignees,
  updateIssueReport,
  type IssueReportChanges,
  type IssueReportDetail as Report,
} from "@/lib/api/issue-reports";
import { lastActivity, newestFirst } from "@/lib/issue-reports/activity";
import {
  isWebAddress,
  REPORT_SEVERITIES,
  REPORT_STATUSES,
  REPORT_TEXT_MAX,
  REPORT_TYPES,
  type ReportSeverity,
  type ReportStatus,
  type ReportType,
} from "@/lib/issue-reports/report-form";
import { ShellCrumb } from "@/components/shell-crumb";
import { useFillViewportHeight } from "@/hooks/use-fill-viewport-height";
import { useResource } from "@/hooks/use-resource";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PageContainer, PageHeader } from "@/components/ui/page";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/kit/field";
import { ErrorState, LoadingPanel, Panel } from "@/components/kit/panel";
import { useSubmit } from "@/components/kit/use-submit";

const NOBODY = "__nobody__"; // Radix Select takes no value=""

/** One report: what was sent (read-only), what an admin decides about it, and the comments. */
export function IssueReportDetail({ id }: { id: string }) {
  const t = useTranslations("issueReports");
  const tAdmin = useTranslations("admin");
  const { state, refresh } = useResource(() => getIssueReport(id), [id]);
  const people = useResource(() => getIssueReportAssignees());
  const report = state.kind === "ok" ? state.data : null;
  const title = report ? t("detailTitle", { number: report.number }) : t("loadingReport");

  return (
    <PageContainer>
      <ShellCrumb label={title} parents={[{ label: tAdmin("tabs.reports"), href: "/admin/reports" }]} />
      <PageHeader title={title} />
      {state.kind === "loading" && <LoadingPanel rows={6} />}
      {state.kind === "fail" && <ErrorState message={state.message} />}
      {report && (
        <ReportBody report={report} assignees={people.state.kind === "ok" ? people.state.data : []} onSaved={refresh} />
      )}
    </PageContainer>
  );
}

function ReportBody({
  report,
  assignees,
  onSaved,
}: {
  report: Report;
  assignees: { id: string; name: string }[];
  onSaved: () => void;
}) {
  const t = useTranslations("issueReports");
  const format = useFormatter();
  const bodyRef = React.useRef<HTMLDivElement>(null);
  const fillHeight = useFillViewportHeight(bodyRef);
  const [comment, setComment] = React.useState("");
  const change = useSubmit((changes: IssueReportChanges) => updateIssueReport(report.id, changes), {
    successMessage: t("saved"),
    onSuccess: onSaved,
  });
  const add = useSubmit(() => commentIssueReport(report.id, comment.trim()), {
    onSuccess: () => {
      setComment("");
      onSaved();
    },
  });
  // Whoever holds it stays in the list even if they are no longer an admin.
  const people =
    report.assignedToId && !assignees.some((a) => a.id === report.assignedToId)
      ? [...assignees, { id: report.assignedToId, name: report.assignedToName ?? "—" }]
      : assignees;
  // An issue always says how bad it is: turning something else into one starts at the mildest.
  const changeType = (type: ReportType) =>
    change.submit(type === "issue" && !report.severity ? { type, severity: "minor" } : { type });

  const when = (date: Date) => format.dateTime(date, "dateAndTime");
  const facts: [string, React.ReactNode][] = [
    [t("reportedBy"), report.reportedByName ?? "—"],
    [t("center"), report.centerName ?? "—"],
    [t("reportedAt"), when(new Date(report.createdAt))],
    [t("lastUpdate"), when(lastActivity(report))],
    [t("comments"), report.comments.length],
  ];

  return (
    // Description and comments take the page; what an admin decides is a sidebar on the right. Below lg it is one
    // column, with the sidebar after the description (hence the grid placement and not two nested columns). It reaches the bottom of
    // the window (a minimum: many comments make the page longer) and the comments take what the description leaves.
    <div
      ref={bodyRef}
      style={{ minHeight: fillHeight }}
      className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[auto_auto_1fr]"
    >
      <Panel title={t("description")}>
        <div className="space-y-2 px-5 py-4">
          <p className="text-sm break-words whitespace-pre-wrap">{report.description}</p>
          {report.pageUrl && isWebAddress(report.pageUrl) && (
            <a
              href={report.pageUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="block text-sm break-all text-primary hover:underline"
            >
              {report.pageUrl}
            </a>
          )}
        </div>
      </Panel>

      <Panel className="lg:col-start-2 lg:row-span-3 lg:row-start-1">
        <div className="grid gap-4 px-5 py-4 sm:max-lg:grid-cols-2">
          <Field label={t("status")} htmlFor="report-status">
            <Pick
              id="report-status"
              value={report.status}
              disabled={change.submitting}
              onChange={(v) => change.submit({ status: v as ReportStatus })}
              options={REPORT_STATUSES.map((s) => [s, t(`statuses.${s}`)])}
            />
          </Field>
          <Field label={t("assignedTo")} htmlFor="report-assignee">
            <Pick
              id="report-assignee"
              value={report.assignedToId ?? NOBODY}
              disabled={change.submitting}
              onChange={(v) => change.submit({ assignedToId: v === NOBODY ? null : v })}
              options={[[NOBODY, t("nobody")], ...people.map((a): [string, string] => [a.id, a.name])]}
            />
          </Field>
          <Field label={t("type")} htmlFor="report-type">
            <Pick
              id="report-type"
              value={report.type}
              disabled={change.submitting}
              onChange={(v) => changeType(v as ReportType)}
              options={REPORT_TYPES.map((s) => [s, t(`types.${s}`)])}
            />
          </Field>
          {report.type === "issue" && (
            <Field label={t("severity")} htmlFor="report-severity">
              <Pick
                id="report-severity"
                value={report.severity ?? ""}
                disabled={change.submitting}
                onChange={(v) => change.submit({ severity: v as ReportSeverity })}
                options={REPORT_SEVERITIES.map((s) => [s, t(`severities.${s}`)])}
              />
            </Field>
          )}
        </div>
        <dl className="grid gap-4 border-t px-5 py-4 text-sm sm:max-lg:grid-cols-2">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="mt-0.5 break-words tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </Panel>

      <Panel title={t("newComment")} className="lg:col-start-1">
        <div className="space-y-3 px-5 py-4">
          <Textarea
            className="min-h-24"
            aria-label={t("writeComment")}
            placeholder={t("writeComment")}
            maxLength={REPORT_TEXT_MAX}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
          <div className="flex justify-end">
            <Button size="sm" disabled={!comment.trim() || add.submitting} onClick={() => add.submit()}>
              {t("addComment")}
            </Button>
          </div>
        </div>
      </Panel>

      <Panel title={t("comments")} className="lg:col-start-1">
        {report.comments.length === 0 ? (
          <p className="px-5 py-4 text-sm text-muted-foreground">{t("noComments")}</p>
        ) : (
          <ul className="divide-y">
            {newestFirst(report.comments).map((c) => (
              <li key={c.id} className="px-5 py-3">
                <p className="text-xs text-muted-foreground tabular-nums">
                  {c.authorName ?? "—"} · {when(new Date(c.createdAt))}
                </p>
                <p className="mt-1 text-sm break-words whitespace-pre-wrap">{c.body}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

function Pick({
  id,
  value,
  options,
  disabled,
  onChange,
}: {
  id: string;
  value: string;
  options: [string, string][];
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <Select value={value} disabled={disabled} onValueChange={onChange}>
      <SelectTrigger id={id} className="h-9 w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map(([v, label]) => (
          <SelectItem key={v} value={v}>
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
