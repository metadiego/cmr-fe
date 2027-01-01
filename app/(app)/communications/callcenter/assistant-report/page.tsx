"use client";

import * as React from "react";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";

import { getAssistantDailyReport } from "@/lib/api/callcenter-assistant-report";
import {
  assistantReportCsvRows,
  assistantReportHasScheduleUnknown,
  assistantReportFractionPercent,
} from "@/lib/comunicaciones/assistant-daily-report";
import { todayPR } from "@/lib/format/fecha";
import { apiErrorLabel } from "@/lib/api/errors";
import { useCan } from "@/hooks/use-can";
import { useResource } from "@/hooks/use-resource";
import { PageContainer, PageHeader } from "@/components/ui/page";
import { ErrorState, LoadingPanel, StatGrid, Stat } from "@/components/kit/panel";
import { DayStepper } from "@/components/kit/day-stepper";
import { ShellCrumb } from "@/components/shell-crumb";
import { ReportActions } from "@/components/reports/report-actions";
import { cn } from "@/lib/utils";
import { AssistantReportTable } from "@/components/comunicaciones/callcenter/assistant-report-table";
import { AssistantReportEvaluation } from "@/components/comunicaciones/callcenter/assistant-report-evaluation";
import { AssistantReportHangupsBlock } from "@/components/comunicaciones/callcenter/assistant-report-hangups";
import { CallsToReviewPanel } from "@/components/comunicaciones/callcenter/assistant-report-quality";
import { AssistantReportSpecialists } from "@/components/comunicaciones/callcenter/assistant-report-specialists";

// "Marypili — informe diario" (cmr-be PR #986, handoff-informe-diario-maripili.md): the day's calls
// Marypili answered, with a highlighted headline stat (`noAnswerShare`) the handoff itself calls out
// as the number this screen exists to surface. NEVER tested live in production (the standing rule);
// verified only via the toolchain.
export default function AssistantDailyReportPage() {
  return (
    <Suspense>
      <AssistantDailyReportScreen />
    </Suspense>
  );
}

// `?call=<callId>` (the «Llamadas a revisar» links and the callLinkTemplate of the report's mail) opens
// that call's row in the table, expanded.
function AssistantDailyReportScreen() {
  const t = useTranslations("callcenter.assistantReport");
  const tCc = useTranslations("callcenter");
  const tRoot = useTranslations();
  const { can, ready } = useCan();
  const canSee = can("callcenter.missed.assign");

  // `day` is REQUIRED by the BE contract (a bare GET with none answers 400 VALIDATION_ERROR) — no
  // explicit pick yet defaults to today in the CLINIC's own timezone, never the BE's own default and
  // never `toISOString()` (UTC drifts a day late after 8pm AST, same trap documented on `todayPR()`
  // itself). Once a report loads, its own `day`/`timeZone` become the source of truth for the stepper
  // and all further prev/next picks — same "derive, don't sync" pattern as the switchboard screen's
  // pbx selection.
  const [dayOverride, setDayOverride] = React.useState<string | null>(null);
  const { state, refresh } = useResource(() => getAssistantDailyReport(dayOverride ?? todayPR()), [dayOverride]);
  const data = state.kind === "ok" ? state.data : null;
  const effectiveDay = dayOverride ?? data?.day ?? todayPR();
  const searchParams = useSearchParams();
  const [highlightCallId, setHighlightCallId] = React.useState<string | null>(searchParams.get("call"));

  const reportRef = React.useRef<HTMLDivElement>(null);
  const noAnswerPercent = data ? assistantReportFractionPercent(data.totals.noAnswerShare) : null;
  const scheduleUnknown = data ? assistantReportHasScheduleUnknown(data.calls) : false;
  const headlineTone =
    noAnswerPercent == null ? "text-muted-foreground" : noAnswerPercent >= 25 ? "text-destructive" : "text-primary";

  if (!ready) return null;
  if (!canSee) {
    return <PageContainer className="text-center text-sm text-muted-foreground">{t("noPermission")}</PageContainer>;
  }

  return (
    <PageContainer>
      <ShellCrumb label={t("title")} parents={[{ label: tCc("title"), href: "/communications/callcenter" }]} />
      <PageHeader
        title={t("title")}
        description={t("help")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <DayStepper date={effectiveDay} today={todayPR()} onDate={setDayOverride} />
            <ReportActions
              target={reportRef}
              title={t("title")}
              subtitle={effectiveDay}
              csv={() => assistantReportCsvRows(data?.calls ?? [])}
              fileParts={["marypili-informe-diario", effectiveDay]}
              disabled={!data}
            />
          </div>
        }
      />

      {state.kind === "loading" && <LoadingPanel rows={5} />}
      {state.kind === "fail" && <ErrorState message={apiErrorLabel(state.error, tRoot)} />}

      {data && (
        <div ref={reportRef} className="space-y-4">
          {scheduleUnknown && (
            <p className="rounded-md bg-warning-foreground/10 px-3 py-2 text-sm text-warning-foreground">
              {t("scheduleUnknownBanner")}
            </p>
          )}

          <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
            {/* Headline stat: given its own hero treatment, not another equal-sized card in the grid
                (owner's own design standard — see memory ui-design-standard-mega-pro). */}
            <div className="rounded-xl border bg-gradient-to-br from-primary/12 via-primary/5 to-transparent p-5 shadow-xs">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-primary/80">{t("kpiNoAnswerShare")}</span>
              <div className={cn("mt-2 font-mono text-4xl font-bold tabular-nums", headlineTone)}>
                {noAnswerPercent == null ? "—" : `${noAnswerPercent}%`}
              </div>
              <div className="mt-1 text-xs text-muted-foreground">{t("timeZoneNote", { timeZone: data.timeZone })}</div>
            </div>

            <StatGrid variant="cards" cols={3}>
              <Stat label={t("kpiCalls")} value={data.totals.calls} />
              <Stat label={t("kpiAnswered")} value={data.totals.answeredByAssistant} />
              <Stat label={t("kpiBooked")} value={data.totals.booked} tone="primary" />
              <Stat label={t("kpiTransferred")} value={data.totals.transferred} />
              <Stat label={t("kpiQuickHangups")} value={data.totals.quickHangups} tone={data.totals.quickHangups > 0 ? "danger" : undefined} />
              <Stat
                label={t("kpiRepeatHangupCallers")}
                value={data.totals.repeatHangupCallers}
                tone={data.totals.repeatHangupCallers > 0 ? "danger" : undefined}
              />
              <Stat label={t("kpiCalledBack")} value={data.totals.calledBack} />
            </StatGrid>
          </div>

          <CallsToReviewPanel
            calls={data.callsToReview ?? []}
            total={data.totals.callsToReview ?? 0}
            onOpen={setHighlightCallId}
          />

          <AssistantReportSpecialists report={data} onChanged={refresh} />

          <AssistantReportHangupsBlock hangups={data.hangups} />

          <AssistantReportEvaluation
            evaluation={data.evaluation}
            day={effectiveDay}
            onReload={refresh}
            onHighlightCall={setHighlightCallId}
          />

          <AssistantReportTable calls={data.calls} highlightCallId={highlightCallId} />
        </div>
      )}
    </PageContainer>
  );
}
