"use client";

import { useTranslations } from "next-intl";

import { getConsultationBookings } from "@/lib/api/callcenter-missed-assigned";
import { consultationCounters, sortByRank } from "@/lib/comunicaciones/consultation-bookings";
import { formatRatePercent, funnelStepPercent } from "@/lib/comunicaciones/callcenter-dashboard";
import { useResource } from "@/hooks/use-resource";
import { Panel, RecordTable, Th, Td, EmptyState, ErrorState, LoadingPanel } from "@/components/kit/panel";

// cmr-be #925, citas-de-consulta-por-operadora-handoff-fe.md: medical consultations the operator
// booked herself — booked / arrived / attended, new patients vs follow-ups — for the range picked
// above. `showRanking` (managers, Supervisión) adds the per-operator table ordered by the BE's rank;
// the operator's «Lista» never shows it, even if a row came back.
export function CallcenterConsultationBookings({
  from,
  to,
  centerIds,
  showRanking,
}: {
  from: string;
  to: string;
  centerIds?: readonly string[];
  showRanking: boolean;
}) {
  const t = useTranslations("callcenter.consultations");
  const { state } = useResource(() => getConsultationBookings(from, to, centerIds), [from, to, (centerIds ?? []).join(",")]);

  return (
    <Panel title={t(showRanking ? "title" : "titleMine")}>
      {state.kind === "loading" && <LoadingPanel rows={2} />}
      {state.kind === "fail" && <ErrorState message={state.message} />}
      {state.kind === "ok" &&
        (state.data.total.booked === 0 ? (
          <EmptyState>{t("empty")}</EmptyState>
        ) : (
          <div className="space-y-4 p-5">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {(["all", "newPatients", "followUps"] as const).map((group) => (
                <div key={group} className="space-y-2 rounded-lg border p-3">
                  <p className="text-xs font-medium text-muted-foreground">{t(`group.${group}`)}</p>
                  <div className="grid grid-cols-3 gap-2">
                    {consultationCounters(state.data.total)
                      .filter((c) => c.group === group)
                      .map((c) => (
                        <div key={c.step}>
                          <p className="text-xs text-muted-foreground">{t(`step.${c.step}`)}</p>
                          <p className="flex items-baseline gap-1.5">
                            <span className="text-lg font-semibold tabular-nums">{c.value}</span>
                            <span className="text-xs tabular-nums text-muted-foreground">{c.percent == null ? "—" : `${c.percent}%`}</span>
                          </p>
                        </div>
                      ))}
                  </div>
                </div>
              ))}
            </div>

            {showRanking && state.data.ranked && state.data.byOperator.length > 0 && (
              <RecordTable
                head={
                  <>
                    <Th>{t("col.rank")}</Th>
                    <Th>{t("col.operator")}</Th>
                    <Th right>{t("step.booked")}</Th>
                    <Th right>{t("step.arrived")}</Th>
                    <Th right>{t("step.attended")}</Th>
                    <Th right>{t("col.newAttended")}</Th>
                    <Th right>{t("col.followUpsAttended")}</Th>
                    <Th right>{t("col.arrivalRate")}</Th>
                  </>
                }
              >
                {sortByRank(state.data.byOperator).map((row) => (
                  <tr key={row.staffId}>
                    <Td className="tabular-nums">{row.rank ?? "—"}</Td>
                    <Td>{row.staffName ?? "—"}</Td>
                    <Td className="text-right tabular-nums">{row.booked}</Td>
                    <Td className="text-right tabular-nums">{row.arrived}</Td>
                    <Td className="text-right tabular-nums">{row.attended}</Td>
                    <Td className="text-right tabular-nums">{row.newPatients.attended}</Td>
                    <Td className="text-right tabular-nums">{row.followUps.attended}</Td>
                    <Td className="text-right tabular-nums">{formatRatePercent(funnelStepPercent(row.arrived, row.booked))}</Td>
                  </tr>
                ))}
              </RecordTable>
            )}
          </div>
        ))}
    </Panel>
  );
}
