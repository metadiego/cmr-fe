"use client";

import { useTranslations } from "next-intl";

import type { CallStatistics } from "@/lib/api/callcenter";
import { formatMinSec, statsOperators, statsOutcomes } from "@/lib/comunicaciones/callcenter-dashboard";
import { Panel, StatGrid, Stat, RecordTable, Th, Td } from "@/components/kit/panel";
import { Tooltip } from "@/components/ui/tooltip";
import { CallcenterOutcomeCard } from "./callcenter-outcome-card";
import { CallcenterLineCard } from "./callcenter-line-card";

// A rate is `null` below `minCallsForRate` calls (cmr-be #891 §2): "—" with a tooltip explaining why,
// never a misleading 0%/100% off a handful of calls.
function AnswerRate({ rate, minCallsForRate }: { rate: number | null; minCallsForRate: number }) {
  const t = useTranslations("callcenter");
  if (rate === null) {
    return (
      <Tooltip content={t("answerRateSparseTooltip", { min: minCallsForRate })}>
        <span>—</span>
      </Tooltip>
    );
  }
  return <>{rate}%</>;
}

// Organized by LINE (cmr-be #897 §1, replacing the old fixed entrante/saliente/.../marypili cards):
// one card per `journeys.byLine` entry, `internal` always a separate visual block and never summed
// into the customer KPIs — a customer call counts once across its whole journey (line → Marypili →
// person). No charting library exists in this app (confirmed before building) — the hourly chart is
// plain divs scaled against the busiest hour, not a canvas/SVG lib.
export function CallcenterStatsSection({ stats }: { stats: CallStatistics }) {
  const t = useTranslations("callcenter");
  const journeys = stats.journeys;
  // Additive during the BE's migration (handoff §1): the old top-level `totals` stays until this
  // screen reads `journeys`, which it now does — fall back only if `journeys` is ever absent.
  const totals = journeys?.totals ?? stats.totals;
  const byHour = journeys?.byHour ?? stats.byHour;
  const maxHour = Math.max(1, ...byHour.map((h) => h.total));

  // Marypili's own footprint across every line she touches (handoff §1: "La tarjeta de Marypili sale
  // de journeys.byHandler") — broader than her direct line's own card, which only counts calls DIALED
  // straight to her.
  const assistantTouched = (journeys?.byHandler ?? [])
    .filter((h) => h.handledBy === "assistant" || h.handledBy === "assistant_then_human")
    .reduce((sum, h) => sum + h.total, 0);

  const operators = statsOperators(stats);
  const customerLines = (journeys?.byLine ?? []).filter((l) => l.line !== "internal");
  const internalLine = (journeys?.byLine ?? []).find((l) => l.line === "internal");

  return (
    <div className="space-y-4">
      <StatGrid variant="cards" cols={4}>
        <Stat label={t("kpiTotal")} value={totals.total} />
        <Stat
          label={t("kpiAnswered")}
          value={
            <>
              {totals.answered} (<AnswerRate rate={totals.answerRate} minCallsForRate={stats.minCallsForRate} />)
            </>
          }
          tone="primary"
        />
        <Stat label={t("kpiMissed")} value={totals.missed} tone={totals.missed > 0 ? "danger" : undefined} />
        <Stat label={t("kpiAvgTalk")} value={formatMinSec(totals.avgTalkSeconds)} />
      </StatGrid>

      {journeys && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Stat label={t("kpiOutbound")} value={journeys.outbound.total} hint={formatMinSec(journeys.outbound.avgTalkSeconds)} />
          <Stat label={t("kpiInternal")} value={journeys.internal.total} hint={formatMinSec(journeys.internal.avgTalkSeconds)} />
          <Stat label={t("kpiMarypiliHandled")} value={assistantTouched} hint={totals.total > 0 ? `${Math.round((assistantTouched / totals.total) * 100)}%` : undefined} />
        </div>
      )}

      {journeys && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {customerLines.map((line) => (
            <CallcenterLineCard key={line.line} line={line} minCallsForRate={stats.minCallsForRate} />
          ))}
          {internalLine && <CallcenterLineCard line={internalLine} minCallsForRate={stats.minCallsForRate} internal />}
        </div>
      )}

      <Panel title={t("hourlyTitle")}>
        <div className="flex gap-1 px-5 py-4" style={{ height: 140 }}>
          {byHour.map((h) => (
            <div key={h.hour} className="flex min-w-0 flex-1 flex-col items-center gap-1" title={t("hourlyTooltip", { hour: h.hour, total: h.total })}>
              <div className="flex w-full flex-1 items-end">
                <div
                  className="w-full rounded-t bg-primary/70"
                  style={{ height: `${Math.max(2, (h.total / maxHour) * 100)}%` }}
                />
              </div>
              <span className="text-[9px] text-muted-foreground tabular-nums">{h.hour % 3 === 0 ? h.hour : ""}</span>
            </div>
          ))}
        </div>
      </Panel>

      <CallcenterOutcomeCard byOutcome={statsOutcomes(stats)} />

      <Panel title={t("operatorTitle")}>
        {operators.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">{t("operatorEmpty")}</p>
        ) : (
          <RecordTable
            head={
              <>
                <Th>{t("colExtension")}</Th>
                <Th>{t("colOperator")}</Th>
                <Th right>{t("colTotal")}</Th>
                <Th right>{t("colAnswered")}</Th>
                <Th right>{t("colMissed")}</Th>
                <Th right>{t("colRate")}</Th>
                <Th right>{t("colAvgTalk")}</Th>
              </>
            }
          >
            {operators.map((o) => (
              <tr key={`${o.staffId ?? ""}|${o.extension}`}>
                <Td className="tabular-nums">{o.extension}</Td>
                <Td>{o.staffName ?? <span className="text-muted-foreground">{t("unassigned")}</span>}</Td>
                <Td className="text-right tabular-nums">{o.total}</Td>
                <Td className="text-right tabular-nums">{o.answered}</Td>
                <Td className="text-right tabular-nums">{o.missed}</Td>
                <Td className="text-right tabular-nums">
                  <AnswerRate rate={o.answerRate} minCallsForRate={stats.minCallsForRate} />
                </Td>
                <Td className="text-right tabular-nums">{formatMinSec(o.avgTalkSeconds)}</Td>
              </tr>
            ))}
          </RecordTable>
        )}
      </Panel>
    </div>
  );
}
