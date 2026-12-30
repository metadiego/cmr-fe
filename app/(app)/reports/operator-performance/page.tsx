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
    () => (state.kind === "ok" && state.data ? operatorPerformance(state.data.byOperator, state.data.whole, state.data.bookings, canRank) : null),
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
                    {/* A soft band behind every other block; the appointments, the result, in the brand tint. */}
                    <colgroup />
                    <colgroup />
                    <colgroup span={4} className="bg-muted" />
                    <colgroup span={4} />
                    <colgroup span={5} className="bg-muted" />
                    <colgroup span={4} className="bg-primary/8" />
                    <thead className="border-b text-[13px] font-semibold text-foreground">
                      {/* Every block has its title on the first line and its column names on the second. */}
                      <tr>
                        <Head className="sticky left-0 bg-card" />
                        <Block span={1} title={t("group.inbound")} />
                        <Block span={4} title={t("group.newCallers")} hint={t("hint.newCallers")} />
                        <Block span={4} title={t("group.followUps")} hint={t("hint.followUps")} />
                        <Block span={5} title={t("group.outbound")} hint={t("hint.outbound")} />
                        <Block span={4} title={t("group.appointments")} hint={t("hint.appointments")} />
                      </tr>
                      <tr className="text-xs font-medium text-muted-foreground">
                        <Head className="sticky left-0 bg-card pt-0 pl-5 text-left">{t("col.operator")}</Head>
                        {COLUMNS.map(([col, first], i) => (
                          <Head key={i} group={first} className={cn("pt-0 last:pr-4", (col === "withoutCall" || col === "unknownSource") && "w-px whitespace-normal")}>{t(`col.${col}`)}</Head>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {report.people.map((p) => (
                        <tr key={p.staffId ?? "unknown"} className="group/row hover:bg-accent/60">
                          <td className="sticky left-0 bg-card py-3 pr-1 pl-5 font-medium whitespace-nowrap group-hover/row:bg-accent">
                            {p.name ?? <span className="font-normal text-muted-foreground">{t("unknownPerson")}</span>}
                          </td>
                          <Counts counts={p} />
                        </tr>
                      ))}
                    </tbody>
                    {report.total && (
                      <tfoot className="border-t-2 font-semibold">
                        <tr>
                          <td className="sticky left-0 bg-card py-3 pr-1 pl-5">{t("total")}</td>
                          <Counts counts={report.total} />
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
                <dl className="grid gap-x-8 gap-y-2 border-t px-5 py-4 text-xs text-muted-foreground md:grid-cols-2">
                  {["new", "appointments", "rate", "withoutCall", "unknownSource", "transferred", "assistant"].map((k) => (
                    <div key={k}>
                      <dt className="inline font-medium text-foreground">{t(`notes.${k}.term`)}: </dt>
                      <dd className="inline">{t(`notes.${k}.text`)}</dd>
                    </div>
                  ))}
                </dl>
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
  ["created", true], ["withoutCall"], ["unknownSource"], ["arrived"],
];

/** `group` = the first column of a block, set apart by a hairline. */
function Head({ group, className, ...props }: React.ComponentProps<"th"> & { group?: boolean }) {
  return (
    <th className={cn("px-1 py-2.5 text-right align-bottom font-[inherit] whitespace-nowrap", group && "border-l", className)} {...props} />
  );
}

/** A block's title and, under it, what it counts in a few words. */
function Block({ span, title, hint }: { span: number; title: string; hint?: string }) {
  return (
    <Head colSpan={span} group className={cn("align-top", span > 1 && "text-center")}>
      {title}
      {hint && <span className="block text-[11px] font-normal text-muted-foreground">{hint}</span>}
    </Head>
  );
}

/** A zero is there but steps back, so the numbers that say something stand out. */
function Num({ group, strong, value }: { group?: boolean; strong?: boolean; value: number }) {
  return (
    <td className={cn("px-1 py-3 text-right tabular-nums last:pr-4", group && "border-l", strong && "font-semibold", value === 0 && "text-muted-foreground")}>
      {value}
    </td>
  );
}

function Rate({ rate }: { rate: number | null }) {
  return <td className={cn("px-1 py-3 text-right tabular-nums", !rate && "text-muted-foreground")}>{formatRatePercent(rate)}</td>;
}

function Counts({ counts: c }: { counts: PerformanceCounts }) {
  const results = (g: Conversion) => (
    <>
      <Num value={g.appointments} />
      <Rate rate={g.rate} />
      <Num value={g.arrived} />
    </>
  );
  return (
    <>
      <Num group value={c.inboundAnswered} />
      <Num group value={c.newCallers.answered} />
      {results(c.newCallers)}
      <Num group value={c.followUps.answered} />
      {results(c.followUps)}
      <Num group value={c.outbound.calls} />
      <Num value={c.outbound.answered} />
      {results(c.outbound)}
      <Num group strong value={c.appointments} />
      <Num value={c.withoutCall} />
      <Num value={c.unknownSource} />
      <Num strong value={c.arrived} />
    </>
  );
}
