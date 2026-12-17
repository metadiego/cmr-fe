"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";

import {
  getMissedAssignedSummary,
  getMissedAssignedSupervision,
  getMissedAssignedSupervisionRows,
  type MissedAssignedSupervisionBasis,
  type MissedAssignedSupervisionParams,
  type MissedAssignedSupervisionRankMetric,
} from "@/lib/api/callcenter-missed-assigned";
import { getMyCentros } from "@/lib/api/centers";
import {
  combineSupervisionCsvBlocks,
  supervisionCentersCsv,
  supervisionDetailCsv,
  supervisionRankingCsv,
} from "@/lib/comunicaciones/callcenter-supervision-csv";
import { quickRange, resolveRange, formatHoursMinutes, supervisionSummaryValues } from "@/lib/comunicaciones/callcenter-dashboard";
import { parseDayUTC } from "@/lib/format/fecha";
import { useResource } from "@/hooks/use-resource";
import { ErrorState, LoadingPanel } from "@/components/kit/panel";
import { ReportActions } from "@/components/reports/report-actions";
import type { CallcenterRangeKind } from "./callcenter-range-picker";
import { CallcenterSupervisionFilters, type SupervisionOption } from "./callcenter-supervision-filters";
import { CallcenterSupervisionKpis } from "./callcenter-supervision-kpis";
import { CallcenterConsultationBookings } from "./callcenter-consultation-bookings";
import { CallcenterSupervisionRanking } from "./callcenter-supervision-ranking";
import { CallcenterSupervisionCenters } from "./callcenter-supervision-centers";
import { CallcenterSupervisionByDay } from "./callcenter-supervision-byday";
import { CallcenterSupervisionDetail } from "./callcenter-supervision-detail";
import { CallcenterMissedRedistributionTools } from "./callcenter-missed-redistribution-tools";

// cmr-be #915, handoff-callcenter-perdidas-supervision.md: the manager/admin view of "Perdidas
// asignadas" — `callcenter.missed.assign` only (gated by the caller, `CallcenterMissedAssignedButton`).
// One call center for every center (operators are not tied to one), so this never scopes by the
// ACTIVE center — only by the CENTER WHERE THE APPOINTMENT WAS BOOKED (`bookedCenterIds`), a filter
// the person picks, never the top-bar selection.
export function CallcenterSupervisionPanel() {
  const t = useTranslations("callcenter.supervision");
  const format = useFormatter();
  const containerRef = React.useRef<HTMLDivElement>(null);

  const [rangeKind, setRangeKind] = React.useState<CallcenterRangeKind>("today");
  const today = React.useMemo(() => quickRange("today", new Date()), []);
  const [customFrom, setCustomFrom] = React.useState(today.from);
  const [customTo, setCustomTo] = React.useState(today.to);
  const { from, to } = resolveRange(rangeKind, customFrom, customTo, new Date());

  const [basis, setBasis] = React.useState<MissedAssignedSupervisionBasis>("assigned");
  const [staffIds, setStaffIds] = React.useState<string[]>([]);
  const [bookedCenterIds, setBookedCenterIds] = React.useState<string[]>([]);
  const [rankBy, setRankBy] = React.useState<MissedAssignedSupervisionRankMetric[]>([]);

  function pickRange(kind: CallcenterRangeKind) {
    if (kind === "custom" && rangeKind !== "custom") {
      setCustomFrom(from);
      setCustomTo(to);
    }
    setRangeKind(kind);
  }

  function pickRankBy(metric: MissedAssignedSupervisionRankMetric) {
    setRankBy([metric]);
  }

  const params: MissedAssignedSupervisionParams = React.useMemo(
    () => ({ from, to, basis, staffIds, bookedCenterIds, rankBy: rankBy.length ? rankBy : undefined }),
    [from, to, basis, staffIds, bookedCenterIds, rankBy],
  );

  const { state, reload } = useResource(() => getMissedAssignedSupervision(params), [JSON.stringify(params)]);

  // Operator options: "la lista de operadoras ya usada por el panel actual" (handoff §Pantalla 1) —
  // the same summary the shared button already fetches for its badge, not a second range-scoped call.
  const { state: summaryState } = useResource(() => getMissedAssignedSummary(null), []);
  const staffOptions: SupervisionOption[] =
    summaryState.kind === "ok" ? summaryState.data.byOperator.map((o) => ({ id: o.staffId, name: o.staffName })) : [];

  const { state: centersState } = useResource(() => getMyCentros(), []);
  const centerOptions: SupervisionOption[] = centersState.kind === "ok" ? centersState.data.map((c) => ({ id: c.id, name: c.name })) : [];

  function selectOperator(staffId: string) {
    setStaffIds([staffId]);
  }

  return (
    <div ref={containerRef} className="space-y-4 p-5">
      <CallcenterSupervisionFilters
        rangeKind={rangeKind}
        from={from}
        to={to}
        basis={basis}
        staffIds={staffIds}
        staffOptions={staffOptions}
        bookedCenterIds={bookedCenterIds}
        centerOptions={centerOptions}
        onRangePick={pickRange}
        onCustomFrom={setCustomFrom}
        onCustomTo={setCustomTo}
        onBasis={setBasis}
        onStaffIds={setStaffIds}
        onBookedCenterIds={setBookedCenterIds}
        managerActions={<CallcenterMissedRedistributionTools onApplied={reload} />}
        exportAction={
          <ReportActions
            target={containerRef}
            title={t("title")}
            fileParts={["perdidas-supervision", from, to]}
            disabled={state.kind !== "ok"}
            menu
            csv={async () => {
              if (state.kind !== "ok") return [];
              const rowsData = await getMissedAssignedSupervisionRows(params);
              return combineSupervisionCsvBlocks([
                supervisionRankingCsv(state.data.byOperator, state.data.total, { t, formatMinutes: formatHoursMinutes }),
                supervisionCentersCsv(state.data.byBookedCenter, { t }),
                supervisionDetailCsv(rowsData.items, {
                  t,
                  tOrigin: (o) => t(`origin.${o}`),
                  tStatus: (s) => t(`status.${s}`),
                  formatDate: (iso) => format.dateTime(new Date(iso), "dateAndTime"),
                }),
              ]);
            }}
          />
        }
      />

      {state.kind === "loading" && <LoadingPanel rows={6} />}
      {state.kind === "fail" && <ErrorState message={state.message} />}
      {state.kind === "ok" && (
        <>
          {/* Owner feedback (16-dic, handoff-perdidas-supervision-pantalla-completa.md addendum): a
              plain-language narration above the KPI cards, from the SAME `total` row, so a manager
              gets the story ("se asignaron X, se devolvieron Y...") before the grid of numbers. */}
          <p className="rounded-lg bg-primary/10 px-3 py-2 text-sm text-foreground">
            {t("summary", {
              ...supervisionSummaryValues(state.data.total),
              rangeLabel:
                from === to
                  ? t("summaryRangeSameDay", { from: format.dateTime(parseDayUTC(from) ?? new Date(from), "dayLong") })
                  : t("summaryRangeBetween", {
                      from: format.dateTime(parseDayUTC(from) ?? new Date(from), "dayLong"),
                      to: format.dateTime(parseDayUTC(to) ?? new Date(to), "dayLong"),
                    }),
            })}
          </p>
          <CallcenterSupervisionKpis total={state.data.total} />
          <CallcenterConsultationBookings from={from} to={to} centerIds={bookedCenterIds} showRanking />
          {/* Owner feedback (16-dic, handoff-perdidas-supervision-pantalla-completa.md §4): ranking
              and the center comparison side by side on a wide screen, full width below that. */}
          <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
            <CallcenterSupervisionRanking
              rows={state.data.byOperator}
              order={state.data.ranking.order}
              orderSource={state.data.ranking.source}
              onRankBy={pickRankBy}
              onSelectOperator={selectOperator}
            />
            <CallcenterSupervisionCenters byBookedCenter={state.data.byBookedCenter} byOperatorCenter={state.data.byOperatorCenter} />
          </div>
          <CallcenterSupervisionByDay byDay={state.data.byDay} />
          <CallcenterSupervisionDetail params={params} />
        </>
      )}
    </div>
  );
}
