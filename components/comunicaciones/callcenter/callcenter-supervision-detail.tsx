"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";

import {
  getMissedAssignedSupervisionRows,
  type MissedAssignedSupervisionParams,
  type MissedAssignedSupervisionRowItem,
  type MissedAssignedSupervisionRowStatus,
} from "@/lib/api/callcenter-missed-assigned";
import { useResource } from "@/hooks/use-resource";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/kit/status-badge";
import { Panel, RecordTable, Th, Td, EmptyState, ErrorState, LoadingPanel } from "@/components/kit/panel";
import { CallcenterMissedAssignedHistoryButton } from "./callcenter-missed-assigned-history";

const STATUSES: readonly MissedAssignedSupervisionRowStatus[] = ["worked", "resolved_without_callback", "untouched", "expired"];

// cmr-be #915, handoff §Pantalla 6: the detail is NOT paginated ("es lo que se exporta") — the BE
// returns the whole range in one answer, so this fetches once per filter change, same as the summary.
export function CallcenterSupervisionDetail({
  params,
  centroId,
}: {
  params: MissedAssignedSupervisionParams;
  centroId?: string | null;
}) {
  const t = useTranslations("callcenter.supervision");
  const format = useFormatter();
  const [status, setStatus] = React.useState<MissedAssignedSupervisionRowStatus | null>(null);

  const { state } = useResource(
    () => getMissedAssignedSupervisionRows({ ...params, status: status ?? undefined }, centroId),
    [JSON.stringify(params), status, centroId],
  );

  return (
    <Panel
      title={t("detail.title")}
      actions={
        <div className="flex flex-wrap items-center gap-1.5">
          <Button type="button" size="sm" variant={status === null ? "default" : "outline"} onClick={() => setStatus(null)}>
            {t("any")}
          </Button>
          {STATUSES.map((s) => (
            <Button key={s} type="button" size="sm" variant={status === s ? "default" : "outline"} onClick={() => setStatus(s)}>
              {t(`status.${s}`)}
            </Button>
          ))}
        </div>
      }
    >
      {state.kind === "loading" && <LoadingPanel rows={5} />}
      {state.kind === "fail" && <ErrorState message={state.message} />}
      {state.kind === "ok" && state.data.items.length === 0 && <EmptyState>{t("detail.empty")}</EmptyState>}
      {state.kind === "ok" && state.data.items.length > 0 && (
        <RecordTable
          head={
            <>
              <Th>{t("col.number")}</Th>
              <Th>{t("col.operator")}</Th>
              <Th>{t("col.origin")}</Th>
              <Th>{t("col.patient")}</Th>
              <Th>{t("col.status")}</Th>
              <Th right>{t("col.callbacks")}</Th>
              <Th>{t("col.firstCallback")}</Th>
              <Th>{t("col.bookedCenter")}</Th>
              <Th right>{" "}</Th>
            </>
          }
        >
          {state.data.items.map((row: MissedAssignedSupervisionRowItem) => (
            <tr key={row.assignmentId}>
              <Td className="tabular-nums">{row.number}</Td>
              <Td>
                {row.staffName ?? <span className="text-muted-foreground">{t("unassigned")}</span>}
                {row.operatorRank != null && <span className="ml-1 text-xs text-muted-foreground">#{row.operatorRank}</span>}
              </Td>
              <Td>{t(`origin.${row.origin}`)}</Td>
              <Td>{row.patientName ?? <span className="text-muted-foreground">—</span>}</Td>
              <Td><StatusBadge kind="missedSupervisionRow" value={row.status} /></Td>
              <Td className="text-right tabular-nums">{row.callbacks}</Td>
              <Td className="text-xs text-muted-foreground">
                {row.firstCallbackAt ? `${format.dateTime(new Date(row.firstCallbackAt), "dateAndTime")} · ${row.firstCallbackStaffName ?? "—"}` : "—"}
              </Td>
              <Td className="text-xs">
                {row.bookings[0]
                  ? `${row.bookings[0].centerName} · ${format.dateTime(new Date(row.bookings[0].date), "dateAndTime")}`
                  : <span className="text-muted-foreground">{t("noAppointmentCenter")}</span>}
              </Td>
              <Td className="text-right">
                <CallcenterMissedAssignedHistoryButton item={{ assignmentId: row.assignmentId, number: row.number }} />
              </Td>
            </tr>
          ))}
        </RecordTable>
      )}
    </Panel>
  );
}
