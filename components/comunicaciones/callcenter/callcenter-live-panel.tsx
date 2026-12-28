"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import type { LiveCall } from "@/lib/api/callcenter";
import { channelLabelKey, filterLiveCalls, formatMinSec, isLiveRowStale, type LiveDirectionFilter } from "@/lib/comunicaciones/callcenter-dashboard";
import { useCallcenterChannelLabels } from "@/hooks/use-callcenter-channel-labels";
import { Panel, RecordTable, Th, Td, EmptyState } from "@/components/kit/panel";
import { Badge } from "@/components/ui/badge";
import { SegmentedControl } from "@/components/kit/segmented-control";
import { cn } from "@/lib/utils";

const PBX_LABEL_KEY: Record<string, "pbxUcm" | "pbx3cx"> = {
  "ucm-bayamon": "pbxUcm",
  "3cx": "pbx3cx",
};

// Handoff en-vivo-por-llamada (cmr-be #851, both PBXs): ONE ROW PER CALL, never grouped by
// extension — two simultaneous calls on the same extension or queue are two rows, and a row
// disappears on its own once its call ends (the BE no longer sends a "libre" row to replace it). A
// stale `agentReportedAt` still shows "sin datos," never a frozen timestamp dressed up as live.
// Full-width table (legacy's own "Llamadas en Curso", PHOTO-2025-07-25): Extensión/Origen/Destino/
// Duración/Estado/Tipo, plus Central (now combining both PBXs) and the patient/staff name the
// legacy screen never had.
export function CallcenterLivePanel({ calls }: { calls: LiveCall[] }) {
  const t = useTranslations("callcenter");
  const tRoot = useTranslations();
  const channelLabels = useCallcenterChannelLabels();
  const [now, setNow] = React.useState(() => new Date());
  const [filter, setFilter] = React.useState<LiveDirectionFilter>("all");
  React.useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(id);
  }, []);

  const rows = filterLiveCalls(calls, filter);

  return (
    <Panel
      title={`${t("liveTitle")} (${calls.length})`}
      actions={
        <SegmentedControl
          ariaLabel={t("colDirection")}
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: t("liveFilterAll") },
            { value: "entrante", label: t("direction.entrante") },
            { value: "saliente", label: t("direction.saliente") },
            { value: "interna", label: t("direction.interna") },
          ]}
        />
      }
    >
      {rows.length === 0 ? (
        <EmptyState>{t("liveEmpty")}</EmptyState>
      ) : (
        <RecordTable
          head={
            <>
              <Th>{t("pbxLabel")}</Th>
              <Th>{t("colExtension")}</Th>
              <Th>{t("colFrom")}</Th>
              <Th>{t("colTo")}</Th>
              <Th>{t("colDuration")}</Th>
              <Th>{t("colStatus")}</Th>
              <Th>{t("colChannel")}</Th>
            </>
          }
        >
          {rows.map((c) => {
            const stale = isLiveRowStale(c.agentReportedAt, now);
            const extensionText = c.extension === "-" ? t("unassigned") : c.extension;
            return (
              <tr key={c.id}>
                <Td>
                  <Badge variant="outline">{PBX_LABEL_KEY[c.pbx] ? t(PBX_LABEL_KEY[c.pbx]) : (c.staffName ?? c.pbx)}</Badge>
                </Td>
                <Td>
                  <span className="block font-medium">{extensionText}</span>
                  {c.staffName && <span className="block text-xs text-muted-foreground">{c.staffName}</span>}
                </Td>
                <Td>
                  <span className="block">{c.from ?? "—"}</span>
                  {c.patientName && (
                    <span className="block text-xs text-muted-foreground">
                      {c.patientName}
                      {c.patientRecord ? ` · ${c.patientRecord}` : ""}
                    </span>
                  )}
                </Td>
                <Td>{c.toNumber ?? "—"}</Td>
                <Td>
                  <span className="block tabular-nums">{formatMinSec(c.elapsedSeconds)}</span>
                  <span className="block text-xs text-muted-foreground">{t("liveRings", { count: c.rings })}</span>
                </Td>
                <Td>
                  <span className="flex items-center gap-1.5">
                    <span
                      className={cn(
                        "size-2 shrink-0 rounded-full",
                        stale ? "bg-muted-foreground" : c.onHold ? "bg-warning-foreground" : "bg-success-foreground",
                      )}
                    />
                    {stale ? t("liveNoData") : c.onHold ? t("liveOnHold") : c.status}
                  </span>
                  {c.direction && <span className="block text-xs text-muted-foreground">{t(`direction.${c.direction}`)}</span>}
                </Td>
                <Td>{(() => {
                  const key = channelLabelKey(c.channel, channelLabels);
                  return tRoot.has(key) ? tRoot(key) : c.channel;
                })()}</Td>
              </tr>
            );
          })}
        </RecordTable>
      )}
    </Panel>
  );
}
