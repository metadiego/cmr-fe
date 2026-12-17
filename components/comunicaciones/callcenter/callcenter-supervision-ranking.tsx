"use client";

import { useTranslations } from "next-intl";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDown01Icon } from "@hugeicons/core-free-icons";

import type {
  MissedAssignedSupervisionByOperatorRow,
  MissedAssignedSupervisionRankMetric,
} from "@/lib/api/callcenter-missed-assigned";
import { formatHoursMinutes, formatRatePercent } from "@/lib/comunicaciones/callcenter-dashboard";
import { missedShareDiffTone } from "@/lib/comunicaciones/callcenter-missed-distribution";
import { cn } from "@/lib/utils";
import { Panel, RecordTable, Th, Td, EmptyState } from "@/components/kit/panel";
import { Tooltip } from "@/components/ui/tooltip";

// cmr-be #915, handoff §Pantalla 3: one column per visible number, each wired to the ONE `rankBy`
// metric it represents (every metric the BE accepts gets exactly one header to click — "Vencidas" has
// no rate counterpart in the BE's metric list, so it is shown but not sortable). The ranking's order
// ALWAYS comes from the BE (`ranking.order`, re-sent as `rankBy`) — this never sorts client-side, so
// the position shown always matches what the BE actually ranked.
export function CallcenterSupervisionRanking({
  rows,
  order,
  orderSource,
  onRankBy,
  onSelectOperator,
}: {
  rows: readonly MissedAssignedSupervisionByOperatorRow[];
  order: readonly MissedAssignedSupervisionRankMetric[];
  orderSource: "request" | "settings";
  onRankBy: (metric: MissedAssignedSupervisionRankMetric) => void;
  onSelectOperator: (staffId: string) => void;
}) {
  const t = useTranslations("callcenter.supervision");
  const activeMetric = order[0];

  return (
    <Panel
      title={t("ranking.title")}
      description={t(orderSource === "request" ? "ranking.criteriaCustom" : "ranking.criteriaDefault", {
        order: order.map((m) => t(`metric.${m}`)).join(" → "),
      })}
    >
      {rows.length === 0 ? (
        <EmptyState>{t("ranking.empty")}</EmptyState>
      ) : (
        <RecordTable
          head={
            <>
              <Th>{t("col.rank")}</Th>
              <Th>{t("col.operator")}</Th>
              <SortableTh metric="assigned" active={activeMetric === "assigned"} onClick={() => onRankBy("assigned")}>{t("col.assigned")}</SortableTh>
              <Th right>
                <Tooltip content={t("col.deliveredVsTargetHint")}>
                  <span>{t("col.deliveredVsTarget")}</span>
                </Tooltip>
              </Th>
              <Th right>
                <Tooltip content={t("workedOfHers")}>
                  <span>{t("col.workedCalledBackRate")}</span>
                </Tooltip>
              </Th>
              <Th right>{t("col.workedContactedRate")}</Th>
              <Th right>{t("col.workedBookedRate")}</Th>
              <SortableTh metric="calledBackRate" active={activeMetric === "calledBackRate"} onClick={() => onRankBy("calledBackRate")}>{t("col.calledBackRate")}</SortableTh>
              <SortableTh metric="calledBack" active={activeMetric === "calledBack"} onClick={() => onRankBy("calledBack")}>{t("col.calledBackByHer")}</SortableTh>
              <SortableTh metric="minutesToFirstCall" active={activeMetric === "minutesToFirstCall"} onClick={() => onRankBy("minutesToFirstCall")}>{t("col.minutesToFirstCall")}</SortableTh>
              <SortableTh metric="answeredRate" active={activeMetric === "answeredRate"} onClick={() => onRankBy("answeredRate")}>{t("col.answeredRate")}</SortableTh>
              <SortableTh metric="contacted" active={activeMetric === "contacted"} onClick={() => onRankBy("contacted")}>{t("col.contacted")}</SortableTh>
              <SortableTh metric="registered" active={activeMetric === "registered"} onClick={() => onRankBy("registered")}>{t("col.newPatients")}</SortableTh>
              <SortableTh metric="booked" active={activeMetric === "booked"} onClick={() => onRankBy("booked")}>{t("col.booked")}</SortableTh>
              <SortableTh metric="bookedRate" active={activeMetric === "bookedRate"} onClick={() => onRankBy("bookedRate")}>{t("col.conversionRate")}</SortableTh>
              <SortableTh metric="attended" active={activeMetric === "attended"} onClick={() => onRankBy("attended")}>{t("col.attended")}</SortableTh>
              <SortableTh metric="untouchedRate" active={activeMetric === "untouchedRate"} onClick={() => onRankBy("untouchedRate")}>{t("col.untouched")}</SortableTh>
              <Th right>{t("col.expired")}</Th>
            </>
          }
        >
          {rows.map((row: MissedAssignedSupervisionByOperatorRow) => (
            <tr key={row.staffId} className="cursor-pointer hover:bg-muted/40" onClick={() => onSelectOperator(row.staffId)}>
              <Td className="tabular-nums">{row.rank}</Td>
              <Td>{row.staffName}</Td>
              <Td className="text-right tabular-nums">
                {row.assigned}
                <span className="ml-1 text-xs text-muted-foreground">
                  ({row.byOrigin.portfolio.assigned}/{row.byOrigin.knownPatient.assigned}/{row.byOrigin.newCaller.assigned})
                </span>
              </Td>
              <Td className={cn("text-right tabular-nums", shareTone(missedShareDiffTone(row.shareOfAssigned ?? 0, row.targetShare)))}>
                {formatRatePercent(row.shareOfAssigned)} / {row.targetShare == null ? t("excluded") : formatRatePercent(row.targetShare)}
              </Td>
              <Td className="text-right tabular-nums">{formatRatePercent(row.rates.calledBack)}</Td>
              <Td className="text-right tabular-nums">{formatRatePercent(row.rates.contacted)}</Td>
              <Td className="text-right tabular-nums">{formatRatePercent(row.rates.booked)}</Td>
              <Td className="text-right tabular-nums">{formatRatePercent(row.rates.calledBack)}</Td>
              <Td className="text-right tabular-nums">{row.calledBackByAssignee}</Td>
              <Td className="text-right tabular-nums">{formatHoursMinutes(row.minutesToFirstCall.median)}</Td>
              <Td className="text-right tabular-nums">{formatRatePercent(row.rates.answered)}</Td>
              <Td className="text-right tabular-nums">{row.contacted}</Td>
              <Td className="text-right tabular-nums">{row.registered}</Td>
              <Td className="text-right tabular-nums">{row.booked}</Td>
              <Td className="text-right tabular-nums">{formatRatePercent(row.rates.booked)}</Td>
              <Td className="text-right tabular-nums">{row.attended}</Td>
              <Td className="text-right tabular-nums">{row.untouched}</Td>
              <Td className="text-right tabular-nums">{row.expired}</Td>
            </tr>
          ))}
        </RecordTable>
      )}
    </Panel>
  );
}

/** "Entregado/Objetivo" color (handoff §5): over the target = amber (more than her due share), under
 *  = blue; within the ±5-point band or no target (excluded/out of the pool) = plain text. */
function shareTone(tone: ReturnType<typeof missedShareDiffTone>): string | undefined {
  if (tone === "over") return "text-warning-foreground";
  if (tone === "under") return "text-info-foreground";
  return undefined;
}

function SortableTh({
  metric,
  active,
  onClick,
  children,
}: {
  metric: MissedAssignedSupervisionRankMetric;
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Th right>
      <button type="button" onClick={onClick} className={cn("inline-flex items-center gap-1 hover:text-primary", active && "text-foreground")} data-metric={metric}>
        {children}
        {active && <HugeiconsIcon icon={ArrowDown01Icon} strokeWidth={2} className="size-3.5 text-foreground" />}
      </button>
    </Th>
  );
}
