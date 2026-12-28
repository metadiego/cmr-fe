"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";

import {
  commentIssueReport,
  getIssueReport,
  updateIssueReport,
  type IssueReportChanges,
  type IssueReportDetail,
} from "@/lib/api/issue-reports";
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
import { useResource } from "@/hooks/use-resource";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/kit/field";
import { ErrorState, LoadingPanel } from "@/components/kit/panel";
import { useSubmit } from "@/components/kit/use-submit";

const NOBODY = "__nobody__"; // Radix Select takes no value=""

/** One report: what was sent (read-only), what an admin decides about it, and the comments. */
export function IssueReportSheet({
  id,
  assignees,
  onClose,
  onChanged,
}: {
  id: string;
  assignees: { id: string; name: string }[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const t = useTranslations("issueReports");
  const format = useFormatter();
  const { state, refresh } = useResource(() => getIssueReport(id), [id]);
  const report = state.kind === "ok" ? state.data : null;

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="flex max-h-[100dvh] flex-col data-[side=right]:sm:max-w-xl">
        <SheetHeader className="shrink-0">
          <SheetTitle>{report ? t("detailTitle", { number: report.number }) : t("loadingReport")}</SheetTitle>
          <SheetDescription>
            {report &&
              [report.reportedByName, report.centerName, format.dateTime(new Date(report.createdAt), "dateAndTime")]
                .filter(Boolean)
                .join(" · ")}
          </SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 pb-6">
          {state.kind === "loading" && <LoadingPanel rows={6} />}
          {state.kind === "fail" && <ErrorState message={state.message} />}
          {report && (
            <ReportBody
              report={report}
              assignees={assignees}
              onSaved={() => {
                refresh();
                onChanged();
              }}
            />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function ReportBody({
  report,
  assignees,
  onSaved,
}: {
  report: IssueReportDetail;
  assignees: { id: string; name: string }[];
  onSaved: () => void;
}) {
  const t = useTranslations("issueReports");
  const format = useFormatter();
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

  return (
    <>
      <section className="space-y-2">
        <h3 className="text-sm font-semibold">{t("description")}</h3>
        <p className="text-sm break-words whitespace-pre-wrap">{report.description}</p>
        {report.pageUrl && isWebAddress(report.pageUrl) && (
          <a href={report.pageUrl} target="_blank" rel="noopener noreferrer" className="block text-sm break-all text-primary hover:underline">
            {report.pageUrl}
          </a>
        )}
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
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
        <label htmlFor="report-is-urgent" className="flex items-center gap-3 text-sm sm:col-span-2">
          <Switch
            id="report-is-urgent"
            checked={report.urgent}
            disabled={change.submitting}
            onCheckedChange={(urgent) => change.submit({ urgent })}
          />
          {t("urgentTag")}
        </label>
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold">{t("comments")}</h3>
        {report.comments.length === 0 && <p className="text-sm text-muted-foreground">{t("noComments")}</p>}
        <ul className="space-y-3">
          {report.comments.map((c) => (
            <li key={c.id} className="rounded-lg border px-3 py-2">
              <p className="text-xs text-muted-foreground tabular-nums">
                {c.authorName ?? "—"} · {format.dateTime(new Date(c.createdAt), "dateAndTime")}
              </p>
              <p className="mt-1 text-sm break-words whitespace-pre-wrap">{c.body}</p>
            </li>
          ))}
        </ul>
        <Textarea
          aria-label={t("writeComment")}
          placeholder={t("writeComment")}
          rows={3}
          maxLength={REPORT_TEXT_MAX}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
        />
        <div className="flex justify-end">
          <Button size="sm" disabled={!comment.trim() || add.submitting} onClick={() => add.submit()}>
            {t("addComment")}
          </Button>
        </div>
      </section>
    </>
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
      <SelectTrigger id={id} className="h-9 w-full"><SelectValue /></SelectTrigger>
      <SelectContent>
        {options.map(([v, label]) => <SelectItem key={v} value={v}>{label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}
