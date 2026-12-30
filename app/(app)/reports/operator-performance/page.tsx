"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { getOperatorPerformanceReports } from "@/lib/api/calls-report";
import { apiErrorLabel } from "@/lib/api/errors";
import { formatRatePercent, quickRange, resolveRange } from "@/lib/comunicaciones/callcenter-dashboard";
import { operatorPerformance, performanceCsv, type Conversion, type PerformanceCounts } from "@/lib/comunicaciones/operator-performance";
import { useCan } from "@/hooks/use-can";
import { useResource } from "@/hooks/use-resource";
import { CallcenterRangePicker, type CallcenterRangeKind } from "@/components/comunicaciones/callcenter/callcenter-range-picker";
import { EmptyState, ErrorState, LoadingPanel, Panel } from "@/components/kit/panel";
import { ReportActions } from "@/components/reports/report-actions";
import { PageContainer, PageHeader } from "@/components/ui/page";
import { cn } from "@/lib/utils";

// Each phone operator for a range of dates: calls taken (new / follow-up), calls made, and the
// appointments they created from them (cmr-be docs/specs/operator-performance-report.md). The BE decides
// whose rows a person reads: an operator gets only their own.
export default function OperatorPerformancePage() {
  const t = useTranslations("reports.operatorPerformance");
  const tRoot = useTranslations();
  const { can, ready } = useCan();
  const canSee = ["callcenter.missed.work", "callcenter.missed.assign", "callcenter.read"].some((k) => can(k));
  const canRank = can("callcenter.missed.assign");

  const [kind, setKind] = React.useState<CallcenterRangeKind>("thisMonth");
  const [custom, setCustom] = React.useState(() => quickRange("thisMonth", new Date()));
  const { from, to } = resolveRange(kind, custom.from, custom.to, new Date());
  const pickDates = (nextFrom: string, nextTo: string) => {
    if (!nextFrom || !nextTo) return; // an emptied field asks for nothing
    setCustom({ from: nextFrom, to: nextTo });
    setKind("custom");
  };
  const reportRef = React.useRef<HTMLDivElement>(null);

  const { state } = useResource(
    async () => (ready && canSee ? getOperatorPerformanceReports({ from, to }) : null),
    [from, to, ready, canSee],
  );
  const report = React.useMemo(
    () => (state.kind === "ok" && state.data ? operatorPerformance(state.data.byOperator, state.data.whole, canRank) : null),
    [state, canRank],
  );

  if (!ready) return null;
  if (!canSee) {
    return <PageContainer className="text-center text-sm text-muted-foreground">{t("noPermission")}</PageContainer>;
  }

  return (
    <PageContainer>
      <PageHeader
        title={t("title")}
        description={t("help")}
        actions={
          <ReportActions
            target={reportRef}
            title={t("title")}
            subtitle={`${from} – ${to}`}
            csv={() => (report ? performanceCsv(report, t) : [])}
            fileParts={["operator-performance", from, to]}
            disabled={!report?.people.length}
          />
        }
      />
      <CallcenterRangePicker
        kind={kind}
        customFrom={from}
        customTo={to}
        datesAlwaysVisible
        onPick={setKind}
        onCustomFrom={(v) => pickDates(v, to < v ? v : to)}
        onCustomTo={(v) => pickDates(from > v ? v : from, v)}
      />

      {state.kind === "loading" && <LoadingPanel rows={6} />}
      {state.kind === "fail" && <ErrorState message={apiErrorLabel(state.error, tRoot)} />}
      {report && (
        <div ref={reportRef}>
          <Panel>
            {report.people.length === 0 ? (
              <EmptyState>{t("empty")}</EmptyState>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="border-b text-[13px] font-semibold text-foreground">
                      {/* Every block has its title on the first line and its column names on the second. */}
                      <tr>
                        <Head className="sticky left-0 bg-card" />
                        <Head group>{t("group.inbound")}</Head>
                        <Head colSpan={4} group className="text-center">{t("group.newCallers")}</Head>
                        <Head colSpan={4} group className="text-center">{t("group.followUps")}</Head>
                        <Head colSpan={5} group className="text-center">{t("group.outbound")}</Head>
                        <Head colSpan={2} group className="text-center">{t("group.appointments")}</Head>
                      </tr>
                      <tr className="text-xs font-medium text-muted-foreground">
                        <Head className="sticky left-0 bg-card pt-0 pl-5 text-left">{t("col.operator")}</Head>
                        {COLUMNS.map(([col, first], i) => (
                          <Head key={i} group={first} className="pt-0 last:pr-4">{t(`col.${col}`)}</Head>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {report.people.map((p) => (
                        <tr key={p.staffId ?? "unknown"}>
                          <td className="sticky left-0 bg-card py-3 pr-1.5 pl-5 whitespace-nowrap">
                            {p.name ?? <span className="text-muted-foreground">{t("unknownPerson")}</span>}
                          </td>
                          <Counts counts={p} />
                        </tr>
                      ))}
                    </tbody>
                    {report.total && (
                      <tfoot className="border-t-2 font-semibold">
                        <tr>
                          <td className="sticky left-0 bg-card py-3 pr-1.5 pl-5">{t("total")}</td>
                          <Counts counts={report.total} />
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
                <p className="border-t px-5 py-3 text-xs text-muted-foreground">{t("note")}</p>
              </>
            )}
          </Panel>
        </div>
      )}
    </PageContainer>
  );
}

/** The second header line, in the order of `Counts`; `true` = the first column of a block. */
const COLUMNS: [col: string, first?: true][] = [
  ["taken", true],
  ["calls", true], ["appointments"], ["rate"], ["arrived"],
  ["calls", true], ["appointments"], ["rate"], ["arrived"],
  ["made", true], ["answered"], ["appointments"], ["rate"], ["arrived"],
  ["created", true], ["arrived"],
];

/** `group` = the first column of a block, set apart by a hairline. */
function Head({ group, className, ...props }: React.ComponentProps<"th"> & { group?: boolean }) {
  return (
    <th className={cn("px-1.5 py-2.5 text-right align-bottom font-[inherit] whitespace-nowrap", group && "border-l", className)} {...props} />
  );
}

function Num({ group, muted, children }: { group?: boolean; muted?: boolean; children: React.ReactNode }) {
  return (
    <td className={cn("px-1.5 py-3 text-right tabular-nums last:pr-4", group && "border-l", muted && "text-muted-foreground")}>{children}</td>
  );
}

function Counts({ counts: c }: { counts: PerformanceCounts }) {
  const booked = (g: Conversion) => (
    <>
      <Num>{g.appointments}</Num>
      <Num muted>{formatRatePercent(g.rate)}</Num>
      <Num>{g.arrived}</Num>
    </>
  );
  return (
    <>
      <Num group>{c.inboundAnswered}</Num>
      <Num group>{c.newCallers.answered}</Num>
      {booked(c.newCallers)}
      <Num group>{c.followUps.answered}</Num>
      {booked(c.followUps)}
      <Num group>{c.outbound.calls}</Num>
      <Num>{c.outbound.answered}</Num>
      {booked(c.outbound)}
      <Num group>{c.appointments}</Num>
      <Num>{c.arrived}</Num>
    </>
  );
}
