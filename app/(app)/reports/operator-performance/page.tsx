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
        customFrom={custom.from}
        customTo={custom.to}
        onPick={(next) => {
          // The calendar opens on the range already on screen.
          if (next === "custom" && kind !== "custom") setCustom({ from, to });
          setKind(next);
        }}
        onCustomFrom={(v) => setCustom((c) => ({ ...c, from: v }))}
        onCustomTo={(v) => setCustom((c) => ({ ...c, to: v }))}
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
                      <tr>
                        <Head rowSpan={2} className="sticky left-0 bg-card pl-5 text-left">{t("col.operator")}</Head>
                        <Head rowSpan={2} group className="whitespace-normal">{t("group.inbound")}</Head>
                        <Head colSpan={3} group className="text-center">{t("group.newCallers")}</Head>
                        <Head colSpan={3} group className="text-center">{t("group.followUps")}</Head>
                        <Head colSpan={4} group className="text-center">{t("group.outbound")}</Head>
                        <Head rowSpan={2} group className="whitespace-normal">{t("col.appointments")}</Head>
                        <Head rowSpan={2} className="pr-5">{t("col.arrived")}</Head>
                      </tr>
                      <tr className="text-xs text-muted-foreground">
                        {["calls", "booked", "rate", "calls", "booked", "rate", "made", "answered", "booked", "rate"].map((c, i) => (
                          <Head key={i} group={c === "calls" || c === "made"} className="pt-0 font-medium">{t(`col.${c}`)}</Head>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {report.people.map((p) => (
                        <tr key={p.staffId ?? "unknown"}>
                          <td className="sticky left-0 bg-card py-3 pr-2.5 pl-5 whitespace-nowrap">
                            {p.name ?? <span className="text-muted-foreground">{t("unknownPerson")}</span>}
                          </td>
                          <Counts counts={p} />
                        </tr>
                      ))}
                    </tbody>
                    {report.total && (
                      <tfoot className="border-t-2 font-semibold">
                        <tr>
                          <td className="sticky left-0 bg-card py-3 pr-2.5 pl-5">{t("total")}</td>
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

/** `group` = the first column of a block, set apart by a hairline. */
function Head({ group, className, ...props }: React.ComponentProps<"th"> & { group?: boolean }) {
  return (
    <th className={cn("px-2 py-2.5 text-right align-bottom font-[inherit] whitespace-nowrap", group && "border-l", className)} {...props} />
  );
}

function Num({ group, muted, children }: { group?: boolean; muted?: boolean; children: React.ReactNode }) {
  return (
    <td className={cn("px-2 py-3 text-right tabular-nums last:pr-5", group && "border-l", muted && "text-muted-foreground")}>{children}</td>
  );
}

function Counts({ counts: c }: { counts: PerformanceCounts }) {
  const booked = (g: Conversion) => (
    <>
      <Num>{g.booked}</Num>
      <Num muted>{formatRatePercent(g.rate)}</Num>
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
