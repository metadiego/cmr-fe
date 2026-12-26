"use client";

import { useTranslations } from "next-intl";

import { getConsultationsByOperator } from "@/lib/api/calls-report";
import { consultationBookings, consultationCounters, sortByRank } from "@/lib/comunicaciones/consultation-bookings";
import { formatRatePercent, funnelStepPercent } from "@/lib/comunicaciones/callcenter-dashboard";
import { useCan } from "@/hooks/use-can";
import { useMe } from "@/hooks/use-me";
import { useResource } from "@/hooks/use-resource";
import { Panel, RecordTable, Th, Td, EmptyState, ErrorState, LoadingPanel } from "@/components/kit/panel";

// cmr-be #925, citas-de-consulta-por-operadora-handoff-fe.md: medical consultations the operator
// booked herself — booked / arrived / attended, new patients vs follow-ups — for the range picked
// above. `showRanking` (managers, Supervisión) adds the per-operator table ordered by the BE's rank;
// the operator's «Lista» never shows it, even if a row came back.
//
// `callcenter.read` without `callcenter.missed.assign` reads everybody's rows from the BE, so «Mis
// consultas» asks for the person's own by staff id, and for nothing when their login has none.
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
  const { can, ready } = useCan();
  const me = useMe();
  const readsEveryone = can("callcenter.missed.assign");
  const ownStaffId = me.kind === "ok" ? (me.me.staffId ?? null) : null;
  const staffIds = readsEveryone ? undefined : ownStaffId ? [ownStaffId] : [];
  const nobody = staffIds?.length === 0;
  const { state: loaded } = useResource(
    async () =>
      !ready || nobody
        ? null
        : consultationBookings(await getConsultationsByOperator({ from, to, centerIds, staffIds, rank: showRanking && readsEveryone })),
    [from, to, (centerIds ?? []).join(","), ready, readsEveryone, ownStaffId, showRanking],
  );
  // Who is signed in is not known yet: nothing was asked for, so nothing is «empty».
  const state = ready ? loaded : ({ kind: "loading" } as const);
  const data = state.kind === "ok" ? state.data : null;

  return (
    <Panel title={t(showRanking ? "title" : "titleMine")}>
      {state.kind === "loading" && <LoadingPanel rows={2} />}
      {state.kind === "fail" && <ErrorState message={state.message} />}
      {state.kind === "ok" &&
        (!data || data.total.booked === 0 ? (
          <EmptyState>{t("empty")}</EmptyState>
        ) : (
          <div className="space-y-4 p-5">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {(["all", "newPatients", "followUps"] as const).map((group) => (
                <div key={group} className="space-y-2 rounded-lg border p-3">
                  <p className="text-xs font-medium text-muted-foreground">{t(`group.${group}`)}</p>
                  <div className="grid grid-cols-3 gap-2">
                    {consultationCounters(data.total)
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

            {showRanking && readsEveryone && data.byOperator.length > 0 && (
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
                {sortByRank(data.byOperator).map((row) => (
                  <tr key={row.staffId ?? "unknown"}>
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
