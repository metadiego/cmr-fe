"use client";

import { useTranslations } from "next-intl";

import type { CallsPageStats } from "@/lib/comunicaciones/calls-page-stats";
import { formatMinSec } from "@/lib/comunicaciones/callcenter-dashboard";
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

// Organized by LINE (cmr-be #897 §1): one card per line customers called, `internal` always a separate
// visual block and never summed into the customer KPIs — a customer call counts once across its whole
// journey (line → Marypili → person). No charting library exists in this app (confirmed before
// building) — the hourly chart is plain divs scaled against the busiest hour, not a canvas/SVG lib.
export function CallcenterStatsSection({ stats }: { stats: CallsPageStats }) {
  const t = useTranslations("callcenter");
  const { inbound, outbound, internal, assistantHandled, lines, internalLine, byHour, byOutcome, people, minCallsForRate } = stats;
  const maxHour = Math.max(1, ...byHour.map((h) => h.total));

  return (
    <div className="space-y-4">
      {stats.truncated > 0 && <p className="rounded-lg bg-warning px-3 py-2 text-sm text-warning-foreground">{t("reportTruncated", { count: stats.truncated })}</p>}
      <StatGrid variant="cards" cols={4}>
        <Stat label={t("kpiTotal")} value={inbound.total} />
        <Stat
          label={t("kpiAnswered")}
          value={
            <>
              {inbound.answered} (<AnswerRate rate={inbound.answerRate} minCallsForRate={minCallsForRate} />)
            </>
          }
          hint={
            <Tooltip content={t("kpiResolvedRateTooltip")}>
              <span>
                {t("kpiResolvedRate")}: <AnswerRate rate={inbound.resolvedRate} minCallsForRate={minCallsForRate} />
              </span>
            </Tooltip>
          }
          tone="primary"
        />
        <Stat
          label={t("kpiMissed")}
          value={
            <Tooltip content={t("kpiMissedTooltip")}>
              <span>{inbound.unresolved}</span>
            </Tooltip>
          }
          hint={inbound.recovered > 0 ? t("kpiMissedHint", { count: inbound.recovered }) : undefined}
          tone={inbound.unresolved > 0 ? "danger" : undefined}
        />
        <Stat label={t("kpiAvgTalk")} value={formatMinSec(inbound.avgTalkSeconds)} />
      </StatGrid>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat label={t("kpiOutbound")} value={outbound.total} hint={formatMinSec(outbound.avgTalkSeconds)} />
        <Stat label={t("kpiInternal")} value={internal.total} hint={formatMinSec(internal.avgTalkSeconds)} />
        <Stat label={t("kpiMarypiliHandled")} value={assistantHandled} hint={inbound.total > 0 ? `${Math.round((assistantHandled / inbound.total) * 100)}%` : undefined} />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {lines.map((line) => (
          <CallcenterLineCard key={line.line} line={line} minCallsForRate={minCallsForRate} />
        ))}
        {internalLine && <CallcenterLineCard line={internalLine} minCallsForRate={minCallsForRate} internal />}
      </div>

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

      <CallcenterOutcomeCard byOutcome={byOutcome} />

      <Panel title={t("operatorTitle")}>
        {people.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">{t("operatorEmpty")}</p>
        ) : (
          <RecordTable
            head={
              <>
                <Th>{t("colOperator")}</Th>
                <Th right>{t("colTotal")}</Th>
                <Th right>{t("colAnswered")}</Th>
                <Th right>{t("colMissed")}</Th>
                <Th right>{t("colRate")}</Th>
                <Th right>{t("colAvgTalk")}</Th>
              </>
            }
          >
            {people.map((o) => (
              <tr key={o.staffId ?? "unknown"}>
                <Td>{o.staffName ?? <span className="text-muted-foreground">{t("unknownPerson")}</span>}</Td>
                <Td className="text-right tabular-nums">{o.total}</Td>
                <Td className="text-right tabular-nums">{o.answered}</Td>
                <Td className="text-right tabular-nums">
                  {o.unresolved}
                  {o.recovered > 0 && (
                    <span className="ml-1 text-muted-foreground">{t("colRecovered", { count: o.recovered })}</span>
                  )}
                </Td>
                <Td className="text-right tabular-nums">
                  <AnswerRate rate={o.answerRate} minCallsForRate={minCallsForRate} />
                </Td>
                <Td className="text-right tabular-nums">{formatMinSec(o.avgTalkSeconds)}</Td>
              </tr>
            ))}
          </RecordTable>
        )}
        {people.length > 0 && <p className="border-t px-5 py-3 text-xs text-muted-foreground">{t("operatorNote")}</p>}
      </Panel>
    </div>
  );
}
