"use client";

import { useTranslations, useFormatter } from "next-intl";

import type { CallBreakdown, CallStatistics } from "@/lib/api/callcenter";
import { formatMinSec } from "@/lib/comunicaciones/callcenter-dashboard";
import { isSparseCard, isZeroCard } from "@/lib/comunicaciones/callcenter-rate";
import { Panel, StatGrid, Stat, RecordTable, Th, Td } from "@/components/kit/panel";
import { Tooltip } from "@/components/ui/tooltip";
import { CallcenterOutcomeCard } from "./callcenter-outcome-card";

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

// Handoff §1: KPI row + cards by type (direction/channel) + an hourly chart + an operator table.
// No charting library exists in this app (confirmed before building) — the hourly chart is plain
// divs scaled against the busiest hour, not a canvas/SVG lib.
export function CallcenterStatsSection({ stats }: { stats: CallStatistics }) {
  const t = useTranslations("callcenter");
  const format = useFormatter();

  // Fixed 6 cards, by the owner's own naming (handoff §1): Entrante/Saliente/Interno/Marypili come
  // from byDirection, Facebook/TV from byChannel — direction ALSO has a "facebook" value (its own
  // origin, not the channel dimension), so it is deliberately left out of the direction cards to
  // avoid double-counting the same calls under two different "Facebook" tiles.
  const zero: CallBreakdown = { total: 0, answered: 0, missed: 0, answerRate: 0, avgTalkSeconds: 0, firstCallAt: null, lastCallAt: null };
  const byDirection = new Map(stats.byDirection.map((d) => [d.direction, d]));
  const byChannel = new Map(stats.byChannel.map((c) => [c.channel, c]));
  const cards: { key: string; label: string; data: CallBreakdown }[] = [
    { key: "entrante", label: t("direction.entrante"), data: byDirection.get("entrante") ?? zero },
    { key: "saliente", label: t("direction.saliente"), data: byDirection.get("saliente") ?? zero },
    { key: "interna", label: t("direction.interna"), data: byDirection.get("interna") ?? zero },
    { key: "facebook", label: t("channel.facebook"), data: byChannel.get("facebook") ?? zero },
    { key: "tv", label: t("channel.tv"), data: byChannel.get("tv") ?? zero },
    { key: "marypili", label: t("direction.marypili"), data: byDirection.get("marypili") ?? zero },
  ];

  const maxHour = Math.max(1, ...stats.byHour.map((h) => h.total));

  return (
    <div className="space-y-4">
      <StatGrid variant="cards" cols={4}>
        <Stat label={t("kpiTotal")} value={stats.totals.total} />
        <Stat
          label={t("kpiAnswered")}
          value={
            <>
              {stats.totals.answered} (<AnswerRate rate={stats.totals.answerRate} minCallsForRate={stats.minCallsForRate} />)
            </>
          }
          tone="primary"
        />
        <Stat label={t("kpiMissed")} value={stats.totals.missed} tone={stats.totals.missed > 0 ? "danger" : undefined} />
        <Stat label={t("kpiAvgTalk")} value={formatMinSec(stats.totals.avgTalkSeconds)} />
      </StatGrid>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {cards.map((c) => {
          if (isZeroCard(c.data)) {
            return (
              <div key={c.key} className="rounded-xl border bg-card p-4 opacity-40 shadow-xs">
                <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{c.label}</p>
                <p className="mt-1 text-xl font-semibold tabular-nums">0</p>
              </div>
            );
          }
          return (
            <div key={c.key} className="rounded-xl border bg-card p-4 shadow-xs">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{c.label}</p>
              <p className="mt-1 text-xl font-semibold tabular-nums">{c.data.total}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {isSparseCard(c.data)
                  ? t("cardSparse", {
                      count: c.data.total,
                      date: c.data.firstCallAt ? format.dateTime(new Date(c.data.firstCallAt), { day: "numeric", month: "short" }) : "—",
                    })
                  : t("cardBreakdown", { answered: c.data.answered, missed: c.data.missed, rate: c.data.answerRate ?? 0 })}
              </p>
            </div>
          );
        })}
      </div>

      <Panel title={t("hourlyTitle")}>
        <div className="flex gap-1 px-5 py-4" style={{ height: 140 }}>
          {stats.byHour.map((h) => (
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

      <CallcenterOutcomeCard byOutcome={stats.byOutcome} />

      <Panel title={t("operatorTitle")}>
        {stats.byOperator.length === 0 ? (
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
            {stats.byOperator.map((o) => (
              <tr key={o.extension}>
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
