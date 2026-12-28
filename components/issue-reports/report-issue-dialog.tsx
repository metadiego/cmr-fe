"use client";

import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { sendIssueReport } from "@/lib/api/issue-reports";
import {
  emptyReport,
  pageUrlInvalid,
  reportMissing,
  REPORT_SEVERITIES,
  REPORT_TEXT_MAX,
  REPORT_TYPES,
  REPORT_URL_MAX,
  toPayload,
  type ReportForm,
} from "@/lib/issue-reports/report-form";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Field, FormDialog } from "@/components/kit/form-dialog";
import { RequiredLegend } from "@/components/kit/required-mark";
import { SegmentedControl } from "@/components/kit/segmented-control";
import { useDialogForm } from "@/components/kit/use-dialog-form";
import { useSubmit } from "@/components/kit/use-submit";

// «Report a problem»: opened from the bug button at the foot of the sidebar, on any screen. The page is
// the one on screen when it opens; who reports it and the center are stamped by the backend, never typed.
export function ReportIssueDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useTranslations("issueReports");
  const [form, update] = useDialogForm<ReportForm>(
    () => emptyReport(typeof window === "undefined" ? "" : window.location.href),
    open,
  );
  const issue = form.type === "issue";
  const badUrl = pageUrlInvalid(form);
  const missing = reportMissing(form, {
    severity: t("severity"),
    description: t(`describe.${form.type}.label`),
    pageUrl: t("page"),
  });
  const { submitting, submit } = useSubmit(() => sendIssueReport(toPayload(form)), {
    onSuccess: ({ number }) => {
      toast.success(t("sent", { number }));
      onOpenChange(false);
    },
  });

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      size="2xl"
      title={t("title")}
      description={t("subtitle")}
      onSubmit={submit}
      submitLabel={t("send")}
      submitting={submitting}
      missing={missing}
      blocked={badUrl}
      reason={badUrl ? t("pageInvalid") : null}
    >
      <RequiredLegend className="block text-xs text-muted-foreground" />
      <Field label={t("type")} required>
        <SegmentedControl
          ariaLabel={t("type")}
          className="h-10 max-sm:h-auto max-sm:flex-col max-sm:[&>button]:min-h-10 sm:[&>button>span]:justify-center"
          options={REPORT_TYPES.map((v) => ({ value: v, label: t(`types.${v}`) }))}
          value={form.type}
          onChange={(type) => update({ type })}
        />
      </Field>
      {/* What happened gets the room; the short answers sit beside it. One column on phones. */}
      <div className="grid gap-x-8 gap-y-5 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Field label={t(`describe.${form.type}.label`)} htmlFor="report-description" required>
          {/* The kit textarea grows with its text and ignores `rows`: the height is a minimum. */}
          <Textarea
            id="report-description"
            className="min-h-40 md:min-h-72"
            maxLength={REPORT_TEXT_MAX}
            placeholder={t(`describe.${form.type}.placeholder`)}
            value={form.description}
            onChange={(e) => update({ description: e.target.value })}
          />
        </Field>
        <div className="space-y-5">
          {issue && (
            <Field label={t("severity")} required>
              <SegmentedControl
                ariaLabel={t("severity")}
                className="h-auto flex-col [&>button]:min-h-10"
                options={REPORT_SEVERITIES.map((v) => ({ value: v, label: t(`severities.${v}`) }))}
                value={form.severity}
                onChange={(severity) => update({ severity })}
              />
            </Field>
          )}
          <label htmlFor="report-urgent" className="flex min-h-11 items-center justify-between gap-3 rounded-md border px-3 text-sm">
            {t("urgent")}
            <Switch id="report-urgent" checked={form.urgent} onCheckedChange={(urgent) => update({ urgent })} />
          </label>
          <Field
            label={t("page")}
            htmlFor="report-page"
            required={issue}
            hint={t("pageHint")}
            error={badUrl ? t("pageInvalid") : null}
          >
            <Input
              id="report-page"
              type="url"
              inputMode="url"
              maxLength={REPORT_URL_MAX}
              value={form.pageUrl}
              aria-invalid={badUrl}
              aria-describedby={badUrl ? "report-page-error" : "report-page-hint"}
              onChange={(e) => update({ pageUrl: e.target.value })}
            />
          </Field>
        </div>
      </div>
    </FormDialog>
  );
}
