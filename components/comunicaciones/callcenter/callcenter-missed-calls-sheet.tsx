"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";

import { getMissedCalls, type MissedCallItem, type MissedVerdict } from "@/lib/api/calls-report";
import type { CallsPageFilters } from "@/lib/api/calls-report";
import { apiErrorLabel } from "@/lib/api/errors";
import { formatCallTimestamp, formatLineNumber } from "@/lib/comunicaciones/callcenter-dashboard";
import { missedVerdictBadgeVariant } from "@/lib/comunicaciones/missed-verdict";
import { useResource, type ResourceState } from "@/hooks/use-resource";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { DataTable, type Column } from "@/components/kit/data-table";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/kit/status-badge";
import { CallcenterNumberHistoryButton } from "./callcenter-number-history-button";

/**
 * The body is only mounted while the sheet is open — it owns the chosen verdict filter, seeded from
 * `initialVerdict` on mount. Never reset via an effect: a fresh `open` is a fresh mount (the parent
 * gates it below), so `useState`'s own initializer already picks up a new `initialVerdict`.
 */
function MissedCallsBody({
  filters,
  initialVerdict,
}: {
  filters: CallsPageFilters;
  initialVerdict: MissedVerdict | null;
}) {
  const t = useTranslations("callcenter");
  const tRoot = useTranslations();
  const locale = useLocale() === "en" ? "en" : "es";
  const [verdict, setVerdict] = React.useState<MissedVerdict | null>(initialVerdict);

  const key = `${filters.from}|${filters.to}|${filters.pbx ?? ""}|${filters.line ?? ""}|${filters.handledBy ?? ""}|${verdict ?? ""}`;
  const { state } = useResource(() => getMissedCalls({ ...filters, verdict: verdict ? [verdict] : undefined }), [key]);
  const report = state.kind === "ok" ? state.data : null;
  const rowsState: ResourceState<MissedCallItem[]> =
    state.kind === "ok"
      ? { kind: "ok", data: state.data.items }
      : state.kind === "fail"
        ? { kind: "fail", message: apiErrorLabel(state.error, tRoot), error: state.error }
        : { kind: "loading" };

  const columns: Column<MissedCallItem>[] = [
    { key: "time", header: t("colTime"), cell: (i) => (i.startedAt ? formatCallTimestamp(i.startedAt, locale) : "—") },
    { key: "number", header: t("missedCallsSheet.colNumber"), cell: (i) => (i.number ? formatLineNumber(i.number) : "—") },
    {
      key: "patient",
      header: t("colPatient"),
      cell: (i) =>
        i.patientId ? (
          <a href={`/patients/${i.patientId}`} className="text-primary hover:underline">
            {i.patientName ?? t("colPatient")}
          </a>
        ) : (
          "—"
        ),
    },
    {
      key: "operators",
      header: t("colOperator"),
      cell: (i) => i.operatorNames.filter(Boolean).join(", ") || <span className="text-muted-foreground">{t("unknownPerson")}</span>,
    },
    {
      key: "verdict",
      header: t("missedCallsSheet.colVerdict"),
      cell: (i) => (
        <div>
          <StatusBadge kind="missedVerdict" value={i.verdict} />
          {i.wonBackBy && (
            <p className="mt-1 text-xs text-muted-foreground">
              {t("numberStory.wonBackByText", { staff: i.wonBackBy.staffName ?? "—", time: formatCallTimestamp(i.wonBackBy.at, locale) })}
            </p>
          )}
        </div>
      ),
    },
    {
      key: "actions",
      header: "",
      cell: (i) => <CallcenterNumberHistoryButton callId={i.callId} />,
      align: "right",
    },
  ];

  return (
    <div className="space-y-3 px-4 pb-4">
      {report && (
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => setVerdict(null)}>
            <Badge variant={verdict === null ? "default" : "outline"}>{t("missedCallsSheet.allVerdicts")} ({report.missed})</Badge>
          </button>
          {report.byVerdict.map((v) => (
            <button key={v.verdict} type="button" onClick={() => setVerdict(v.verdict)}>
              <Badge variant={verdict === v.verdict ? missedVerdictBadgeVariant(v.verdict) : "outline"}>
                {t(`missedVerdict.${v.verdict}`)} ({v.calls})
              </Badge>
            </button>
          ))}
        </div>
      )}
      {report && report.truncated > 0 && (
        <p className="rounded-lg bg-warning px-3 py-2 text-sm text-warning-foreground">{t("reportTruncated", { count: report.truncated })}</p>
      )}
      <DataTable columns={columns} state={rowsState} getRowKey={(i) => i.callId} labels={{ empty: t("missedCallsSheet.empty") }} />
    </div>
  );
}

// ONE sheet, opened from the stats card's «Perdidas» KPI or one of its verdict segments (cmr-be PR
// #1014, docs/specs/callcenter-historia-del-numero.md §2). Same filters as the card, plus which
// verdicts to list — `byVerdict` never narrows, only `verdict` does.
export function CallcenterMissedCallsSheet({
  open,
  onOpenChange,
  filters,
  initialVerdict,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  filters: CallsPageFilters;
  initialVerdict?: MissedVerdict | null;
}) {
  const t = useTranslations("callcenter");
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col overflow-y-auto sm:max-w-3xl">
        <SheetHeader>
          <SheetTitle>{t("missedCallsSheet.title")}</SheetTitle>
        </SheetHeader>
        {open && <MissedCallsBody key={initialVerdict ?? "all"} filters={filters} initialVerdict={initialVerdict ?? null} />}
      </SheetContent>
    </Sheet>
  );
}
